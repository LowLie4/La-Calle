// Personajes con modelo y animaciones (glTF CC0, ver ASSETS.md). Cada personaje es una copia
// (SkeletonUtils.clone) de una plantilla con su propio AnimationMixer; geometrías, materiales y clips se
// comparten entre todos. Miran hacia +z, como los chibi de código (personajes.js), que siguen siendo el
// respaldo mientras cargan, si fallan o con calidad «baja».
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as clonarConEsqueleto } from 'three/addons/utils/SkeletonUtils.js';

const CARPETA = 'kenney-mini-characters';
/** Qué modelos lleva cada papel. Los del personal llevan ropa de trabajo (traje oscuro o chaqueta blanca). */
export const REPARTO = {
  cliente: ['male_a', 'male_b', 'male_c', 'male_e', 'male_f', 'female_b', 'female_c', 'female_e', 'female_f'],
  camarero: ['male_d', 'female_d'],
  cocinero: ['cocinero_male', 'cocinero_female'], // male_e y female_b con la ropa en blanco (ver ASSETS.md)
};
const ALTO = 0.66; // de pie, en casillas; algo menos que los chibi de código (~0,77) porque la cabeza es mayor
const GROSOR_MUSLO = 0.055; // de la articulación de la cadera a la parte de abajo del muslo, ya escalado
const HUESOS = ['root', 'leg-left', 'leg-right', 'torso', 'arm-left', 'arm-right', 'head'];
const RETOCADOS = ['head', 'arm-right']; // huesos a los que se añade un giro por código tras la animación

const plantillas = new Map(); // nombre → { escena, minY, alto } (medidas sin escalar)
let clips = null; // nombre → AnimationClip (completos: todas las pistas de todos los huesos)
let escala = 1;
let caderaSentado = 0; // altura de la cadera sobre los pies con la postura «sit», sin escalar
let carga = null;

/** Carga modelos y animaciones (una sola vez). Resuelve con true si se pueden usar; nunca rechaza. */
export function cargarPersonajes(base) {
  carga ??= (async () => {
    const cargador = new GLTFLoader();
    cargador.setMeshoptDecoder(MeshoptDecoder);
    const ruta = `${base}modelos/${CARPETA}/`;
    const nombres = [...new Set(Object.values(REPARTO).flat())];
    const [anim, ...modelos] = await Promise.all([
      cargador.loadAsync(`${ruta}animaciones.glb`),
      ...nombres.map((n) => cargador.loadAsync(`${ruta}${n}.glb`)),
    ]);
    let materialComun = null; // todos usan la misma textura de paleta: un solo material para todos
    modelos.forEach((gltf, i) => {
      const escena = gltf.scene;
      escena.traverse((o) => {
        if (!o.isMesh) return;
        materialComun ??= o.material;
        o.material = materialComun;
        o.frustumCulled = false; // la caja de una malla con esqueleto no sigue a la animación
      });
      escena.updateMatrixWorld(true);
      const caja = new THREE.Box3().setFromObject(escena, true);
      plantillas.set(nombres[i], { escena, minY: caja.min.y, alto: caja.max.y - caja.min.y });
    });
    materialComun.side = THREE.FrontSide; // doble cara no hace falta y ahorra fragmentos
    // Escala común (la del primer cliente) para que el pelo o la gorra no cambien el tamaño del cuerpo.
    escala = ALTO / plantillas.get(REPARTO.cliente[0]).alto;
    clips = prepararClips(anim.animations, plantillas.get(REPARTO.cliente[0]).escena);
    caderaSentado = medirCadera(plantillas.get(REPARTO.cliente[0]));
    return true;
  })().catch((e) => {
    console.info('Personajes: se usan los de código.', e?.message ?? e);
    plantillas.clear();
    clips = null;
    return false;
  });
  return carga;
}

export function personajesListos() {
  return clips !== null;
}

/**
 * Deja cada clip con pistas para todos los huesos (las que faltan, fijas en la postura de reposo): así un
 * cambio de clip nunca deja un hueso en la postura del anterior.
 * Añade clips compuestos: andar y estar quieto con el brazo derecho sujetando la bandeja.
 */
function prepararClips(originales, escena) {
  const reposo = {};
  escena.traverse((o) => { if (HUESOS.includes(o.name)) reposo[o.name] = o; });
  const completar = (clip) => {
    const pistas = [...clip.tracks];
    for (const h of HUESOS) {
      if (!pistas.some((p) => p.name === `${h}.quaternion`)) {
        pistas.push(new THREE.QuaternionKeyframeTrack(`${h}.quaternion`, [0], reposo[h].quaternion.toArray()));
      }
    }
    if (!pistas.some((p) => p.name === 'root.position')) {
      pistas.push(new THREE.VectorKeyframeTrack('root.position', [0], reposo.root.position.toArray()));
    }
    return new THREE.AnimationClip(clip.name, clip.duration, pistas);
  };
  const de = (n) => originales.find((c) => c.name === n);
  const res = {};
  for (const c of originales) res[c.name] = completar(c);
  const brazoBandeja = de('holding-right').tracks.filter((p) => p.name.startsWith('arm-right.'));
  const conBandeja = (nombre, base) => new THREE.AnimationClip(nombre, base.duration,
    [...base.tracks.filter((p) => !p.name.startsWith('arm-right.')), ...brazoBandeja.map((p) => p.clone())]);
  res['walk-tray'] = conBandeja('walk-tray', res.walk);
  res['idle-tray'] = conBandeja('idle-tray', res.idle);
  return res;
}

/** Altura de la cadera (sobre los pies) en la postura sentada, sin escalar. */
function medirCadera(plantilla) {
  const copia = clonarConEsqueleto(plantilla.escena);
  const mezclador = new THREE.AnimationMixer(copia);
  mezclador.clipAction(clips.sit).play();
  mezclador.update(clips.sit.duration);
  copia.updateMatrixWorld(true);
  const pierna = copia.getObjectByName('leg-left');
  return pierna.getWorldPosition(new THREE.Vector3()).y - plantilla.minY;
}

/** Elige un modelo del papel de forma estable a partir de la semilla. */
function modeloPara(tipo, semilla) {
  const lista = REPARTO[tipo] ?? REPARTO.cliente;
  let h = Math.imul(Math.floor(semilla) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return lista[((h ^ (h >>> 16)) >>> 0) % lista.length];
}

const matBlanco = new THREE.MeshStandardMaterial({ color: '#f7f6f1', roughness: 0.85 });
const matDelantal = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.9 });
const matBandeja = new THREE.MeshStandardMaterial({ color: '#b8bcc2', metalness: 0.5, roughness: 0.4 });
const matVaso1 = new THREE.MeshStandardMaterial({ color: '#e9a23a', roughness: 0.6 });
const matVaso2 = new THREE.MeshStandardMaterial({ color: '#8a1f2a', roughness: 0.6 });
// Uniformes del aspecto del local (datos/apariencia.js): un material por color, compartido entre todos (el catálogo es cerrado).
// El modelo de los personajes usa una sola textura de paleta para todo el cuerpo, así que no se puede teñir solo la
// camiseta sin teñir también la piel o el pelo: lo que se tiñe son las piezas hechas por código (gorro y delantal).
const matsUniforme = new Map();
function matUniforme(color) {
  if (!matsUniforme.has(color)) matsUniforme.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  return matsUniforme.get(color);
}
const geo = {
  gorroBase: new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12),
  gorroCopa: new THREE.SphereGeometry(0.15, 12, 8),
  delantal: new THREE.BoxGeometry(0.2, 0.15, 0.02),
  bandeja: new THREE.CylinderGeometry(0.11, 0.11, 0.015, 14),
  vaso: new THREE.CylinderGeometry(0.02, 0.018, 0.06, 8),
};

/**
 * Engancha una pieza hecha por código a un hueso con medidas del mundo (casillas): compensa la escala del
 * modelo. pos en casillas respecto al hueso.
 */
function enganchar(hueso, pieza, pos) {
  const s = 1 / escala;
  pieza.scale.multiplyScalar(s);
  pieza.position.set(pos[0] * s, pos[1] * s, pos[2] * s);
  hueso.add(pieza);
  return pieza;
}

function malla(g, m) {
  const x = new THREE.Mesh(g, m);
  x.castShadow = true;
  return x;
}

/**
 * Crea un personaje con modelo. Devuelve un grupo con la misma interfaz que crearPersonaje de personajes.js
 * (userData.bandeja para los camareros) más userData.modelo = true. Lo animan sentar/animar* de personajes.js.
 * colorUniforme (opcional, del aspecto del local): tiñe el gorro y el delantal del cocinero y el delantal del camarero.
 */
export function crearPersonajeModelo(tipo, semilla = 0, colorUniforme = null) {
  const nombre = modeloPara(tipo, semilla);
  const plantilla = plantillas.get(nombre);
  const g = new THREE.Group();
  const cuerpo = clonarConEsqueleto(plantilla.escena);
  cuerpo.scale.setScalar(escala);
  cuerpo.position.y = -plantilla.minY * escala;
  g.add(cuerpo);
  const huesos = {};
  cuerpo.traverse((o) => { if (HUESOS.includes(o.name)) huesos[o.name] = o; });

  if (tipo === 'cocinero') {
    const matGorro = colorUniforme ? matUniforme(colorUniforme) : matBlanco;
    const base = malla(geo.gorroBase, matGorro);
    const copa = malla(geo.gorroCopa, matGorro);
    const gorro = new THREE.Group();
    gorro.add(base, copa);
    base.position.y = 0.05;
    copa.position.y = 0.13;
    copa.scale.set(1, 0.75, 1);
    enganchar(huesos.head, gorro, [0, 0.31, 0]);
  }
  if (tipo === 'camarero' || tipo === 'cocinero') {
    enganchar(huesos.torso, malla(geo.delantal, colorUniforme ? matUniforme(colorUniforme) : matDelantal), [0, 0.03, 0.105]);
  }
  let bandeja = null;
  if (tipo === 'camarero') {
    bandeja = new THREE.Group();
    bandeja.add(malla(geo.bandeja, matBandeja));
    const v1 = malla(geo.vaso, matVaso1);
    v1.position.set(0.04, 0.035, 0);
    const v2 = malla(geo.vaso, matVaso2);
    v2.position.set(-0.04, 0.035, 0.02);
    bandeja.add(v1, v2);
    // La bandeja va en el mundo del personaje (no en el hueso) para que quede horizontal aunque el brazo se mueva.
    bandeja.position.set(-0.17, 0.42, 0.12);
    g.add(bandeja);
  }

  const mezclador = new THREE.AnimationMixer(cuerpo);
  const s = Math.abs(semilla) * 7919;
  // Postura que dejó el mezclador en los huesos que se retocan por código (ver reproducir).
  const posturaMezclador = Object.fromEntries(RETOCADOS.map((h) => [h, huesos[h].quaternion.clone()]));
  g.userData = {
    modelo: true, nombre, cuerpo, huesos, bandeja, mezclador, acciones: {}, actual: null, ultimoT: null, posturaMezclador,
    fase: (s % 100) / 100, alturaPie: cuerpo.position.y, rapidez: 0.92 + ((s >> 5) % 17) / 100,
  };
  return g;
}

/** Pone un clip (con un fundido corto si cambia) y avanza el mezclador hasta el instante t. */
function reproducir(p, clip, t) {
  const u = p.userData;
  if (u.actual !== clip) {
    let accion = u.acciones[clip];
    if (!accion) {
      accion = u.mezclador.clipAction(clips[clip]);
      u.acciones[clip] = accion;
    }
    const previa = u.actual ? u.acciones[u.actual] : null;
    accion.reset();
    accion.time = u.fase * clips[clip].duration; // desfase: no todos se mueven a la vez
    accion.timeScale = u.rapidez;
    accion.play();
    if (previa && u.ultimoT !== null) accion.crossFadeFrom(previa, 0.2, false);
    else if (previa) previa.stop();
    u.actual = clip;
  }
  const dt = u.ultimoT === null ? 0 : Math.min(0.1, Math.max(0, t - u.ultimoT));
  u.ultimoT = t;
  // El mezclador solo escribe un hueso cuando su valor animado cambia: antes de avanzarlo se deshacen los
  // giros añadidos por código en el fotograma anterior para que no se acumulen.
  for (const h of RETOCADOS) u.huesos[h].quaternion.copy(u.posturaMezclador[h]);
  u.mezclador.update(dt);
  for (const h of RETOCADOS) u.posturaMezclador[h].copy(u.huesos[h].quaternion);
}

/** Postura sentada: la parte de abajo del muslo a la altura del asiento. */
export function sentarModelo(p, alturaAsiento) {
  const u = p.userData;
  u.cuerpo.position.y = u.alturaPie + alturaAsiento + GROSOR_MUSLO - caderaSentado * escala;
}

export function andarModelo(p, t) {
  p.userData.cuerpo.position.y = p.userData.alturaPie;
  reproducir(p, p.userData.bandeja?.visible ? 'walk-tray' : 'walk', t);
}

export function quietoModelo(p, t, cocinando = false) {
  const u = p.userData;
  u.cuerpo.position.y = u.alturaPie;
  if (cocinando) {
    // Alterna las dos manos cada pocos segundos, como si removiera y emplatara.
    const mano = Math.floor((t + u.fase * 7) / 2.7) % 2 ? 'interact-left' : 'interact-right';
    reproducir(p, mano, t);
    u.huesos.head.rotateX(0.25); // mira a los fuegos
  } else {
    reproducir(p, u.bandeja?.visible ? 'idle-tray' : 'idle', t);
    u.huesos.head.rotateY(Math.sin((t + u.fase * 9) * 0.9) * 0.25);
  }
}

/** Comensal: sentado, mira a su alrededor y de vez en cuando se lleva el tenedor a la boca. */
export function comensalModelo(p, t) {
  const u = p.userData;
  reproducir(p, 'sit', t);
  const f = t + u.fase * 11;
  u.huesos.head.rotateY(Math.sin(f * 0.7) * 0.45);
  u.huesos.head.rotateX(0.12 + Math.sin(f * 1.3) * 0.06);
  // Brazo derecho: sube a ratos (comer) y vuelve a la mesa.
  const comer = Math.max(0, Math.sin(f * 1.9)) ** 2;
  u.huesos['arm-right'].rotateX(-0.25 - comer * 0.9);
}
