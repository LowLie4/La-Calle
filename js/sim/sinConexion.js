// Progreso sin conexión: el restaurante sigue abierto mientras no juegas, hasta un límite de horas.
import { avanzar } from './estado.js';
import { estadisticasLocal } from './local.js';
import { intervaloDesdeMs, msDesdeIntervalo, INTERVALOS_POR_HORA_REAL } from './tiempo.js';

export function limiteIntervalos(local) {
  return estadisticasLocal(local).limiteHoras * INTERVALOS_POR_HORA_REAL;
}

/** Simula hasta el momento actual. Si el reloj va hacia atrás, no hace nada. */
export function ponerseAlDia(estado, ahoraMs) {
  const objetivo = intervaloDesdeMs(ahoraMs);
  const ausenciaMs = Math.max(0, ahoraMs - msDesdeIntervalo(estado.intervalo));
  const { estado: nuevo, resumen } = avanzar(estado, objetivo, {
    limiteIntervalos: limiteIntervalos(estado.locales[estado.jugador]),
  });
  return { estado: nuevo, resumen, ausenciaMs };
}
