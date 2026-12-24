// Foto del local (0.40.5): captura el lienzo 3D con un marco de postal (nombre del local, fecha y «La Calle») y la entrega como PNG
// para descargar o compartir con la Web Share API.
//
// API (la misma en la foto de la calle, para que las dos vistas la compartan):
//   capturarFoto(renderer, escena, camara, opciones) → Promise<Blob>
//     renderer, escena, camara: los de three de la vista que se fotografía. Se dibuja un fotograma justo antes de copiar el
//     lienzo (el buffer de WebGL no se conserva entre fotogramas), así que la foto sale con lo que se ve ahora.
//     opciones: {
//       nombre = 'Mi local'        texto grande del pie (el nombre del local)
//       fecha = new Date()         fecha del pie
//       lema = 'La Calle'          marca pequeña del pie
//       marco = true               false: solo la imagen del lienzo, sin postal
//       formato = 'image/png'      tipo del archivo
//       antes() / despues()        para esconder lo que no debe salir (fantasmas del editor…) y volver a ponerlo
//       renderizar()               dibuja el fotograma completo si la vista tiene pasadas extra (el efecto maqueta de la calle);
//                                  por defecto, renderer.render(escena, camara)
//     }
//   nombreArchivoFoto(nombre, fecha) → 'la-calle-el-rincon-2026-12-23.png'
//   descargarFoto(blob, nombreArchivo) → baja el archivo
//   compartirFoto(blob, { nombreArchivo, titulo, texto }) → Promise<'compartida' | 'cancelada' | 'no-disponible'>
//   puedeCompartirArchivos() → ¿el navegador deja compartir un PNG?
//   disenoMarco(ancho, alto) → medidas de la postal (puro; lo que prueban los tests)
// Es solo visual: no toca la simulación.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «23 de diciembre de 2026» (sin depender del idioma del navegador). */
export function fechaLarga(fecha = new Date()) {
  return `${fecha.getDate()} de ${MESES[fecha.getMonth()]} de ${fecha.getFullYear()}`;
}

const dosCifras = (n) => String(n).padStart(2, '0');

/** Nombre del archivo: «la-calle-<nombre del local sin acentos ni signos>-AAAA-MM-DD.png». */
export function nombreArchivoFoto(nombre, fecha = new Date()) {
  const limpio = String(nombre ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  return `la-calle-${limpio || 'local'}-${fecha.getFullYear()}-${dosCifras(fecha.getMonth() + 1)}-${dosCifras(fecha.getDate())}.png`;
}

/**
 * Medidas de la postal para una imagen de ancho × alto píxeles: margen a los lados y arriba, pie más alto para el texto.
 * Devuelve { ancho, alto, margen, foto: { x, y, ancho, alto }, pie: { y, alto }, fuenteNombre, fuenteFecha, fuenteLema }.
 */
export function disenoMarco(ancho, alto) {
  const a = Math.max(1, Math.round(ancho)), h = Math.max(1, Math.round(alto));
  const margen = Math.max(8, Math.round(a * 0.035));
  const pie = Math.max(40, Math.round(a * 0.1));
  return {
    ancho: a + margen * 2,
    alto: h + margen + pie,
    margen,
    foto: { x: margen, y: margen, ancho: a, alto: h },
    pie: { y: margen + h, alto: pie },
    fuenteNombre: Math.round(pie * 0.42),
    fuenteFecha: Math.round(pie * 0.24),
    fuenteLema: Math.round(pie * 0.22),
  };
}

const FUENTE = '"Fredoka Variable", system-ui, sans-serif';

/** Pinta el marco de postal alrededor de `origen` (un lienzo o imagen) en un lienzo nuevo. */
function componer(origen, { nombre, fecha, lema }) {
  const d = disenoMarco(origen.width, origen.height);
  const c = document.createElement('canvas');
  c.width = d.ancho; c.height = d.alto;
  const g = c.getContext('2d');
  const papel = g.createLinearGradient(0, 0, 0, d.alto);
  papel.addColorStop(0, '#fbf1da');
  papel.addColorStop(1, '#f1e0bd');
  g.fillStyle = papel;
  g.fillRect(0, 0, d.ancho, d.alto);
  g.drawImage(origen, d.foto.x, d.foto.y, d.foto.ancho, d.foto.alto);
  g.strokeStyle = '#3a2a1e';
  g.lineWidth = Math.max(2, Math.round(d.margen * 0.18));
  g.strokeRect(d.foto.x, d.foto.y, d.foto.ancho, d.foto.alto);
  // Pie: nombre del local a la izquierda, fecha debajo y la marca a la derecha.
  const yPie = d.pie.y + d.pie.alto / 2;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillStyle = '#3a2a1e';
  g.font = `700 ${d.fuenteNombre}px ${FUENTE}`;
  g.fillText(nombre, d.margen, yPie - d.fuenteFecha * 0.55, d.ancho * 0.62);
  g.fillStyle = '#7a5a3e';
  g.font = `500 ${d.fuenteFecha}px ${FUENTE}`;
  g.fillText(fechaLarga(fecha), d.margen, yPie + d.fuenteNombre * 0.55, d.ancho * 0.62);
  g.textAlign = 'right';
  g.fillStyle = '#b8472a';
  g.font = `700 ${Math.round(d.fuenteLema * 1.5)}px ${FUENTE}`;
  g.fillText(lema, d.ancho - d.margen, yPie, d.ancho * 0.3);
  return c;
}

function aBlob(lienzo, formato) {
  return new Promise((resolver, rechazar) => {
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo crear la imagen.'))), formato);
  });
}

/** Fotografía lo que ve la cámara ahora: devuelve el PNG (con marco de postal salvo `marco: false`). Ver opciones arriba. */
export async function capturarFoto(renderer, escena, camara, opciones = {}) {
  const { nombre = 'Mi local', fecha = new Date(), lema = 'La Calle', marco = true, formato = 'image/png', antes, despues, renderizar } = opciones;
  antes?.();
  let copia;
  try {
    if (renderizar) renderizar(); else renderer.render(escena, camara); // el buffer de WebGL se borra tras presentarse: se dibuja y se copia en el mismo turno
    const lienzo = renderer.domElement;
    copia = document.createElement('canvas');
    copia.width = lienzo.width; copia.height = lienzo.height;
    copia.getContext('2d').drawImage(lienzo, 0, 0);
  } finally {
    despues?.();
  }
  const final = marco ? componer(copia, { nombre, fecha, lema }) : copia;
  return aBlob(final, formato);
}

/** Baja el archivo con un enlace temporal. */
export function descargarFoto(blob, nombreArchivo = 'la-calle.png') {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** ¿Deja este navegador compartir un archivo de imagen? */
export function puedeCompartirArchivos() {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    return navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'a.png', { type: 'image/png' })] });
  } catch { return false; }
}

/** Comparte la foto con la Web Share API: 'compartida', 'cancelada' (cerró el menú) o 'no-disponible'. */
export async function compartirFoto(blob, { nombreArchivo = 'la-calle.png', titulo = 'La Calle', texto = '' } = {}) {
  if (!puedeCompartirArchivos()) return 'no-disponible';
  try {
    await navigator.share({ files: [new File([blob], nombreArchivo, { type: blob.type || 'image/png' })], title: titulo, text: texto });
    return 'compartida';
  } catch (e) {
    return e?.name === 'AbortError' ? 'cancelada' : 'no-disponible';
  }
}
