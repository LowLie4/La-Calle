// Lo visual de un sabotaje, sacado de su `semilla` (docs/sabotaje.md, secciones 6.4 y 6.5). Sin DOM ni three: lo usan
// el minijuego de limpieza (lienzo 2D), las capas 3D de la calle y del interior, y los tests.
//
// La semilla del sabotaje (`activo.semilla`) la fija el motor al lanzarlo y NO depende del autor, así que la víctima, el
// resto de la calle y el minijuego ven exactamente las mismas manchas. Aquí se puede usar Math.cos/sin (es solo
// interfaz, no entra en la simulación), pero nunca Math.random: la misma semilla tiene que dar siempre lo mismo.
import { crearPrng, mezclarSemilla } from '../sim/prng.js';
import { sabotajeActivo, defensaLista, sabotajesPermitidos } from '../sim/sabotajes.js';
import { SABOTAJES } from '../sim/datos/sabotajes.js';

/** Colores de la pintada (un bote por sabotaje: las cuatro manchas llevan el mismo). */
export const COLORES_PINTADA = ['#d8323a', '#2f6fd8', '#8a3fd0', '#f0a81c', '#1fa070'];
export const NUM_FORMAS = 6; // formas distintas de mancha (lóbulos y chorretones)
export const NUM_SITIOS = 4; // sitios de la fachada donde cae una mancha: pilar izquierdo, escaparate, entre escaparate y puerta, pilar derecho
export const COLORES_BOLSA = ['#232a2e', '#1d3a2a', '#2a2f3c'];

/** Semilla entera segura: una semilla rara (no entera, ausente) vale 0. */
const entera = (semilla) => (Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0);
const generador = (semilla, sal) => crearPrng(mezclarSemilla(entera(semilla), sal));

const FORMAS = new Map();

/**
 * Forma de una mancha en coordenadas unitarias (el centro en 0,0 y el radio del cuerpo en 1; la y crece hacia abajo):
 * { lobulos: [{ x, y, r }], chorretones: [{ x, y0, largo, ancho }] }. Lo que sobresale llega a unos 1,25 de radio y
 * los chorretones, hasta 1,5 hacia abajo.
 */
export function formaPintada(forma) {
  const f = ((Math.floor(Number(forma)) || 0) % NUM_FORMAS + NUM_FORMAS) % NUM_FORMAS;
  if (FORMAS.has(f)) return FORMAS.get(f);
  const r = crearPrng(mezclarSemilla(0x5a1d, f + 1));
  const n = 5 + (f % 3);
  const lobulos = [{ x: 0, y: 0, r: 0.52 }];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.7;
    const d = 0.3 + r() * 0.42;
    lobulos.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.26 + r() * 0.26 });
  }
  const chorretones = [];
  for (let i = 0; i < 2 + (f % 2); i++) {
    chorretones.push({ x: r() - 0.5, y0: 0.2 + r() * 0.3, largo: 0.45 + r() * 0.55, ancho: 0.07 + r() * 0.05 });
  }
  const resultado = Object.freeze({ lobulos: Object.freeze(lobulos), chorretones: Object.freeze(chorretones) });
  FORMAS.set(f, resultado);
  return resultado;
}

/**
 * Las cuatro manchas de una pintada en la fachada: una por sitio, con su forma, un desplazamiento (fracción del tamaño del
 * sitio), un tamaño relativo y un giro. `color` es un índice de COLORES_PINTADA, el mismo en las cuatro.
 */
export function manchasDeSemilla(semilla) {
  const r = generador(semilla, 0x70a1);
  const color = Math.floor(r() * COLORES_PINTADA.length);
  return Array.from({ length: NUM_SITIOS }, (_, sitio) => ({
    sitio,
    forma: Math.floor(r() * NUM_FORMAS),
    color,
    dx: (r() - 0.5) * 0.2,
    dy: (r() - 0.5) * 0.2,
    escala: 0.85 + r() * 0.3,
    giro: (r() - 0.5) * 0.5,
  }));
}

/** El área de la acera (en píxeles del lienzo del minijuego) donde se reparte la basura: sirve para medir distancias. */
export const AREA_BASURA = Object.freeze({ ancho: 220, alto: 92 });
export const NUM_BOLSAS = 6;
export const NUM_PAPELES = 16;
export const NUM_CHARCOS = 3;

/**
 * Reparte `n` puntos en el rectángulo unidad con una separación mínima (en píxeles del área de la acera) respecto a los
 * `previos` y entre sí. Si no cabe tras muchos intentos, usa una rejilla (siempre devuelve `n` puntos).
 */
function repartir(r, n, separacion, previos = [], margen = 0.06) {
  const puntos = [];
  const lejos = (u, v, otros, sep) => otros.every((p) => Math.hypot((p.u - u) * AREA_BASURA.ancho, (p.v - v) * AREA_BASURA.alto) >= sep);
  for (let intento = 0; puntos.length < n && intento < 400; intento++) {
    const u = margen + r() * (1 - 2 * margen);
    const v = margen + r() * (1 - 2 * margen);
    if (lejos(u, v, previos, separacion) && lejos(u, v, puntos, separacion)) puntos.push({ u, v });
  }
  for (let k = 0; puntos.length < n; k++) { // plan B: una rejilla
    puntos.push({ u: margen + ((k * 0.37) % 1) * (1 - 2 * margen), v: margen + ((k * 0.61) % 1) * (1 - 2 * margen) });
  }
  return puntos;
}

/**
 * La basura de la puerta, con coordenadas (u, v) de 0 a 1 sobre el área de la acera (u a lo largo de la fachada, v desde la
 * pared hacia el bordillo): 6 bolsas, 16 papeles, 3 charcos y una caja (esta solo se ve en 3D).
 */
export function basuraDeSemilla(semilla) {
  const r = generador(semilla, 0xba50);
  const bolsas = repartir(r, NUM_BOLSAS, 40, [], 0.08).map((p) => ({
    ...p, giro: r() * Math.PI * 2, escala: 0.85 + r() * 0.3, color: Math.floor(r() * COLORES_BOLSA.length),
  }));
  const charcos = repartir(r, NUM_CHARCOS, 60, bolsas, 0.18).map((p) => ({ ...p, forma: Math.floor(r() * NUM_FORMAS), radio: 34 + r() * 10 }));
  const papeles = repartir(r, NUM_PAPELES, 20, [...bolsas, ...charcos], 0.05).map((p) => ({ ...p, giro: r() * Math.PI * 2 }));
  const caja = { u: 0.15 + r() * 0.7, v: 0.1 + r() * 0.8, giro: (r() - 0.5) * 1.2 };
  return { bolsas, papeles, charcos, caja };
}

/**
 * Lo que tienen que saber las vistas 3D de un local: el sabotaje que lleva puesto (o null) y las defensas que se ven en
 * la fachada (la cámara, la alarma lista y el vigilante; la pintura antigrafiti no se ve, y una alarma que se está
 * rearmando tampoco). Lo mismo vale para el local propio, para un vecino y para uno visitado. Los vecinos automáticos
 * no tienen nada de esto.
 */
export function visualDeLocal(estado, local, intervalo) {
  const activo = local?.bot ? null : sabotajeActivo(local ?? {});
  const sabotaje = activo && sabotajesPermitidos(estado) && Object.hasOwn(SABOTAJES, activo.id)
    ? { uid: activo.uid, id: activo.id, semilla: activo.semilla }
    : null;
  return {
    sabotaje,
    defensas: {
      camara: defensaLista(local ?? {}, 'videocamara', intervalo),
      alarma: defensaLista(local ?? {}, 'alarma', intervalo),
      vigilante: defensaLista(local ?? {}, 'vigilante', intervalo),
    },
  };
}
