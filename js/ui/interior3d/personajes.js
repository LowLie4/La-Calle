// Personajes «chibi» hechos por código: cabeza grande, cuerpo pequeño. Comparten geometrías y
// materiales para que haya muchos sin coste. Miran hacia +z.
// Son el respaldo de los personajes con modelo (personajesModelo.js): las funciones de animación de aquí
// sirven para los dos tipos y delegan en el módulo del modelo cuando el personaje lo es (userData.modelo).
import * as THREE from 'three';
import { COLOR_GORRO_ORO, sentarModelo, andarModelo, quietoModelo, comensalModelo, poseModelo } from './personajesModelo.js';

const ROPA = ['#4a6fa5', '#c0583a', '#6b7a3a', '#8a5a9a', '#d9a23a', '#3a8a8a', '#7a4a24', '#a53a4a', '#e07a8a', '#5a7a9a'];
const PIEL = ['#f1d2b4', '#e8c4a0', '#d3a27c', '#b47c57', '#8d5a3b', '#f6dcc4'];
const PELO = ['#2b1d14', '#4a2f1d', '#7a4a24', '#c89a52', '#1a1a1a', '#9a3a20', '#d8d0c0'];
const PANTALON = ['#2f3a4a', '#3a3530', '#4a4f5a', '#5a4a3a'];

const geo = {
  cabeza: new THREE.SphereGeometry(0.15, 16, 12),
  pelo: new THREE.SphereGeometry(0.158, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  cuerpo: new THREE.CapsuleGeometry(0.1, 0.12, 4, 10),
  pierna: new THREE.CapsuleGeometry(0.04, 0.1, 3, 6),
  brazo: new THREE.CapsuleGeometry(0.032, 0.1, 3, 6),
  ojo: new THREE.SphereGeometry(0.018, 6, 4),
  delantal: new THREE.BoxGeometry(0.17, 0.16, 0.02),
  gorroBase: new THREE.CylinderGeometry(0.1, 0.1, 0.1, 12),
  gorroCopa: new THREE.SphereGeometry(0.13, 12, 8),
  bandeja: new THREE.CylinderGeometry(0.11, 0.11, 0.015, 14),
  vaso: new THREE.CylinderGeometry(0.02, 0.018, 0.06, 8),
  chaleco: new THREE.BoxGeometry(0.2, 0.15, 0.022),
  gorraCopa: new THREE.CylinderGeometry(0.11, 0.12, 0.05, 12),
  gorraVisera: new THREE.BoxGeometry(0.15, 0.01, 0.09),
  cartonCaja: new THREE.BoxGeometry(0.2, 0.13, 0.15),
};

const materiales = new Map();
export function material(color, extra = {}) {
  const clave = color + JSON.stringify(extra);
  if (!materiales.has(clave)) materiales.set(clave, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
  return materiales.get(clave);
}

function malla(g, m) {
  const x = new THREE.Mesh(g, m);
  x.castShadow = true;
  return x;
}

/**
 * Crea un personaje. tipo: 'cliente' | 'camarero' | 'cocinero' | 'cajero' | 'reponedor' (los dos últimos, del comercio). semilla elige colores.
 * gorroDeOro: el cocinero lleva el gorro dorado («Equipo de oro», del árbol de prestigio); solo se nota con el uniforme de siempre.
 * Devuelve un grupo con userData { piernas, brazos, cuerpo, cabeza, bandeja } para animarlo.
 */
export function crearPersonaje(tipo, semilla = 0, colorUniforme = null, gorroDeOro = false) {
  const g = new THREE.Group();
  const s = Math.abs(semilla) * 7919;
  const piel = material(PIEL[s % PIEL.length]);
  // colorUniforme (aspecto del local): la ropa del personal de sala y de cocina, y el gorro del cocinero.
  const personal = tipo === 'camarero' || tipo === 'cocinero';
  const tienda = tipo === 'cajero' || tipo === 'reponedor'; // personal del comercio: vestido de camarero, con chaleco y gorra
  const ropa = material(personal && colorUniforme ? colorUniforme : tipo === 'camarero' || tienda ? '#222226' : tipo === 'cocinero' ? '#f6f6f2' : ROPA[(s >> 2) % ROPA.length]);
  const pantalon = material(tipo === 'cocinero' ? '#3a3a40' : PANTALON[(s >> 4) % PANTALON.length]);
  const pelo = material(PELO[(s >> 6) % PELO.length]);

  const cuerpo = new THREE.Group();
  cuerpo.position.y = 0.2;
  g.add(cuerpo);

  const piernas = [];
  for (const lado of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(lado * 0.05, 0.02, 0);
    const m = malla(geo.pierna, pantalon);
    m.position.y = -0.09;
    p.add(m);
    cuerpo.add(p);
    piernas.push(p);
  }
  const torso = malla(geo.cuerpo, ropa);
  torso.position.y = 0.13;
  cuerpo.add(torso);
  const brazos = [];
  for (const lado of [-1, 1]) {
    const b = new THREE.Group();
    b.position.set(lado * 0.125, 0.2, 0);
    const m = malla(geo.brazo, ropa);
    m.position.y = -0.06;
    b.add(m);
    const mano = malla(geo.ojo, piel);
    mano.scale.setScalar(1.6);
    mano.position.y = -0.13;
    b.add(mano);
    b.rotation.z = lado * 0.15;
    cuerpo.add(b);
    brazos.push(b);
  }
  if (tipo === 'camarero') {
    const d = malla(geo.delantal, material('#f4f1ea'));
    d.position.set(0, 0.06, 0.1);
    cuerpo.add(d);
  }

  const cabeza = new THREE.Group();
  cabeza.position.y = 0.42;
  cuerpo.add(cabeza);
  cabeza.add(malla(geo.cabeza, piel));
  const p = malla(geo.pelo, pelo);
  p.rotation.x = -0.35;
  cabeza.add(p);
  for (const lado of [-1, 1]) {
    const o = new THREE.Mesh(geo.ojo, material('#1a1410'));
    o.position.set(lado * 0.05, 0.0, 0.138);
    cabeza.add(o);
  }
  if (tipo === 'cocinero') {
    const matGorro = material(colorUniforme ?? (gorroDeOro ? COLOR_GORRO_ORO : '#ffffff'));
    const base = malla(geo.gorroBase, matGorro);
    base.position.y = 0.14;
    cabeza.add(base);
    const copa = malla(geo.gorroCopa, matGorro);
    copa.position.y = 0.23;
    copa.scale.set(1, 0.7, 1);
    cabeza.add(copa);
  }

  let bandeja = null;
  if (tienda) {
    const color = material(colorUniforme ?? (tipo === 'cajero' ? '#2f6fb0' : '#e0802a'));
    const chaleco = malla(geo.chaleco, color);
    chaleco.position.set(0, 0.1, 0.1);
    cuerpo.add(chaleco);
    const copa = malla(geo.gorraCopa, color);
    copa.position.y = 0.15;
    const visera = malla(geo.gorraVisera, color);
    visera.position.set(0, 0.125, 0.12);
    cabeza.add(copa, visera);
  }
  if (tipo === 'reponedor') { // la caja de género que lleva en brazos (visible solo mientras la lleva)
    bandeja = new THREE.Group();
    bandeja.add(malla(geo.cartonCaja, material('#b98a54')));
    bandeja.position.set(0, 0.3, 0.2);
    bandeja.visible = false;
    cuerpo.add(bandeja);
  }
  if (tipo === 'camarero') {
    bandeja = new THREE.Group();
    bandeja.add(malla(geo.bandeja, material('#b8bcc2', { metalness: 0.5, roughness: 0.4 })));
    const v1 = malla(geo.vaso, material('#e9a23a'));
    v1.position.set(0.04, 0.035, 0);
    const v2 = malla(geo.vaso, material('#8a1f2a'));
    v2.position.set(-0.04, 0.035, 0.02);
    bandeja.add(v1, v2);
    bandeja.position.set(0.15, 0.3, 0.08);
    cuerpo.add(bandeja);
  }

  g.userData = { piernas, brazos, cuerpo, cabeza, bandeja, fase: (s % 100) / 16 };
  return g;
}

/** Postura sentada: baja el cuerpo hasta la altura del asiento y adelanta las piernas. */
export function sentar(p, alturaAsiento) {
  if (p.userData.modelo) { sentarModelo(p, alturaAsiento); return; }
  const { cuerpo, piernas, brazos } = p.userData;
  cuerpo.position.y = alturaAsiento + 0.03;
  for (const pi of piernas) pi.rotation.x = -Math.PI / 2;
  for (const b of brazos) b.rotation.x = -0.9;
}

/** Animación de andar (t en segundos). */
export function animarAndar(p, t) {
  if (p.userData.modelo) { andarModelo(p, t); return; }
  const { piernas, brazos, cuerpo, fase } = p.userData;
  const a = Math.sin((t + fase) * 11);
  piernas[0].rotation.x = a * 0.6;
  piernas[1].rotation.x = -a * 0.6;
  brazos[0].rotation.x = -a * 0.5;
  if (!p.userData.bandeja?.visible) brazos[1].rotation.x = a * 0.5;
  else brazos[1].rotation.x = -1.2;
  cuerpo.position.y = 0.2 + Math.abs(a) * 0.02;
}

/** De pie, quieto o cocinando: un pequeño balanceo. */
export function animarQuieto(p, t, cocinando = false) {
  if (p.userData.modelo) { quietoModelo(p, t, cocinando); return; }
  const { piernas, brazos, cuerpo, cabeza, fase } = p.userData;
  piernas[0].rotation.x = 0; piernas[1].rotation.x = 0;
  cuerpo.position.y = 0.2;
  if (cocinando) {
    brazos[0].rotation.x = -1.1 + Math.sin((t + fase) * 7) * 0.25;
    brazos[1].rotation.x = -1.0 + Math.cos((t + fase) * 5) * 0.2;
    cabeza.rotation.x = 0.25;
  } else {
    brazos[0].rotation.x = 0;
    if (!p.userData.bandeja?.visible) brazos[1].rotation.x = 0;
    cabeza.rotation.x = 0;
  }
  cabeza.rotation.y = Math.sin((t + fase) * 0.9) * 0.25;
}

/** Comensal sentado: gesticula y mira a su alrededor de vez en cuando. */
export function animarComensal(p, t) {
  if (p.userData.modelo) { comensalModelo(p, t); return; }
  const { brazos, cabeza, fase } = p.userData;
  cabeza.rotation.y = Math.sin((t + fase) * 0.7) * 0.4;
  cabeza.rotation.x = 0.15 + Math.sin((t + fase) * 1.3) * 0.08;
  brazos[1].rotation.x = -0.9 + Math.max(0, Math.sin((t + fase) * 2.1)) * 0.5;
}

/**
 * Poses del comercio. pose: 'escanear' (cajero), 'buscar' (cliente que elige género con el brazo estirado),
 * 'colocar' (reponedor, manos arriba) o 'empujar' (andando con el carro). Con modelo, ver poseModelo.
 */
export function animarPose(p, pose, t) {
  if (p.userData.modelo) { poseModelo(p, pose, t); return; }
  const { piernas, brazos, cuerpo, cabeza, fase } = p.userData;
  const f = t + fase;
  if (pose === 'empujar') {
    animarAndar(p, t);
    brazos[0].rotation.x = -1.2; brazos[1].rotation.x = -1.2;
    return;
  }
  piernas[0].rotation.x = 0; piernas[1].rotation.x = 0;
  cuerpo.position.y = 0.2;
  if (pose === 'escanear') {
    brazos[0].rotation.x = -0.6;
    brazos[1].rotation.x = -0.9 - Math.max(0, Math.sin(f * 4.2)) * 0.5;
    cabeza.rotation.x = 0.3;
    cabeza.rotation.y = Math.sin(f * 0.8) * 0.15;
  } else if (pose === 'buscar') {
    brazos[0].rotation.x = 0;
    brazos[1].rotation.x = -1.5 + Math.sin(f * 2.4) * 0.12;
    cabeza.rotation.x = -0.12;
    cabeza.rotation.y = Math.sin(f * 1.1) * 0.3;
  } else { // colocar
    brazos[0].rotation.x = -1.3 + Math.sin(f * 3) * 0.1;
    brazos[1].rotation.x = -1.3 + Math.sin(f * 3 + 1) * 0.1;
    cabeza.rotation.x = -0.2;
  }
}
