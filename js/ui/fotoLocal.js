// Foto de la calle o de un local para compartir: captura lo que dibuja un renderer de three.js, le pone un marco de papel con
// el nombre del local, la fecha y «La Calle» (en un canvas 2D) y deja descargar el PNG o compartirlo con la Web Share API.
// Es reutilizable por cualquier vista 3D (la calle y, cuando se fusionen las ramas, el interior del local):
//
//   const foto = await capturarFoto(renderer, escena, camara, { nombreLocal: 'El Rincón', renderizar: () => dibujarFotograma() });
//   foto.blob            → PNG con el marco (Blob)
//   descargarFoto(foto.blob, foto.nombreFichero)
//   await compartirFoto(foto.blob, foto.nombreFichero, { titulo: 'El Rincón · La Calle' })
//   mostrarFoto(foto, { textos })   → diálogo con la vista previa y los botones Descargar / Compartir / Cerrar
//
// La captura no necesita `preserveDrawingBuffer`: se vuelve a dibujar el fotograma y se copia al canvas 2D en la misma
// tarea, antes de que el navegador lo borre. Las partes sin DOM (nombre del fichero, fecha, medidas del marco) son puras y
// se prueban aparte. Es solo parte visual: no toca la simulación.

export const NOMBRE_JUEGO = 'La Calle';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const FUENTE = "'Fredoka Variable', 'Fredoka', system-ui, sans-serif";

/** «23 de diciembre de 2026» (siempre en español, sin depender del idioma del navegador). */
export function fechaLarga(fecha = new Date()) {
  return `${fecha.getDate()} de ${MESES[fecha.getMonth()]} de ${fecha.getFullYear()}`;
}

/** Nombre del fichero: «la-calle-el-rincon-de-la-esquina-2026-12-23.png» (sin tildes ni símbolos, de longitud acotada). */
export function nombreFichero(nombreLocal = '', fecha = new Date()) {
  const limpio = String(nombreLocal ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
  const dd = (n) => String(n).padStart(2, '0');
  const dia = `${fecha.getFullYear()}-${dd(fecha.getMonth() + 1)}-${dd(fecha.getDate())}`;
  return `la-calle${limpio ? `-${limpio}` : ''}-${dia}.png`;
}

/**
 * Medidas del marco para una foto de `ancho` × `alto` píxeles: margen de papel alrededor, pie con el texto y el tamaño de la
 * imagen final. Si la foto es mayor que `maximo` por algún lado, se reduce proporcionalmente.
 * Devuelve { escala, foto: { x, y, w, h }, lienzo: { w, h }, pie: { y, alto }, margen }.
 */
export function disposicionMarco(ancho, alto, maximo = 2400) {
  const w0 = Math.max(1, Math.round(ancho));
  const h0 = Math.max(1, Math.round(alto));
  const escala = Math.min(1, maximo / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * escala));
  const h = Math.max(1, Math.round(h0 * escala));
  const margen = Math.max(14, Math.round(Math.min(w, h) * 0.04));
  const pie = Math.max(56, Math.round(h * 0.13));
  return {
    escala,
    foto: { x: margen, y: margen, w, h },
    lienzo: { w: w + 2 * margen, h: h + margen + pie + margen / 2 },
    pie: { y: margen + h, alto: pie + margen / 2 },
    margen,
  };
}

/** ¿Se pueden compartir archivos con la Web Share API en este navegador? */
export function puedeCompartir(nav = globalThis.navigator, Archivo = globalThis.File) {
  try {
    if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function' || typeof Archivo !== 'function') return false;
    return nav.canShare({ files: [new Archivo([new Uint8Array(1)], 'prueba.png', { type: 'image/png' })] });
  } catch { return false; }
}

function rectRedondeado(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Texto que se encoge hasta caber en `maxAncho` (devuelve el tamaño usado). */
function textoAjustado(g, texto, x, y, maxAncho, tamano, peso = '600') {
  let t = tamano;
  g.font = `${peso} ${t}px ${FUENTE}`;
  while (t > 10 && g.measureText(texto).width > maxAncho) { t -= 1; g.font = `${peso} ${t}px ${FUENTE}`; }
  g.fillText(texto, x, y);
  return t;
}

/** Dibuja el marco de papel alrededor de la foto ya copiada en el lienzo. */
function dibujarMarco(g, d, { nombreLocal, fecha, juego }) {
  const { foto, lienzo, pie, margen } = d;
  // Papel: se pinta fuera de la foto (cuatro bandas) para no borrar lo copiado.
  g.fillStyle = '#f6ecd8';
  g.fillRect(0, 0, lienzo.w, foto.y);
  g.fillRect(0, foto.y, foto.x, foto.h);
  g.fillRect(foto.x + foto.w, foto.y, lienzo.w - foto.x - foto.w, foto.h);
  g.fillRect(0, pie.y, lienzo.w, lienzo.h - pie.y);
  // Filo de madera por fuera y fino por dentro.
  g.strokeStyle = '#5a3a24';
  g.lineWidth = Math.max(3, margen * 0.22);
  g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, lienzo.w - g.lineWidth, lienzo.h - g.lineWidth);
  g.strokeStyle = 'rgba(58,42,30,0.55)';
  g.lineWidth = 2;
  g.strokeRect(foto.x - 1, foto.y - 1, foto.w + 2, foto.h + 2);
  // Pie: nombre del local y fecha a la izquierda; el toldito de «La Calle» a la derecha.
  const base = pie.y + pie.alto * 0.4;
  const izq = margen + 4;
  const anchoDerecha = Math.max(120, lienzo.w * 0.24);
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.fillStyle = '#3a2a1e';
  const tNombre = textoAjustado(g, nombreLocal || juego, izq, base, lienzo.w - izq - anchoDerecha - margen * 2, Math.round(pie.alto * 0.42), '700');
  g.fillStyle = 'rgba(58,42,30,0.72)';
  textoAjustado(g, fechaLarga(fecha), izq, base + Math.max(tNombre * 0.7, 18), lienzo.w * 0.5, Math.round(pie.alto * 0.26), '500');
  // Toldo de rayas y rótulo.
  const lw = anchoDerecha, lx = lienzo.w - margen - 4 - lw, ly = pie.y + pie.alto * 0.12, lh = pie.alto * 0.62;
  const franjas = 8;
  for (let i = 0; i < franjas; i++) {
    g.fillStyle = i % 2 ? '#f3ead8' : '#c0583a';
    g.fillRect(lx + (lw / franjas) * i, ly, lw / franjas + 0.5, lh * 0.34);
  }
  g.fillStyle = '#3a2a1e';
  g.fillRect(lx, ly + lh * 0.34, lw, 3);
  rectRedondeado(g, lx, ly + lh * 0.34 + 3, lw, lh * 0.66 - 3, 6);
  g.fillStyle = '#7a4a24';
  g.fill();
  g.fillStyle = '#fff4dc';
  g.textAlign = 'center';
  textoAjustado(g, juego, lx + lw / 2, ly + lh * 0.34 + 3 + (lh * 0.66 - 3) * 0.72, lw - 16, Math.round(lh * 0.42), '700');
  g.textAlign = 'left';
}

/**
 * Captura la vista actual de un renderer de three.js con marco. Opciones:
 *  - nombreLocal: lo que se escribe en el pie (si no hay, «La Calle»);
 *  - fecha: de la foto (por defecto, ahora);
 *  - renderizar(): vuelve a dibujar el fotograma completo (por defecto, renderer.render(escena, camara)); hace falta si la vista
 *    tiene pasadas extra (el efecto maqueta de la calle) para que la foto sea lo que se ve;
 *  - antes() / despues(): para ocultar y volver a mostrar cosas de interfaz dentro de la escena (marcas, etiquetas…);
 *  - marco: false para devolver solo la imagen;  maximo: lado máximo de la imagen en píxeles.
 * Devuelve una promesa con { blob (PNG), nombreFichero, nombreLocal, ancho, alto }.
 */
export async function capturarFoto(renderer, escena, camara, opciones = {}) {
  const { nombreLocal = '', fecha = new Date(), renderizar = null, antes = null, despues = null, marco = true, maximo = 2400 } = opciones;
  const origen = renderer.domElement;
  antes?.();
  let lienzo;
  let d;
  try {
    if (renderizar) renderizar();
    else renderer.render(escena, camara);
    // Se copia en la misma tarea que el dibujo: así el navegador no ha borrado todavía el búfer.
    d = marco ? disposicionMarco(origen.width, origen.height, maximo) : null;
    const ancho = d ? d.foto.w : Math.min(origen.width, maximo);
    const alto = d ? d.foto.h : Math.round((origen.height * ancho) / Math.max(1, origen.width));
    lienzo = document.createElement('canvas');
    lienzo.width = d ? d.lienzo.w : ancho;
    lienzo.height = d ? d.lienzo.h : alto;
    const g = lienzo.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(origen, d ? d.foto.x : 0, d ? d.foto.y : 0, ancho, alto);
  } finally {
    despues?.();
  }
  if (d) dibujarMarco(lienzo.getContext('2d'), d, { nombreLocal: String(nombreLocal ?? '').trim(), fecha, juego: NOMBRE_JUEGO });
  const blob = await new Promise((resolve, reject) => lienzo.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo crear la imagen.'))), 'image/png'));
  return { blob, nombreFichero: nombreFichero(nombreLocal, fecha), nombreLocal: String(nombreLocal ?? '').trim() || NOMBRE_JUEGO, ancho: lienzo.width, alto: lienzo.height };
}

/** Descarga el PNG con el nombre dado (enlace temporal que se revoca enseguida). */
export function descargarFoto(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Comparte el PNG con la Web Share API: 'compartido' | 'cancelado' | 'no-disponible' | 'error'. */
export async function compartirFoto(blob, nombre, { titulo = NOMBRE_JUEGO, texto = '' } = {}, nav = globalThis.navigator) {
  if (!puedeCompartir(nav)) return 'no-disponible';
  try {
    await nav.share({ files: [new File([blob], nombre, { type: 'image/png' })], title: titulo, text: texto });
    return 'compartido';
  } catch (e) {
    return e?.name === 'AbortError' ? 'cancelado' : 'error';
  }
}

let dialogoFoto = null;

/**
 * Enseña la foto en un diálogo con vista previa y botones. textos: { titulo, descargar, compartir, cerrar, compartida, descargada, texto }.
 * `alAvisar(texto)` (opcional) enseña un aviso corto (p. ej. «Foto guardada»).
 */
export function mostrarFoto(foto, { textos = {}, alAvisar = () => {} } = {}) {
  if (typeof document === 'undefined') return null;
  dialogoFoto?.cerrar();
  const url = URL.createObjectURL(foto.blob);
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dialogo-foto';
  dlg.setAttribute('aria-label', textos.titulo ?? 'Foto');
  const titulo = document.createElement('h2');
  titulo.textContent = textos.titulo ?? '📷 Foto';
  const img = document.createElement('img');
  img.src = url;
  img.alt = textos.alt ?? 'Vista previa de la foto';
  img.className = 'foto-previa';
  const botones = document.createElement('div');
  botones.className = 'botones-dialogo';
  const crear = (texto, clase, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `boton ${clase}`;
    b.textContent = texto;
    b.addEventListener('click', fn);
    return b;
  };
  const cerrar = () => { if (dlg.open) dlg.close(); };
  botones.append(crear(textos.descargar ?? '⬇️ Descargar', 'principal', () => { descargarFoto(foto.blob, foto.nombreFichero); alAvisar(textos.descargada ?? ''); }));
  if (puedeCompartir()) {
    botones.append(crear(textos.compartir ?? '📤 Compartir', 'secundario', async () => {
      const r = await compartirFoto(foto.blob, foto.nombreFichero, { titulo: foto.nombreLocal ?? NOMBRE_JUEGO, texto: textos.texto ?? '' });
      if (r === 'compartido') alAvisar(textos.compartida ?? '');
    }));
  }
  botones.append(crear(textos.cerrar ?? 'Cerrar', 'secundario', cerrar));
  dlg.append(titulo, img, botones);
  dlg.addEventListener('close', () => { URL.revokeObjectURL(url); dlg.remove(); if (dialogoFoto?.dlg === dlg) dialogoFoto = null; });
  document.body.append(dlg);
  dlg.showModal();
  dialogoFoto = { dlg, cerrar };
  return dlg;
}
