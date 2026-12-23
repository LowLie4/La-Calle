// Modelos de los objetos del plano. Mezcla: muebles, cocina y comida salen de los packs CC0 de
// KayKit (public/modelos, ver ASSETS.md) y lo que no tiene modelo se hace por código. Si los modelos
// no cargan, todo se dibuja con piezas hechas por código: el juego nunca depende de ellos.
//
// Cada objeto se construye centrado en el origen con su huella sin girar (ancho en x, alto en z, una
// casilla = 1 unidad). El frente de los muebles mira hacia +z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJETOS } from '../../sim/datos/objetos.js';
import { material } from './personajes.js';
import { texturaRayas } from './texturas.js';
import { esMuebleComercio, construirObjetoComercio } from './modelosComercio.js';

const ARCHIVOS = {
  'kaykit-restaurant': ['table_round_A_small', 'chair_A', 'chair_B', 'chair_stool', 'kitchencounter_straight_B',
    'kitchencounter_straight_A', 'kitchencounter_sink', 'stove_single', 'stove_multi', 'oven', 'fridge_A',
    'pot_A_stew', 'pan_A', 'food_dinner', 'stew_bowl', 'plate'],
  'kaykit-furniture': ['table_small', 'table_medium_long', 'chair_A_wood', 'chair_B_wood', 'chair_stool_wood',
    'lamp_standing', 'rug_rectangle_stripes_A', 'shelf_B_large_decorated', 'pictureframe_standing_A'],
};

const plantillas = new Map(); // nombre → { raiz: Group normalizado, tam: Vector3 }

/** Carga los modelos (una sola vez). Resuelve con el número de modelos cargados; nunca rechaza. */
export async function cargarModelos(base) {
  const cargador = new GLTFLoader();
  const tareas = [];
  for (const [pack, nombres] of Object.entries(ARCHIVOS)) {
    for (const nombre of nombres) {
      const clave = `${pack}/${nombre}`;
      if (plantillas.has(clave)) continue;
      tareas.push(cargador.loadAsync(`${base}modelos/${pack}/${nombre}.gltf`).then((gltf) => {
        plantillas.set(clave, normalizar(gltf.scene));
        if (!plantillas.has(nombre)) plantillas.set(nombre, plantillas.get(clave));
      }).catch(() => {}));
    }
  }
  await Promise.all(tareas);
  return plantillas.size;
}

export function modelosCargados() {
  return plantillas.size > 0;
}

function normalizar(escena) {
  const caja = new THREE.Box3().setFromObject(escena);
  const centro = caja.getCenter(new THREE.Vector3());
  const raiz = new THREE.Group();
  escena.position.set(-centro.x, -caja.min.y, -centro.z);
  raiz.add(escena);
  raiz.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  return { raiz, tam: caja.getSize(new THREE.Vector3()) };
}

/**
 * Copia de un modelo ajustada a un tamaño (en casillas). Si falta alguna medida se escala igual que
 * las demás. Devuelve null si el modelo no está cargado.
 */
function pieza(nombre, { x, y, z } = {}) {
  const p = plantillas.get(nombre);
  if (!p) return null;
  const copia = p.raiz.clone(true);
  const sx = x !== undefined ? x / p.tam.x : null;
  const sy = y !== undefined ? y / p.tam.y : null;
  const sz = z !== undefined ? z / p.tam.z : null;
  const dadas = [sx, sy, sz].filter((v) => v !== null);
  const uniforme = dadas.length ? Math.min(...dadas) : 1;
  copia.scale.set(sx ?? uniforme, sy ?? uniforme, sz ?? uniforme);
  return copia;
}

// ---------- Piezas hechas por código ----------
const geoCaja = new THREE.BoxGeometry(1, 1, 1);
const geoCilindro = new THREE.CylinderGeometry(1, 1, 1, 16);
const geoEsfera = new THREE.SphereGeometry(1, 14, 10);

function malla(geometria, mat) {
  const m = new THREE.Mesh(geometria, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function caja(w, h, d, color, x = 0, y = 0, z = 0, extra) {
  const m = malla(geoCaja, typeof color === 'string' ? material(color, extra) : color);
  m.scale.set(w, h, d);
  m.position.set(x, y + h / 2, z);
  return m;
}

function cilindro(r, h, color, x = 0, y = 0, z = 0, extra) {
  const m = malla(geoCilindro, typeof color === 'string' ? material(color, extra) : color);
  m.scale.set(r, h, r);
  m.position.set(x, y + h / 2, z);
  return m;
}

function esfera(r, color, x = 0, y = 0, z = 0) {
  const m = malla(geoEsfera, material(color));
  m.scale.setScalar(r);
  m.position.set(x, y, z);
  return m;
}

const MADERA = { taberna: '#8a5a34', rustico: '#7a4a2a', moderno: '#d8d2c4', japones: '#a8824e' };

function mesaCodigo(ancho, fondo, estilo) {
  const g = new THREE.Group();
  const color = MADERA[estilo] ?? MADERA.taberna;
  g.add(caja(ancho, 0.05, fondo, color, 0, 0.37, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(caja(0.05, 0.37, 0.05, color, sx * (ancho / 2 - 0.06), 0, sz * (fondo / 2 - 0.06)));
  }
  return g;
}

function sillaCodigo(estilo) {
  const g = new THREE.Group();
  const color = MADERA[estilo] ?? MADERA.taberna;
  g.add(caja(0.28, 0.04, 0.28, color, 0, 0.2, 0));
  g.add(caja(0.28, 0.3, 0.04, color, 0, 0.24, -0.12));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(caja(0.035, 0.2, 0.035, color, sx * 0.11, 0, sz * 0.11));
  return g;
}

function silla(estilo) {
  const nombre = { taberna: 'chair_A_wood', rustico: 'chair_B_wood', moderno: 'chair_A', japones: 'chair_A_wood' }[estilo] ?? 'chair_A_wood';
  return pieza(nombre, { y: 0.52 }) ?? sillaCodigo(estilo);
}

function plantaCodigo(colorFlor) {
  const g = new THREE.Group();
  g.add(cilindro(0.17, 0.26, '#b5603e', 0, 0, 0));
  g.add(cilindro(0.19, 0.04, '#9e5236', 0, 0.24, 0));
  const hojas = colorFlor ? '#4f8a3a' : '#3f7a3a';
  const n = colorFlor ? 5 : 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = colorFlor ? 0.1 : 0.13;
    g.add(esfera(colorFlor ? 0.1 : 0.15, hojas, Math.cos(a) * r, colorFlor ? 0.36 : 0.45 + (i % 3) * 0.08, Math.sin(a) * r));
  }
  if (colorFlor) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      g.add(esfera(0.055, colorFlor, Math.cos(a) * 0.14, 0.42 + (i % 2) * 0.05, Math.sin(a) * 0.14));
    }
  } else {
    g.add(esfera(0.17, '#356a32', 0, 0.68, 0));
  }
  return g;
}

const geoLlama = new THREE.ConeGeometry(0.05, 0.12, 8);
const geoLona = new THREE.ConeGeometry(0.85, 0.28, 12, 1, true);
let matLona = null;

function llama() {
  const m = new THREE.Mesh(geoLlama, material('#ff9a2a', { emissive: '#ff6a10', emissiveIntensity: 2 }));
  m.userData.esLlama = true;
  return m;
}

// ---------- Decoración nueva (0.22.0): todo por código, sin cargar nada ----------
// No hay objetos de pared en el plano (es una cuadrícula en el suelo), así que los cuadros, espejos, relojes y
// murales son piezas altas y delgadas sobre caballete o pies, que giran con el objeto igual que los demás.
const geoCono = new THREE.ConeGeometry(1, 1, 14);
const geoToro = new THREE.TorusGeometry(0.2, 0.035, 10, 28);

function cono(r, h, color, x = 0, y = 0, z = 0, extra) {
  const m = malla(geoCono, typeof color === 'string' ? material(color, extra) : color);
  m.scale.set(r, h, r);
  m.position.set(x, y + h / 2, z);
  return m;
}

/** Disco de cara hacia +z centrado en (x, yc, z): relojes, espejos redondos, platos. */
function disco(r, grosor, color, x, yc, z, extra) {
  const m = cilindro(r, grosor, color, x, yc - grosor / 2, z, extra);
  m.rotation.x = Math.PI / 2;
  return m;
}

/** Cambia el material de una malla y la devuelve. */
function conMaterial(m, mat) {
  m.material = mat;
  return m;
}

const brillo = (color, intensidad = 1.6, extra = {}) => ({ emissive: color, emissiveIntensity: intensidad, ...extra });
const VIDRIO = { transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1, depthWrite: false };

/** Dos postes con un travesaño: el soporte de cortinas, guirnaldas y farolillos. */
function postes(ancho, alto, color, g) {
  for (const sx of [-1, 1]) g.add(cilindro(0.025, alto, color, sx * ancho / 2, 0, 0));
  g.add(caja(ancho, 0.03, 0.03, color, 0, alto - 0.03, 0));
}

/**
 * Modelos de la decoración nueva. Devuelve false si el tipo no es de esta lista. Los que dan luz la declaran en
 * res.luz (la vista reparte las pocas luces de punto que permite la calidad gráfica) y, además, brillan por sí
 * solos con materiales emisivos, que no cuestan nada en calidad baja.
 */
function construirDecoracion(tipo, g, res, A, B, estilo) {
  const madera = MADERA[estilo] ?? MADERA.taberna;
  switch (tipo) {
    case 'jarron_flores': {
      g.add(cilindro(0.16, 0.42, '#8a5a34'));
      g.add(cilindro(0.2, 0.04, '#6a4326', 0, 0.42, 0));
      g.add(cilindro(0.09, 0.2, '#4a7aa8', 0, 0.46, 0, { roughness: 0.3 }));
      const colores = ['#e0506a', '#f2c94c', '#f4f2ea', '#e87aa8', '#b05ae0'];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const x = Math.cos(a) * 0.08, z = Math.sin(a) * 0.08;
        g.add(cilindro(0.008, 0.2, '#4f8a3a', x * 0.5, 0.64, z * 0.5));
        g.add(esfera(0.045, colores[i % colores.length], x, 0.88 + (i % 3) * 0.04, z));
      }
      return true;
    }
    case 'cuadro': {
      for (const sx of [-1, 1]) g.add(caja(0.03, 1.0, 0.03, madera, sx * 0.28, 0, -0.05));
      g.add(caja(0.64, 0.03, 0.06, madera, 0, 0.3, 0.0));
      g.add(caja(0.64, 0.5, 0.04, '#6a4a2a', 0, 0.45, 0.0)); // marco
      g.add(caja(0.56, 0.42, 0.045, '#9fd0ee', 0, 0.49, 0.0)); // cielo
      g.add(caja(0.56, 0.14, 0.05, '#6aa24a', 0, 0.49, 0.0)); // campo
      g.add(caja(0.2, 0.1, 0.055, '#4f8a3a', -0.13, 0.63, 0.0)); // colina
      g.add(esfera(0.05, '#f6d648', 0.17, 0.82, 0.03)); // sol
      return true;
    }
    case 'farolillos': {
      g.add(cilindro(0.1, 0.03, '#3a3a3a'));
      g.add(cilindro(0.02, 1.5, '#5a4a3a'));
      g.add(caja(0.7, 0.025, 0.025, '#5a4a3a', 0.2, 1.46, 0));
      for (const [x, y, c] of [[-0.1, 1.2, '#e8503a'], [0.2, 1.22, '#f2a03a'], [0.5, 1.2, '#e8503a']]) {
        g.add(cilindro(0.004, 0.16, '#3a3a3a', x, y + 0.1, 0));
        const farol = esfera(0.1, c, x, y, 0);
        farol.scale.set(0.1, 0.13, 0.1);
        farol.material = material(c, brillo('#ff8a30', 1.1, { roughness: 0.6 }));
        g.add(farol);
      }
      res.luz = { x: 0.2, y: 1.2, z: 0 };
      return true;
    }
    case 'reloj_pared': {
      g.add(caja(0.34, 1.25, 0.2, madera, 0, 0));
      g.add(caja(0.4, 0.06, 0.24, '#5a3620', 0, 1.25));
      g.add(caja(0.4, 0.06, 0.24, '#5a3620', 0, 0));
      g.add(disco(0.13, 0.03, '#f4efe2', 0, 1.0, 0.1));
      g.add(caja(0.012, 0.09, 0.012, '#1a1a1a', 0, 1.0, 0.125)); // manillas
      g.add(caja(0.07, 0.012, 0.012, '#1a1a1a', 0.03, 1.0, 0.125));
      g.add(caja(0.2, 0.5, 0.02, '#2a1a10', 0, 0.2, 0.105)); // cristal del péndulo
      g.add(cilindro(0.05, 0.015, '#d9b25a', 0, 0.22, 0.12, { metalness: 0.8, roughness: 0.3 }));
      return true;
    }
    case 'jardinera': {
      g.add(caja(A - 0.2, 0.3, 0.38, madera, 0, 0));
      g.add(caja(A - 0.3, 0.02, 0.3, '#4a3020', 0, 0.3));
      const flores = ['#e0506a', '#f2c94c', '#f4f2ea', '#b05ae0'];
      for (let i = 0; i < 6; i++) {
        const x = -(A - 0.5) / 2 + ((A - 0.5) / 5) * i;
        g.add(esfera(0.1, '#4f8a3a', x, 0.42, (i % 2 ? 0.06 : -0.06)));
        g.add(esfera(0.045, flores[i % flores.length], x, 0.54, (i % 2 ? 0.06 : -0.06)));
      }
      return true;
    }
    case 'espejo_pared': {
      for (const sx of [-1, 1]) g.add(caja(0.05, 0.1, 0.22, '#5a3620', sx * 0.22, 0));
      const marco = caja(0.56, 1.1, 0.05, '#c9a03a', 0, 0.1, 0, { metalness: 0.8, roughness: 0.35 });
      marco.rotation.x = -0.1;
      g.add(marco);
      const luna = caja(0.46, 1.0, 0.02, '#dbeaf0', 0, 0.15, 0.03, { metalness: 0.9, roughness: 0.05 });
      luna.rotation.x = -0.1;
      g.add(luna);
      return true;
    }
    case 'cortinas': {
      postes(A - 0.1, 1.7, '#5a3620', g);
      g.add(caja(A - 0.3, 1.5, 0.02, '#cfe6f2', 0, 0.12, -0.05, brillo('#cfe6f2', 0.35))); // la luz de la ventana
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x = sx * (A / 2 - 0.1 - i * 0.1);
          g.add(caja(0.09, 1.55, 0.05, i % 2 ? '#8a2a3a' : '#a63a4a', x, 0.1, i % 2 ? 0.03 : -0.01));
        }
        g.add(cilindro(0.015, 0.06, '#d9b25a', sx * (A / 2 - 0.45), 0.8, 0.07, { metalness: 0.8 })); // alzapaños
      }
      return true;
    }
    case 'guirnalda': {
      postes(A - 0.1, 1.5, '#5a4a3a', g);
      const n = 9;
      for (let i = 0; i < n; i++) {
        const t = (i / (n - 1)) * 2 - 1; // −1 … 1
        const x = t * (A / 2 - 0.1);
        const y = 1.44 - 0.2 * (1 - t * t);
        g.add(conMaterial(esfera(0.035, '#fff0c0', x, y, 0.0), material('#fff0c0', brillo('#ffd070', 1.6))));
      }
      res.luz = { x: 0, y: 1.3, z: 0 };
      return true;
    }
    case 'banco_cojines': {
      g.add(caja(A - 0.1, 0.22, 0.42, madera, 0, 0.06));
      g.add(caja(A - 0.1, 0.4, 0.06, madera, 0, 0.28, -0.18));
      for (const sx of [-1, 1]) g.add(caja(0.06, 0.06, 0.42, '#5a3620', sx * (A / 2 - 0.08), 0));
      const cojines = ['#c8483a', '#e0a83a', '#3a7a9a', '#6a8a3a'];
      for (let i = 0; i < 4; i++) {
        const c = caja(0.26, 0.09, 0.26, cojines[i], -(A - 0.5) / 2 + ((A - 0.5) / 3) * i, 0.28, 0.0);
        c.rotation.y = i % 2 ? 0.2 : -0.15;
        g.add(c);
      }
      return true;
    }
    case 'biombo': {
      for (let i = 0; i < 3; i++) {
        const x = -0.6 + i * 0.6;
        const panel = new THREE.Group();
        panel.add(caja(0.56, 1.3, 0.025, '#3a2a1a', 0, 0));
        panel.add(caja(0.48, 1.22, 0.03, '#f4ecd2', 0, 0.04, 0, brillo('#f4ecd2', 0.25)));
        panel.add(caja(0.14, 0.14, 0.035, '#c8483a', 0, 0.7)); // un sol rojo
        panel.add(caja(0.34, 0.03, 0.035, '#3a3a3a', 0, 0.3));
        panel.add(caja(0.03, 0.34, 0.035, '#3a3a3a', 0.05, 0.3));
        panel.position.set(x, 0, i % 2 ? 0.1 : -0.1);
        panel.rotation.y = i % 2 ? -0.45 : 0.45;
        g.add(panel);
      }
      return true;
    }
    case 'tocadiscos': {
      g.add(pieza('table_small', { x: 0.55, y: 0.45, z: 0.5 }) ?? mesaCodigo(0.55, 0.5, estilo));
      g.add(caja(0.46, 0.08, 0.36, '#2a1a10', 0, 0.45));
      g.add(cilindro(0.15, 0.015, '#111111', -0.02, 0.53, 0.02));
      g.add(cilindro(0.045, 0.017, '#c0583a', -0.02, 0.53, 0.02));
      g.add(caja(0.02, 0.02, 0.2, '#c8ccd0', 0.17, 0.545, 0.0, { metalness: 0.8 })); // brazo
      const bocina = cono(0.12, 0.2, '#d9b25a', 0, 0.53, -0.1, { metalness: 0.7, roughness: 0.3 });
      bocina.position.set(0.14, 0.7, -0.1);
      bocina.rotation.x = Math.PI * 0.8;
      g.add(bocina);
      return true;
    }
    case 'lampara_colgante': {
      g.add(cilindro(0.14, 0.03, '#2a2a2e'));
      g.add(cilindro(0.02, 1.5, '#2a2a2e', 0, 0.03, 0));
      g.add(caja(0.4, 0.02, 0.02, '#2a2a2e', 0.18, 1.5, 0));
      g.add(cono(0.25, 0.22, '#e8e4da', 0.36, 1.2, 0, brillo('#ffe0a0', 0.55, { side: THREE.DoubleSide })));
      g.add(conMaterial(esfera(0.07, '#fff4d6', 0.36, 1.3, 0), material('#fff4d6', brillo('#ffd890', 1.4))));
      res.luz = { x: 0.36, y: 1.2, z: 0 };
      return true;
    }
    case 'mural': {
      for (const sx of [-1, 1]) g.add(caja(0.08, 0.14, 0.3, '#5a3620', sx * (A / 2 - 0.2), 0));
      g.add(caja(A - 0.2, 1.2, 0.05, '#3a2a1a', 0, 0.1));
      g.add(caja(A - 0.3, 1.1, 0.055, '#2e5a8a', 0, 0.15));
      const trozos = [['#e0506a', -0.55, 0.55, 0.5, 0.35], ['#f2c94c', 0.1, 0.8, 0.4, 0.3], ['#4fb08a', 0.55, 0.45, 0.45, 0.4],
        ['#f4f2ea', -0.2, 0.3, 0.35, 0.2], ['#9a5ae0', -0.65, 0.95, 0.3, 0.3]];
      for (const [c, x, y, w, h] of trozos) g.add(caja(w, h, 0.06, c, x * (A - 0.5) / 1.8, y));
      return true;
    }
    case 'estufa_terraza': {
      g.add(cilindro(0.17, 0.04, '#3a3a3e', 0, 0, 0, { metalness: 0.6, roughness: 0.4 }));
      g.add(cilindro(0.04, 1.55, '#9aa0a6', 0, 0.04, 0, { metalness: 0.7, roughness: 0.35 }));
      g.add(cilindro(0.1, 0.1, '#4a4a50', 0, 1.1, 0, { metalness: 0.6 }));
      g.add(cilindro(0.06, 0.4, '#d8584a', 0, 1.15, 0, brillo('#ff5a20', 0.9, { transparent: true, opacity: 0.85 })));
      g.add(cono(0.3, 0.2, '#b8bec4', 0, 1.55, 0, { metalness: 0.8, roughness: 0.3 }));
      res.luz = { x: 0, y: 1.2, z: 0 };
      return true;
    }
    case 'estanteria_vinos': {
      // Un armazón abierto por delante (antes era un bloque macizo que escondía las botellas): fondo, dos laterales y techo.
      g.add(caja(A - 0.1, 1.45, 0.03, '#2a1a10', 0, 0, -0.235));
      for (const sx of [-1, 1]) g.add(caja(0.05, 1.45, 0.3, '#3a2416', sx * (A / 2 - 0.075), 0, -0.1));
      g.add(caja(A - 0.1, 0.05, 0.3, '#3a2416', 0, 1.4, -0.1));
      const colores = ['#2f5a2f', '#7a2a2a', '#c8a23a', '#3a4a6a', '#5a2a4a'];
      for (let fila = 0; fila < 4; fila++) {
        const y = 0.1 + fila * 0.34;
        g.add(caja(A - 0.2, 0.025, 0.28, '#5a3620', 0, y, -0.1));
        for (let i = 0; i < 7; i++) {
          const x = -(A - 0.5) / 2 + ((A - 0.5) / 6) * i;
          g.add(cilindro(0.032, 0.2, colores[(i + fila) % colores.length], x, y + 0.025, -0.1));
          g.add(cilindro(0.012, 0.07, colores[(i + fila) % colores.length], x, y + 0.225, -0.1));
        }
      }
      return true;
    }
    case 'neon': {
      for (const sx of [-1, 1]) g.add(caja(0.05, 0.9, 0.2, '#1a1a1e', sx * (A / 2 - 0.15), 0));
      g.add(caja(A - 0.2, 0.55, 0.05, '#17171c', 0, 0.55));
      g.add(caja(A - 0.45, 0.04, 0.03, '#ff3ab0', 0, 0.95, 0.04, brillo('#ff3ab0', 2.2)));
      g.add(caja(A - 0.45, 0.04, 0.03, '#3ad8ff', 0, 0.7, 0.04, brillo('#3ad8ff', 2.2)));
      g.add(caja(0.04, 0.3, 0.03, '#ff3ab0', -0.5, 0.74, 0.04, brillo('#ff3ab0', 2.2)));
      g.add(caja(0.04, 0.3, 0.03, '#3ad8ff', 0.5, 0.74, 0.04, brillo('#3ad8ff', 2.2)));
      g.add(conMaterial(esfera(0.07, '#fff', 0, 0.82, 0.05), material('#fff', brillo('#ffffff', 2))));
      res.luz = { x: 0, y: 0.9, z: 0.3 };
      return true;
    }
    case 'chimenea': {
      const piedra = '#8f8a82';
      g.add(caja(A - 0.1, 1.5, 0.5, piedra, 0, 0, -0.2));
      g.add(caja(A - 0.3, 0.6, 0.2, '#14100e', 0, 0.12, 0.02)); // hogar
      g.add(caja(A, 0.08, 0.6, '#5a3620', 0, 0.78, -0.17)); // repisa
      g.add(caja(0.5, 0.5, 0.4, '#7a756e', 0, 1.5, -0.25)); // conducto
      for (const [x, y, z, r] of [[-0.18, 0.14, 0.02, 0.6], [0.2, 0.15, 0.04, -0.5]]) { // troncos
        const t = cilindro(0.045, 0.45, '#5a3a20', x, y, z);
        t.rotation.z = Math.PI / 2 + r * 0.2;
        g.add(t);
      }
      for (const [x, h, c] of [[-0.12, 0.34, '#ff6a1a'], [0.0, 0.46, '#ffa020'], [0.13, 0.3, '#ff6a1a']]) {
        g.add(cono(0.07, h, c, x, 0.2, 0.03, brillo('#ff7a20', 2, { transparent: true, opacity: 0.92 })));
      }
      res.luz = { x: 0, y: 0.5, z: 0.15 };
      return true;
    }
    case 'acuario': {
      g.add(caja(A - 0.1, 0.5, 0.45, '#2a1d17', 0, 0));
      const agua = new THREE.Mesh(geoCaja, material('#4aa8d8', { transparent: true, opacity: 0.45, roughness: 0.05, depthWrite: false, ...brillo('#2a88c8', 0.35) }));
      agua.scale.set(A - 0.2, 0.5, 0.36);
      agua.position.set(0, 0.5 + 0.25, 0);
      g.add(agua);
      g.add(caja(A - 0.2, 0.04, 0.36, '#d8c8a0', 0, 0.5));
      g.add(caja(A - 0.1, 0.03, 0.45, '#2a2a2e', 0, 1.0, 0, brillo('#e8f4ff', 1.0)));
      const peces = [['#f08a2a', -0.5, 0.78], ['#f2d84a', 0.1, 0.9], ['#e8503a', 0.55, 0.7], ['#3ab0e0', -0.1, 0.65]];
      for (const [c, x, y] of peces) {
        const cuerpo = esfera(0.07, c, x, y, 0.02);
        cuerpo.scale.set(0.09, 0.06, 0.03);
        g.add(cuerpo);
        const cola = cono(0.04, 0.07, c, x - 0.1, y - 0.035, 0.02);
        cola.rotation.z = -Math.PI / 2;
        g.add(cola);
      }
      for (const x of [-0.7, 0.45]) g.add(cono(0.06, 0.3, '#3f8a4a', x, 0.52, -0.1));
      return true;
    }
    case 'bonsai': {
      g.add(caja(0.5, 0.3, 0.5, '#6a4326'));
      g.add(caja(0.56, 0.03, 0.56, '#4a2e1a', 0, 0.3));
      g.add(caja(0.34, 0.1, 0.24, '#5a4a3a', 0, 0.33));
      const tronco = cilindro(0.035, 0.32, '#5a3a20', 0, 0.43, 0);
      tronco.rotation.z = 0.25;
      tronco.position.x = 0.03;
      g.add(tronco);
      for (const [x, y, z, r] of [[0.0, 0.88, 0, 0.14], [-0.14, 0.7, 0.04, 0.1], [0.18, 0.75, -0.04, 0.11]]) {
        const hojas = esfera(r, '#3f7a3a', x, y, z);
        hojas.scale.set(r * 1.5, r * 0.8, r * 1.2);
        g.add(hojas);
      }
      return true;
    }
    case 'fuente_pequena': {
      const piedra = '#cfc6b6';
      g.add(cilindro(0.42, 0.2, piedra));
      g.add(cilindro(0.36, 0.02, '#5aa8d0', 0, 0.19, 0, { transparent: true, opacity: 0.8, roughness: 0.05 }));
      g.add(cilindro(0.07, 0.4, piedra, 0, 0.2, 0));
      g.add(cilindro(0.2, 0.04, piedra, 0, 0.58, 0));
      g.add(cilindro(0.17, 0.015, '#6ab8de', 0, 0.62, 0, { transparent: true, opacity: 0.8 }));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.add(cilindro(0.01, 0.3, '#9fd8f0', Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.2, { transparent: true, opacity: 0.55 }));
      }
      g.add(esfera(0.05, '#9fd8f0', 0, 0.68, 0));
      return true;
    }
    case 'parasol_lujo': {
      g.add(caja(0.4, 0.06, 0.4, '#3a3a3e', 0, 0));
      g.add(cilindro(0.03, 1.55, '#e9e4da', 0, 0.06, 0));
      matLona ??= new THREE.MeshStandardMaterial({ map: texturaRayas(), side: THREE.DoubleSide, roughness: 0.9 });
      const dosel = new THREE.Mesh(geoLona, matLona);
      dosel.scale.set(1.15, 1.2, 1.15);
      dosel.position.y = 1.62;
      dosel.castShadow = true;
      g.add(dosel);
      g.add(cilindro(0.025, 0.1, '#d9b25a', 0, 1.74, 0, { metalness: 0.8 }));
      for (let i = 0; i < 8; i++) { // luces en el borde
        const a = (i / 8) * Math.PI * 2;
        g.add(conMaterial(esfera(0.03, '#fff0c0', Math.cos(a) * 0.96, 1.5, Math.sin(a) * 0.96), material('#fff0c0', brillo('#ffd070', 1.5))));
      }
      res.luz = { x: 0, y: 1.4, z: 0 };
      return true;
    }
    case 'jardin_zen': {
      g.add(caja(A - 0.1, 0.1, B - 0.1, '#6a4a2a'));
      g.add(caja(A - 0.24, 0.05, B - 0.24, '#eadfc6', 0, 0.08));
      for (let i = 0; i < 7; i++) { // surcos rastrillados
        g.add(caja(A - 0.34, 0.012, 0.025, '#cfc2a2', 0, 0.13, -(B - 0.5) / 2 + ((B - 0.5) / 6) * i));
      }
      for (const [x, z, r, c] of [[-0.35, -0.2, 0.2, '#6f6c68'], [0.1, 0.1, 0.14, '#8a8680'], [0.4, -0.25, 0.1, '#7a766f']]) {
        const piedra = esfera(r, c, x, 0.13 + r * 0.5, z);
        piedra.scale.set(r, r * 0.7, r * 0.85);
        g.add(piedra);
      }
      g.add(cilindro(0.16, 0.03, '#4f7a3a', -0.35, 0.13, -0.2)); // musgo
      return true;
    }
    case 'pergola': {
      const x0 = A / 2 - 0.12, z0 = B / 2 - 0.12;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(caja(0.09, 1.75, 0.09, madera, sx * x0, 0, sz * z0));
      for (const sz of [-1, 1]) g.add(caja(A - 0.1, 0.08, 0.1, madera, 0, 1.72, sz * z0));
      for (let i = 0; i < 5; i++) g.add(caja(0.05, 0.05, B - 0.1, '#5a3620', -x0 + ((2 * x0) / 4) * i, 1.8, 0));
      for (let i = 0; i < 9; i++) { // vid sobre la cubierta y racimos colgando
        const x = -x0 + ((2 * x0) / 8) * i, z = ((i * 5) % 7 - 3) * 0.12;
        const hoja = esfera(0.12, '#4a8a3a', x, 1.88, z);
        hoja.scale.set(0.14, 0.07, 0.12);
        g.add(hoja);
        if (i % 2 === 0) g.add(esfera(0.04, '#7a3a8a', x, 1.62 - (i % 4) * 0.03, z));
      }
      for (const [x, z] of [[-0.5, 0.0], [0.5, 0.0]]) {
        g.add(conMaterial(esfera(0.07, '#ffd890', x, 1.55, z), material('#ffd890', brillo('#ffb050', 1.4))));
      }
      res.luz = { x: 0, y: 1.5, z: 0 };
      return true;
    }
    case 'escultura': {
      g.add(caja(0.4, 0.45, 0.4, '#e9e6df', 0, 0));
      const acero = { metalness: 0.9, roughness: 0.2 };
      const aro = new THREE.Mesh(geoToro, material('#c8ccd2', acero));
      aro.scale.setScalar(1.6);
      aro.position.set(0, 0.85, 0);
      aro.rotation.y = 0.5;
      aro.castShadow = true;
      g.add(aro);
      const aro2 = aro.clone();
      aro2.rotation.set(Math.PI / 2, 0, 0.3);
      aro2.scale.setScalar(1.2);
      g.add(aro2);
      g.add(esfera(0.1, '#d8584a', 0, 0.85, 0));
      return true;
    }
    default:
      return false;
  }
}

/**
 * Construye un objeto. Devuelve:
 *  grupo: THREE.Group centrado en el origen (huella sin girar).
 *  asientos: [{ x, z, angulo, altura }] posiciones donde se sientan los clientes (orden de llenado).
 *  alturaMesa: altura de la superficie donde se sirven los platos (o null).
 *  llamas: mallas que se encienden cuando la cocina trabaja.
 *  luz: posición de una luz cálida (lámparas) o null.
 */
export function construirObjeto(tipo, { estilo = 'taberna', manteles = false, llenado, calidad, atendida, uid } = {}) {
  // Los muebles del comercio (docs/comercio.md, C4) se ensamblan aparte; admiten `llenado` (0..1) y devuelven `genero`.
  if (esMuebleComercio(tipo)) return construirObjetoComercio(tipo, { llenado, calidad, atendida, uid }, { pieza });
  const def = OBJETOS[tipo];
  const g = new THREE.Group();
  const res = { grupo: g, asientos: [], alturaMesa: null, llamas: [], luz: null };
  const A = def.ancho, B = def.alto;

  const ponerSillas = (posiciones, altura = 0.2) => {
    for (const [x, z] of posiciones) {
      const s = silla(estilo);
      const angulo = z > 0 ? Math.PI : 0;
      s.position.set(x, 0, z);
      s.rotation.y = angulo;
      g.add(s);
      res.asientos.push({ x, z, angulo, altura });
    }
  };
  const ponerMantel = (ancho, fondo, alto) => {
    if (manteles) g.add(caja(ancho + 0.06, 0.03, fondo + 0.06, '#fbfaf6', 0, alto - 0.005, 0));
  };

  switch (tipo) {
    case 'mesa_2': {
      const mesa = pieza('table_small', { x: 0.5, y: 0.4, z: 0.5 }) ?? mesaCodigo(0.5, 0.5, estilo);
      g.add(mesa);
      ponerMantel(0.5, 0.5, 0.4);
      ponerSillas([[0, -0.36], [0, 0.36]]);
      res.alturaMesa = 0.41;
      break;
    }
    case 'mesa_4': case 'mesa_6': {
      const largo = A - 0.45;
      const mesa = pieza('table_medium_long', { x: largo, y: 0.4, z: 0.52 }) ?? mesaCodigo(largo, 0.52, estilo);
      g.add(mesa);
      ponerMantel(largo, 0.52, 0.4);
      const porLado = def.efectos.plazas / 2;
      const pos = [];
      for (let i = 0; i < porLado; i++) {
        const x = -largo / 2 + (largo / porLado) * (i + 0.5);
        pos.push([x, -0.38], [x, 0.38]);
      }
      ponerSillas(pos);
      res.alturaMesa = 0.41;
      break;
    }
    case 'mesa_terraza': {
      const mesa = pieza('table_round_A_small', { x: 0.95, y: 0.4, z: 0.5 }) ?? mesaCodigo(0.95, 0.5, estilo);
      g.add(mesa);
      ponerSillas([[-0.3, -0.38], [-0.3, 0.38], [0.3, -0.38], [0.3, 0.38]]);
      res.alturaMesa = 0.41;
      // Sombrilla
      g.add(cilindro(0.02, 1.25, '#e9e4da', 0, 0, 0));
      matLona ??= new THREE.MeshStandardMaterial({ map: texturaRayas(), side: THREE.DoubleSide, roughness: 0.9 });
      const lona = new THREE.Mesh(geoLona, matLona);
      lona.position.y = 1.32;
      lona.castShadow = true;
      g.add(lona);
      break;
    }
    case 'barra': {
      const mostrador = pieza('kitchencounter_straight_B', { x: A - 0.1, y: 0.5, z: 0.5 })
        ?? caja(A - 0.1, 0.5, 0.5, '#5a3620');
      mostrador.position.z = -0.2;
      g.add(mostrador);
      g.add(caja(A - 0.05, 0.04, 0.56, '#3a2416', 0, 0.5, -0.2));
      // botellas
      for (let i = 0; i < 4; i++) {
        g.add(cilindro(0.03, 0.14, ['#2f5a2f', '#7a2a2a', '#c8a23a', '#3a4a6a'][i], -0.6 + i * 0.12, 0.54, -0.32));
      }
      for (let i = 0; i < 3; i++) {
        const x = -0.6 + i * 0.6;
        const t = pieza('chair_stool', { x: 0.3 }) ?? cilindro(0.12, 0.22, '#2f2620');
        t.position.set(x, 0, 0.25);
        g.add(t);
        res.asientos.push({ x, z: 0.25, angulo: Math.PI, altura: 0.22 });
      }
      res.alturaMesa = 0.54;
      break;
    }
    case 'planta': g.add(plantaCodigo(null)); break;
    case 'maceta': {
      const p1 = plantaCodigo('#d8384a'); p1.position.set(-0.18, 0, -0.1); p1.scale.setScalar(0.8); g.add(p1);
      const p2 = plantaCodigo('#e85a8a'); p2.position.set(0.2, 0, 0.12); p2.scale.setScalar(0.7); g.add(p2);
      break;
    }
    case 'lampara': {
      g.add(pieza('lamp_standing', { y: 1.2 }) ?? (() => {
        const l = new THREE.Group();
        l.add(cilindro(0.12, 0.03, '#3a3a3a'));
        l.add(cilindro(0.02, 1.0, '#3a3a3a'));
        l.add(cilindro(0.16, 0.2, '#f4e2b0', 0, 1.0, 0, { emissive: '#f4c870', emissiveIntensity: 0.6 }));
        return l;
      })());
      res.luz = { x: 0, y: 1.05, z: 0 };
      break;
    }
    case 'vitrina': {
      const base = pieza('kitchencounter_straight_A', { x: A - 0.1, y: 0.42, z: 0.55 }) ?? caja(A - 0.1, 0.42, 0.55, '#8a5a34');
      g.add(base);
      const vidrio = new THREE.Mesh(geoCaja, material('#cfe9f0', {
        transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1, depthWrite: false,
      }));
      vidrio.scale.set(A - 0.2, 0.3, 0.45);
      vidrio.position.y = 0.42 + 0.15;
      g.add(vidrio);
      const tartas = ['#e8b0c0', '#f2d08a', '#7a4a2e', '#f4efe2', '#d86a6a'];
      for (let i = 0; i < 5; i++) {
        const x = -(A - 0.4) / 2 + ((A - 0.4) / 4) * i;
        g.add(cilindro(0.08, 0.08, tartas[i], x, 0.44, 0));
        g.add(esfera(0.02, '#c62828', x, 0.54, 0));
      }
      break;
    }
    case 'rincon_musica': {
      const alfombra = pieza('rug_rectangle_stripes_A', { x: 1.9, z: 1.9 }) ?? caja(1.9, 0.02, 1.9, '#8a3a3a');
      g.add(alfombra);
      // piano vertical
      const piano = new THREE.Group();
      piano.add(caja(1.0, 0.7, 0.35, '#1f1a17', 0, 0, 0, { roughness: 0.3 }));
      piano.add(caja(1.0, 0.04, 0.2, '#1f1a17', 0, 0.38, 0.27, { roughness: 0.3 }));
      piano.add(caja(0.92, 0.03, 0.12, '#f4f2ea', 0, 0.42, 0.25));
      piano.add(caja(0.5, 0.2, 0.25, '#2a221d', 0, 0, 0.6));
      piano.position.set(-0.3, 0, -0.6);
      g.add(piano);
      // tocadiscos
      const mueble = pieza('table_small', { x: 0.45, y: 0.4, z: 0.45 }) ?? mesaCodigo(0.45, 0.45, estilo);
      mueble.position.set(0.6, 0, 0.45);
      g.add(mueble);
      g.add(cilindro(0.15, 0.02, '#111111', 0.6, 0.41, 0.45));
      g.add(cilindro(0.05, 0.021, '#c0583a', 0.6, 0.41, 0.45));
      const cuadro = pieza('pictureframe_standing_A', { y: 0.25 });
      if (cuadro) { cuadro.position.set(-0.55, 0.72, -0.62); g.add(cuadro); }
      break;
    }
    case 'fogon': {
      g.add(pieza('stove_single', { x: 0.88, y: 0.52 }) ?? caja(0.88, 0.5, 0.88, '#3a3a3e'));
      const olla = pieza('pot_A_stew', { x: 0.42 }) ?? cilindro(0.16, 0.18, '#8a8f96');
      olla.position.set(0, 0.52, 0.02);
      g.add(olla);
      for (let i = 0; i < 3; i++) {
        const l = llama();
        l.position.set(-0.08 + i * 0.08, 0.52, 0.02);
        g.add(l); res.llamas.push(l);
      }
      break;
    }
    case 'paellera': {
      g.add(pieza('stove_multi', { x: A - 0.12, y: 0.52, z: 0.88 }) ?? caja(A - 0.12, 0.5, 0.88, '#3a3a3e'));
      const sarten = new THREE.Group();
      sarten.add(cilindro(0.38, 0.04, '#2a2a2e', 0, 0, 0, { metalness: 0.6, roughness: 0.4 }));
      sarten.add(cilindro(0.35, 0.045, '#e0a83a', 0, 0.005, 0));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        sarten.add(esfera(0.035, i % 2 ? '#d8584a' : '#6a8a3a', Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22));
      }
      sarten.position.set(0, 0.52, 0);
      g.add(sarten);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const l = llama();
        l.position.set(Math.cos(a) * 0.3, 0.47, Math.sin(a) * 0.3);
        g.add(l); res.llamas.push(l);
      }
      break;
    }
    case 'horno': {
      g.add(pieza('oven', { x: 0.88 }) ?? caja(0.88, 0.85, 0.88, '#4a4a50'));
      const brillo = caja(0.5, 0.25, 0.02, material('#ff8a3a', { emissive: '#ff5a10', emissiveIntensity: 1.5 }), 0, 0.22, 0.47);
      brillo.userData.esLlama = true;
      g.add(brillo); res.llamas.push(brillo);
      break;
    }
    case 'fregadero': {
      g.add(pieza('kitchencounter_sink', { x: 0.9 }) ?? caja(0.9, 0.5, 0.9, '#b8c0c6'));
      break;
    }
    case 'freidora': {
      g.add(caja(0.8, 0.5, 0.8, '#9aa0a6', 0, 0, 0, { metalness: 0.6, roughness: 0.35 }));
      g.add(caja(0.6, 0.02, 0.55, '#d9a23a', 0, 0.5, 0, { emissive: '#4a2a00', emissiveIntensity: 0.4 }));
      for (const x of [-0.15, 0.15]) {
        g.add(caja(0.24, 0.1, 0.3, '#c8ccd0', x, 0.5, 0, { metalness: 0.7, roughness: 0.3 }));
        g.add(caja(0.03, 0.03, 0.25, '#2a2a2a', x, 0.58, 0.25));
      }
      break;
    }
    case 'camara': {
      g.add(pieza('fridge_A', { x: 0.9, y: 1.15, z: B - 0.15 }) ?? caja(0.9, 1.15, B - 0.15, '#d6dde2'));
      break;
    }
    // ---- Exclusivos del prestigio (solo piezas hechas por código) ----
    case 'estatua': {
      const bronce = { metalness: 0.75, roughness: 0.35 };
      g.add(caja(0.5, 0.32, 0.5, '#d8d2c6', 0, 0, 0)); // pedestal de piedra
      g.add(caja(0.56, 0.05, 0.56, '#c8c0b2', 0, 0.32, 0));
      g.add(cilindro(0.1, 0.42, '#8a5a2b', 0, 0.37, 0, bronce)); // cuerpo
      g.add(caja(0.34, 0.08, 0.12, '#8a5a2b', 0, 0.7, 0, bronce)); // hombros
      const cabeza = esfera(0.09, '#8a5a2b', 0, 0.88, 0);
      cabeza.material = material('#8a5a2b', bronce);
      g.add(cabeza);
      g.add(caja(0.05, 0.28, 0.05, '#8a5a2b', 0.2, 0.62, 0.04, bronce)); // brazo con una sartén en alto
      g.add(cilindro(0.08, 0.02, '#6a4a2b', 0.2, 0.9, 0.04, bronce));
      break;
    }
    case 'trofeos': {
      // Armazón abierto por delante, con el cristal delante (antes era un bloque macizo y los trofeos quedaban dentro de la madera).
      const ancho = A - 0.15;
      g.add(caja(ancho, 0.95, 0.03, '#4a2c18', 0, 0, -0.295));
      for (const sx of [-1, 1]) g.add(caja(0.04, 0.95, 0.42, '#5a3620', sx * (ancho / 2 - 0.02), 0, -0.1));
      g.add(caja(ancho, 0.05, 0.42, '#5a3620', 0, 0, -0.1));
      g.add(caja(ancho, 0.05, 0.42, '#5a3620', 0, 0.9, -0.1));
      const vidrio = new THREE.Mesh(geoCaja, material('#cfe9f0', {
        transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.1, depthWrite: false,
      }));
      vidrio.scale.set(A - 0.25, 0.8, 0.04);
      vidrio.position.set(0, 0.5, 0.12);
      g.add(vidrio);
      const oro = { metalness: 0.85, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.25 };
      for (const [k, y] of [[0, 0.12], [1, 0.52]]) {
        g.add(caja(A - 0.3, 0.03, 0.34, '#3a2416', 0, y, -0.08)); // baldas
        for (let i = 0; i < 3; i++) {
          const x = -0.55 + i * 0.55 + k * 0.1;
          g.add(cilindro(0.04, 0.05, '#d9b25a', x, y + 0.03, -0.08, oro));
          g.add(cilindro(0.015, 0.1, '#d9b25a', x, y + 0.08, -0.08, oro));
          g.add(cilindro(0.07, 0.1, '#e8c25a', x, y + 0.18, -0.08, oro));
        }
      }
      break;
    }
    case 'lampara_cristal': {
      g.add(cilindro(0.16, 0.04, '#c9a03a', 0, 0, 0, { metalness: 0.8, roughness: 0.3 }));
      g.add(cilindro(0.025, 1.05, '#c9a03a', 0, 0.04, 0, { metalness: 0.8, roughness: 0.3 }));
      const cristal = { transparent: true, opacity: 0.75, roughness: 0.05, metalness: 0.2, emissive: '#bfe8ff', emissiveIntensity: 0.5 };
      g.add(cilindro(0.22, 0.03, '#c9a03a', 0, 1.08, 0, { metalness: 0.8, roughness: 0.3 }));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const lagrima = esfera(0.035, '#e6f6ff', Math.cos(a) * 0.2, 1.0 - (i % 2) * 0.05, Math.sin(a) * 0.2);
        lagrima.material = material('#e6f6ff', cristal);
        g.add(lagrima);
      }
      const centro = esfera(0.08, '#fff4d6', 0, 1.16, 0);
      centro.material = material('#fff4d6', { emissive: '#ffd890', emissiveIntensity: 1.2 });
      g.add(centro);
      res.luz = { x: 0, y: 1.1, z: 0 };
      break;
    }
    case 'fuente': {
      const piedra = '#cfc6b6';
      g.add(cilindro(0.85, 0.28, piedra, 0, 0, 0)); // pilón
      const agua = cilindro(0.76, 0.02, '#5aa8d0', 0, 0.26, 0, { transparent: true, opacity: 0.8, roughness: 0.05, metalness: 0.1 });
      g.add(agua);
      g.add(cilindro(0.12, 0.55, piedra, 0, 0.28, 0)); // columna
      g.add(cilindro(0.38, 0.06, piedra, 0, 0.8, 0)); // taza
      g.add(cilindro(0.32, 0.02, '#6ab8de', 0, 0.86, 0, { transparent: true, opacity: 0.8 }));
      g.add(esfera(0.08, piedra, 0, 0.95, 0));
      for (let i = 0; i < 6; i++) { // chorros
        const a = (i / 6) * Math.PI * 2;
        g.add(cilindro(0.015, 0.5, '#9fd8f0', Math.cos(a) * 0.36, 0.3, Math.sin(a) * 0.36, { transparent: true, opacity: 0.6 }));
      }
      break;
    }
    case 'piano_cola': {
      const negro = { roughness: 0.2, metalness: 0.2 };
      const cuerpo = new THREE.Group();
      cuerpo.add(caja(1.3, 0.22, 0.8, '#151212', 0, 0.55, -0.2, negro));
      cuerpo.add(caja(0.8, 0.22, 0.55, '#151212', 0.25, 0.55, 0.35, negro)); // la curva de la cola, por tramos
      cuerpo.add(caja(1.3, 0.05, 0.16, '#151212', 0, 0.62, 0.28, negro)); // atril y teclado
      cuerpo.add(caja(1.1, 0.03, 0.12, '#f4f2ea', 0, 0.58, 0.32));
      for (let i = 0; i < 7; i++) cuerpo.add(caja(0.04, 0.03, 0.07, '#111111', -0.45 + i * 0.15, 0.6, 0.3));
      for (const [x, z] of [[-0.55, -0.5], [0.55, -0.5], [0.4, 0.5]]) cuerpo.add(cilindro(0.05, 0.55, '#151212', x, 0, z, negro));
      const tapa = caja(1.2, 0.03, 0.75, '#1c1717', 0, 0, 0, negro); // tapa abierta
      tapa.position.set(0, 0.95, -0.35);
      tapa.rotation.x = -0.55;
      cuerpo.add(tapa);
      cuerpo.position.z = -0.1;
      g.add(cuerpo);
      const banqueta = caja(0.6, 0.06, 0.3, '#2a1d17', 0, 0.36, 0.75);
      g.add(banqueta);
      g.add(caja(0.5, 0.36, 0.22, '#1a1412', 0, 0, 0.75));
      break;
    }
    default:
      if (!construirDecoracion(tipo, g, res, A, B, estilo)) g.add(caja(A - 0.2, 0.4, B - 0.2, '#999999'));
  }
  return res;
}

/** Plato con comida para poner delante de un comensal. */
export function platoServido(semilla) {
  const nombres = ['food_dinner', 'stew_bowl'];
  const p = pieza(nombres[semilla % nombres.length], { x: 0.16 });
  if (p) return p;
  const g = new THREE.Group();
  g.add(cilindro(0.08, 0.015, '#f4f2ea'));
  g.add(esfera(0.035, ['#d8584a', '#e0a83a', '#6a8a3a'][semilla % 3], 0, 0.03, 0));
  return g;
}
