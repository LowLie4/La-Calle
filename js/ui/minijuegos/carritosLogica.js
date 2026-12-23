// Lógica pura del minijuego «Carritos» (docs/comercio.md, 8.4 y 16): sin DOM ni reloj. Quien lo usa (carritos.js, o los tests) le
// dice hacia dónde se mueve el empleado y cuánto tiempo pasa, y él lleva el aparcamiento, los carros y los pasos.
//
// Los carros están sueltos por el aparcamiento (una cuadrícula) y hay que EMPUJARLOS hasta la fila de la derecha, donde caben
// uno detrás de otro (los huecos marcados). El empleado se mueve de casilla en casilla; si delante hay un carro, lo empuja una
// casilla, siempre que detrás no haya otro carro, un obstáculo (un árbol, un bolardo) ni el borde. Con un carro contra el
// borde o en un rincón ya no se puede sacar: por eso hay «Deshacer» y «Reiniciar».
// Siempre tiene solución: el aparcamiento se genera al revés, empezando con los carros ya encajados y «tirando» de ellos
// (`tirones`) con movimientos que se pueden deshacer a la inversa. `solucion` guarda esos movimientos para los tests.
// El reloj corre desde el primer movimiento. Se acaba el tiempo: «fallo». «Perfecto»: encajados en menos de `perfectoSegundos`
// y sin reiniciar.
//
// Teclado: flechas o WASD mueven; Retroceso (o Z) deshace; R reinicia. Ratón o dedo: los botones de dirección, o una casilla
// pegada al empleado. Todos los ajustes están en DIFICULTAD para retocarlos tras probar a mano.
import { crearPrng, mezclarSemilla } from '../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  ancho: 7, // casillas de ancho del aparcamiento
  alto: 5, // y de alto
  carros: 3, // carros sueltos (y huecos en la fila)
  obstaculos: 4, // árboles y bolardos
  tirones: 18, // empujes «al revés» al generar: más, más difícil
  maxPasosGenerar: 700, // tope de pasos al generar (por si el azar se atasca)
  tiempo: 120, // s para encajarlos todos
  perfectoSegundos: 55, // «perfecto»: en menos de esto y sin reiniciar
  repeticion: Object.freeze([0.28, 0.11]), // teclado mantenido: s hasta repetir el paso y s entre pasos (lo usa carritos.js)
});

/** Direcciones: índice 0 arriba, 1 derecha, 2 abajo, 3 izquierda. */
export const DIRECCIONES = Object.freeze([
  Object.freeze({ dx: 0, dy: -1, nombre: 'arriba', flecha: '▲' }),
  Object.freeze({ dx: 1, dy: 0, nombre: 'derecha', flecha: '▶' }),
  Object.freeze({ dx: 0, dy: 1, nombre: 'abajo', flecha: '▼' }),
  Object.freeze({ dx: -1, dy: 0, nombre: 'izquierda', flecha: '◀' }),
]);

const clave = (x, y) => y * 64 + x; // casilla → número (el ancho es siempre menor de 64)

/** Genera un aparcamiento resoluble para esta semilla y intento. Devuelve { obstaculos, huecos, carros, jugador, solucion }. */
function generar(sem, intento, D) {
  const r = crearPrng(mezclarSemilla(sem, 0xca77 + intento * 7919));
  const dentro = (x, y) => x >= 0 && y >= 0 && x < D.ancho && y < D.alto;
  // La fila de huecos: en la última columna, centrada (o casi).
  const y0 = Math.max(0, Math.floor((D.alto - D.carros) / 2));
  const huecos = [];
  for (let k = 0; k < D.carros; k++) huecos.push({ x: D.ancho - 1, y: y0 + k });
  const esHueco = (x, y) => huecos.some((h) => h.x === x && h.y === y);

  // Obstáculos al azar fuera de la fila de huecos y de su casilla anterior (para no taponar la entrada).
  const obstaculos = [];
  for (let n = 0, vuelta = 0; n < D.obstaculos && vuelta < 200; vuelta++) {
    const x = Math.floor(r() * (D.ancho - 1)); // nunca en la última columna
    const y = Math.floor(r() * D.alto);
    if (esHueco(x + 1, y) && x === D.ancho - 2) continue; // delante de un hueco: ahí tiene que poder empujar el empleado
    if (obstaculos.some((o) => o.x === x && o.y === y)) continue;
    obstaculos.push({ x, y });
    n += 1;
  }
  const hayObstaculo = (x, y) => obstaculos.some((o) => o.x === x && o.y === y);

  // Estado resuelto: los carros en los huecos y el empleado en una casilla libre.
  const carros = huecos.map((h) => ({ x: h.x, y: h.y }));
  const libre = (x, y) => dentro(x, y) && !hayObstaculo(x, y) && !carros.some((c) => c.x === x && c.y === y);
  let jugador = null;
  for (let vuelta = 0; vuelta < 300 && !jugador; vuelta++) {
    const x = Math.floor(r() * D.ancho);
    const y = Math.floor(r() * D.alto);
    if (libre(x, y)) jugador = { x, y };
  }
  if (!jugador) return null;

  // Hacia atrás: cada paso mueve al empleado a una casilla libre y, si detrás de él (en la dirección contraria al movimiento)…
  // es decir, si el carro está delante, lo arrastra a la casilla que deja. El movimiento hacia delante equivalente es el mismo
  // sentido, así que la solución es esta lista de direcciones, al revés.
  const inversos = [];
  let tirones = 0;
  for (let paso = 0; paso < D.maxPasosGenerar && tirones < D.tirones; paso++) {
    // Candidatos: direcciones en las que el empleado puede retroceder una casilla.
    const opciones = [];
    for (let d = 0; d < 4; d++) {
      const { dx, dy } = DIRECCIONES[d];
      const bx = jugador.x - dx; // casilla a la que retrocede
      const by = jugador.y - dy;
      if (!libre(bx, by)) continue;
      const delante = carros.findIndex((c) => c.x === jugador.x + dx && c.y === jugador.y + dy);
      opciones.push({ d, tirar: delante >= 0 ? delante : -1 });
    }
    if (!opciones.length) break;
    const conTiron = opciones.filter((o) => o.tirar >= 0);
    const eleccion = conTiron.length && r() < 0.85 ? conTiron[Math.floor(r() * conTiron.length)] : opciones[Math.floor(r() * opciones.length)];
    const { dx, dy } = DIRECCIONES[eleccion.d];
    if (eleccion.tirar >= 0) {
      carros[eleccion.tirar] = { x: jugador.x, y: jugador.y }; // el carro ocupa la casilla que deja el empleado
      tirones += 1;
    }
    jugador = { x: jugador.x - dx, y: jugador.y - dy };
    inversos.push(eleccion.d);
  }
  const fuera = carros.filter((c) => !esHueco(c.x, c.y)).length;
  if (fuera < Math.min(2, D.carros)) return null; // casi resuelto desde el principio: otro intento
  return { obstaculos, huecos, carros, jugador, solucion: inversos.reverse() };
}

/**
 * Crea una partida. `semilla` decide el aparcamiento (el mismo siempre para la misma semilla). Uso: `mover(d)` con d de 0 a 3
 * (ver DIRECCIONES), `deshacer()`, `reiniciar()` y `avanzar(dt)` en cada fotograma.
 */
export function crearJuego({ semilla = 0 } = {}) {
  const D = DIFICULTAD;
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  let nivel = null;
  for (let intento = 0; intento < 60 && !nivel; intento++) nivel = generar(sem, intento, D);
  if (!nivel) { // no debería pasar: un aparcamiento fijo y sencillo (los carros, junto a la fila, y el empleado detrás del primero)
    const y0 = Math.max(0, Math.floor((D.alto - D.carros) / 2));
    const solucion = [];
    for (let k = 0; k < D.carros; k++) solucion.push(...(k === 0 ? [1] : [3, 2, 1])); // empujar, volver a la izquierda, bajar y empujar
    nivel = {
      obstaculos: [],
      huecos: Array.from({ length: D.carros }, (_, k) => ({ x: D.ancho - 1, y: y0 + k })),
      carros: Array.from({ length: D.carros }, (_, k) => ({ x: D.ancho - 2, y: y0 + k })),
      jugador: { x: D.ancho - 3, y: y0 },
      solucion,
    };
  }
  const { obstaculos, huecos } = nivel;
  const inicio = { carros: nivel.carros.map((c) => ({ ...c })), jugador: { ...nivel.jugador } };
  const esObstaculo = (x, y) => obstaculos.some((o) => o.x === x && o.y === y);
  const esHueco = (x, y) => huecos.some((h) => h.x === x && h.y === y);
  const dentro = (x, y) => x >= 0 && y >= 0 && x < D.ancho && y < D.alto;

  let carros = inicio.carros.map((c) => ({ ...c }));
  let jugador = { ...inicio.jugador };
  let historial = []; // por movimiento: { d, empuje: índice del carro o −1 }
  let pasos = 0; // movimientos que se han hecho (también los deshechos no cuentan: se restan)
  let reinicios = 0;
  let t = 0;
  let empezado = false;
  let estado = 'jugando'; // 'jugando' | 'ganado' | 'perdido'

  const carroEn = (x, y) => carros.findIndex((c) => c.x === x && c.y === y);
  const resuelto = () => carros.every((c) => esHueco(c.x, c.y));
  const encajados = () => carros.filter((c) => esHueco(c.x, c.y)).length;

  /**
   * Mueve al empleado en la dirección `d` (0 arriba, 1 derecha, 2 abajo, 3 izquierda). Devuelve 'mueve', 'empuja' (con un carro
   * delante) o 'bloqueado' (no se puede: borde, obstáculo o un carro que no cede); null si la partida acabó.
   */
  function mover(d) {
    if (estado !== 'jugando' || !Number.isInteger(d) || d < 0 || d > 3) return null;
    const { dx, dy } = DIRECCIONES[d];
    const nx = jugador.x + dx;
    const ny = jugador.y + dy;
    if (!dentro(nx, ny) || esObstaculo(nx, ny)) return 'bloqueado';
    const c = carroEn(nx, ny);
    if (c >= 0) {
      const cx = nx + dx;
      const cy = ny + dy;
      if (!dentro(cx, cy) || esObstaculo(cx, cy) || carroEn(cx, cy) >= 0) return 'bloqueado';
      carros[c] = { x: cx, y: cy };
    }
    empezado = true;
    jugador = { x: nx, y: ny };
    historial.push({ d, empuje: c });
    pasos += 1;
    if (resuelto()) estado = 'ganado';
    return c >= 0 ? 'empuja' : 'mueve';
  }

  /** Deshace el último movimiento (devuelve true si había uno). No vale con la partida acabada. */
  function deshacer() {
    if (estado !== 'jugando' || !historial.length) return false;
    const { d, empuje } = historial.pop();
    const { dx, dy } = DIRECCIONES[d];
    if (empuje >= 0) carros[empuje] = { x: jugador.x, y: jugador.y }; // el carro vuelve a la casilla donde estaba el empleado
    jugador = { x: jugador.x - dx, y: jugador.y - dy };
    pasos -= 1;
    return true;
  }

  /** Vuelve a dejar el aparcamiento como estaba al empezar (cuenta como reinicio para el «perfecto»; el tiempo no se repone). */
  function reiniciar() {
    if (estado !== 'jugando') return false;
    carros = inicio.carros.map((c) => ({ ...c }));
    jugador = { ...inicio.jugador };
    historial = [];
    pasos = 0;
    reinicios += 1;
    return true;
  }

  /** Hace pasar `dt` segundos (el reloj solo corre con la partida empezada y sin acabar). */
  function avanzar(dt) {
    if (estado !== 'jugando' || !empezado || !(dt > 0)) return;
    t += dt;
    if (t >= D.tiempo) { t = D.tiempo; estado = 'perdido'; }
  }

  return {
    ancho: D.ancho,
    alto: D.alto,
    obstaculos,
    huecos,
    /** Los movimientos que resuelven el aparcamiento desde el principio (para los tests; la solución más corta puede ser menor). */
    solucion: nivel.solucion,
    mover,
    deshacer,
    reiniciar,
    avanzar,
    esObstaculo,
    esHueco,
    carroEn,
    get carros() { return carros; },
    get jugador() { return jugador; },
    get encajados() { return encajados(); },
    get total() { return carros.length; },
    get pasos() { return pasos; },
    get reinicios() { return reinicios; },
    get segundos() { return t; },
    get tiempo() { return D.tiempo - t; },
    get fraccionTiempo() { return (D.tiempo - t) / D.tiempo; },
    get empezado() { return empezado; },
    get estado() { return estado; },
    get terminado() { return estado !== 'jugando'; },
    /** 'perfecto' | 'bien' | 'fallo', o null mientras se juega. */
    resultado() {
      if (estado === 'perdido') return 'fallo';
      if (estado !== 'ganado') return null;
      return t <= D.perfectoSegundos && reinicios === 0 ? 'perfecto' : 'bien';
    },
  };
}
