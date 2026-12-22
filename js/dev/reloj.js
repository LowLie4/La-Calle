// Reloj del modo desarrollador: el reloj del juego (el que decide qué intervalo toca simular) con un desfase sobre el
// real, para poder adelantar el tiempo de golpe y pausarlo. Sin desfase ni pausa es exactamente el reloj real, así
// que la partida real no nota nada. Vive fuera de js/sim (usa el reloj del navegador).
import { msDesdeIntervalo } from '../sim/tiempo.js';

/** real(): milisegundos reales (por defecto Date.now), inyectable para las pruebas. */
export function crearReloj({ real = () => Date.now() } = {}) {
  let desfase = 0; // ms que se suman al reloj real
  let pausadoEn = null; // instante real en que se pausó, o null

  /** Hora del juego (ms desde la época del juego, como Date.now() en la partida real). */
  const ahora = () => (pausadoEn ?? real()) + desfase;

  return {
    ahora,
    pausado: () => pausadoEn !== null,
    pausar() {
      if (pausadoEn === null) pausadoEn = real();
    },
    reanudar() {
      if (pausadoEn === null) return;
      desfase -= real() - pausadoEn; // el tiempo pausado no cuenta
      pausadoEn = null;
    },
    /** Pone el reloj justo al inicio del intervalo `i` (el siguiente por simular de una partida con estado.intervalo = i). */
    fijarIntervalo(i) {
      desfase = msDesdeIntervalo(i) - (pausadoEn ?? real());
    },
    /** Vuelve al reloj real, sin pausa. */
    reiniciar() {
      desfase = 0;
      pausadoEn = null;
    },
  };
}
