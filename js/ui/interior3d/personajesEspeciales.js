// Aspecto de los clientes especiales (docs/clientes-especiales.md): un cliente de siempre (con modelo o de código) con piezas
// hechas por código que lo distinguen (sombrero, gafas, trompeta, banda…) y un aro de color en el suelo. Los personajes con
// modelo comparten una sola textura para todo el cuerpo, así que no se les puede teñir la ropa: de ahí las piezas. Se animan con
// las funciones de siempre de personajes.js; el icono y la cara de contento o enfadado los pone cada vista encima.
import * as THREE from 'three';
import { crearPersonaje, material, sentar } from './personajes.js';
import { colgar, crearPersonajeModelo } from './personajesModelo.js';

const geo = {
  ala: new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20),
  copa: new THREE.CylinderGeometry(0.105, 0.125, 0.09, 16),
  boina: new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  visera: new THREE.BoxGeometry(0.17, 0.014, 0.1),
  casco: new THREE.SphereGeometry(0.175, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  borla: new THREE.SphereGeometry(0.035, 8, 6),
  lente: new THREE.TorusGeometry(0.038, 0.008, 6, 14),
  puente: new THREE.BoxGeometry(0.03, 0.008, 0.008),
  flor: new THREE.SphereGeometry(0.035, 8, 6),
  banda: new THREE.BoxGeometry(0.05, 0.27, 0.012),
  pecho: new THREE.BoxGeometry(0.19, 0.14, 0.02),
  mochila: new THREE.BoxGeometry(0.2, 0.2, 0.12),
  camara: new THREE.BoxGeometry(0.08, 0.055, 0.04),
  objetivo: new THREE.CylinderGeometry(0.02, 0.022, 0.03, 10),
  palo: new THREE.CylinderGeometry(0.009, 0.009, 0.2, 6),
  baston: new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6),
  movil: new THREE.BoxGeometry(0.045, 0.08, 0.01),
  caramelo: new THREE.CylinderGeometry(0.05, 0.05, 0.016, 16),
  libreta: new THREE.BoxGeometry(0.07, 0.095, 0.014),
  tubo: new THREE.CylinderGeometry(0.01, 0.01, 0.17, 8),
  campana: new THREE.ConeGeometry(0.048, 0.08, 14, 1, true),
  caja: new THREE.BoxGeometry(0.13, 0.11, 0.11),
  cinta: new THREE.BoxGeometry(0.135, 0.115, 0.022),
  gorroChef: new THREE.CylinderGeometry(0.13, 0.11, 0.13, 14),
  aro: new THREE.RingGeometry(0.2, 0.26, 28),
};

const malla = (g, color, extra) => {
  const m = new THREE.Mesh(g, material(color, extra));
  m.castShadow = true;
  return m;
};
/** Un grupo con piezas colocadas: [[malla, x, y, z, rx?, ry?, rz?], …]. */
function junta(...piezas) {
  const g = new THREE.Group();
  for (const [m, x, y, z, rx = 0, ry = 0, rz = 0] of piezas) {
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
  }
  return g;
}

// Piezas de cabeza (el origen, en lo alto de la cabeza) y de cara (en los ojos).
const sombrero = (color, cinta) => () => junta([malla(geo.ala, color), 0, 0, 0], [malla(geo.copa, color), 0, 0.045, 0], [malla(geo.ala, cinta), 0, 0.012, 0]).rotateX(-0.06);
const pamela = (color, flor) => () => { const g = sombrero(color, flor)(); g.children[0].scale.set(1.3, 1, 1.3); g.children[2].scale.set(0.66, 1.6, 0.66); g.add(junta([malla(geo.flor, flor), 0.12, 0.03, 0.07])); return g; };
const boina = (color) => () => { const m = malla(geo.boina, color); m.scale.set(1.08, 0.5, 1.08); return junta([m, 0.02, -0.02, 0, -0.1, 0, -0.12], [malla(geo.borla, color), 0.03, 0.055, 0]); };
const gorra = (color) => () => junta([malla(geo.copa, color), 0, 0.02, 0], [malla(geo.visera, color), 0, -0.01, 0.15]);
const gorroLana = (color, borla) => () => { const m = malla(geo.boina, color); return junta([m, 0, -0.05, 0], [malla(geo.borla, borla), 0, 0.11, 0]); };
const casco = (color) => () => junta([malla(geo.casco, color, { roughness: 0.35 }), 0, -0.1, 0], [malla(geo.visera, '#26262b'), 0, -0.03, 0.15]);
const lazo = (color) => () => junta([malla(geo.flor, color), -0.045, 0.01, 0.04], [malla(geo.flor, color), 0.045, 0.01, 0.04]);
const gorroChef = () => junta([malla(geo.gorroChef, '#f7f6f1'), 0, 0.05, 0]);
const gafas = (color) => () => junta([malla(geo.lente, color), -0.05, 0, 0], [malla(geo.lente, color), 0.05, 0, 0], [malla(geo.puente, color), 0, 0, 0]);
// Piezas de pecho y espalda (el origen, en el centro del cuerpo).
const banda = (color) => () => junta([malla(geo.banda, color), 0, 0.02, 0.112, 0, 0, 0.65]);
const chaleco = (color) => () => junta([malla(geo.pecho, color), 0, 0.03, 0.105]);
const mochila = (color, tapa) => () => junta([malla(geo.mochila, color), 0, 0.06, -0.16], [malla(geo.pecho, tapa), 0, 0.06, -0.225]);
const camara = () => junta([malla(geo.camara, '#26262b'), 0, 0, 0.13], [malla(geo.objetivo, '#5a6a7a'), 0, 0, 0.16, Math.PI / 2]);
const trompeta = () => junta([malla(geo.tubo, '#d9a521', { metalness: 0.6, roughness: 0.3 }), 0, 0.02, 0.16, Math.PI / 2], [malla(geo.campana, '#d9a521', { metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide }), 0, 0.02, 0.27, -Math.PI / 2]);
const regalo = () => junta([malla(geo.caja, '#c0392b'), 0, 0, 0.17], [malla(geo.cinta, '#f4d35e'), 0, 0, 0.17]);
// Lo que se lleva en la mano: va en el grupo del personaje, junto a la mano derecha (como la bandeja del camarero).
const libreta = () => junta([malla(geo.libreta, '#7a1f2b'), 0, 0, 0, -0.7]);
const baston = () => junta([malla(geo.baston, '#6b4423'), 0, -0.1, 0.03], [malla(geo.borla, '#8a5a2b'), 0, 0.055, 0.03]);
const movil = () => junta([malla(geo.palo, '#3a3a40'), 0, 0.05, 0.04, 0.6], [malla(geo.movil, '#e84a8a'), 0, 0.15, 0.1]);
const piruleta = () => junta([malla(geo.palo, '#f4f1ea'), 0, 0.02, 0.04], [malla(geo.caramelo, '#e84a5f'), 0, 0.14, 0.04, Math.PI / 2]);
const mapa = () => junta([malla(geo.libreta, '#e9dcae'), 0, 0, 0.03, -0.9]);

/**
 * Cada personaje, miembro a miembro del grupo: modelo del reparto, tamaño y piezas (cabeza, cara, cuerpo, mano). `aro`: su color.
 * Los modelos son los de los clientes de siempre (personajesModelo.js, REPARTO.cliente).
 */
export const ASPECTOS = {
  rosario: { aro: '#7a1f2b', gente: [{ modelo: 'female_e', cabeza: pamela('#2a2430', '#c0392b'), cara: gafas('#1a1a1e'), mano: libreta }] },
  anselmo: { aro: '#6b7a3a', gente: [{ modelo: 'male_c', cabeza: boina('#3b4252'), cara: gafas('#8a6a3a'), mano: baston }] },
  numerosa: { aro: '#e0802a', gente: [
    { modelo: 'male_a', cuerpo: mochila('#2f6fb0', '#f4d35e') }, { modelo: 'female_c', cabeza: sombrero('#e9dcae', '#2f8a5a') },
    { modelo: 'female_f', tamano: 0.72, cabeza: lazo('#e84a8a') }, { modelo: 'male_b', tamano: 0.64, cabeza: gorra('#c0392b') },
  ] },
  luna: { aro: '#e84a8a', gente: [{ modelo: 'female_b', cabeza: lazo('#b06ad4'), cara: gafas('#e84a8a'), mano: movil }] },
  toni: { aro: '#ffd23f', gente: [{ modelo: 'male_f', cabeza: casco('#ffd23f'), cuerpo: mochila('#c0392b', '#ffd23f') }] },
  lindqvist: { aro: '#2f6fb0', gente: [
    { modelo: 'male_e', cabeza: gorroLana('#2f6fb0', '#f4d35e'), cuerpo: camara }, { modelo: 'female_b', cabeza: gorroLana('#f4d35e', '#2f6fb0'), mano: mapa },
    { modelo: 'female_c', tamano: 0.74, cabeza: gorroLana('#f7f6f1', '#2f6fb0') },
  ] },
  enamorados: { aro: '#e8475f', gente: [{ modelo: 'female_f', cabeza: lazo('#e8475f'), cuerpo: banda('#f3b6c0') }, { modelo: 'male_c', cuerpo: chaleco('#2a2430') }] },
  nil: { aro: '#8ad1f0', gente: [{ modelo: 'male_b', tamano: 0.68, cabeza: gorra('#2f8a5a'), mano: piruleta }] },
  bruno: { aro: '#d9a521', gente: [{ modelo: 'male_e', cabeza: sombrero('#4a3a2e', '#d9a521'), cuerpo: trompeta }] },
  alcaldesa: { aro: '#5a3a8a', gente: [{ modelo: 'female_c', cuerpo: banda('#c0392b'), cara: gafas('#4a3a5a') }] },
  paco: { aro: '#c0392b', gente: [{ modelo: 'male_a', cabeza: gorra('#c0392b'), cara: gafas('#26262b'), mano: libreta }] },
  amparo: { aro: '#c84a9a', gente: [{ modelo: 'female_f', cabeza: pamela('#f3d9e6', '#c84a9a'), cuerpo: regalo }] },
  remedios: { aro: '#2f8a5a', gente: [{ modelo: 'female_e', cabeza: lazo('#2f8a5a'), cuerpo: chaleco('#7fb58a') }] },
  iker: { aro: '#f7f6f1', gente: [{ modelo: 'male_f', cabeza: gorroChef, cuerpo: chaleco('#f7f6f1') }] },
};

const semillaDe = (id, miembro) => id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) + miembro * 17;

/**
 * El miembro `n` (0: el primero) del grupo de ese personaje, con la misma interfaz que crearPersonaje. `conModelo`: con los
 * modelos cargados. userData.tamano: su escala (los niños), que hay que contar al sentarlos (sentarEspecial).
 */
export function crearEspecial(id, n = 0, conModelo = false) {
  const { aro, gente } = ASPECTOS[id] ?? { aro: '#ffd23f', gente: [{}] };
  const a = gente[Math.min(n, gente.length - 1)];
  const semilla = semillaDe(id, n);
  const p = conModelo ? crearPersonajeModelo('cliente', semilla, null, a.modelo ?? null) : crearPersonaje('cliente', semilla);
  // Mismas piezas sobre los dos tipos de personaje: cambia de dónde cuelgan y a qué altura queda el origen.
  const { cabeza, cuerpo } = p.userData;
  const poner = (hueso, pieza, pos, posCodigo) => {
    if (!pieza) return;
    const x = pieza();
    if (conModelo) { colgar(p, hueso, x, pos); return; }
    x.position.set(...posCodigo);
    (hueso === 'head' ? cabeza : cuerpo).add(x);
  };
  poner('head', a.cabeza, [0, 0.31, 0], [0, 0.13, 0]);
  poner('head', a.cara, [0, 0.16, 0.155], [0, 0.01, 0.15]);
  poner('torso', a.cuerpo, [0, 0.04, 0], [0, 0.11, 0]);
  if (a.mano) {
    const x = a.mano();
    x.position.set(-0.17, 0.27, 0.09);
    p.add(x);
  }
  const suelo = new THREE.Mesh(geo.aro, material(aro, { transparent: true, opacity: 0.75, depthWrite: false }));
  suelo.rotation.x = -Math.PI / 2;
  suelo.position.y = 0.015;
  p.add(suelo);
  const tamano = a.tamano ?? 1;
  p.scale.setScalar(tamano);
  Object.assign(p.userData, { especial: id, miembro: n, tamano, aro: suelo });
  return p;
}

/** Sienta a un especial: a los pequeños, contando con su escala, y sin el aro del suelo (quedaría bajo la silla). */
export function sentarEspecial(p, alturaAsiento) {
  p.userData.aro.visible = false;
  sentar(p, alturaAsiento / p.userData.tamano);
}
