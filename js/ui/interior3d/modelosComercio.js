// Modelos 3D de los muebles de la línea de comercio, todos por código (sin ficheros externos). Los usa
// construirObjeto de modelos.js cuando el tipo es de comercio (docs/comercio.md, 8.3).
//
// Cómo se hacen (pensando en el móvil):
//  - Cada mueble se ensambla UNA vez por tipo y calidad: las piezas que comparten material se funden en una sola
//    geometría (una llamada de dibujo por material, no por pieza) y se guarda como plantilla. Construir un mueble es
//    clonar esa plantilla, que comparte geometrías y materiales: reconstruir el plano no crea geometría nueva.
//  - El género (latas, botellas, fruta, cajas…) es un InstancedMesh por mueble (una sola llamada de dibujo). Su
//    `count` sigue al llenado (0..1): se vacía y se llena sin reconstruir el mueble. Las unidades que desaparecen
//    son siempre las mismas y están repartidas al azar, así que la balda se ve «picada» y no cortada a regla.
//  - En calidad `baja` hay un tercio de los artículos.
//  - Presupuesto: ≤ PRESUPUESTO_TRIANGULOS triángulos por mueble sin contar el género.
//
// Cada mueble se construye centrado en el origen con su huella sin girar (una casilla = 1 unidad), con el frente
// hacia +z. Las proporciones son las de los personajes (0,66 de alto): una estantería llega algo por encima de ellos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OBJETOS_COMERCIO } from '../../sim/datos/comercio/objetos.js';
import { crearPrng } from '../../sim/prng.js';
import { material } from './personajes.js';
import { texturaRayas, texturaCartelOfertas } from './texturas.js';

export const PRESUPUESTO_TRIANGULOS = 600;
/** Cuántos artículos se dibujan, según la calidad (parte de las ranuras de cada mueble). */
export const FRACCION_GENERO = { baja: 1 / 3, media: 1, alta: 1 };

/** Ids de los muebles propios del comercio (los que construye este módulo). */
export const IDS_MUEBLES_COMERCIO = Object.keys(OBJETOS_COMERCIO);
const SET_MUEBLES = new Set(IDS_MUEBLES_COMERCIO);
export const esMuebleComercio = (tipo) => SET_MUEBLES.has(tipo);

// ---------- Colores y materiales ----------
const METAL = '#8a96a0';
const MADERA = '#b88a52';
const MADERA_OSC = '#8a5a34';
const BLANCO = '#eeeeea';
const ROJO = '#c8402e';
const VERDE = '#3f8a52';
const AZUL = '#2f5d8a';
const NARANJA = '#f08a2a';
const VIDRIO = { transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.1, depthWrite: false };
const brillo = (color, intensidad = 1.4) => ({ emissive: color, emissiveIntensity: intensidad });
const FRIO = brillo('#bfe8ff', 1.2);
const LUZ_VERDE = brillo('#46d07a', 1.6);
const LUZ_ROJA = brillo('#ff4a3a', 1.6);

const COLOR_SECCION = {
  basicos: '#d9a441', bebidas: '#3f7fbf', frescos: '#4f9a42', congelados: '#6ab0d8', hogar: '#6ab0c8', bazar: '#d8602a',
};
const PALETAS = {
  basicos: ['#d9a441', '#c0583a', '#e8d9a8', '#7a9a52', '#a8512f', '#f2c14a'],
  bebidas: ['#3f7fbf', '#2f9a5a', '#d8402a', '#f2c14a', '#7a4a8a', '#e9e4da'],
  frescos: ['#d8402a', '#7ab648', '#f08a2a', '#e8c84a', '#8a3a6a', '#4a9a3a'],
  congelados: ['#e9f3fa', '#8ec4e8', '#f2a8b8', '#f6e6a0', '#b8d8f0'],
  hogar: ['#8ac6d8', '#f0a8c0', '#c8e0a0', '#f6e6a0', '#b8a8e0'],
  bazar: ['#d8402a', '#3f7fbf', '#f2c14a', '#2f9a5a', '#e87aa8', '#7a4a8a'],
  reservas: ['#b98a54', '#cfa468', '#a67c48'],
  ropa: ['#d8402a', '#3f7fbf', '#f2c14a', '#2f9a5a', '#e87aa8', '#e9e4da', '#7a4a8a'],
};

// ---------- Ensamblador: piezas sueltas → una malla por material ----------
const GEO = {
  caja: new THREE.BoxGeometry(1, 1, 1),
  esfera: new THREE.SphereGeometry(1, 8, 6),
  ico: new THREE.IcosahedronGeometry(1, 0),
  cono: new THREE.ConeGeometry(1, 1, 8),
};
const cilindros = new Map();
function geoCilindro(segmentos) {
  if (!cilindros.has(segmentos)) cilindros.set(segmentos, new THREE.CylinderGeometry(1, 1, 1, segmentos));
  return cilindros.get(segmentos);
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

class Ensamblador {
  constructor() { this.porMaterial = new Map(); }

  _poner(mat, geo, x, y, z, sx, sy, sz, rot) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    _q.setFromEuler(_e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0));
    g.applyMatrix4(_m4.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)));
    if (!this.porMaterial.has(mat)) this.porMaterial.set(mat, []);
    this.porMaterial.get(mat).push(g);
  }

  /** Caja de w × h × d con la base a la altura y. */
  caja(w, h, d, color, x = 0, y = 0, z = 0, extra, rot) {
    this._poner(material(color, extra), GEO.caja, x, y + h / 2, z, w, h, d, rot);
    return this;
  }

  cil(r, h, color, x = 0, y = 0, z = 0, extra, segmentos = 8, rot) {
    this._poner(material(color, extra), geoCilindro(segmentos), x, y + h / 2, z, r, h, r, rot);
    return this;
  }

  esfera(r, color, x = 0, y = 0, z = 0, extra, escala = [1, 1, 1]) {
    this._poner(material(color, extra), GEO.esfera, x, y, z, r * escala[0], r * escala[1], r * escala[2]);
    return this;
  }

  /** Una malla por material (las piezas fundidas). */
  malla() {
    const g = new THREE.Group();
    for (const [mat, geos] of this.porMaterial) {
      const fundida = mergeGeometries(geos, false);
      for (const x of geos) x.dispose();
      const m = new THREE.Mesh(fundida, mat);
      m.castShadow = !mat.transparent && !mat.emissiveIntensity;
      m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }
}

/** Triángulos de un objeto 3D (sin contar las instancias, salvo que se pida). */
export function contarTriangulos(obj, { instancias = false } = {}) {
  let n = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    const t = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    if (o.isInstancedMesh) { if (instancias) n += t * o.count; } else n += t;
  });
  return n;
}

// ---------- Género instanciado ----------
const matGenero = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 });

/**
 * Ranuras de un mueble: { x, y, z, w, h, d, ry } con la base del artículo en y. La forma (caja, cilindro o fruta) la
 * decide el mueble. Devuelve el InstancedMesh con todas las ranuras puestas y `count` = todas.
 */
function crearGenero(forma, ranuras, paleta, semilla, calidad) {
  const geo = forma === 'cil' ? geoCilindro(6) : forma === 'ico' ? GEO.ico : GEO.caja;
  const paso = FRACCION_GENERO[calidad] < 1 ? Math.round(1 / FRACCION_GENERO[calidad]) : 1;
  const usadas = ranuras.filter((_, i) => i % paso === 0);
  // El orden en que desaparecen: un reparto al azar, siempre el mismo para el mismo mueble.
  const aleatorio = crearPrng(semilla);
  const orden = usadas.map((_, i) => i);
  for (let i = orden.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  const malla = new THREE.InstancedMesh(geo, matGenero, usadas.length);
  const color = new THREE.Color();
  orden.forEach((k, i) => {
    const r = usadas[k];
    // La caja mide 1 de lado; el cilindro y el icosaedro, 1 de radio (2 de ancho): se escalan a la mitad.
    const redondo = forma !== 'caja';
    _q.setFromEuler(_e.set(0, r.ry ?? 0, 0));
    malla.setMatrixAt(i, _m4.compose(_v.set(r.x, r.y + r.h / 2, r.z), _q,
      _s.set(redondo ? r.w / 2 : r.w, forma === 'ico' ? r.h / 2 : r.h, redondo ? r.d / 2 : r.d)));
    malla.setColorAt(i, color.set(paleta[(Math.floor(aleatorio() * 997) + i) % paleta.length]));
  });
  malla.instanceMatrix.needsUpdate = true;
  if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
  malla.castShadow = false;
  malla.receiveShadow = false;
  malla.userData.maximo = usadas.length;
  malla.name = 'genero';
  return malla;
}

/** Reparte n ranuras a lo largo de [x0, x1]. */
const lineaX = (n, x0, x1, f) => Array.from({ length: n }, (_, i) => f(n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1), i));

// Pequeña variación estable por posición (para que los artículos no estén todos igual).
const varia = (i, k) => ((Math.imul(i + 1, 2654435761) ^ Math.imul(k + 7, 40503)) >>> 0) / 4294967296;

// ---------- Cada mueble ----------
// Cada función devuelve { e: Ensamblador, ranuras, forma, paleta } y, opcionalmente, extras (mallas sueltas con
// textura o material propio) y el indicador de las cajas.

function estanteria(A, seccion) {
  const e = new Ensamblador();
  const w = A - 0.1, d = 0.4, H = 1.0;
  e.caja(w, H, 0.02, METAL, 0, 0, -d / 2 + 0.01);
  for (const lado of [-1, 1]) e.caja(0.03, H, d, METAL, lado * (w / 2 - 0.015), 0, 0);
  e.caja(w + 0.04, 0.035, d + 0.04, MADERA_OSC, 0, H, 0);
  e.caja(w - 0.2, 0.09, 0.02, COLOR_SECCION[seccion] ?? ROJO, 0, H + 0.035, -0.02); // cabecera de la sección
  const ranuras = [];
  const forma = seccion === 'hogar' ? 'cil' : 'caja';
  [0.06, 0.31, 0.56, 0.81].forEach((y, n) => {
    e.caja(w - 0.06, 0.025, d - 0.04, MADERA, 0, y, 0);
    e.caja(w - 0.06, 0.03, 0.01, ROJO, 0, y - 0.005, d / 2 - 0.02);
    ranuras.push(...lineaX(6, -w / 2 + 0.2, w / 2 - 0.2, (x, i) => {
      const h = 0.13 + varia(i, n) * 0.08;
      return { x, y: y + 0.025, z: 0.0, w: forma === 'cil' ? 0.15 : 0.2, h: forma === 'cil' ? h + 0.06 : h, d: forma === 'cil' ? 0.15 : 0.22, ry: (varia(i, n + 3) - 0.5) * 0.2 };
    }));
  });
  return { e, ranuras, forma, paleta: PALETAS[seccion] };
}

function gondola(A) {
  const e = new Ensamblador();
  const w = A - 0.1, H = 0.95;
  e.caja(w, H, 0.03, METAL, 0, 0, 0);
  for (const lado of [-1, 1]) e.caja(0.06, 0.72, 0.62, MADERA_OSC, lado * (w / 2 - 0.03), 0, 0);
  e.caja(w - 0.2, 0.16, 0.07, ROJO, 0, H, 0);
  e.caja(w - 0.3, 0.06, 0.075, BLANCO, 0, H + 0.05, 0);
  const ranuras = [];
  [0.07, 0.34, 0.61].forEach((y, n) => {
    for (const lado of [-1, 1]) {
      e.caja(w - 0.14, 0.025, 0.27, MADERA, 0, y, lado * 0.16);
      e.caja(w - 0.14, 0.03, 0.01, ROJO, 0, y - 0.005, lado * 0.295);
      ranuras.push(...lineaX(10, -w / 2 + 0.17, w / 2 - 0.17, (x, i) => ({
        x, y: y + 0.025, z: lado * 0.15, w: 0.17, h: 0.13 + varia(i, n + lado) * 0.09, d: 0.2, ry: (varia(i, n + 5) - 0.5) * 0.2,
      })));
    }
  });
  return { e, ranuras, forma: 'caja', paleta: PALETAS.basicos };
}

function nevera() {
  const e = new Ensamblador();
  const w = 0.9, d = 0.5, H = 1.12;
  e.caja(w, H, 0.03, BLANCO, 0, 0, -d / 2 + 0.015);
  for (const lado of [-1, 1]) {
    e.caja(0.04, H, d, BLANCO, lado * (w / 2 - 0.02), 0, 0);
    e.caja(0.012, H - 0.2, 0.02, '#bfe8ff', lado * (w / 2 - 0.05), 0.1, -d / 2 + 0.06, FRIO);
  }
  e.caja(w, 0.08, d, '#3a3f44', 0, 0, 0);
  e.caja(w + 0.02, 0.1, d + 0.02, '#cfd6dc', 0, H, 0);
  e.caja(w - 0.2, 0.05, 0.01, '#bfe8ff', 0, H + 0.025, d / 2 + 0.006, FRIO); // rótulo luminoso
  const ranuras = [];
  [0.12, 0.36, 0.6, 0.84].forEach((y, n) => {
    e.caja(w - 0.08, 0.015, d - 0.08, '#dfe6ea', 0, y, 0);
    for (const z of [-0.08, 0.08]) {
      ranuras.push(...lineaX(4, -0.3, 0.3, (x, i) => ({ x, y: y + 0.015, z, w: 0.07, h: 0.15 + varia(i, n) * 0.05, d: 0.07 })));
    }
  });
  e.caja(w - 0.06, H - 0.1, 0.015, '#cfe9f0', 0, 0.08, d / 2 - 0.02, VIDRIO);
  e.caja(0.025, 0.5, 0.03, '#9aa0a6', w / 2 - 0.1, 0.3, d / 2 + 0.01);
  return { e, ranuras, forma: 'cil', paleta: PALETAS.bebidas };
}

function congelador(A) {
  const e = new Ensamblador();
  const w = A - 0.1, d = 0.85, H = 0.5;
  e.caja(w, 0.12, d, BLANCO, 0, 0, 0);
  for (const lado of [-1, 1]) {
    e.caja(w, H - 0.08, 0.06, BLANCO, 0, 0.08, lado * (d / 2 - 0.03)); // frente y fondo
    e.caja(0.06, H - 0.08, d, BLANCO, lado * (w / 2 - 0.03), 0.08, 0);
    e.caja(w, 0.03, 0.04, '#9aa0a6', 0, H, lado * (d / 2 - 0.07)); // carriles de las tapas
  }
  e.caja(w - 0.12, 0.01, d - 0.12, '#cfe6f2', 0, 0.12, 0);
  e.caja(w / 2 - 0.06, 0.02, d - 0.1, '#cfe9f0', w / 4 - 0.02, H + 0.01, 0, VIDRIO); // tapa de cristal
  e.caja(w - 0.4, 0.05, 0.01, '#bfe8ff', 0, 0.2, d / 2 + 0.006, FRIO);
  e.caja(0.2, 0.025, 0.04, '#6a747c', -w / 4, H + 0.01, d / 2 - 0.05); // tirador de la tapa de la izquierda
  const ranuras = [];
  for (const [y, capa] of [[0.125, 0], [0.235, 1]]) {
    for (const z of [-0.24, 0, 0.24]) {
      ranuras.push(...lineaX(7, -w / 2 + 0.17, w / 2 - 0.17, (x, i) => ({ x, y, z, w: 0.19, h: 0.1, d: 0.2, ry: (varia(i, capa + z * 10) - 0.5) * 0.15 })));
    }
  }
  return { e, ranuras, forma: 'caja', paleta: PALETAS.congelados };
}

/** Cajones con fruta o verdura en dos escalones (expositor de frescos y puesto de fruta). */
function cajonesDeFruta(w, filas) {
  const ranuras = [];
  for (const { y, z, ancho } of filas) {
    lineaX(3, -w / 2 + 0.34, w / 2 - 0.34, (cx, k) => {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const r = 0.05 + varia(k * 9 + i * 3 + j, 11) * 0.015;
        ranuras.push({ x: cx - ancho / 2 + (ancho / 3) * (i + 0.5), y, z: z - 0.11 + 0.11 * j, w: r * 2, h: r * 2, d: r * 2, ry: varia(i + j * 3, k) * 3 });
      }
    });
  }
  return ranuras;
}

function expositorFresco(A) {
  const e = new Ensamblador();
  const w = A - 0.1;
  e.caja(w, 0.22, 0.5, MADERA_OSC, 0, 0, 0.12);
  e.caja(w, 0.4, 0.3, MADERA_OSC, 0, 0, -0.28);
  for (const [y, z] of [[0.22, 0.12], [0.4, -0.28]]) {
    lineaX(3, -w / 2 + 0.34, w / 2 - 0.34, (x) => {
      e.caja(0.6, 0.1, z > 0 ? 0.42 : 0.27, MADERA, x, y, z);
      e.caja(0.54, 0.02, z > 0 ? 0.36 : 0.21, '#4a3018', x, y + 0.09, z);
    });
  }
  for (const lado of [-1, 1]) e.caja(0.03, 0.3, 0.03, MADERA_OSC, lado * (w / 2 - 0.05), 0.5, -0.4);
  e.caja(w - 0.1, 0.16, 0.03, VERDE, 0, 0.74, -0.4);
  e.caja(w - 0.2, 0.05, 0.035, BLANCO, 0, 0.8, -0.4);
  const ranuras = cajonesDeFruta(w, [{ y: 0.32, z: 0.12, ancho: 0.54 }, { y: 0.5, z: -0.28, ancho: 0.54 }]);
  return { e, ranuras, forma: 'ico', paleta: PALETAS.frescos };
}

function puestoFruta(A) {
  const e = new Ensamblador();
  const w = A - 0.1;
  e.caja(w, 0.04, 0.7, MADERA, 0, 0.34, 0.05);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) e.caja(0.04, 0.34, 0.04, MADERA_OSC, sx * (w / 2 - 0.06), 0, 0.05 + sz * 0.28);
  lineaX(3, -w / 2 + 0.34, w / 2 - 0.34, (x) => {
    e.caja(0.6, 0.1, 0.42, MADERA, x, 0.38, 0.05);
    e.caja(0.54, 0.02, 0.36, '#4a3018', x, 0.47, 0.05);
  });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) e.cil(0.02, 1.15, '#d9d2c4', sx * (w / 2 - 0.03), 0, 0.05 + sz * 0.4, undefined, 6);
  const ranuras = cajonesDeFruta(w, [{ y: 0.48, z: 0.05, ancho: 0.54 }]);
  const extras = [{ // la lona a rayas, ligeramente inclinada hacia la calle
    geo: new THREE.BoxGeometry(2.0, 0.025, 1.0), mat: () => matLona('#2f9a5a', '#f4ead6'), pos: [0, 1.18, 0.05], rot: [0.16, 0, 0], compartida: false,
  }];
  return { e, ranuras, forma: 'ico', paleta: PALETAS.frescos, extras };
}

function mesaBazar(A) {
  const e = new Ensamblador();
  const w = A - 0.1;
  e.caja(w, 0.04, 0.85, MADERA, 0, 0.36, 0);
  e.caja(w - 0.1, 0.02, 0.75, MADERA_OSC, 0, 0.14, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) e.caja(0.05, 0.36, 0.05, MADERA_OSC, sx * (w / 2 - 0.05), 0, sz * 0.38);
  e.caja(0.03, 0.55, 0.03, MADERA_OSC, w / 2 - 0.06, 0.4, -0.38);
  e.caja(0.6, 0.18, 0.025, NARANJA, w / 2 - 0.36, 0.78, -0.38);
  const ranuras = [];
  for (const [y, zs] of [[0.4, [-0.27, 0, 0.27]], [0.16, [-0.2, 0.2]]]) {
    for (const z of zs) {
      ranuras.push(...lineaX(8, -w / 2 + 0.17, w / 2 - 0.2, (x, i) => ({ x, y, z, w: 0.14 + varia(i, 3) * 0.06, h: 0.1 + varia(i, 4) * 0.1, d: 0.14 + varia(i, 5) * 0.06, ry: varia(i, z * 7) * 1.2 })));
    }
  }
  return { e, ranuras, forma: 'caja', paleta: PALETAS.bazar };
}

function puestoRopa(A) {
  const e = new Ensamblador();
  const w = A - 0.1;
  for (const sx of [-1, 1]) {
    e.caja(0.04, 1.0, 0.04, '#6a4a2a', sx * (w / 2 - 0.05), 0, -0.2, undefined, [0.18, 0, 0]);
    e.caja(0.04, 1.0, 0.04, '#6a4a2a', sx * (w / 2 - 0.05), 0, 0.2, undefined, [-0.18, 0, 0]);
    e.caja(0.04, 0.03, 0.55, '#6a4a2a', sx * (w / 2 - 0.05), 0, 0);
  }
  e.caja(w, 0.03, 0.03, '#c8ccd0', 0, 0.94, 0, { metalness: 0.7, roughness: 0.3 });
  e.caja(w - 0.1, 0.02, 0.4, MADERA, 0, 0.26, 0);
  lineaX(3, -w / 2 + 0.3, w / 2 - 0.3, (x, i) => e.caja(0.3, 0.07 + i * 0.03, 0.24, PALETAS.ropa[(i * 2) % PALETAS.ropa.length], x, 0.28, 0));
  const ranuras = lineaX(14, -w / 2 + 0.14, w / 2 - 0.14, (x, i) => ({ x, y: 0.4 + varia(i, 2) * 0.06, z: 0, w: 0.15, h: 0.52, d: 0.035, ry: (varia(i, 6) - 0.5) * 0.5 }));
  return { e, ranuras, forma: 'caja', paleta: PALETAS.ropa };
}

/** Caja registradora. kiosco: el autoservicio. */
function cajaRegistradora(tipo) {
  const e = new Ensamblador();
  const extras = [];
  let indicador = null;
  if (tipo === 'caja_auto') {
    e.caja(0.5, 0.34, 0.4, '#4a4f56', 0, 0, -0.1);
    e.caja(0.5, 0.3, 0.06, '#14161a', 0, 0.34, -0.2, undefined, [-0.35, 0, 0]);
    e.caja(0.42, 0.22, 0.01, '#4aa8d8', 0, 0.38, -0.164, brillo('#4aa8d8', 1.1), [-0.35, 0, 0]);
    e.caja(0.5, 0.03, 0.3, '#e9e6df', 0, 0.28, 0.16);
    e.caja(0.3, 0.012, 0.18, '#46d07a', -0.05, 0.31, 0.16, LUZ_VERDE);
    e.caja(0.03, 0.5, 0.03, '#888', 0.34, 0, 0.18);
    e.caja(0.1, 0.02, 0.02, '#888', 0.3, 0.48, 0.18);
    indicador = { pos: [0, 0.68, -0.12], tam: [0.12, 0.05, 0.05] };
  } else {
    const rapida = tipo === 'caja_rapida';
    const cuerpo = rapida ? NARANJA : '#dcdcd6';
    e.caja(0.9, 0.36, 0.26, cuerpo, 0, 0, -0.15);
    e.caja(0.9, 0.34, 0.3, '#3a3f46', 0, 0, 0.17);
    e.caja(0.86, 0.02, 0.26, '#14161a', 0, 0.34, 0.17);
    e.caja(0.04, 0.05, 0.26, ROJO, 0.2, 0.36, 0.17);
    e.caja(0.92, 0.03, 0.28, '#f3f1ec', 0, 0.36, -0.15);
    e.caja(0.2, 0.02, 0.12, '#111111', 0, 0.39, -0.1);
    e.caja(0.16, 0.006, 0.008, '#ff4a3a', 0, 0.41, -0.1, LUZ_ROJA);
    e.caja(0.025, 0.1, 0.025, '#333333', -0.28, 0.39, -0.2);
    e.caja(0.2, 0.14, 0.02, '#14161a', -0.28, 0.49, -0.2, undefined, [-0.3, 0, 0]);
    e.caja(0.16, 0.1, 0.006, '#4aa8d8', -0.28, 0.51, -0.188, brillo('#4aa8d8', 1.0), [-0.3, 0, 0]);
    e.caja(0.3, 0.04, 0.02, '#bbbbbb', 0.2, 0.14, -0.285);
    e.caja(0.02, 0.2, 0.02, '#555555', -0.38, 0.34, 0.3);
    if (rapida) {
      e.caja(0.025, 0.7, 0.025, '#555555', 0.4, 0.36, -0.2);
      e.caja(0.42, 0.16, 0.03, NARANJA, 0.2, 0.96, -0.2, brillo('#f08a2a', 0.5));
      e.caja(0.34, 0.05, 0.035, BLANCO, 0.2, 1.01, -0.2);
    }
    indicador = { pos: [-0.38, 0.52, 0.3], tam: [0.1, 0.08, 0.03] };
  }
  return { e, ranuras: [], forma: null, paleta: null, extras, indicador };
}

function cartelOfertas() {
  const e = new Ensamblador();
  for (const lado of [-1, 1]) e.caja(0.04, 0.7, 0.04, MADERA_OSC, lado * 0.22, 0, 0.1, undefined, [-0.2, 0, 0]);
  e.caja(0.04, 0.6, 0.04, MADERA_OSC, 0, 0, -0.16, undefined, [0.25, 0, 0]);
  e.caja(0.66, 0.7, 0.03, '#5a3a20', 0, 0.12, 0.05, undefined, [-0.2, 0, 0]);
  const extras = [{
    geo: new THREE.PlaneGeometry(0.6, 0.64), mat: () => matCartelOfertas(), pos: [0, 0.46, 0.075], rot: [-0.2, 0, 0], compartida: false,
  }];
  return { e, ranuras: [], forma: null, paleta: null, extras };
}

function degustacion(A) {
  const e = new Ensamblador();
  const w = A - 0.1;
  e.caja(w + 0.04, 0.3, 0.74, '#c0583a', 0, 0.06, 0);
  e.caja(w, 0.03, 0.7, '#f4efe2', 0, 0.36, 0);
  e.cil(0.12, 0.07, '#e8c84a', -0.6, 0.39, 0.05);
  e.cil(0.12, 0.07, '#e0b83a', -0.6, 0.46, 0.05);
  e.cil(0.12, 0.07, '#e8c84a', -0.3, 0.39, -0.1);
  e.caja(0.4, 0.02, 0.25, MADERA, 0.4, 0.39, 0.05);
  e.caja(0.14, 0.06, 0.1, '#e8c84a', 0.45, 0.41, 0.05, undefined, [0, 0.4, 0]);
  for (const x of [0.1, 0.7]) e.cil(0.04, 0.06, BLANCO, x, 0.39, -0.15);
  e.caja(0.03, 0.55, 0.03, MADERA_OSC, w / 2 - 0.08, 0.38, -0.28);
  e.caja(0.5, 0.16, 0.025, VERDE, w / 2 - 0.34, 0.8, -0.28);
  return { e, ranuras: [], forma: null, paleta: null };
}

function estanteriaAlmacen(A) {
  const e = new Ensamblador();
  const w = A - 0.1, d = 0.5, H = 1.15;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) e.caja(0.04, H, 0.04, AZUL, sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02));
  const ranuras = [];
  [0.05, 0.43, 0.81].forEach((y, n) => {
    for (const sz of [-1, 1]) e.caja(w, 0.04, 0.04, '#e0802a', 0, y, sz * (d / 2 - 0.02));
    e.caja(w - 0.06, 0.015, d - 0.06, MADERA, 0, y + 0.03, 0);
    for (const z of [-0.12, 0.12]) {
      ranuras.push(...lineaX(4, -0.68, 0.68, (x, i) => ({ x, y: y + 0.045, z, w: 0.4, h: 0.24 + varia(i, n + z * 4) * 0.08, d: 0.2, ry: (varia(i, n + 9) - 0.5) * 0.08 })));
    }
  });
  return { e, ranuras, forma: 'caja', paleta: PALETAS.reservas };
}

function camaraFria(util) {
  const e = new Ensamblador();
  const extras = [];
  const conModelo = util?.pieza?.('fridge_A', { x: 0.9, y: 1.15, z: 1.85 });
  if (!conModelo) {
    e.caja(0.92, 1.1, 1.85, '#e6eef2', 0, 0, 0);
    e.caja(0.7, 0.9, 0.03, '#cfd9de', 0, 0.05, 0.935);
    e.caja(0.04, 0.3, 0.04, '#9aa0a6', 0.25, 0.4, 0.97);
  }
  e.caja(0.94, 0.05, 1.87, '#6ab0d8', 0, 0.62, 0);
  e.caja(0.2, 0.08, 0.01, '#bfe8ff', 0, conModelo ? 1.02 : 0.96, 0.94, FRIO);
  e.caja(0.5, 0.12, 0.6, '#9aa0a6', 0, 1.1, -0.5);
  e.cil(0.1, 0.02, '#333333', 0, 1.22, -0.5, undefined, 8);
  return { e, ranuras: [], forma: null, paleta: null, extras, modelo: conModelo };
}

// ---------- Materiales y texturas propios ----------
const lonas = new Map();
function matLona(a, b) {
  const clave = `${a}|${b}`;
  if (!lonas.has(clave)) lonas.set(clave, new THREE.MeshStandardMaterial({ map: texturaRayas(a, b), side: THREE.DoubleSide, roughness: 0.9 }));
  return lonas.get(clave);
}
let _matCartelOfertas = null;
const matCartelOfertas = () => (_matCartelOfertas ??= new THREE.MeshStandardMaterial({ map: texturaCartelOfertas(), roughness: 0.6 }));
const matIndicador = {
  verde: new THREE.MeshStandardMaterial({ color: '#46d07a', emissive: '#46d07a', emissiveIntensity: 1.6 }),
  rojo: new THREE.MeshStandardMaterial({ color: '#d8402a', emissive: '#d8402a', emissiveIntensity: 1.3 }),
};

// ---------- Plantillas por tipo y calidad ----------
const plantillas = new Map();

function fabricar(tipo, util) {
  const A = OBJETOS_COMERCIO[tipo].ancho;
  const seccion = OBJETOS_COMERCIO[tipo].efectos.seccion ?? null;
  switch (tipo) {
    case 'estanteria': case 'estanteria_hogar': return estanteria(A, seccion);
    case 'gondola': return gondola(A);
    case 'nevera': return nevera();
    case 'congelador': return congelador(A);
    case 'expositor_fresco': return expositorFresco(A);
    case 'puesto_fruta': return puestoFruta(A);
    case 'mesa_bazar': return mesaBazar(A);
    case 'puesto_ropa': return puestoRopa(A);
    case 'caja': case 'caja_rapida': case 'caja_auto': return cajaRegistradora(tipo);
    case 'cartel_ofertas': return cartelOfertas();
    case 'degustacion': return degustacion(A);
    case 'estanteria_almacen': return estanteriaAlmacen(A);
    case 'camara_fria': return camaraFria(util);
    default: throw new Error(`Mueble de comercio desconocido: ${tipo}`);
  }
}

/** Plantilla ya fundida (se comparte entre todos los muebles del mismo tipo). */
function plantilla(tipo, calidad, util) {
  const clave = `${tipo}|${calidad}`;
  const usable = tipo !== 'camara_fria'; // la cámara usa un modelo cargado que puede cambiar: no se guarda
  if (usable && plantillas.has(clave)) return plantillas.get(clave);
  const def = fabricar(tipo, util);
  const grupo = def.e.malla();
  for (const x of def.extras ?? []) {
    const m = new THREE.Mesh(x.geo, x.mat());
    m.position.set(...x.pos);
    m.rotation.set(...x.rot);
    m.castShadow = true;
    grupo.add(m);
  }
  let indicador = null;
  if (def.indicador) {
    indicador = new THREE.Mesh(GEO.caja, matIndicador.rojo);
    indicador.scale.set(...def.indicador.tam);
    indicador.position.set(...def.indicador.pos);
    indicador.name = 'indicador';
    grupo.add(indicador);
  }
  const res = { grupo, def, triangulos: contarTriangulos(grupo), tieneIndicador: Boolean(indicador) };
  if (usable) plantillas.set(clave, res);
  return res;
}

/**
 * Construye un mueble de comercio.
 *  opciones: { llenado (0..1: cuánto género se ve), calidad ('baja' | 'media' | 'alta'), atendida (caja con cajero o de
 *  autoservicio), uid (semilla del reparto del género) }
 *  util: { pieza } la función de modelos.js que copia un modelo cargado (solo la cámara fría la usa).
 * Devuelve lo mismo que construirObjeto (grupo, asientos, alturaMesa, llamas, luz) y además:
 *  genero         InstancedMesh con el género (o null); su `count` sigue al llenado
 *  seccion        sección de la tienda que vende (o null); 'reservas' en las estanterías de almacén
 *  fijarLlenado(f) y fijarAtendida(bool); dispose() libera lo que es solo de este mueble (el género instanciado)
 *  triangulos     de la estructura, sin género; triangulosGenero, con todo el género a la vista
 */
export function construirObjetoComercio(tipo, { llenado = 1, calidad = 'media', atendida = false, uid = 0 } = {}, util = null) {
  if (!esMuebleComercio(tipo)) throw new Error(`No es un mueble de comercio: ${tipo}`);
  const base = plantilla(tipo, calidad, util);
  const g = new THREE.Group();
  const estructura = base.grupo.clone(true);
  g.add(estructura);
  if (base.def.modelo) { // la cámara fría con el modelo cargado
    g.add(base.def.modelo);
  }
  const efectos = OBJETOS_COMERCIO[tipo].efectos;
  const res = {
    grupo: g, asientos: [], alturaMesa: null, llamas: [], luz: null,
    genero: null, seccion: efectos.seccion ?? (efectos.reservas ? 'reservas' : null), triangulos: base.triangulos, triangulosGenero: 0,
    esCaja: Boolean(efectos.caja), clase: efectos.caja ?? null,
  };
  if (base.def.ranuras.length) {
    const genero = crearGenero(base.def.forma, base.def.ranuras, base.def.paleta, 1000 + uid * 31 + tipo.length * 7, calidad);
    g.add(genero);
    res.genero = genero;
    res.triangulosGenero = genero.userData.maximo * (genero.geometry.index ? genero.geometry.index.count : genero.geometry.attributes.position.count) / 3;
  }
  res.fijarLlenado = (f) => {
    if (!res.genero) return;
    const n = Math.round(Math.max(0, Math.min(1, f)) * res.genero.userData.maximo);
    if (res.genero.count !== n) res.genero.count = n;
  };
  const indicador = base.tieneIndicador ? estructura.getObjectByName('indicador') : null;
  res.fijarAtendida = (si) => {
    if (indicador) indicador.material = si || tipo === 'caja_auto' ? matIndicador.verde : matIndicador.rojo;
  };
  const propia = tipo === 'camara_fria'; // su plantilla no se guarda: la geometría es solo de este mueble
  res.dispose = () => {
    res.genero?.dispose();
    if (propia) base.grupo.traverse((o) => o.geometry?.dispose());
  };
  res.fijarLlenado(llenado);
  res.fijarAtendida(atendida);
  return res;
}

// ---------- Objetos que llevan los clientes y el personal ----------
const props = new Map();

function propDe(nombre, fabricarProp) {
  if (!props.has(nombre)) {
    const e = fabricarProp(new Ensamblador());
    const grupo = e.malla();
    props.set(nombre, grupo);
  }
  return props.get(nombre).clone(true);
}

/** Carro de la compra: se coloca delante del cliente (+z) y se empuja desde el asa (z negativa). */
export function crearCarro() {
  return propDe('carro', (e) => {
    e.caja(0.3, 0.015, 0.42, METAL, 0, 0.06, 0.05);
    for (const lado of [-1, 1]) e.caja(0.012, 0.14, 0.42, METAL, lado * 0.15, 0.06, 0.05);
    for (const lado of [-1, 1]) e.caja(0.3, 0.14, 0.012, METAL, 0, 0.06, 0.05 + lado * 0.21);
    e.caja(0.3, 0.012, 0.012, ROJO, 0, 0.3, -0.22);
    for (const lado of [-1, 1]) e.caja(0.012, 0.24, 0.012, ROJO, lado * 0.14, 0.06, -0.2, undefined, [-0.35, 0, 0]);
    for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.24]) e.caja(0.02, 0.05, 0.05, '#222222', x, 0, z);
    return e;
  });
}

/** Cesta de mano (la agarra el cliente por el asa). */
export function crearCesta() {
  return propDe('cesta', (e) => {
    e.caja(0.2, 0.01, 0.14, ROJO, 0, 0, 0);
    for (const lado of [-1, 1]) e.caja(0.01, 0.09, 0.14, ROJO, lado * 0.1, 0, 0);
    for (const lado of [-1, 1]) e.caja(0.2, 0.09, 0.01, ROJO, 0, 0, lado * 0.07);
    e.caja(0.2, 0.012, 0.012, '#3a3a3a', 0, 0.16, 0);
    for (const lado of [-1, 1]) e.caja(0.01, 0.08, 0.01, '#3a3a3a', lado * 0.1, 0.09, 0);
    return e;
  });
}

/** Bolsa de papel con asas (la lleva quien ya ha pagado). */
export function crearBolsa() {
  return propDe('bolsa', (e) => {
    e.caja(0.12, 0.17, 0.07, '#cfa468', 0, 0, 0);
    e.caja(0.07, 0.07, 0.075, VERDE, 0, 0.05, 0);
    for (const lado of [-1, 1]) e.caja(0.01, 0.06, 0.01, '#8a5a34', lado * 0.035, 0.17, 0);
    e.caja(0.08, 0.01, 0.01, '#8a5a34', 0, 0.23, 0);
    return e;
  });
}

/** Caja de cartón (la lleva el reponedor). */
export function crearCajaCarton() {
  return propDe('carton', (e) => {
    e.caja(0.24, 0.17, 0.19, '#b98a54', 0, 0, 0);
    e.caja(0.05, 0.002, 0.19, '#e8d4a8', 0, 0.17, 0);
    e.caja(0.24, 0.1, 0.002, '#e8d4a8', 0, 0.04, 0.096);
    return e;
  });
}

/** Libera las plantillas y los materiales propios (solo para las pruebas: en el juego viven todo el rato). */
export function liberarModelosComercio() {
  for (const { grupo } of plantillas.values()) grupo.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  plantillas.clear();
  for (const g of props.values()) g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  props.clear();
}

/** Los cuatro nombres con los que se enseñan los ambientes de las categorías (para el modo desarrollador). */
export const AMBIENTES_COMERCIO = ['tienda', 'mercadillo', 'tienda_grande', 'supermercado'];

