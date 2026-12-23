// Minijuegos de ayuda: de vez en cuando alguien del local pide una mano (la parte jugable está en js/ui/minijuegos).
// Aquí vive solo lo que hay que validar en el servidor: qué minijuegos existen, cuánto pagan y los límites para
// que no se pueda hacer trampa. La acción `cobrarMinijuego` { juego, resultado: 'bien' | 'perfecto' } cobra una
// recompensa en dinero (sin tocar las estadísticas de ingresos, como las misiones diarias).
//
// Recompensa: base del minijuego (céntimos de un bar de barrio) × multiplicador de la categoría (escalar con
// multiplicadorLocal, como los ingresos); «perfecto» paga un 50 % más y «Manitas» (árbol del prestigio), hasta otro tanto. No hay penalización por fallar: simplemente no se cobra.
//
// Cada línea de negocio tiene los suyos (idsMinijuegos en datos/negocios.js): solo se cobran los del negocio del local. El
// restaurante conserva sus seis; el comercio, `suelo` (compartido) y los cuatro propios (reponer, escaner, fruta y carritos,
// desde la 0.37.0). Un juego de la otra línea se rechaza («Ese minijuego no existe.»), en el navegador y en el servidor. El
// cupo diario y la espera entre cobros son comunes: no dependen de la línea.
//
// Límites (por local, guardados en local.minijuegos = { dia, hechos, ultimo }):
//   · como mucho MAX_POR_DIA cobros por día de juego (dia = día de juego del último cobro; hechos = cobros de ese día);
//   · al menos ESPERA_MINIMA intervalos de juego entre dos cobros (ultimo = intervalo del último cobro, o null).
// Con 4 cobros «perfectos» al día se llega, como mucho, a un 7,5 % de lo que ingresa un día muy flojo de la
// categoría (la referencia mínima de las misiones diarias: 400 monedas de bar); a un local normal, bastante menos.
import { escalar, multiplicadorLocal } from './local.js';
import { diaDeIntervalo } from './tiempo.js';
import { datosNegocio } from './datos/negocios.js';
import { bonoPrestigio } from './datos/prestigio.js';

/** base: lo que paga «bien» en un bar de barrio (céntimos). Los ids no se renombran: viajan en las acciones. */
export const MINIJUEGOS = {
  lavaplatos: { base: 500 },
  cocina: { base: 500 },
  camarero: { base: 450 },
  cliente: { base: 400 },
  suelo: { base: 400 },
  sarten: { base: 500 },
  // Los propios del comercio (docs/comercio.md, 8.4 y 16): solo se cobran en una tienda.
  reponer: { base: 500 },
  escaner: { base: 500 },
  fruta: { base: 450 },
  carritos: { base: 450 },
};
/** Todos los ids (de todas las líneas). Lo que se cobra en cada una lo dice `idsMinijuegos` de su negocio. */
export const IDS_MINIJUEGOS = Object.keys(MINIJUEGOS);
/** Los cuatro que solo existen en el comercio (el restaurante los rechaza). */
export const MINIJUEGOS_PROPIOS_COMERCIO = Object.freeze(['reponer', 'escaner', 'fruta', 'carritos']);
export const RESULTADOS = ['bien', 'perfecto'];
export const BONUS_PERFECTO = 150; // «perfecto» paga el 150 % de «bien» (tantos por cien)
export const MAX_POR_DIA = 4; // cobros por día de juego
export const ESPERA_MINIMA = 30; // intervalos de juego entre dos cobros (≈ 3 min reales)

/** Estado inicial de local.minijuegos (el mismo que pone crearLocal). */
export function minijuegosVacios() {
  return { dia: -1, hechos: 0, ultimo: null };
}

/** ¿Existe este minijuego en la línea de negocio del local? */
export function esMinijuegoDe(local, juego) {
  return Object.hasOwn(MINIJUEGOS, juego) && datosNegocio(local).idsMinijuegos.includes(juego);
}

/** Lo que paga un minijuego en este local (céntimos). 0 si el juego (en su línea) o el resultado no existen. */
export function recompensaMinijuego(local, juego, resultado) {
  if (!esMinijuegoDe(local, juego) || !RESULTADOS.includes(resultado)) return 0;
  const base = MINIJUEGOS[juego].base;
  const bruto = resultado === 'perfecto' ? Math.floor((base * BONUS_PERFECTO) / 100) : base;
  const premio = escalar(bruto, multiplicadorLocal(local));
  const extra = bonoPrestigio(local, 'minijuegos'); // «Manitas», del árbol del prestigio: más premio, los mismos cobros al día
  return extra > 0 ? escalar(premio, 100 + extra) : premio;
}

/** Cobros hechos hoy (el día de juego de `intervalo`). */
export function minijuegosHoy(local, intervalo) {
  const m = local.minijuegos;
  return m && m.dia === diaDeIntervalo(intervalo) ? m.hechos : 0;
}

/** Motivo por el que ahora no se puede cobrar un minijuego, o null si se puede. */
export function motivoNoMinijuego(local, intervalo) {
  if (!Number.isInteger(intervalo)) return 'No se puede cobrar ahora.';
  if (minijuegosHoy(local, intervalo) >= MAX_POR_DIA) return 'Hoy ya has ayudado bastante: mañana habrá más trabajo.';
  const ultimo = local.minijuegos?.ultimo;
  if (Number.isInteger(ultimo) && intervalo - ultimo < ESPERA_MINIMA) return 'Acabas de ayudar a alguien: espera un poco.';
  return null;
}

/** Cobra un minijuego en el intervalo `intervalo`. Muta el local; null si va bien o el motivo del fallo. */
export function cobrarMinijuego(local, accion, intervalo) {
  const { juego, resultado } = accion ?? {};
  if (typeof juego !== 'string' || !esMinijuegoDe(local, juego)) return 'Ese minijuego no existe.';
  if (typeof resultado !== 'string' || !RESULTADOS.includes(resultado)) return 'El resultado del minijuego no es válido.';
  const motivo = motivoNoMinijuego(local, intervalo);
  if (motivo) return motivo;
  const hechos = minijuegosHoy(local, intervalo);
  local.dinero += recompensaMinijuego(local, juego, resultado);
  local.minijuegos = { dia: diaDeIntervalo(intervalo), hechos: hechos + 1, ultimo: intervalo };
  return null;
}
