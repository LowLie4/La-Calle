// Dónde va cada local en la calle en 3D y hasta dónde se aleja la cámara. Es solo aritmética (sin three.js), para poder
// comprobarla con tests. Unidades: 1 = una casilla del plano.
import { disposicionCalle } from '../vistaCalle.js';

export const ANCHO_JUGADOR = 6.4;
export const ANCHO_VECINO = 5;
export const LOCALES_DE_SIEMPRE = 6; // hasta aquí la calle se ve exactamente igual que antes de poder crecer a 8
export const DIST_MAX = 34; // lo más lejos que se pone la cámara en una calle de hasta LOCALES_DE_SIEMPRE

/**
 * Posición de cada local a lo largo de la calle (el tuyo en el centro, como en la vista 2D).
 * Devuelve [{ indice, x0, ancho }] de izquierda a derecha.
 */
export function disposicionCalle3D(numLocales, jugador) {
  let x = 0;
  return disposicionCalle(numLocales, jugador).map(({ indice }) => {
    const ancho = indice === jugador ? ANCHO_JUGADOR : ANCHO_VECINO;
    const r = { indice, x0: x, ancho };
    x += ancho;
    return r;
  });
}

/**
 * Encuadre de una calle de `numLocales`: con más de los de siempre, la cámara se aleja más, en proporción a lo que mide la
 * calle, y el suelo llega más allá para que no se vea el borde.
 * Devuelve { distMax, margen (suelo a cada lado, pasada la esquina), trasera (suelo detrás de los edificios) }.
 */
export function encuadreCalle(numLocales) {
  const de = (n) => ANCHO_JUGADOR + ANCHO_VECINO * (n - 1);
  const extra = Math.max(0, numLocales - LOCALES_DE_SIEMPRE);
  const distMax = extra ? (DIST_MAX * de(numLocales)) / de(LOCALES_DE_SIEMPRE) : DIST_MAX;
  return { distMax, margen: 30 + extra * 6, trasera: 20 + extra * 6 };
}

/**
 * Cuánto más lejos está la cámara de lo que llegaba con seis locales (1 = no más). Con ese factor crecen la niebla, la zona con
 * sombras, la lluvia y la nieve: a las distancias de siempre no cambia nada, tenga la calle los locales que tenga.
 */
export function factorLejania(distancia) {
  return Math.max(1, distancia / DIST_MAX);
}
