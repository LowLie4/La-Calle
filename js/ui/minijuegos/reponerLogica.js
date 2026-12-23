// Lógica pura del minijuego «Reponer» (docs/comercio.md, 8.4 y 16): sin DOM ni reloj. Quien lo usa (reponer.js, o los tests) le
// dice qué balda se pulsa y cuánto tiempo pasa, y él lleva la cuenta de los productos, del tiempo y de los fallos.
//
// Llega una remesa de productos en un carro y hay que dejar cada uno en la balda de su sección, uno a uno, antes de que se
// acabe el tiempo. Hay cuatro baldas (de las seis secciones de la tienda); cada una lleva un nombre, un símbolo y un color,
// para no depender solo del color. Un producto en la balda que no es la suya no se queda ahí: vuelve al carro y cuesta unos
// segundos (`penalizacion`). El reloj corre desde la primera pulsación.
// «Perfecto»: todo colocado, como mucho un fallo y con tiempo de sobra. Si se acaba el tiempo, «fallo».
//
// Teclado: 1–4 colocan en esa balda; flechas (o WASD) mueven la selección y Espacio o Intro colocan en la elegida.
// Todos los ajustes están en DIFICULTAD para retocarlos tras probar a mano.
import { crearPrng, mezclarSemilla } from '../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  baldas: 4, // baldas en pantalla (de las seis secciones)
  productos: 12, // productos de la remesa (se reparten a partes iguales entre las baldas)
  tiempo: 28, // s para colocarlo todo
  penalizacion: 2.5, // s que se pierden por cada producto en la balda equivocada
  visibles: 3, // productos que se ven en el carro, contando el que llevas en la mano
  perfectoFallos: 1, // fallos que admite un «perfecto»
  perfectoSobra: 8, // s que tienen que sobrar para un «perfecto»
});

/**
 * Las seis secciones de la tienda con sus productos de cuatro en cuatro. El símbolo y el color distinguen cada balda
 * (el símbolo es lo que no depende de ver bien los colores).
 */
export const SECCIONES = Object.freeze([
  Object.freeze({ id: 'basicos', nombre: 'Alimentación', icono: '🥖', simbolo: '●', color: '#c9822b', productos: Object.freeze([
    Object.freeze({ icono: '🥖', nombre: 'Pan' }), Object.freeze({ icono: '🥛', nombre: 'Leche' }),
    Object.freeze({ icono: '🍝', nombre: 'Pasta' }), Object.freeze({ icono: '🥫', nombre: 'Conservas' })]) }),
  Object.freeze({ id: 'bebidas', nombre: 'Bebidas', icono: '🥤', simbolo: '■', color: '#2f7fd0', productos: Object.freeze([
    Object.freeze({ icono: '💧', nombre: 'Agua' }), Object.freeze({ icono: '🥤', nombre: 'Refresco' }),
    Object.freeze({ icono: '🧃', nombre: 'Zumo' }), Object.freeze({ icono: '🍷', nombre: 'Vino' })]) }),
  Object.freeze({ id: 'frescos', nombre: 'Frescos', icono: '🥬', simbolo: '▲', color: '#3d9a46', productos: Object.freeze([
    Object.freeze({ icono: '🥬', nombre: 'Verdura' }), Object.freeze({ icono: '🍎', nombre: 'Fruta' }),
    Object.freeze({ icono: '🧀', nombre: 'Queso' }), Object.freeze({ icono: '🐟', nombre: 'Pescado' })]) }),
  Object.freeze({ id: 'congelados', nombre: 'Congelados', icono: '🧊', simbolo: '◆', color: '#35a7b8', productos: Object.freeze([
    Object.freeze({ icono: '🍦', nombre: 'Helado' }), Object.freeze({ icono: '🍕', nombre: 'Pizza' }),
    Object.freeze({ icono: '🥦', nombre: 'Verdura congelada' }), Object.freeze({ icono: '🦐', nombre: 'Marisco' })]) }),
  Object.freeze({ id: 'hogar', nombre: 'Hogar', icono: '🧻', simbolo: '★', color: '#a35fc2', productos: Object.freeze([
    Object.freeze({ icono: '🧻', nombre: 'Papel' }), Object.freeze({ icono: '🧴', nombre: 'Detergente' }),
    Object.freeze({ icono: '🧼', nombre: 'Jabón' }), Object.freeze({ icono: '🕯️', nombre: 'Velas' })]) }),
  Object.freeze({ id: 'bazar', nombre: 'Bazar', icono: '🧸', simbolo: '✚', color: '#d2566b', productos: Object.freeze([
    Object.freeze({ icono: '🧸', nombre: 'Peluche' }), Object.freeze({ icono: '👕', nombre: 'Camiseta' }),
    Object.freeze({ icono: '☕', nombre: 'Taza' }), Object.freeze({ icono: '⚽', nombre: 'Pelota' })]) }),
]);

/** Mezcla `lista` (Fisher-Yates) con el generador `r`. Devuelve una copia. */
function barajar(r, lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Crea una partida. `semilla` reparte las baldas y la remesa (la misma semilla, la misma partida). Uso: `colocar(k)` al pulsar
 * la balda k (0 a 3) y `avanzar(dt)` en cada fotograma.
 */
export function crearJuego({ semilla = 0 } = {}) {
  const D = DIFICULTAD;
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  const r = crearPrng(mezclarSemilla(sem, 0x4e90));

  // Las baldas: cuatro secciones al azar y en orden al azar.
  const baldas = barajar(r, SECCIONES).slice(0, D.baldas).map((s, k) => ({ indice: k, id: s.id, nombre: s.nombre, icono: s.icono, simbolo: s.simbolo, color: s.color }));
  // La remesa: el mismo número de productos para cada balda, mezclados (y sin repetir balda seguidos entre los tres primeros).
  const reparto = [];
  for (let i = 0; i < D.productos; i++) reparto.push(i % D.baldas);
  let mezcla = barajar(r, reparto);
  for (let intento = 0; intento < 20 && mezcla.some((b, i) => i > 0 && b === mezcla[i - 1] && i < 3); intento++) mezcla = barajar(r, reparto);
  const cola = mezcla.map((balda) => {
    const lista = SECCIONES.find((s) => s.id === baldas[balda].id).productos;
    const p = lista[Math.floor(r() * lista.length) % lista.length];
    return { balda, icono: p.icono, nombre: p.nombre };
  });

  const colocados = new Array(D.baldas).fill(0); // productos que lleva cada balda
  let indice = 0; // producto que llevas en la mano
  let tiempo = D.tiempo;
  let fallos = 0;
  let empezado = false;
  let estado = 'jugando'; // 'jugando' | 'ganado' | 'perdido'

  /**
   * Pone el producto que llevas en la balda `k`. Devuelve 'bien' (era la suya), 'mal' (no lo era: cuesta tiempo) o null (no
   * pasa nada: la partida acabó o la balda no existe).
   */
  function colocar(k) {
    if (estado !== 'jugando' || !Number.isInteger(k) || k < 0 || k >= D.baldas) return null;
    empezado = true;
    if (cola[indice].balda === k) {
      colocados[k] += 1;
      indice += 1;
      if (indice >= cola.length) estado = 'ganado';
      return 'bien';
    }
    fallos += 1;
    tiempo -= D.penalizacion;
    if (tiempo <= 0) { tiempo = 0; estado = 'perdido'; }
    return 'mal';
  }

  /** Hace pasar `dt` segundos (el reloj solo corre con la partida empezada y sin acabar). */
  function avanzar(dt) {
    if (estado !== 'jugando' || !empezado || !(dt > 0)) return;
    tiempo -= dt;
    if (tiempo <= 0) { tiempo = 0; estado = 'perdido'; }
  }

  return {
    baldas,
    cola,
    colocar,
    avanzar,
    /** El producto que llevas en la mano (null si ya no queda ninguno). */
    get actual() { return cola[indice] ?? null; },
    /** Los que vienen después, hasta completar `visibles` contando el de la mano. */
    get siguientes() { return cola.slice(indice + 1, indice + D.visibles); },
    colocados,
    get hechos() { return indice; },
    get total() { return cola.length; },
    get tiempo() { return tiempo; },
    get fraccionTiempo() { return tiempo / D.tiempo; },
    get fallos() { return fallos; },
    get empezado() { return empezado; },
    get estado() { return estado; },
    get terminado() { return estado !== 'jugando'; },
    /** 'perfecto' | 'bien' | 'fallo', o null mientras se juega. */
    resultado() {
      if (estado === 'perdido') return 'fallo';
      if (estado !== 'ganado') return null;
      return fallos <= D.perfectoFallos && tiempo >= D.perfectoSobra ? 'perfecto' : 'bien';
    },
  };
}
