// Lógica pura del minijuego «Cables» (docs/sabotaje.md, 6.4): sin DOM ni reloj. Dos variantes, las dos de pocos toques y cabeza:
//   · `apagon` (los fusibles fuera): cuatro cables de colores (cada uno con su símbolo, para quien no distingue colores) y
//     cuatro tomas mezcladas. Se elige un cable y luego su toma. Equivocarse solo cuenta como fallo.
//   · `ruido` (el altavoz con charanga): cuatro mandos suenan en un orden (cada uno con su nota); hay que bajarlos en ese mismo
//     orden. Si te equivocas, los mandos vuelven a subir y se vuelve a oír la secuencia.
// Sin límite de tiempo y sin forma de fallar. «Perfecto»: menos de 20 s de juego y como mucho un fallo.
// Los datos salen de la semilla del sabotaje; todos los ajustes están en DIFICULTAD.
import { crearPrng, mezclarSemilla } from '../../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  cantidad: 4, // cables y mandos
  perfectoSegundos: 20,
  fallosPerfecto: 1,
  pasoSecuencia: 0.6, // s que dura cada nota al reproducir la secuencia (lo usa la interfaz)
});

export const VARIANTES = Object.freeze(['apagon', 'ruido']);

/** Los cuatro cables (y mandos): color, símbolo y nombre. Orden fijo; lo que cambia con la semilla es la toma de cada uno. */
export const CABLES = Object.freeze([
  { id: 'rojo', color: '#d8323a', simbolo: '●', nombre: 'rojo' },
  { id: 'azul', color: '#2f6fd8', simbolo: '▲', nombre: 'azul' },
  { id: 'verde', color: '#1fa070', simbolo: '■', nombre: 'verde' },
  { id: 'amarillo', color: '#e0a21c', simbolo: '★', nombre: 'amarillo' },
].map((c) => Object.freeze(c)));

const VERSION_GUARDADO = 1;

function barajar(r, lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Cada toma (de 0 a 3, A a D) a qué cable corresponde, y que ninguna quede en su sitio natural (si no, no habría nada que unir). */
export function tomasDeSemilla(semilla) {
  const r = crearPrng(mezclarSemilla(semilla >>> 0, 0xc4b1));
  let tomas = barajar(r, [0, 1, 2, 3]);
  for (let intento = 0; tomas.every((c, j) => c === j) && intento < 20; intento++) tomas = barajar(r, [0, 1, 2, 3]);
  if (tomas.every((c, j) => c === j)) tomas = [1, 0, 3, 2];
  return tomas;
}

/** El orden en que suenan los cuatro mandos. */
export function secuenciaDeSemilla(semilla) {
  const r = crearPrng(mezclarSemilla(semilla >>> 0, 0x5ec0));
  return barajar(r, [0, 1, 2, 3]);
}

/**
 * Crea una partida.
 *   variante: 'apagon' | 'ruido' · semilla: la del sabotaje
 *   progreso: lo que devolvió `guardar()` de una partida anterior del MISMO sabotaje (si no encaja, se empieza de cero).
 * `apagon`: `elegirCable(k)` y `elegirToma(j)`. `ruido`: `pulsarMando(k)`. `avanzar(dt)` cuenta el tiempo de juego.
 */
export function crearJuego({ variante = 'apagon', semilla = 0, progreso = null } = {}) {
  const D = DIFICULTAD;
  const vari = variante === 'ruido' ? 'ruido' : 'apagon';
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  const ruido = vari === 'ruido';
  const tomas = ruido ? null : tomasDeSemilla(sem); // tomas[j] = cable que va en la toma j
  const secuencia = ruido ? secuenciaDeSemilla(sem) : null;

  const conectado = new Array(D.cantidad).fill(false); // apagon: por cable
  let elegido = -1; // apagon: el cable cogido
  let progresoSecuencia = 0; // ruido: cuántos mandos se han bajado bien
  let t = 0;
  let empezado = false;
  let acabado = false;
  let fallos = 0;

  function restaurar(p) {
    if (!p || typeof p !== 'object' || p.v !== VERSION_GUARDADO || p.variante !== vari || p.semilla !== sem) return false;
    if (!Number.isFinite(p.t) || p.t < 0 || !Number.isInteger(p.fallos) || p.fallos < 0) return false;
    if (ruido) {
      if (!Number.isInteger(p.hechos) || p.hechos < 0 || p.hechos >= D.cantidad) return false;
      progresoSecuencia = p.hechos;
    } else {
      if (!Array.isArray(p.conectados) || p.conectados.length !== D.cantidad || !p.conectados.every((c) => c === 0 || c === 1)) return false;
      if (p.conectados.every((c) => c === 1)) return false;
      p.conectados.forEach((c, k) => { conectado[k] = c === 1; });
    }
    t = p.t;
    fallos = p.fallos;
    empezado = true;
    return true;
  }
  const retomado = restaurar(progreso);

  const hechos = () => (ruido ? progresoSecuencia : conectado.filter(Boolean).length);

  // ----- apagon -----
  /** Coge (o suelta, si ya lo tenías) el cable `k`. Devuelve 'elegido', 'suelto' o 'ya' (ya está conectado o no existe). */
  function elegirCable(k) {
    if (acabado || ruido || !Number.isInteger(k) || k < 0 || k >= D.cantidad || conectado[k]) return 'ya';
    empezado = true;
    if (elegido === k) { elegido = -1; return 'suelto'; }
    elegido = k;
    return 'elegido';
  }

  /** Enchufa el cable cogido en la toma `j`. Devuelve 'bien', 'mal' (fallo: el cable se suelta), 'nada' (no hay cable cogido) o 'ya'. */
  function elegirToma(j) {
    if (acabado || ruido || !Number.isInteger(j) || j < 0 || j >= D.cantidad) return 'ya';
    if (elegido < 0) return 'nada';
    if (conectado[tomas[j]]) return 'ya';
    empezado = true;
    if (tomas[j] !== elegido) { fallos += 1; elegido = -1; return 'mal'; }
    conectado[elegido] = true;
    elegido = -1;
    if (hechos() >= D.cantidad) acabado = true;
    return 'bien';
  }

  // ----- ruido -----
  /** Baja el mando `k`. Devuelve 'bien', 'mal' (fallo: los mandos vuelven a subir y empieza la secuencia) o 'ya' (ya estaba bajado). */
  function pulsarMando(k) {
    if (acabado || !ruido || !Number.isInteger(k) || k < 0 || k >= D.cantidad) return 'ya';
    if (secuencia.indexOf(k) < progresoSecuencia) return 'ya';
    empezado = true;
    if (k !== secuencia[progresoSecuencia]) { fallos += 1; progresoSecuencia = 0; return 'mal'; }
    progresoSecuencia += 1;
    if (progresoSecuencia >= D.cantidad) acabado = true;
    return 'bien';
  }

  function avanzar(dt) {
    if (acabado || !empezado || !(dt > 0)) return;
    t += dt;
  }

  const fraccion = () => (acabado ? 1 : Math.min(0.99, hechos() / D.cantidad));

  function guardar() {
    if (!empezado || acabado) return null;
    const base = { v: VERSION_GUARDADO, variante: vari, semilla: sem, t, fallos, fraccion: fraccion() };
    return ruido ? { ...base, hechos: progresoSecuencia } : { ...base, conectados: conectado.map((c) => (c ? 1 : 0)) };
  }

  return {
    variante: vari,
    cables: CABLES,
    tomas,
    secuencia,
    elegirCable,
    elegirToma,
    pulsarMando,
    avanzar,
    guardar,
    fraccion,
    conectado: (k) => conectado[k] === true,
    /** ruido: ¿está bajado el mando `k`? */
    bajado: (k) => (ruido ? secuencia.indexOf(k) < progresoSecuencia : false),
    /** ruido: el mando que toca bajar ahora (o null al terminar). */
    get siguiente() { return ruido ? secuencia[progresoSecuencia] ?? null : null; },
    get elegido() { return elegido; },
    get hechos() { return hechos(); },
    get pendientes() { return D.cantidad - hechos(); },
    get terminado() { return acabado; },
    get segundos() { return t; },
    get empezado() { return empezado; },
    get retomado() { return retomado; },
    get fallos() { return fallos; },
    /** 'perfecto' si has tardado menos de 20 s de juego y has fallado como mucho una vez; si no, 'bien'. Nunca falla. */
    resultado() { return t <= D.perfectoSegundos && fallos <= D.fallosPerfecto ? 'perfecto' : 'bien'; },
  };
}
