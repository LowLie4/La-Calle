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

/**
 * Construye un objeto. Devuelve:
 *  grupo: THREE.Group centrado en el origen (huella sin girar).
 *  asientos: [{ x, z, angulo, altura }] posiciones donde se sientan los clientes (orden de llenado).
 *  alturaMesa: altura de la superficie donde se sirven los platos (o null).
 *  llamas: mallas que se encienden cuando la cocina trabaja.
 *  luz: posición de una luz cálida (lámparas) o null.
 */
export function construirObjeto(tipo, { estilo = 'taberna', manteles = false } = {}) {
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
      const vitrina = caja(A - 0.15, 0.95, 0.42, '#5a3620', 0, 0, -0.1);
      g.add(vitrina);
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
      g.add(caja(A - 0.2, 0.4, B - 0.2, '#999999'));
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
