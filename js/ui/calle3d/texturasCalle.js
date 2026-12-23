// Texturas de la calle en 3D, todas hechas por código (canvas 2D → CanvasTexture): rótulos con el nombre de
// cada local, forja de los balcones, ventanas, persianas metálicas, pizarras y etiquetas flotantes.
import * as THREE from 'three';

const cache = new Map();

function lienzo(ancho, alto) {
  const c = document.createElement('canvas');
  c.width = ancho; c.height = alto;
  return c;
}

function aTextura(canvas, repetir = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function memo(clave, fabricar) {
  if (!cache.has(clave)) cache.set(clave, fabricar());
  return cache.get(clave);
}

/** Recorta el texto con «…» hasta que quepa en ancho píxeles. */
function ajustar(ctx, texto, ancho) {
  if (ctx.measureText(texto).width <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > ancho) t = t.slice(0, -1);
  return `${t}…`;
}

/**
 * Rótulo de la fachada con el nombre del local. nivel: nivel de la mejora «rótulo» (0 = tablón pintado;
 * más nivel, más marco dorado y letras más claras). Devuelve la textura (se ilumina de noche con emissiveMap).
 */
export function texturaRotuloLocal(nombre, fondo, nivel, tipo = null) {
  // tipo: opción de rótulo del aspecto del local (datos/apariencia.js: { id, fondo, texto, marco, vetas, neon }); null = el tablón del estilo.
  return memo(`rotulo|${nombre}|${fondo}|${nivel}|${tipo?.id ?? 'base'}`, () => {
    const c = lienzo(1024, 200); const ctx = c.getContext('2d');
    ctx.fillStyle = tipo?.fondo ?? fondo;
    ctx.fillRect(0, 0, c.width, c.height);
    if (!tipo || tipo.vetas) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 0; i < 7; i++) ctx.fillRect(0, i * 28 + 6, c.width, 2); // vetas del tablón
    }
    if (tipo || nivel > 0) {
      ctx.strokeStyle = tipo?.marco ?? '#d9b25a';
      ctx.lineWidth = 6 + nivel * 2;
      if (tipo?.neon) { ctx.shadowColor = tipo.marco; ctx.shadowBlur = 14; }
      ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
      ctx.shadowBlur = 0;
    }
    const brillo = Math.min(1, nivel / 8);
    ctx.fillStyle = tipo ? tipo.texto : nivel > 0 ? `rgb(255,${Math.round(232 + 23 * brillo)},${Math.round(185 + 60 * brillo)})` : '#eadfc8';
    ctx.font = `bold ${104 + Math.min(nivel, 4) * 4}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (tipo?.neon) { ctx.shadowColor = tipo.texto; ctx.shadowBlur = 22; }
    ctx.fillText(ajustar(ctx, nombre, c.width - 80), c.width / 2, c.height / 2 + 4);
    ctx.shadowBlur = 0;
    return aTextura(c);
  });
}

/**
 * Logo de la fachada: el emoji del icono elegido sobre un cuadrado redondeado del color elegido. A diferencia de las
 * demás, NO se guarda en la caché: la crea cada vez y quien la use debe liberarla (dispose) al reconstruir la calle.
 */
export function crearTexturaLogo(emoji, color) {
  const c = lienzo(128, 128); const ctx = c.getContext('2d');
  const r = 22;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(128 - r, 0); ctx.quadraticCurveTo(128, 0, 128, r);
  ctx.lineTo(128, 128 - r); ctx.quadraticCurveTo(128, 128, 128 - r, 128);
  ctx.lineTo(r, 128); ctx.quadraticCurveTo(0, 128, 0, 128 - r);
  ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#d9b25a';
  ctx.stroke();
  ctx.font = '72px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 70);
  return aTextura(c);
}

/** Barandilla de forja (fondo transparente; se usa con alphaTest). */
export function texturaForja() {
  return memo('forja', () => {
    const c = lienzo(256, 96); const ctx = c.getContext('2d');
    ctx.strokeStyle = '#222'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(256, 6); ctx.moveTo(0, 90); ctx.lineTo(256, 90); ctx.stroke();
    ctx.lineWidth = 4;
    for (let x = 8; x < 256; x += 21) { ctx.beginPath(); ctx.moveTo(x, 6); ctx.lineTo(x, 90); ctx.stroke(); }
    ctx.lineWidth = 3;
    for (let x = 18; x < 256; x += 42) { ctx.beginPath(); ctx.arc(x, 48, 9, 0, Math.PI * 2); ctx.stroke(); }
    const t = aTextura(c, true);
    return t;
  });
}

/** Ventana de un piso: cristal con marco y cruz. encendida: luz cálida de dentro. */
export function texturaVentana(encendida) {
  return memo(`ventana|${encendida}`, () => {
    const c = lienzo(128, 192); const ctx = c.getContext('2d');
    ctx.fillStyle = '#efe6d6'; ctx.fillRect(0, 0, 128, 192); // marco
    const g = ctx.createLinearGradient(0, 0, 0, 192);
    if (encendida) { g.addColorStop(0, '#ffe2a0'); g.addColorStop(1, '#f3b765'); } else { g.addColorStop(0, '#5d7286'); g.addColorStop(1, '#2d3a48'); }
    ctx.fillStyle = g; ctx.fillRect(12, 12, 104, 168);
    if (!encendida) { // reflejo
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.moveTo(20, 170); ctx.lineTo(60, 20); ctx.lineTo(80, 20); ctx.lineTo(40, 170); ctx.fill();
    } else { // cortinas
      ctx.fillStyle = 'rgba(200,120,70,0.45)';
      ctx.fillRect(12, 12, 26, 168); ctx.fillRect(90, 12, 26, 168);
    }
    ctx.fillStyle = '#efe6d6';
    ctx.fillRect(60, 12, 8, 168); ctx.fillRect(12, 70, 104, 8);
    return aTextura(c);
  });
}

/** Persiana metálica de un bajo cerrado. */
export function texturaPersianaMetalica() {
  return memo('persiana', () => {
    const c = lienzo(128, 128); const ctx = c.getContext('2d');
    for (let y = 0; y < 128; y += 8) {
      ctx.fillStyle = (y / 8) % 2 ? '#8d9196' : '#a3a7ab';
      ctx.fillRect(0, y, 128, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, y + 7, 128, 1);
    }
    return aTextura(c, true);
  });
}

/** Pizarra del menú del día (para la caballete de la acera). */
export function texturaPizarra() {
  return memo('pizarra', () => {
    const c = lienzo(128, 160); const ctx = c.getContext('2d');
    ctx.fillStyle = '#5a3a24'; ctx.fillRect(0, 0, 128, 160);
    ctx.fillStyle = '#26332b'; ctx.fillRect(10, 10, 108, 140);
    ctx.fillStyle = '#f2f2e8';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MENÚ', 64, 42);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('DEL DÍA', 64, 64);
    ctx.fillStyle = 'rgba(242,242,232,0.7)';
    for (let i = 0; i < 4; i++) ctx.fillRect(26, 86 + i * 14, 76 - (i % 2) * 16, 3);
    return aTextura(c);
  });
}

/** Cartel pequeño de texto (por ejemplo «SE ALQUILA»). */
export function texturaCartel(texto, fondo = '#f3ead8', tinta = '#b23a2a') {
  return memo(`cartel|${texto}|${fondo}|${tinta}`, () => {
    const c = lienzo(256, 96); const ctx = c.getContext('2d');
    ctx.fillStyle = fondo; ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = tinta; ctx.lineWidth = 6; ctx.strokeRect(5, 5, 246, 86);
    ctx.fillStyle = tinta;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(texto, 128, 50);
    return aTextura(c);
  });
}

/**
 * Etiqueta flotante (sprite) con texto sobre un fondo redondeado, por ejemplo «★ Tu local».
 * Devuelve { textura, aspecto } (aspecto = ancho / alto).
 */
export function texturaEtiqueta(texto, fondo = '#c0583a', tinta = '#ffffff') {
  return memo(`etiqueta|${texto}|${fondo}|${tinta}`, () => crearEtiqueta(texto, fondo, tinta));
}

/** Como texturaEtiqueta pero sin caché (para textos que cambian, como «+12,30»): hay que liberarla. */
export function crearEtiqueta(texto, fondo, tinta) {
  const medir = lienzo(8, 8).getContext('2d');
  const fuente = 'bold 44px system-ui, sans-serif';
  medir.font = fuente;
  const ancho = Math.ceil(medir.measureText(texto).width) + 56;
  const c = lienzo(ancho, 76); const ctx = c.getContext('2d');
  if (fondo) {
    ctx.fillStyle = fondo;
    ctx.beginPath(); ctx.roundRect(2, 2, ancho - 4, 72, 34); ctx.fill();
  }
  ctx.font = fuente;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (!fondo) { ctx.lineWidth = 8; ctx.strokeStyle = '#2f2620'; ctx.strokeText(texto, ancho / 2, 40); }
  ctx.fillStyle = tinta;
  ctx.fillText(texto, ancho / 2, 40);
  return { textura: aTextura(c), aspecto: ancho / 76 };
}

/** Línea discontinua del centro de la calzada y paso de cebra. */
export function texturaCebra() {
  return memo('cebra', () => {
    const c = lienzo(128, 128); const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(245,245,240,0.9)';
    for (let y = 0; y < 128; y += 32) ctx.fillRect(0, y + 4, 128, 16); // franjas a lo largo de la calle
    return aTextura(c, true);
  });
}

// Colores de la placa de cada categoría: del latón sencillo del bar al negro y oro del restaurante de lujo.
const PLACAS = [
  { fondo: '#7a5a3a', borde: '#c9a35a', estrella: '#f3dca0' },
  { fondo: '#3f6e4e', borde: '#d9c9a0', estrella: '#f6efd8' },
  { fondo: '#2f5d8a', borde: '#d9d9d9', estrella: '#ffffff' },
  { fondo: '#5a1f2e', borde: '#e0b84a', estrella: '#ffd86b' },
  { fondo: '#16161a', borde: '#f2c14a', estrella: '#ffd23f' },
];

function estrella(ctx, cx, cy, radio) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? radio * 0.45 : radio;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

// Placas del comercio (tienda, mercadillo, tienda grande, supermercado): verdes y azules, con una bolsa de la compra encima.
const PLACAS_COMERCIO = [
  { fondo: '#4a6a3a', borde: '#c9b87a', estrella: '#f3ecc8' },
  { fondo: '#a8552a', borde: '#e6c88a', estrella: '#fff1d0' },
  { fondo: '#2f6a8a', borde: '#d9d9d9', estrella: '#ffffff' },
  { fondo: '#a8281e', borde: '#f2d36a', estrella: '#ffe9a0' },
];

/** Bolsa de la compra (cuerpo, asas y un lazo) para la placa de un comercio. */
function bolsaPlaca(ctx, cx, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(cx - 22, y + 14, 44, 38);
  ctx.strokeStyle = color; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, y + 14, 12, Math.PI, 0); ctx.stroke();
}

/**
 * Placa de oro del árbol de prestigio (nodo `placa_oro`): dorada y con el número de negocios nuevos que ha abierto quien la luce.
 * vueltas: prestigio.vueltas (a partir de 99 pone 99).
 */
export function texturaPlacaOro(vueltas) {
  const n = Math.max(1, Math.min(99, Math.floor(vueltas) || 1));
  return memo(`placa-oro|${n}`, () => {
    const c = lienzo(192, 128); const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 192, 128);
    g.addColorStop(0, '#fff0b0'); g.addColorStop(0.45, '#e2b23c'); g.addColorStop(0.55, '#f7dc83'); g.addColorStop(1, '#b8861e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 192, 128);
    ctx.strokeStyle = '#7a5410'; ctx.lineWidth = 4; ctx.strokeRect(9, 9, 174, 110);
    ctx.fillStyle = '#5a3a08';
    estrella(ctx, 40, 52, 19);
    estrella(ctx, 152, 52, 19);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 66px Georgia, "Times New Roman", serif';
    ctx.fillText(String(n), 96, 54);
    ctx.font = 'bold 17px Georgia, "Times New Roman", serif';
    ctx.fillText(n === 1 ? 'NEGOCIO NUEVO' : 'NEGOCIOS NUEVOS', 96, 102);
    return aTextura(c);
  });
}

/**
 * Placa de la categoría del local junto a la puerta: tantas estrellas como categoría (1 a 5; 1 a 4 en un comercio, que además
 * lleva una bolsa de la compra), con marco metálico. linea: 'restaurante' (por defecto) o 'comercio'.
 */
export function texturaPlacaCategoria(categoria, linea = 'restaurante') {
  const comercio = linea === 'comercio';
  const paleta = comercio ? PLACAS_COMERCIO : PLACAS;
  const k = Math.max(0, Math.min(paleta.length - 1, categoria));
  return memo(comercio ? `placa-comercio|${k}` : `placa|${k}`, () => {
    const c = lienzo(128, 176); const ctx = c.getContext('2d');
    const p = paleta[k];
    ctx.fillStyle = p.borde; ctx.fillRect(0, 0, 128, 176);
    ctx.fillStyle = p.fondo; ctx.fillRect(8, 8, 112, 160);
    ctx.strokeStyle = p.borde; ctx.lineWidth = 3; ctx.strokeRect(16, 16, 96, 144);
    ctx.fillStyle = p.estrella;
    const n = k + 1;
    if (comercio) {
      bolsaPlaca(ctx, 64, 22, p.estrella);
      const filas = n <= 2 ? [n] : [2, n - 2]; // las estrellas, en filas de 2 bajo la bolsa
      filas.forEach((m, f) => {
        for (let i = 0; i < m; i++) estrella(ctx, 64 + (i - (m - 1) / 2) * 34, 108 + f * 34, 15);
      });
      return aTextura(c);
    }
    // Estrellas en filas de 3 como mucho, centradas.
    const filas = n <= 3 ? [n] : [3, n - 3];
    const alto = 160 / (filas.length + 1);
    filas.forEach((m, f) => {
      for (let i = 0; i < m; i++) estrella(ctx, 64 + (i - (m - 1) / 2) * 30, 8 + alto * (f + 1) + (f ? 4 : 0), 16);
    });
    return aTextura(c);
  });
}
