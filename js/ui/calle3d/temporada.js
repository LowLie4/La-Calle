// Temporadas de la calle en 3D (decoración de las fachadas y de la calle). Lógica pura, sin DOM ni three.js:
//  - temporadaDe(fecha): qué época del año es con la fecha LOCAL del navegador (el juego no tiene calendario propio:
//    «la fecha de juego» de js/sim/tiempo.js solo cuenta días desde 2026; la nieve de Navidad también usa la fecha real);
//  - elegirTemporada({ fecha, forzada, activa }): la que se dibuja, con el ajuste del jugador y la que fuerza el modo desarrollador;
//  - leerDecoracion / guardarDecoracion: el ajuste «Decoración de temporada» (clave la-calle:temporada, 'si' | 'no').
// Es solo parte visual: no toca js/sim ni lo guardado de la partida.
import { enTemporadaNavidena } from './nieve.js';

export const CLAVE_TEMPORADA = 'la-calle:temporada';
export const TEMPORADAS = ['navidad', 'primavera', 'verano', 'otono', 'fiestas'];

// Con md = mes (0–11) * 100 + día. Los tramos no se solapan; del 7 de enero al 19 de marzo no hay decoración (invierno a secas).
//   navidad:   1 dic – 6 ene (la misma que la nieve de Navidad)
//   primavera: 20 mar – 19 jun
//   fiestas:   20 – 30 jun (San Juan y San Pedro) y 10 – 20 ago (fiestas del barrio)
//   verano:    1 jul – 22 sep (menos las fiestas de agosto)
//   otoño:     23 sep – 30 nov
const md = (fecha) => fecha.getMonth() * 100 + fecha.getDate();

/** La temporada de una fecha: 'navidad' | 'primavera' | 'verano' | 'otono' | 'fiestas' | null (invierno sin decorar). */
export function temporadaDe(fecha = new Date()) {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return null;
  if (enTemporadaNavidena(fecha)) return 'navidad';
  const f = md(fecha);
  if (f >= 220 && f < 520) return 'primavera';
  if ((f >= 520 && f <= 530) || (f >= 710 && f <= 720)) return 'fiestas';
  if (f >= 531 && f <= 822) return 'verano';
  if (f >= 823 && f <= 1030) return 'otono';
  return null;
}

/**
 * La temporada que se dibuja. `activa`: el ajuste del jugador (false: nada); `forzada`: la del modo desarrollador
 * ('auto' o vacío = la de la fecha, 'ninguna' = sin decoración, o una de TEMPORADAS).
 */
export function elegirTemporada({ fecha = new Date(), forzada = 'auto', activa = true } = {}) {
  if (!activa) return null;
  if (forzada === 'ninguna') return null;
  if (TEMPORADAS.includes(forzada)) return forzada;
  return temporadaDe(fecha);
}

/** ¿Está activada la decoración de temporada en los ajustes? (Sí por defecto: solo un «no» guardado la apaga.) */
export function leerDecoracion(almacen) {
  try { return almacen?.getItem(CLAVE_TEMPORADA) !== 'no'; } catch { return true; }
}

export function guardarDecoracion(almacen, activa) {
  try { almacen?.setItem(CLAVE_TEMPORADA, activa ? 'si' : 'no'); } catch { /* sin espacio: no pasa nada */ }
}

const COPAS = {
  otono: ['#c8702a', '#b8862a', '#a4452a', '#8f7a2a'],
  primavera: ['#6f9a4a', '#7fa85a', '#639050'],
};

/** Color de la copa de un árbol en esa temporada (según una semilla estable), o null si se queda como siempre. */
export function colorCopa(temporada, semilla = 0) {
  const lista = COPAS[temporada];
  return lista ? lista[Math.abs(Math.floor(semilla)) % lista.length] : null;
}
