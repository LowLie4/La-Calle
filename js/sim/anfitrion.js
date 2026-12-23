// El anfitrión de la calle: la persona que puede cambiar sus reglas (`configurarCalle`, en sabotajes.js) y ceder el puesto
// a otra (docs/sabotaje.md, sección 17).
//
// Estado (campos opcionales, sin subir la versión, como los de vecinos.js: léanse siempre con anfitrionDe y cesionDe):
//   estado.barrio.anfitrion = índice del local del anfitrión   // si falta, el 0: quien creó la calle
//   estado.barrio.cesion = { de, a, intervalo }                // la última cesión: para la espera y para avisar al nuevo
//
// El índice es la posición del local en `estado.locales` (la misma que `miembros.indice` en la base de datos), que no
// cambia nunca: ceder el puesto no mueve a nadie de sitio. No afecta a la simulación: solo a quién se le acepta qué.
import { contextoDeCalle } from './vecinos.js';
import { MS_POR_INTERVALO } from './tiempo.js';

/** Entre dos cesiones en la misma calle, las haga quien las haga: 96 intervalos = 10 min reales. */
export const ESPERA_CESION = 96;

const esPersona = (local) => Boolean(local) && !local.bot;

/** Índice del local del anfitrión. Si el apuntado no vale (no existe o lo lleva la máquina), el 0, que siempre es una persona. */
export function anfitrionDe(estado) {
  const k = estado?.barrio?.anfitrion;
  return Number.isInteger(k) && k >= 0 && esPersona(estado.locales?.[k]) ? k : 0;
}

/** La última cesión, { de, a, intervalo }, o null si no ha habido ninguna. */
export function cesionDe(estado) {
  return estado?.barrio?.cesion ?? null;
}

/** Intervalos que faltan para que el puesto pueda volver a cambiar de manos (0 si ya se puede). */
export function esperaCesion(estado, i) {
  const c = cesionDe(estado);
  return c ? Math.max(0, c.intervalo + ESPERA_CESION - i) : 0;
}

/** Índices de los locales a los que `de` podría ceder el puesto: las demás personas de la calle, también si no están. */
export function candidatosAnfitrion(estado, de = anfitrionDe(estado)) {
  return estado.locales.map((_, k) => k).filter((k) => k !== de && esPersona(estado.locales[k]));
}

/** ¿Puede `de` ceder el puesto a `a` en el intervalo i? null si puede; si no, el motivo. No muta nada. */
export function motivoNoCeder(estado, de, a, i) {
  if (de !== anfitrionDe(estado)) return 'Solo el anfitrión puede ceder el puesto.';
  const otro = Number.isInteger(a) && a >= 0 ? estado.locales[a] : undefined;
  if (!otro) return 'Ese local no existe.';
  if (a === de) return 'Ya eres el anfitrión.';
  if (!esPersona(otro)) return 'Los vecinos automáticos no pueden ser anfitriones.';
  const faltan = esperaCesion(estado, i);
  if (faltan > 0) return `El anfitrión acaba de cambiar: espera ${Math.ceil((faltan * MS_POR_INTERVALO) / 60000)} min.`;
  return null;
}

/**
 * Acción `cederAnfitrion` { objetivo (índice del local) }: gratis. Las reglas de la calle se quedan como están, con su espera.
 * Desde ese momento solo el nuevo puede cambiarlas, y solo él puede devolver el puesto.
 */
export function cederAnfitrion(local, { objetivo } = {}, contexto = {}) {
  if (!contextoDeCalle(local, contexto)) return 'Ahora no se puede ceder el anfitrión.';
  const { estado, indice, intervalo: i } = contexto;
  const motivo = motivoNoCeder(estado, indice, objetivo, i);
  if (motivo) return motivo;
  estado.barrio.anfitrion = objetivo;
  estado.barrio.cesion = { de: indice, a: objetivo, intervalo: i };
  return null;
}
