// Decoración de temporada de las fachadas y de la calle en 3D (qué época es lo decide temporada.js). Todo lo estático de
// la calle entera se junta en UNA malla con colores por vértice (geometriaPorColores.js) y todo lo que brilla de noche
// (bombillas, farolillos) en OTRA: dos llamadas de dibujo en total, con la calidad que sea; la calidad solo cambia
// cuántas cosas se ponen (presupuesto.js).
//   navidad:   corona en la puerta, guirnalda de luces de colores bajo la cornisa, regalos en los balcones (no hay nada
//              parecido de antes: la guirnalda de luces de la planta baja es la mejora «luces» del local y va aparte),
//              luces y estrella en los árboles y un lazo en cada farola;
//   primavera: macetas con flores junto a la puerta, jardineras en los balcones y árboles en flor;
//   verano:    toldos de rayas de colores (solo en los locales que no tienen toldo) y cuerdas de farolillos entre las farolas;
//   otoño:     calabazas en las puertas y en los balcones (los árboles cambian de color en vistaCalle3d);
//   fiestas:   banderines de colores en la cornisa de cada local (los de cruzar la calle son los del evento «fiesta»).
// Es parte visual: puede usar el azar estable de `hash`; no toca la simulación. Se reconstruye con la calle (construir()).
import * as THREE from 'three';
import { crearConstructorPorColores } from './geometriaPorColores.js';
import { elementosDeTramo } from './presupuesto.js';

const BOMBILLAS = ['#ff5040', '#ffd54a', '#4adf6a', '#4aa8ff', '#ff7ad0'];
const FAROLILLOS = ['#ff7a3a', '#ffd23a', '#ff5a8a', '#5ac8ff', '#9ae04a'];
const REGALOS = [['#d8402a', '#f4e3b0'], ['#2f7fb8', '#f4e3b0'], ['#4a9a4a', '#d9b25a'], ['#9a5ab0', '#f4e3b0'], ['#f4e3b0', '#d8402a']];
const FLORES = ['#ff6f91', '#ffd23a', '#ffffff', '#b980f0', '#ff9a4a', '#6ec6ff'];
const TOLDOS = [['#e0584a', '#f6efe0'], ['#2f8fb8', '#f6efe0'], ['#e8b83a', '#f6efe0'], ['#4aa86a', '#f6efe0'], ['#e87aa8', '#f6efe0']];
const BANDERINES = ['#e94f37', '#f6c23e', '#3f88c5', '#44bba4', '#f08ac0', '#ffffff'];

/** Número estable entre 0 y 1 a partir de un entero (el mismo que usa vistaCalle3d para su decorado). */
function hash(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** `puntos` puntos repartidos por la corona de una esfera (más arriba que abajo), para las luces de un árbol. */
function puntosEnEsfera(puntos, semilla) {
  const r = [];
  for (let i = 0; i < puntos; i++) {
    const y = 0.15 + 0.85 * ((i + 0.5) / puntos); // sin la parte de abajo
    const radio = Math.sqrt(1 - y * y);
    const ang = i * 2.399963 + semilla;
    r.push([Math.cos(ang) * radio, y, Math.sin(ang) * radio]);
  }
  return r;
}

/**
 * opciones: { presupuesto: () => presupuestoCalle(calidad) }. Devuelve { construir, actualizar, info, liberar }.
 */
export function crearDecoracionTemporada({ presupuesto }) {
  let luzMat = null;
  let activa = null; // temporada que se ve ahora
  let meshes = [];
  let formas = 0;

  // ---------- Navidad ----------
  function navidad(b, l, anclas, densidad, p) {
    for (const loc of anclas.locales) {
      const { x0, ancho: w, techo } = loc;
      // Corona en la puerta, con su lazo rojo.
      b.toro(loc.xPuerta, 1.1, -0.1, 0.34, '#2f7a3a');
      b.caja(loc.xPuerta - 0.045, 1.28, -0.085, 0.09, 0.045, 0.03, '#c8281e', 0, 0, 0.5);
      b.caja(loc.xPuerta + 0.045, 1.28, -0.085, 0.09, 0.045, 0.03, '#c8281e', 0, 0, -0.5);
      b.caja(loc.xPuerta, 1.28, -0.075, 0.05, 0.05, 0.03, '#a01a14');
      // Guirnalda de luces de colores bajo la cornisa de los pisos.
      const n = elementosDeTramo(w, densidad, 5, 34);
      const hilo = '#1f4d2a';
      let anterior = null;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const tramo = (t * 3) % 1;
        const x = x0 + 0.1 + (w - 0.2) * t;
        const y = techo - 0.06 - 0.13 * Math.sin(Math.PI * tramo);
        l.octaedro(x, y - 0.03, 0.2, 0.075, 0.1, 0.075, BOMBILLAS[(k + loc.indice) % BOMBILLAS.length]);
        if (p.densidadDeco >= 0.8 && anterior) {
          const dx = x - anterior.x, dy = y - anterior.y;
          b.caja((x + anterior.x) / 2, (y + anterior.y) / 2, 0.2, Math.hypot(dx, dy), 0.014, 0.014, hilo, 0, 0, Math.atan2(dy, dx));
        }
        anterior = { x, y };
      }
    }
    if (p.decoBalcones) { // regalos en los balcones
      for (const bal of anclas.balcones) {
        if (hash(bal.x * 31 + bal.y * 7) > 0.55 * densidad) continue;
        const n = 1 + Math.floor(hash(bal.x + bal.y * 3) * 2.99);
        for (let k = 0; k < n; k++) {
          const [c1, c2] = REGALOS[Math.floor(hash(bal.x * 13 + k * 5 + bal.y) * REGALOS.length)];
          const lado = 0.1 + 0.07 * (k % 2);
          const x = bal.x + (k - (n - 1) / 2) * 0.22;
          b.caja(x, bal.y + lado / 2, 0.2, lado, lado, lado, c1);
          b.caja(x, bal.y + lado / 2, 0.2, lado + 0.01, lado + 0.01, 0.025, c2);
          b.caja(x, bal.y + lado / 2, 0.2, 0.025, lado + 0.01, lado + 0.01, c2);
        }
      }
    }
    if (p.decoArboles) { // luces y estrella en los árboles
      for (const a of anclas.arboles) {
        const n = Math.max(6, Math.round(16 * densidad));
        puntosEnEsfera(n, a.semilla).forEach(([x, y, z], k) => {
          l.octaedro(a.x + x * a.radio * 1.03, a.y + y * a.radio, a.z + z * a.radio * 1.03, 0.09, 0.11, 0.09, BOMBILLAS[(k + a.semilla) % BOMBILLAS.length]);
        });
        l.octaedro(a.x, a.y + a.radio + 0.12, a.z, 0.2, 0.26, 0.2, '#ffd54a');
      }
    }
    for (const f of anclas.farolas) { // lazo en cada farola
      b.toro(f.x, 1.7, f.z, 0.34, '#2f7a3a', Math.PI / 2, 0, 0);
      b.esfera(f.x + 0.17, 1.7, f.z, 0.09, 0.09, 0.09, '#c8281e');
      b.esfera(f.x - 0.17, 1.7, f.z, 0.09, 0.09, 0.09, '#c8281e');
      b.esfera(f.x, 1.7, f.z + 0.17, 0.09, 0.09, 0.09, '#c8281e');
    }
  }

  // ---------- Primavera ----------
  function maceta(b, x, z, semilla, flores) {
    b.cilindro(x, 0.075, z, 0.17, 0.15, '#b5643a');
    b.cilindro(x, 0.155, z, 0.15, 0.02, '#4a3320');
    for (let k = 0; k < flores; k++) {
      const a = (k / flores) * Math.PI * 2 + semilla;
      const fx = x + Math.cos(a) * 0.05, fz = z + Math.sin(a) * 0.05, fy = 0.24 + 0.05 * hash(semilla + k);
      b.cilindro(fx, 0.2, fz, 0.015, 0.1, '#3f7a3a');
      b.octaedro(fx, fy, fz, 0.085, 0.07, 0.085, FLORES[Math.floor(hash(semilla * 7 + k) * FLORES.length)]);
    }
  }

  function primavera(b, l, anclas, densidad, p) {
    for (const loc of anclas.locales) {
      const flores = Math.max(3, Math.round(6 * densidad));
      for (const [i, x] of [loc.xPuerta - loc.mp - 0.22, loc.xPuerta + loc.mp + 0.22].entries()) {
        if (x < loc.x0 + 0.15 || x > loc.x0 + loc.ancho - 0.15) continue;
        maceta(b, x, 0.22, loc.indice * 5 + i, flores);
      }
    }
    if (p.decoBalcones) { // jardineras en los balcones
      for (const bal of anclas.balcones) {
        if (hash(bal.x * 17 + bal.y * 5) > 0.75 * densidad) continue;
        b.caja(bal.x, bal.y + 0.05, 0.26, 0.7, 0.1, 0.11, '#8a5a34');
        const n = 6;
        for (let k = 0; k < n; k++) {
          const x = bal.x - 0.3 + (0.6 * k) / (n - 1);
          b.octaedro(x, bal.y + 0.14 + 0.03 * hash(bal.x + k), 0.26, 0.1, 0.09, 0.1, FLORES[Math.floor(hash(bal.x * 3 + k * 11) * FLORES.length)]);
        }
      }
    }
    if (p.decoArboles) { // árboles en flor
      for (const a of anclas.arboles) {
        const n = Math.max(8, Math.round(20 * densidad));
        puntosEnEsfera(n, a.semilla).forEach(([x, y, z], k) => {
          b.octaedro(a.x + x * a.radio * 0.98, a.y + y * a.radio * 0.98, a.z + z * a.radio * 0.98, 0.16, 0.13, 0.16, k % 3 ? '#ffc2d6' : '#ffffff');
        });
      }
    }
  }

  // ---------- Verano ----------
  function verano(b, l, anclas, densidad, p) {
    for (const loc of anclas.locales) {
      if (loc.tieneToldo) continue; // ya tiene su toldo: nada duplicado
      const [c1, c2] = TOLDOS[(loc.indice * 3 + 1) % TOLDOS.length];
      const xa = loc.xVentana0 - 0.15, xb = loc.xVentana1 + 0.15;
      const yA = loc.yVentana1 + 0.12, yB = loc.yVentana1 - 0.18, salida = 0.8;
      const n = Math.max(2, Math.round((xb - xa) / 0.25));
      for (let k = 0; k < n; k++) {
        const x1 = xa + ((xb - xa) * k) / n, x2 = xa + ((xb - xa) * (k + 1)) / n;
        const color = k % 2 ? c2 : c1;
        b.cuadrilatero([x1, yA, 0.02], [x2, yA, 0.02], [x1, yB, salida], [x2, yB, salida], color);
        b.cuadrilatero([x1, yB, salida], [x2, yB, salida], [x1, yB - 0.13, salida + 0.01], [x2, yB - 0.13, salida + 0.01], color);
      }
    }
    // Cuerdas de farolillos entre farolas, algo caídas en el centro.
    const fs = anclas.farolas;
    for (let i = 0; i + 1 < fs.length; i++) {
      const a = fs[i], c = fs[i + 1];
      const largo = Math.abs(c.x - a.x);
      const n = elementosDeTramo(largo, densidad, 1.8, 12);
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const x = a.x + (c.x - a.x) * t;
        const y = 2.28 - 0.3 * 4 * t * (1 - t);
        l.octaedro(x, y - 0.1, a.z, 0.15, 0.2, 0.15, FAROLILLOS[(k + i) % FAROLILLOS.length]);
        b.caja(x, y + 0.02, a.z, 0.05, 0.03, 0.05, '#2a2a2a');
      }
      for (let k = 0; k < 8; k++) { // el cordel
        const t0 = k / 8, t1 = (k + 1) / 8;
        const y0 = 2.28 - 0.3 * 4 * t0 * (1 - t0), y1 = 2.28 - 0.3 * 4 * t1 * (1 - t1);
        const x0 = a.x + (c.x - a.x) * t0, x1 = a.x + (c.x - a.x) * t1;
        b.caja((x0 + x1) / 2, (y0 + y1) / 2 + 0.03, a.z, Math.hypot(x1 - x0, y1 - y0), 0.012, 0.012, '#4a3a2a', 0, 0, Math.atan2(y1 - y0, x1 - x0));
      }
    }
  }

  // ---------- Otoño ----------
  function calabaza(b, x, y, z, escala) {
    b.esfera(x, y + 0.08 * escala, z, 0.22 * escala, 0.16 * escala, 0.22 * escala, '#e8812a');
    b.esfera(x - 0.045 * escala, y + 0.075 * escala, z + 0.01, 0.12 * escala, 0.15 * escala, 0.18 * escala, '#d96f1c');
    b.cilindro(x, y + 0.17 * escala, z, 0.035 * escala, 0.07 * escala, '#4a6a2a');
  }

  function otono(b, l, anclas, densidad, p) {
    for (const loc of anclas.locales) {
      for (const [i, x] of [loc.xPuerta - loc.mp - 0.2, loc.xPuerta + loc.mp + 0.2].entries()) {
        if (x < loc.x0 + 0.15 || x > loc.x0 + loc.ancho - 0.15) continue;
        if (hash(loc.indice * 9 + i) > 0.35 + 0.65 * densidad) continue;
        calabaza(b, x, 0, 0.24 + 0.08 * hash(loc.indice + i), 1 + 0.5 * hash(loc.indice * 3 + i));
        if (hash(loc.indice * 11 + i) < 0.5) calabaza(b, x + 0.2 * (i ? 1 : -1), 0, 0.2, 0.7);
      }
    }
    if (p.decoBalcones) {
      for (const bal of anclas.balcones) {
        if (hash(bal.x * 19 + bal.y * 9) > 0.4 * densidad) continue;
        calabaza(b, bal.x + 0.15, bal.y, 0.2, 0.8);
      }
    }
  }

  // ---------- Fiestas del barrio ----------
  function fiestas(b, l, anclas, densidad) {
    for (const loc of anclas.locales) {
      const n = Math.max(6, Math.round((loc.ancho / 0.26) * Math.max(0.5, densidad)));
      const y = (t) => loc.techo - 0.04 - 0.12 * Math.sin(Math.PI * ((t * 3) % 1));
      for (let k = 0; k < n; k++) {
        const t0 = (k + 0.1) / n, t1 = (k + 0.9) / n, tm = (k + 0.5) / n;
        const xa = loc.x0 + 0.1 + (loc.ancho - 0.2) * t0, xb = loc.x0 + 0.1 + (loc.ancho - 0.2) * t1, xm = loc.x0 + 0.1 + (loc.ancho - 0.2) * tm;
        b.triangulo([xa, y(t0), 0.21], [xb, y(t1), 0.21], [xm, y(tm) - 0.2, 0.21], BANDERINES[(k + loc.indice) % BANDERINES.length], true);
      }
    }
  }

  const POR_TEMPORADA = { navidad, primavera, verano, otono, fiestas };

  /**
   * grupo: dónde se pone; registrar(x): apunta lo que hay que liberar al reconstruir la calle.
   * anclas: { locales: [{ indice, x0, ancho, techo, xPuerta, mp, xVentana0, xVentana1, yVentana1, tieneToldo }],
   *           balcones: [{ x, y (la losa por arriba) }], arboles: [{ x, y (centro de la copa), z, radio, semilla }], farolas: [{ x, z }] }
   */
  function construir(grupo, registrar, temporada, anclas) {
    liberar();
    activa = temporada ?? null;
    const f = POR_TEMPORADA[activa];
    if (!f) return;
    const p = presupuesto();
    const b = crearConstructorPorColores();
    const l = crearConstructorPorColores();
    f(b, l, anclas, p.densidadDeco, p);
    formas = b.cantidad() + l.cantidad();
    const geoB = b.geometria();
    const geoL = l.geometria();
    b.liberar();
    l.liberar();
    if (geoB) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
      const m = new THREE.Mesh(geoB, mat);
      m.receiveShadow = false;
      m.castShadow = false;
      grupo.add(m);
      meshes.push(m);
      registrar(geoB);
      registrar(mat);
    }
    if (geoL) {
      luzMat = new THREE.MeshBasicMaterial({ vertexColors: true });
      const m = new THREE.Mesh(geoL, luzMat);
      grupo.add(m);
      meshes.push(m);
      registrar(geoL);
      registrar(luzMat);
    }
  }

  /** Las bombillas y los farolillos brillan más de noche; en Navidad titilan un poco (salvo con movimiento reducido). */
  function actualizar(t, noche, reducido) {
    if (!luzMat) return;
    const titileo = activa === 'navidad' && !reducido ? 1 + 0.07 * Math.sin(t * 3.1) : 1;
    luzMat.color.setScalar((0.5 + 0.9 * noche) * titileo);
  }

  function liberar() {
    // La malla y sus geometrías las libera la vista al reconstruir la calle (registrar); aquí solo se olvidan.
    meshes = [];
    luzMat = null;
    formas = 0;
  }

  return { construir, actualizar, liberar, info: () => ({ temporada: activa, formas, mallas: meshes.length }) };
}
