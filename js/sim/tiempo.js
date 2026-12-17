// Reloj común del juego. Todos los locales de una calle comparten la misma hora.
// Un día de juego dura 30 minutos reales y se divide en 288 intervalos de 5 minutos de juego.

export const EPOCA_MS = Date.UTC(2026, 0, 1);
export const MS_POR_INTERVALO = 6250;
export const MINUTOS_POR_INTERVALO = 5;
export const INTERVALOS_POR_DIA = 288;
export const INTERVALOS_POR_HORA_REAL = 3600000 / MS_POR_INTERVALO; // 576

export function intervaloDesdeMs(ms) {
  return Math.floor((ms - EPOCA_MS) / MS_POR_INTERVALO);
}

export function msDesdeIntervalo(i) {
  return EPOCA_MS + i * MS_POR_INTERVALO;
}

export function diaDeIntervalo(i) {
  return Math.floor(i / INTERVALOS_POR_DIA);
}

export function minutoDelDia(i) {
  const r = i % INTERVALOS_POR_DIA;
  return (r < 0 ? r + INTERVALOS_POR_DIA : r) * MINUTOS_POR_INTERVALO;
}

/** Franjas: desayuno 7–11, comida 13–16, merienda 17–19:30, cena 20:30–24, noche 0–7. */
export function franjaDeMinuto(min) {
  if (min < 7 * 60) return 'noche';
  if (min < 11 * 60) return 'desayuno';
  if (min < 13 * 60) return 'entrehoras';
  if (min < 16 * 60) return 'comida';
  if (min < 17 * 60) return 'entrehoras';
  if (min < 19 * 60 + 30) return 'merienda';
  if (min < 20 * 60 + 30) return 'entrehoras';
  return 'cena';
}

export function textoHora(i) {
  const m = minutoDelDia(i);
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}
