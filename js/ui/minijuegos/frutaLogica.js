// Lógica pura del minijuego «Fruta» (docs/comercio.md, 8.4 y 16): sin DOM ni reloj. Quien lo usa (fruta.js, o los tests) le
// dice qué botón de la báscula se pulsa o se mantiene y cuánto tiempo pasa, y él lleva el peso, el pedido y los intentos.
//
// Tres clientes piden fruta por peso («750 g de manzanas»). En el plato de la báscula se va echando fruta (o quitando):
//   · un toque suma o resta `pasoToque` gramos (para afinar);
//   · mantener pulsado hace que caiga cada vez más deprisa (de `flujo[0]` a `flujo[1]` g/s en `rampa` s, tras `retardo` s),
//     así que hay que soltar a tiempo.
// Cuando el peso es el pedido, se pulsa «Entregar». Cada cliente tiene `tiempoCliente` s (el reloj corre desde que se toca la
// báscula) y `intentos` entregas: si el peso queda a más de `tolerancia` g del pedido, el cliente protesta («te has pasado», «te
// falta») y se puede corregir una vez; si se acaban los intentos o el tiempo, «fallo».
// «Perfecto»: los tres clientes a menos de `toleranciaPerfecta` g y a la primera. Con el resto, «bien».
//
// Teclado: ↑ o → (o W, D) echan; ↓ o ← (o S, A) quitan (tocar o mantener); Espacio o Intro entregan. Todos los ajustes están en DIFICULTAD.
import { crearPrng, mezclarSemilla } from '../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  clientes: 3,
  pedidos: Object.freeze([ // peso pedido de cada cliente: [mínimo, máximo] en g (siempre múltiplo de `paso`)
    Object.freeze([300, 900]), Object.freeze([400, 1300]), Object.freeze([600, 1600]),
  ]),
  paso: 50, // los pedidos son múltiplos de 50 g
  maximo: 2500, // lo que cabe en el plato (g)
  pasoToque: 5, // g que suma o resta un toque
  retardo: 0.3, // s manteniendo antes de que empiece a caer deprisa
  flujo: Object.freeze([40, 330]), // g/s al empezar a mantener y al cabo de `rampa` s
  rampa: 1.5, // s que tarda el flujo en llegar a su máximo
  tiempoCliente: 16, // s por cliente
  tolerancia: 25, // g de margen para dar el pedido por bueno
  toleranciaPerfecta: 8, // g de margen para un «perfecto»
  intentos: 2, // entregas por cliente
});

/** Frutas que se piden (icono, cómo se dice y artículo para la frase). */
export const FRUTAS = Object.freeze([
  Object.freeze({ icono: '🍎', nombre: 'manzanas' }), Object.freeze({ icono: '🍊', nombre: 'naranjas' }), Object.freeze({ icono: '🍌', nombre: 'plátanos' }),
  Object.freeze({ icono: '🍇', nombre: 'uvas' }), Object.freeze({ icono: '🍅', nombre: 'tomates' }), Object.freeze({ icono: '🍒', nombre: 'cerezas' }),
  Object.freeze({ icono: '🍐', nombre: 'peras' }), Object.freeze({ icono: '🥔', nombre: 'patatas' }),
]);

/** Cuánto cae por segundo cuando se lleva `mantenido` s con el botón pulsado (0 hasta pasado el retardo). */
export function flujoDe(mantenido, D = DIFICULTAD) {
  if (!(mantenido > D.retardo)) return 0;
  const f = Math.min(1, (mantenido - D.retardo) / D.rampa);
  return D.flujo[0] + (D.flujo[1] - D.flujo[0]) * f;
}

/**
 * Crea una partida. `semilla` decide qué se pide y cuánto. Uso: `empujar(+1 | −1)` al pulsar echar o quitar, `soltar()` al
 * soltar, `entregar()` y `avanzar(dt)` en cada fotograma.
 */
export function crearJuego({ semilla = 0 } = {}) {
  const D = DIFICULTAD;
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  const r = crearPrng(mezclarSemilla(sem, 0xf7a1));
  // Los pedidos (y la fruta, sin repetir seguidas).
  const pedidos = [];
  let anterior = -1;
  for (let k = 0; k < D.clientes; k++) {
    const [min, max] = D.pedidos[Math.min(k, D.pedidos.length - 1)];
    const pasos = Math.floor((max - min) / D.paso);
    const gramos = min + Math.floor(r() * (pasos + 1)) * D.paso;
    let f = Math.floor(r() * FRUTAS.length) % FRUTAS.length;
    if (f === anterior) f = (f + 1) % FRUTAS.length;
    anterior = f;
    pedidos.push({ gramos, icono: FRUTAS[f].icono, nombre: FRUTAS[f].nombre });
  }

  let cliente = 0;
  let peso = 0;
  let tiempo = D.tiempoCliente;
  let empezado = false; // ¿se ha tocado la báscula con este cliente?
  let intento = 0;
  let direccion = 0; // 1 echa, −1 quita, 0 nada
  let mantenido = 0;
  let puntos = 0; // 2 por cliente a la primera y casi exacto; 1 por cliente servido; 0 si falla
  let fallosTotales = 0;
  let estado = 'jugando'; // 'jugando' | 'ganado' | 'perdido'
  let ultimo = null; // 'justo' | 'pasado' | 'falta' | 'tiempo' | 'servido'

  const limitarPeso = (v) => Math.min(D.maximo, Math.max(0, v));

  /** Se pulsa echar (+1) o quitar (−1): el toque suma o resta `pasoToque` de inmediato y, si se mantiene, empieza a caer más. */
  function empujar(dir) {
    if (estado !== 'jugando' || (dir !== 1 && dir !== -1)) return;
    empezado = true;
    direccion = dir;
    mantenido = 0;
    peso = limitarPeso(peso + dir * D.pasoToque);
  }

  /** Se suelta el botón (o la tecla). */
  function soltar() {
    direccion = 0;
    mantenido = 0;
  }

  function siguienteCliente() {
    cliente += 1;
    peso = 0;
    tiempo = D.tiempoCliente;
    empezado = false;
    intento = 0;
    soltar();
    if (cliente >= D.clientes) estado = 'ganado';
  }

  /**
   * Entrega lo que hay en el plato. Devuelve 'servido' (a menos de la tolerancia; si era el último, acaba la partida), 'pasado' o
   * 'falta' (fuera de la tolerancia: queda un intento más) o 'perdido' (era el último intento) o null (la partida acabó).
   */
  function entregar() {
    if (estado !== 'jugando') return null;
    const dif = Math.round(peso) - pedidos[cliente].gramos; // lo que marca la báscula es el peso redondeado
    if (Math.abs(dif) <= D.tolerancia) {
      puntos += intento === 0 && Math.abs(dif) <= D.toleranciaPerfecta ? 2 : 1;
      ultimo = 'servido';
      siguienteCliente();
      return 'servido';
    }
    intento += 1;
    fallosTotales += 1;
    ultimo = dif > 0 ? 'pasado' : 'falta';
    if (intento >= D.intentos) { estado = 'perdido'; return 'perdido'; }
    soltar();
    return ultimo;
  }

  /** Hace pasar `dt` segundos: cae la fruta si se mantiene pulsado y corre el reloj del cliente (desde que se toca la báscula). */
  function avanzar(dt) {
    if (estado !== 'jugando' || !(dt > 0)) return;
    if (direccion !== 0) {
      const antes = mantenido;
      mantenido += dt;
      // El flujo se integra a trozos de la rampa: media del flujo al principio y al final del fotograma.
      const gramos = ((flujoDe(antes) + flujoDe(mantenido)) / 2) * dt;
      peso = limitarPeso(peso + direccion * gramos);
    }
    if (empezado) {
      tiempo -= dt;
      if (tiempo <= 0) { tiempo = 0; ultimo = 'tiempo'; estado = 'perdido'; }
    }
  }

  return {
    pedidos,
    empujar,
    soltar,
    entregar,
    avanzar,
    /** El pedido del cliente de ahora (null si ya se sirvió a todos). */
    get pedido() { return pedidos[cliente] ?? null; },
    get cliente() { return Math.min(cliente, D.clientes - 1); },
    get clientes() { return D.clientes; },
    /** Peso del plato (g, con decimales mientras cae). Lo que se enseña es `Math.round(peso)`. */
    get peso() { return peso; },
    get diferencia() { return pedidos[cliente] ? peso - pedidos[cliente].gramos : 0; },
    get tiempo() { return tiempo; },
    get fraccionTiempo() { return tiempo / D.tiempoCliente; },
    get empezado() { return empezado; },
    get intentosQuedan() { return D.intentos - intento; },
    get cayendo() { return direccion !== 0 && flujoDe(mantenido) > 0; },
    get fallos() { return fallosTotales; },
    get ultimo() { return ultimo; },
    get estado() { return estado; },
    get terminado() { return estado !== 'jugando'; },
    /** 'perfecto' | 'bien' | 'fallo', o null mientras se juega. */
    resultado() {
      if (estado === 'perdido') return 'fallo';
      if (estado !== 'ganado') return null;
      return puntos >= D.clientes * 2 ? 'perfecto' : 'bien';
    },
  };
}
