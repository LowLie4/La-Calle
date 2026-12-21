// Sin ti el servicio rinde menos. Mientras el jugador no está (más allá de un tiempo de gracia), lo que GANA su
// local se queda en FACTOR_AUSENCIA por cien; lo que pierde (sueldos de una noche floja, deudas) no se reduce,
// para no regalar dinero ni esquivar deudas. Se aplica dentro de la simulación (intervalo.js), intervalo a
// intervalo, igual en solitario (sinConexion.js) que en una calle con amigos (servidor/sync.js y la copia del
// navegador): así da lo mismo en cuántos tramos se simule una ausencia, y el servidor y el navegador coinciden.
//
// Campos del local (solo locales de personas; los bots no los llevan y nunca se penalizan):
//   presenteHasta: intervalo hasta el que el dueño cuenta como presente (su última actividad + la gracia).
//                  Sin el campo, siempre presente (la partida en solitario mientras juegas).
//   netoAusente:   lo que habría ganado (o perdido) el local desde que empezó la ausencia, sin recortar.
//                  Solo existe durante una ausencia; el primer intervalo con el dueño presente lo borra.
// Con S = netoAusente, el dinero que cambia en un intervalo con neto d es recorte(S + d) − recorte(S), donde
// recorte(x) = x × FACTOR_AUSENCIA / 100 si x > 0, y x si no. Al final de la ausencia, el local ha ganado
// recorte(neto total): el FACTOR_AUSENCIA % de la ganancia neta, o la pérdida entera.
// Solo sumas, restas, multiplicaciones y divisiones: el mismo resultado en cualquier navegador y en el servidor.
import { INTERVALOS_POR_HORA_REAL } from './tiempo.js';

export const FACTOR_AUSENCIA = 20; // tantos por cien de la ganancia neta mientras no estás
export const GRACIA_INTERVALOS = INTERVALOS_POR_HORA_REAL; // 1 hora real sin recorte (pestaña dormida, comer…)

/** Lo que queda de un neto acumulado durante una ausencia: el FACTOR_AUSENCIA % si es ganancia; entero si es pérdida. */
export function gananciaAusente(neto) {
  return neto > 0 ? (neto * FACTOR_AUSENCIA) / 100 : neto;
}

/** ¿Cuenta el dueño del local como presente en el intervalo i? */
export function presente(local, i) {
  return local.presenteHasta === undefined || local.presenteHasta === null || i < local.presenteHasta;
}

/**
 * Neto que de verdad cobra el local en el intervalo i, de un neto sin recortar `neto` (ingresos − gastos).
 * Lleva la cuenta de la ausencia en local.netoAusente. Muta el local.
 */
export function netoConAusencia(local, i, neto) {
  if (presente(local, i)) {
    if (local.netoAusente !== undefined) delete local.netoAusente;
    return neto;
  }
  const antes = local.netoAusente ?? 0;
  const despues = antes + neto;
  local.netoAusente = despues;
  return gananciaAusente(despues) - gananciaAusente(antes);
}
