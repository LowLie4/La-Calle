// Lógica pura del minijuego «Escáner» (docs/comercio.md, 8.4 y 16): sin DOM ni reloj. Quien lo usa (escaner.js, o los tests) le
// dice cuándo se pulsa «Escanear» y cuánto tiempo pasa, y él lleva la cinta, los artículos y los fallos.
//
// Una cinta de caja lleva `articulos` artículos de izquierda a derecha, a velocidad constante. En medio hay una zona verde, la del
// lector: hay que pulsar «Escanear» mientras el código de un artículo está en ella. Cada artículo se escanea UNA vez (sin repetir):
//   · pulsar con la zona vacía es un fallo («pitido de error»);
//   · pulsar otra vez con un artículo ya escaneado como único en la zona es un fallo («repetido»);
//   · un artículo que sale por la derecha sin escanear es un fallo («se ha colado»).
// A veces vienen dos casi pegados y llegan a estar los dos dentro de la zona: cada pulsación escanea el más adelantado de los que
// quedan por pasar. Con más de `maxFallos` fallos, «fallo». «Perfecto»: como mucho `perfectoFallos` fallos. Sin límite de tiempo
// más allá de la propia cinta.
//
// Teclado: Espacio o Intro. Ratón o dedo: el botón grande «Escanear» (o tocar la cinta). Todos los ajustes están en DIFICULTAD.
import { crearPrng, mezclarSemilla } from '../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  articulos: 10, // artículos de la compra
  velocidad: 0.26, // fracción de cinta que recorre un artículo por segundo
  zona: Object.freeze({ centro: 0.56, ancho: 0.18 }), // la zona verde (fracción de cinta)
  hueco: Object.freeze([0.26, 0.42]), // separación entre dos artículos seguidos (fracción de cinta)
  pegados: 0.28, // probabilidad de que un artículo venga casi pegado al anterior
  huecoPegado: Object.freeze([0.15, 0.19]), // separación en ese caso (menor que la zona: llegan a estar los dos dentro)
  espera: 1.4, // s antes de que salga el primero
  maxFallos: 3, // con más fallos que esto, «fallo»
  perfectoFallos: 1, // fallos que admite un «perfecto»
  tactil: 1.25, // la zona, un 25 % más ancha con el dedo
});

/** Artículos con su símbolo y un nombre (lo que se ve en la cinta). */
export const ARTICULOS = Object.freeze([
  Object.freeze({ icono: '🥛', nombre: 'Leche' }), Object.freeze({ icono: '🍞', nombre: 'Pan' }), Object.freeze({ icono: '🧀', nombre: 'Queso' }),
  Object.freeze({ icono: '🍎', nombre: 'Manzanas' }), Object.freeze({ icono: '🥫', nombre: 'Conservas' }), Object.freeze({ icono: '🧴', nombre: 'Gel' }),
  Object.freeze({ icono: '🍝', nombre: 'Pasta' }), Object.freeze({ icono: '🥤', nombre: 'Refresco' }), Object.freeze({ icono: '🧻', nombre: 'Papel' }),
  Object.freeze({ icono: '🍫', nombre: 'Chocolate' }),
]);

const entre = (r, [a, b]) => a + r() * (b - a);

/**
 * Crea una partida. `semilla` decide los artículos, sus códigos y los huecos entre ellos. Uso: `escanear()` al pulsar y
 * `avanzar(dt)` en cada fotograma. Las posiciones van de 0 (donde entra a la cinta) a 1 (donde cae al embolsado).
 */
export function crearJuego({ semilla = 0, tactil = false } = {}) {
  const D = DIFICULTAD;
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  const r = crearPrng(mezclarSemilla(sem, 0x5ca2));
  const anchoZona = D.zona.ancho * (tactil ? D.tactil : 1);
  const z0 = D.zona.centro - anchoZona / 2;
  const z1 = D.zona.centro + anchoZona / 2;

  // Cuándo sale cada artículo (s), a partir de los huecos.
  const articulos = [];
  let salida = D.espera;
  for (let k = 0; k < D.articulos; k++) {
    if (k > 0) salida += entre(r, r() < D.pegados ? D.huecoPegado : D.hueco) / D.velocidad;
    const tipo = ARTICULOS[Math.floor(r() * ARTICULOS.length) % ARTICULOS.length];
    let codigo = '';
    for (let i = 0; i < 8; i++) codigo += String(Math.floor(r() * 10));
    articulos.push({ k, icono: tipo.icono, nombre: tipo.nombre, codigo, salida, x: -1, escaneado: false, perdido: false });
  }
  let t = 0;
  let fallos = 0;
  let estado = 'jugando'; // 'jugando' | 'ganado' | 'perdido'
  let ultimo = null; // qué pasó en la última pulsación o al salir un artículo: 'ok' | 'vacio' | 'repetido' | 'colado'

  const posicion = (a) => (t - a.salida) * D.velocidad;
  const enZona = (a) => a.x >= z0 && a.x <= z1;
  const resuelto = (a) => a.escaneado || a.perdido;

  function colocar() {
    for (const a of articulos) a.x = posicion(a);
  }
  colocar();

  function comprobarFin() {
    if (estado !== 'jugando') return;
    if (fallos > D.maxFallos) estado = 'perdido';
    else if (articulos.every(resuelto)) estado = 'ganado';
  }

  /**
   * Pulsa «Escanear». Devuelve 'ok' (se ha leído un código), 'repetido' (el que está en la zona ya estaba escaneado),
   * 'vacio' (no hay nada en la zona) o null (la partida acabó).
   */
  function escanear() {
    if (estado !== 'jugando') return null;
    let objetivo = null;
    let ya = false;
    for (const a of articulos) {
      if (a.perdido || a.x < 0 || !enZona(a)) continue;
      if (a.escaneado) { ya = true; continue; }
      if (!objetivo || a.x > objetivo.x) objetivo = a; // el más adelantado de los que faltan
    }
    if (objetivo) {
      objetivo.escaneado = true;
      ultimo = 'ok';
    } else {
      fallos += 1;
      ultimo = ya ? 'repetido' : 'vacio';
    }
    comprobarFin();
    return ultimo;
  }

  /** Hace pasar `dt` segundos: la cinta avanza y los artículos que salen sin escanear se cuentan como fallo. */
  function avanzar(dt) {
    if (estado !== 'jugando' || !(dt > 0)) return;
    t += dt;
    for (const a of articulos) {
      a.x = posicion(a);
      if (!resuelto(a) && a.x > 1) {
        a.perdido = true;
        fallos += 1;
        ultimo = 'colado';
      }
    }
    comprobarFin();
  }

  return {
    articulos,
    zona: Object.freeze({ desde: z0, hasta: z1, centro: D.zona.centro }),
    escanear,
    avanzar,
    /** Artículos que están en la cinta ahora (entre la entrada y la salida). */
    get visibles() { return articulos.filter((a) => a.x >= -0.08 && a.x <= 1.08 && !(a.perdido && a.x > 1.08)); },
    get escaneados() { return articulos.filter((a) => a.escaneado).length; },
    get total() { return articulos.length; },
    get fallos() { return fallos; },
    get maxFallos() { return D.maxFallos; },
    get ultimo() { return ultimo; },
    get segundos() { return t; },
    get estado() { return estado; },
    get terminado() { return estado !== 'jugando'; },
    /** 'perfecto' | 'bien' | 'fallo', o null mientras se juega. */
    resultado() {
      if (estado === 'perdido') return 'fallo';
      if (estado !== 'ganado') return null;
      return fallos <= D.perfectoFallos ? 'perfecto' : 'bien';
    },
  };
}
