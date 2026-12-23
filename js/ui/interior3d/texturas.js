// Texturas de suelos, paredes, azulejos y toldos.
// - Hechas por código (canvas 2D → CanvasTexture): no dependen de ningún archivo, así que siempre están
//   disponibles. Se usan con calidad baja, mientras cargan las fotos o si alguna falla.
// - Fotos PBR de ambientCG (CC0) en public/texturas/ambientcg/: color + rugosidad (+ relieve en calidad alta).
import * as THREE from 'three';

const cache = new Map();
const TAM = 256;

function lienzo(tam = TAM) {
  const c = document.createElement('canvas');
  c.width = tam; c.height = tam;
  return c;
}

/** Ruido suave (manchas) para que nada parezca plano. */
function grano(ctx, tam, alfa, n = 900) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${alfa * Math.random()})`;
    const s = 1 + Math.random() * 3;
    ctx.fillRect(Math.random() * tam, Math.random() * tam, s, s);
  }
}

function aTextura(canvas, repetir = true) {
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

// ---------- Suelos (una baldosa de textura = 1 casilla) ----------
function tablas(ctx, colores) {
  const filas = 4;
  const h = TAM / filas;
  for (let f = 0; f < filas; f++) {
    const desfase = (f % 2) * TAM * 0.5;
    for (let k = -1; k < 2; k++) {
      const x = desfase + k * TAM;
      ctx.fillStyle = colores[(f + k + 3) % colores.length];
      ctx.fillRect(x, f * h, TAM, h);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x, f * h, 2, h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, f * h, TAM, 2);
    // vetas
    ctx.strokeStyle = 'rgba(60,30,10,0.18)';
    ctx.lineWidth = 1;
    for (let v = 0; v < 4; v++) {
      ctx.beginPath();
      const y = f * h + 6 + Math.random() * (h - 12);
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(TAM * 0.3, y + 3, TAM * 0.6, y - 3, TAM, y + 1);
      ctx.stroke();
    }
  }
}

function baldosas(ctx, n, colorA, colorB, junta) {
  const s = TAM / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      ctx.fillStyle = (x + y) % 2 ? colorA : colorB;
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  ctx.strokeStyle = junta;
  ctx.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, TAM); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(TAM, i * s); ctx.stroke();
  }
}

function tatami(ctx) {
  ctx.fillStyle = '#cdbf86';
  ctx.fillRect(0, 0, TAM, TAM);
  ctx.strokeStyle = 'rgba(120,100,40,0.25)';
  for (let y = 0; y < TAM; y += 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(TAM, y); ctx.stroke(); }
  ctx.fillStyle = '#3d4a3a';
  ctx.fillRect(0, 0, TAM, 10);
  ctx.fillRect(0, TAM - 10, TAM, 10);
}

/** Suelo de la sala según el estilo de decoración. */
export function texturaSuelo(estilo) {
  return memo(`suelo-${estilo}`, () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    if (estilo === 'moderno') baldosas(ctx, 2, '#dcd9d2', '#d2cfc7', '#bdb8ad');
    else if (estilo === 'rustico') baldosas(ctx, 2, '#c27650', '#b86c47', '#8f4f33');
    else if (estilo === 'japones') tatami(ctx);
    else tablas(ctx, ['#9b6638', '#8e5c32', '#a56e3f', '#93603a']);
    grano(ctx, TAM, 0.08);
    return aTextura(c);
  });
}

export function texturaCocina() {
  return memo('cocina', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    baldosas(ctx, 4, '#f1eee8', '#d9d5cc', '#b9b4aa');
    grano(ctx, TAM, 0.05);
    return aTextura(c);
  });
}

export function texturaTerraza() {
  return memo('terraza', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    // losas de piedra irregulares
    ctx.fillStyle = '#bdae94'; ctx.fillRect(0, 0, TAM, TAM);
    const tonos = ['#cbbda3', '#c2b398', '#d1c4ab', '#b8a98e'];
    const filas = [0, 90, 170, TAM];
    for (let f = 0; f < 3; f++) {
      let x = (f % 2) * -40;
      while (x < TAM) {
        const w = 70 + Math.random() * 60;
        ctx.fillStyle = tonos[Math.floor(Math.random() * tonos.length)];
        ctx.fillRect(x + 3, filas[f] + 3, w - 6, filas[f + 1] - filas[f] - 6);
        x += w;
      }
    }
    grano(ctx, TAM, 0.1);
    return aTextura(c);
  });
}

export function texturaAcera() {
  return memo('acera', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    baldosas(ctx, 4, '#a9a7a2', '#a3a19b', '#8d8b85');
    grano(ctx, TAM, 0.08);
    return aTextura(c);
  });
}

export function texturaAsfalto() {
  return memo('asfalto', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#4a4a4e'; ctx.fillRect(0, 0, TAM, TAM);
    grano(ctx, TAM, 0.18, 2500);
    return aTextura(c);
  });
}

// ---------- Paredes ----------
const PAREDES = {
  // [enlucido, zócalo, tipo de zócalo]
  taberna: ['#efe2c8', '#2f6f8f', 'azulejo'],
  moderno: ['#f2f0ec', '#5a5f66', 'liso'],
  rustico: ['#e8d6b8', '#9a5a3a', 'ladrillo'],
  japones: ['#efe8d8', '#6b4a2e', 'madera'],
};

/**
 * Pared interior: enlucido arriba y zócalo abajo. La textura cubre la altura completa del muro
 * (v de 0 a 1) y se repite en horizontal una vez por casilla.
 */
export function texturaPared(estilo, conFoto = false, aspecto = null) {
  const yeso = conFoto ? fotos.get('yeso')?.map.image : null;
  // aspecto: opción de paredes de datos/apariencia.js ({ id, enlucido, zocalo }); null = las del estilo del local.
  return memo(`pared-${estilo}-${yeso ? 'foto' : 'codigo'}-${aspecto?.id ?? 'base'}`, () => {
    const [enlucidoBase, zocaloBase, tipo] = PAREDES[estilo] ?? PAREDES.taberna;
    const enlucido = aspecto?.enlucido ?? enlucidoBase;
    const zocalo = aspecto?.zocalo ?? zocaloBase;
    const c = lienzo(); const ctx = c.getContext('2d');
    ctx.fillStyle = enlucido; ctx.fillRect(0, 0, TAM, TAM);
    if (yeso) {
      // Yeso de ambientCG teñido con el color del enlucido (multiplicar conserva la textura de la foto).
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(yeso, 0, 0, TAM, TAM);
      ctx.globalCompositeOperation = 'source-over';
    } else grano(ctx, TAM, 0.06);
    const alto = TAM * 0.38; // zócalo
    const y0 = TAM - alto;
    if (tipo === 'azulejo') {
      const s = alto / 3;
      for (let y = 0; y < 3; y++) {
        for (let x = 0; x < TAM / s; x++) {
          ctx.fillStyle = '#f4efe2';
          ctx.fillRect(x * s, y0 + y * s, s, s);
          ctx.fillStyle = zocalo;
          ctx.beginPath();
          const cx = x * s + s / 2, cy = y0 + y * s + s / 2;
          ctx.moveTo(cx, cy - s * 0.38); ctx.lineTo(cx + s * 0.38, cy); ctx.lineTo(cx, cy + s * 0.38); ctx.lineTo(cx - s * 0.38, cy);
          ctx.fill();
          ctx.fillStyle = '#d9a23a';
          ctx.beginPath(); ctx.arc(cx, cy, s * 0.1, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1;
          ctx.strokeRect(x * s, y0 + y * s, s, s);
        }
      }
    } else if (tipo === 'ladrillo') {
      const h = alto / 4;
      for (let f = 0; f < 4; f++) {
        for (let x = -(f % 2) * 32; x < TAM; x += 64) {
          ctx.fillStyle = ['#a35f3d', '#95533a', '#ad6a46'][Math.floor(Math.random() * 3)];
          ctx.fillRect(x + 2, y0 + f * h + 2, 60, h - 4);
        }
      }
    } else if (tipo === 'madera') {
      ctx.fillStyle = zocalo; ctx.fillRect(0, y0, TAM, alto);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let x = 0; x < TAM; x += 32) ctx.fillRect(x, y0, 2, alto);
    } else {
      ctx.fillStyle = zocalo; ctx.fillRect(0, y0, TAM, alto);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, y0 - 4, TAM, 4); // moldura
    return aTextura(c);
  });
}

/** Ladrillo visto para la cara exterior de la fachada. */
export function texturaLadrillo() {
  return memo('ladrillo', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#c9b8a0'; ctx.fillRect(0, 0, TAM, TAM);
    const h = TAM / 8;
    for (let f = 0; f < 8; f++) {
      for (let x = -(f % 2) * 32; x < TAM; x += 64) {
        ctx.fillStyle = ['#b5603e', '#a8573a', '#bf6c48', '#9e5236'][Math.floor(Math.random() * 4)];
        ctx.fillRect(x + 2, f * h + 2, 60, h - 4);
      }
    }
    grano(ctx, TAM, 0.08);
    return aTextura(c);
  });
}

/** Rayas para el toldo y las sombrillas. */
export function texturaRayas(colorA = '#c0583a', colorB = '#f4ead6') {
  return memo(`rayas-${colorA}-${colorB}`, () => {
    const c = lienzo(128); const ctx = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? colorB : colorA;
      ctx.fillRect(i * 16, 0, 16, 128);
    }
    return aTextura(c);
  });
}

/** Rótulo plano (texto en el suelo para «PASE» y «ENTRADA»). */
export function texturaRotulo(texto) {
  return memo(`rotulo-${texto}`, () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, TAM, TAM);
    ctx.setLineDash([18, 14]);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, TAM - 32, TAM - 32);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `bold ${texto.length > 5 ? 40 : 52}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(texto, TAM / 2, TAM / 2);
    return aTextura(c, false);
  });
}

/** Signo de aviso «!» para las mesas sin paso. */
export function texturaAviso() {
  return memo('aviso', () => {
    const c = lienzo(128); const ctx = c.getContext('2d');
    ctx.fillStyle = '#c62828';
    ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 64, 70);
    return aTextura(c, false);
  });
}

/** Azulejo blanco tipo «metro» para las paredes de la cocina (altura completa del muro). */
export function texturaAzulejoCocina() {
  return memo('azulejo-cocina', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#c9c5bc'; ctx.fillRect(0, 0, TAM, TAM);
    const h = TAM / 12;
    for (let f = 0; f < 12; f++) {
      for (let x = -(f % 2) * 32; x < TAM; x += 64) {
        ctx.fillStyle = f < 3 ? '#3f6f7f' : '#f3f1ec';
        ctx.fillRect(x + 1.5, f * h + 1.5, 61, h - 3);
      }
    }
    grano(ctx, TAM, 0.04);
    return aTextura(c);
  });
}


// ---------- Texturas PBR de ambientCG (CC0) ----------
/**
 * Materiales de ambientCG. escala: unidades del mundo (casillas) que cubre una repetición de la foto;
 * relieve: intensidad del mapa de normales; rugosidad: multiplica el mapa de rugosidad.
 */
export const MATERIALES_PBR = {
  taberna: { id: 'WoodFloor051', escala: 2, relieve: 0.6, rugosidad: 1 },
  moderno: { id: 'Tiles107', escala: 2.5, relieve: 0.5, rugosidad: 1 },
  rustico: { id: 'Tiles027', escala: 2.5, relieve: 0.6, rugosidad: 1 },
  japones: { id: 'Tatami004', escala: 2, relieve: 0.5, rugosidad: 1 },
  cocina: { id: 'Tiles139', escala: 1.5, relieve: 0.5, rugosidad: 1 },
  terraza: { id: 'PavingStones146', escala: 1.5, relieve: 0.7, rugosidad: 1 },
  acera: { id: 'PavingStones136', escala: 1.5, relieve: 0.6, rugosidad: 1 },
  asfalto: { id: 'Asphalt031', escala: 2, relieve: 0.5, rugosidad: 1 },
  ladrillo: { id: 'Bricks051', escala: 1.25, relieve: 0.8, rugosidad: 1 },
  yeso: { id: 'Plaster001', escala: 1, sinMapas: true },
};

const fotos = new Map(); // nombre → { map, normalMap, roughnessMap, ... } ya cargados
let carga = null;

/**
 * Carga (una sola vez) las fotos de ambientCG. Devuelve una promesa con cuántos materiales han cargado;
 * los que fallan se quedan con la textura hecha por código.
 */
export function cargarTexturasPBR(base = './') {
  if (carga) return carga;
  const cargador = new THREE.TextureLoader();
  const leer = (ruta, color) => cargador.loadAsync(ruta).then((t) => {
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  });
  carga = Promise.allSettled(Object.entries(MATERIALES_PBR).map(async ([nombre, def]) => {
    const raiz = `${base}texturas/ambientcg/${def.id}/${def.id}_`;
    const [map, normalMap, roughnessMap] = await Promise.all([
      leer(`${raiz}Color.jpg`, true),
      def.sinMapas ? null : leer(`${raiz}NormalGL.jpg`, false),
      def.sinMapas ? null : leer(`${raiz}Roughness.jpg`, false),
    ]);
    fotos.set(nombre, { ...def, map, normalMap, roughnessMap });
  })).then(() => fotos.size);
  return carga;
}

/** Cuántos materiales de ambientCG están listos (sirve para la firma de la escena). */
export const texturasPBRListas = () => fotos.size;

/**
 * Opciones de MeshStandardMaterial con la foto de ambientCG para una superficie de ancho × alto unidades,
 * o null si no está cargada. nivel: 1 = color + rugosidad, 2 = además relieve (mapa de normales).
 * Las texturas devueltas son copias con su propio repeat: quien las usa debe liberarlas.
 */
export function superficiePBR(nombre, ancho, alto, nivel) {
  const f = fotos.get(nombre);
  if (!f || nivel < 1) return null;
  const copia = (t) => {
    const c = t.clone();
    c.repeat.set(ancho / f.escala, alto / f.escala);
    c.needsUpdate = true;
    return c;
  };
  const opciones = { map: copia(f.map), roughness: 1 };
  if (f.roughnessMap) { opciones.roughnessMap = copia(f.roughnessMap); opciones.roughness = f.rugosidad; }
  if (f.normalMap && nivel >= 2) {
    opciones.normalMap = copia(f.normalMap);
    opciones.normalScale = new THREE.Vector2(f.relieve, f.relieve);
  }
  return opciones;
}

// ---------- Comercio (C4): suelos de tienda, mercadillo y súper, y carteles ----------

/** Baldosa de la tienda de barrio: cuadros crema y beis, con junta. Una repetición = 2 × 2 casillas. */
export function texturaBaldosaTienda() {
  return memo('baldosa-tienda', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    baldosas(ctx, 4, '#e6dcc6', '#d8cbae', '#b8aa8a');
    grano(ctx, TAM, 0.06);
    return aTextura(c);
  });
}

/** Adoquín del mercadillo: piedras irregulares en hileras desfasadas, grises y tostadas. */
export function texturaAdoquin() {
  return memo('adoquin', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    ctx.fillStyle = '#7d7468'; ctx.fillRect(0, 0, TAM, TAM);
    const tonos = ['#a39a8c', '#968d80', '#b0a696', '#8f8579', '#9d9183'];
    const h = TAM / 8;
    for (let f = 0; f < 8; f++) {
      let x = -(f % 2) * 16;
      while (x < TAM) {
        const w = 28 + ((f * 7 + x) % 3) * 6;
        ctx.fillStyle = tonos[Math.floor(Math.random() * tonos.length)];
        ctx.fillRect(x + 2, f * h + 2, w - 4, h - 4);
        x += w;
      }
    }
    grano(ctx, TAM, 0.1);
    return aTextura(c);
  });
}

/** Suelo pulido del supermercado: grandes losas claras casi sin junta, con un brillo suave. */
export function texturaPulido() {
  return memo('pulido', () => {
    const c = lienzo(); const ctx = c.getContext('2d');
    baldosas(ctx, 2, '#e9e8e4', '#e0dfdb', '#c8c6c0');
    const g = ctx.createLinearGradient(0, 0, TAM, TAM);
    g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.2)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, TAM, TAM);
    return aTextura(c);
  });
}

/** Cartel de ofertas del mueble `cartel_ofertas`: fondo rojo, «OFERTAS» y un porcentaje. */
export function texturaCartelOfertas() {
  return memo('cartel-ofertas', () => {
    const c = lienzo(128); const ctx = c.getContext('2d');
    ctx.fillStyle = '#c8402e'; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#f6e27a'; ctx.fillRect(6, 6, 116, 116);
    ctx.fillStyle = '#c8402e'; ctx.fillRect(10, 10, 108, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('OFERTAS', 64, 34);
    ctx.fillStyle = '#f6e27a';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText('-30%', 64, 82);
    return aTextura(c, false);
  });
}

/** Cartel colgante de una sección del súper (icono y nombre sobre el color de la sección). */
export function texturaCartelSeccion(nombre, icono, color) {
  return memo(`cartel-seccion|${nombre}|${color}`, () => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2a2a2e'; ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = color; ctx.fillRect(6, 6, 244, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = '48px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(icono, 20, 52);
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(nombre, 84, 50, 160);
    return aTextura(c, false);
  });
}

/** Burbuja con un emoji (❓ si no hay género, 📦 si queda poco…): redonda, con borde y piquito. */
export function texturaBurbujaIcono(icono) {
  return memo(`burbuja-icono|${icono}`, () => {
    const c = lienzo(128); const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(64, 58, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(50, 100); ctx.lineTo(64, 124); ctx.lineTo(78, 100); ctx.closePath(); ctx.fill();
    ctx.font = '60px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(icono, 64, 62);
    return aTextura(c, false);
  });
}
