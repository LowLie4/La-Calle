// Coches, motos y bicis que pasan por la calzada de la calle en 3D (las reglas, en trafico.js). Tres modelos de coche
// originales (sedán, furgoneta y utilitario) más una moto y una bici; sentidos opuestos por carriles distintos, sin pasar
// unos por encima de otros, y frenan antes del paso de peatones si hay gente cruzando. Cada modelo son tres mallas con las
// geometrías compartidas (la pintura, que lleva el color del coche; los detalles, con colores por vértice, y las luces, que
// brillan de noche) y una capa de nieve opcional. Los vehículos se reutilizan (piscina): no se crea nada por fotograma.
// Es parte visual: puede usar Math.random.
import * as THREE from 'three';
import { crearConstructorPorColores } from './geometriaPorColores.js';
import {
  MODELOS_VEHICULO, carrilZ, elegirModelo, velocidadMaxima, delanteDe, velocidadObjetivo, avanzarVelocidad, puedeAparecer, vehiculosObjetivo,
} from './trafico.js';

const COLORES_COCHE = ['#c0583a', '#2f5d8a', '#e9e4da', '#3f6e4e', '#d9a23a', '#4a4a50', '#8a2f5a', '#2f8a8a'];
const COLORES_MOTO = ['#c02a1e', '#1f4d8a', '#e0b030'];
const COLORES_BICI = ['#c0392b', '#2f7fb8', '#4a9a4a'];
const CRISTAL = '#2d3a48';
const GOMA = '#1d1d1d';
// Dónde y de qué tamaño va la capa de nieve en el techo de cada modelo: [x, techo, largo, ancho].
const TECHO = { sedan: [-0.1, 0.74, 0.74, 0.6], furgoneta: [-0.32, 1.04, 1.25, 0.78], utilitario: [-0.05, 0.705, 0.7, 0.58] };

/** Las tres mallas (pintura, detalle, luces) de un modelo, como geometrías con colores por vértice. */
function geometriasDe(modelo) {
  const p = crearConstructorPorColores();
  const d = crearConstructorPorColores();
  const l = crearConstructorPorColores();
  const blanco = '#ffffff';
  const rueda = (x, y, z, diam, ancho = 0.1) => d.cilindro(x, y, z, diam, ancho, GOMA, Math.PI / 2, 0, 0);
  if (modelo === 'sedan') {
    p.caja(0, 0.3, 0, 1.5, 0.32, 0.72, blanco);
    p.caja(-0.1, 0.72, 0, 0.74, 0.04, 0.6, blanco);
    d.caja(-0.1, 0.58, 0, 0.8, 0.26, 0.64, CRISTAL);
    for (const x of [-0.48, 0.48]) for (const z of [-0.36, 0.36]) rueda(x, 0.15, z, 0.3);
    d.caja(0.76, 0.2, 0, 0.05, 0.08, 0.7, '#2a2a2a');
    d.caja(-0.76, 0.2, 0, 0.05, 0.08, 0.7, '#2a2a2a');
    for (const z of [-0.22, 0.22]) l.caja(0.76, 0.34, z, 0.04, 0.08, 0.16, '#fff6d8');
    for (const z of [-0.24, 0.24]) l.caja(-0.76, 0.34, z, 0.04, 0.08, 0.14, '#c02a1e');
  } else if (modelo === 'furgoneta') {
    p.caja(0, 0.3, 0, 1.95, 0.2, 0.76, blanco);
    p.caja(-0.32, 0.72, 0, 1.25, 0.64, 0.78, blanco);
    p.caja(0.55, 0.52, 0, 0.62, 0.44, 0.76, blanco);
    p.caja(0.86, 0.4, 0, 0.3, 0.2, 0.74, blanco);
    d.caja(0.62, 0.64, 0, 0.5, 0.2, 0.77, CRISTAL);
    for (const x of [-0.62, 0.66]) for (const z of [-0.38, 0.38]) rueda(x, 0.17, z, 0.34);
    d.caja(1.0, 0.24, 0, 0.05, 0.08, 0.76, '#2a2a2a');
    d.caja(-0.96, 0.26, 0, 0.05, 0.1, 0.78, '#2a2a2a');
    for (const z of [-0.25, 0.25]) l.caja(1.01, 0.4, z, 0.04, 0.08, 0.16, '#fff6d8');
    for (const z of [-0.3, 0.3]) l.caja(-0.96, 0.45, z, 0.04, 0.12, 0.1, '#c02a1e');
  } else if (modelo === 'utilitario') {
    p.caja(0, 0.28, 0, 1.25, 0.3, 0.68, blanco);
    p.caja(-0.05, 0.55, 0, 0.74, 0.26, 0.62, blanco);
    p.caja(-0.05, 0.69, 0, 0.7, 0.03, 0.58, blanco);
    d.caja(-0.05, 0.57, 0, 0.76, 0.16, 0.64, CRISTAL);
    for (const x of [-0.4, 0.4]) for (const z of [-0.34, 0.34]) rueda(x, 0.14, z, 0.28);
    d.caja(0.63, 0.18, 0, 0.05, 0.08, 0.66, '#2a2a2a');
    for (const z of [-0.2, 0.2]) l.caja(0.63, 0.32, z, 0.04, 0.08, 0.14, '#fff6d8');
    for (const z of [-0.22, 0.22]) l.caja(-0.63, 0.32, z, 0.04, 0.08, 0.12, '#c02a1e');
  } else if (modelo === 'moto') {
    p.caja(0.05, 0.42, 0, 0.4, 0.16, 0.14, blanco);
    for (const x of [-0.38, 0.38]) rueda(x, 0.17, 0, 0.34, 0.08);
    d.caja(0.34, 0.4, 0, 0.04, 0.42, 0.04, '#333333', 0, 0, 0.3);
    d.caja(0.3, 0.63, 0, 0.04, 0.04, 0.4, '#222222');
    d.caja(-0.14, 0.5, 0, 0.3, 0.06, 0.14, '#222222');
    d.caja(-0.1, 0.78, 0, 0.18, 0.34, 0.24, '#3a5a8a', 0, 0, -0.12);
    d.esfera(-0.02, 1.04, 0, 0.2, 0.2, 0.2, '#e8e0d0');
    for (const z of [-0.14, 0.14]) d.caja(0.0, 0.54, z, 0.3, 0.14, 0.08, '#2a2a3a');
    l.caja(0.46, 0.55, 0, 0.04, 0.08, 0.1, '#fff6d8');
    l.caja(-0.5, 0.5, 0, 0.04, 0.06, 0.1, '#c02a1e');
  } else { // bici
    p.caja(0, 0.4, 0, 0.62, 0.035, 0.035, blanco);
    p.caja(-0.12, 0.3, 0, 0.035, 0.28, 0.035, blanco, 0, 0, 0.25);
    p.caja(0.22, 0.3, 0, 0.035, 0.34, 0.035, blanco, 0, 0, -0.3);
    for (const x of [-0.3, 0.3]) d.toro(x, 0.18, 0, 0.36, GOMA);
    d.caja(0.26, 0.58, 0, 0.04, 0.04, 0.34, '#222222');
    d.caja(-0.15, 0.52, 0, 0.14, 0.04, 0.09, '#222222');
    d.caja(-0.06, 0.78, 0, 0.14, 0.34, 0.2, '#d9a23a', 0, 0, -0.15);
    d.esfera(0.0, 1.03, 0, 0.18, 0.18, 0.18, '#f1c9a5');
    for (const z of [-0.1, 0.1]) d.caja(0.02, 0.46, z, 0.1, 0.28, 0.07, '#3a3a4a', 0, 0, 0.3);
    l.caja(0.34, 0.58, 0, 0.03, 0.05, 0.07, '#fff6d8');
    l.caja(-0.32, 0.5, 0, 0.03, 0.04, 0.06, '#c02a1e');
  }
  const r = { pintura: p.geometria(), detalle: d.geometria(), luces: l.geometria() };
  p.liberar(); d.liberar(); l.liberar();
  return r;
}

/**
 * opciones: { escena, presupuesto (() => presupuestoCalle), cochesMax (() => tope de coches de la calidad), carriles: { acera, calzada } }.
 * Devuelve { actualizar, lista, reiniciar, fijarNieve, info, liberar }.
 */
export function crearVehiculos({ escena, presupuesto, cochesMax, carriles }) {
  const raiz = new THREE.Group();
  escena.add(raiz);
  const geos = {};
  for (const modelo of Object.keys(MODELOS_VEHICULO)) geos[modelo] = geometriasDe(modelo);
  const matsPintura = new Map();
  const matDetalle = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
  const matLuces = new THREE.MeshBasicMaterial({ vertexColors: true });
  const geoNieve = new THREE.BoxGeometry(1, 1, 1);
  const matNieve = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.9 });
  const libres = {}; // modelo → [grupos sin usar]
  let activos = []; // { g, modelo, x, z, sentido, v, vmax, largo }
  let nieveMobiliario = 0;

  function pintura(color) {
    if (!matsPintura.has(color)) matsPintura.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 }));
    return matsPintura.get(color);
  }

  function crearGrupo(modelo) {
    const g = new THREE.Group();
    const geo = geos[modelo];
    const cuerpo = new THREE.Mesh(geo.pintura, pintura('#ffffff'));
    const detalle = new THREE.Mesh(geo.detalle, matDetalle);
    const luces = new THREE.Mesh(geo.luces, matLuces);
    cuerpo.castShadow = detalle.castShadow = true;
    g.add(cuerpo, detalle, luces);
    g.userData.cuerpo = cuerpo;
    if (TECHO[modelo]) {
      const cap = new THREE.Mesh(geoNieve, matNieve);
      const [x, y, lar, anc] = TECHO[modelo];
      cap.userData = { x, y, lar, anc };
      cap.visible = false;
      g.add(cap);
      g.userData.nieve = cap;
    }
    return g;
  }

  function ponerNieve(g, f) {
    const cap = g.userData.nieve;
    if (!cap) return;
    cap.visible = f > 0.01;
    if (!cap.visible) return;
    const alto = 0.02 + 0.07 * f;
    cap.scale.set(cap.userData.lar * (0.5 + 0.5 * f), alto, cap.userData.anc * (0.5 + 0.5 * f));
    cap.position.set(cap.userData.x, cap.userData.y + alto / 2, 0);
  }

  function tomar(modelo) {
    const g = libres[modelo]?.pop() ?? crearGrupo(modelo);
    const colores = modelo === 'moto' ? COLORES_MOTO : modelo === 'bici' ? COLORES_BICI : COLORES_COCHE;
    g.userData.cuerpo.material = pintura(colores[Math.floor(Math.random() * colores.length)]);
    g.visible = true;
    raiz.add(g);
    ponerNieve(g, modelo === 'moto' || modelo === 'bici' ? 0 : nieveMobiliario);
    return g;
  }

  function soltar(v) {
    raiz.remove(v.g);
    v.g.visible = false;
    (libres[v.modelo] ??= []).push(v.g);
  }

  /**
   * dt; cx: centro de la vista; vista: media anchura visible; afluencia 0–1; cebra: { x, ancho, ocupada } (o null);
   * vida: ¿bicis y motos? ; noche 0–1; nieveMob: 0–1 (nieve en el mobiliario). Devuelve nada; mira lista() para el resto.
   */
  function actualizar(dt, { cx, vista, afluencia, cebra = null, vida = false, noche = 0, nieveMob = 0 }) {
    const p = presupuesto();
    matLuces.color.setScalar(0.45 + 1.1 * noche);
    if (Math.abs(nieveMob - nieveMobiliario) > 0.01) {
      nieveMobiliario = nieveMob;
      for (const v of activos) if (v.modelo !== 'moto' && v.modelo !== 'bici') ponerNieve(v.g, nieveMobiliario);
    }
    const coches = activos.filter((v) => v.modelo !== 'moto' && v.modelo !== 'bici').length;
    const dosRuedas = activos.length - coches;
    const objetivo = vehiculosObjetivo(cochesMax(), afluencia);
    const permitirBici = vida && p.bici && dosRuedas < 1;
    let modelo = null;
    if (coches < objetivo && Math.random() < dt * 0.4) modelo = elegirModelo(Math.random);
    else if (permitirBici && Math.random() < dt / 45) modelo = Math.random() < 0.6 ? 'bici' : 'moto'; // de vez en cuando
    if (modelo) {
      const sentido = Math.random() < 0.5 ? 1 : -1;
      const info = MODELOS_VEHICULO[modelo];
      const x = cx - sentido * (vista + 3);
      if (puedeAparecer(activos, sentido, x, info.largo)) {
        const g = tomar(modelo);
        const vmax = velocidadMaxima(modelo, Math.random());
        const v = { g, modelo, x, z: carrilZ(sentido, carriles, modelo), sentido, v: vmax * 0.8, vmax, largo: info.largo };
        g.rotation.y = sentido > 0 ? 0 : Math.PI;
        g.position.set(v.x, 0, v.z);
        activos.push(v);
      }
    }
    for (const v of activos) {
      const delante = delanteDe(v, activos);
      v.v = avanzarVelocidad(v.v, velocidadObjetivo(v, { delante, cebra }), dt);
      v.x += v.sentido * v.v * dt;
      v.g.position.set(v.x, 0, v.z);
    }
    const fuera = (v) => Math.abs(v.x - cx) > vista + 6;
    for (const v of activos) if (fuera(v)) soltar(v);
    activos = activos.filter((v) => !fuera(v));
  }

  function reiniciar() {
    for (const v of activos) soltar(v);
    activos = [];
  }

  function liberar() {
    reiniciar();
    escena.remove(raiz);
    for (const geo of Object.values(geos)) for (const g of Object.values(geo)) g?.dispose();
    for (const m of matsPintura.values()) m.dispose();
    matsPintura.clear();
    matDetalle.dispose();
    matLuces.dispose();
    geoNieve.dispose();
    matNieve.dispose();
  }

  return {
    actualizar,
    lista: () => activos,
    reiniciar,
    liberar,
    info: () => ({ coches: activos.filter((v) => v.modelo !== 'moto' && v.modelo !== 'bici').length, dosRuedas: activos.filter((v) => v.modelo === 'moto' || v.modelo === 'bici').length, parados: activos.filter((v) => v.v < 0.05).length }),
  };
}
