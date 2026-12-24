// Reglas del clima visual de la calle en 3D (sin DOM ni three.js, para poder probarlas):
//  - humedad (0–1): lo mojado que está el suelo; sube rápido con la lluvia, se seca despacio y, mientras se derrite la nieve, queda húmedo;
//  - nieve acumulada (0–1): cuánta nieve hay posada en tejados, aceras y mobiliario; crece con la nevada y se derrite con el
//    buen tiempo (más deprisa con la ola de calor y la lluvia);
//  - aspecto del suelo mojado y de los destellos de las luces sobre él.
// Todo es visual: no toca js/sim. Los tiempos son segundos reales.

export const TIEMPOS = {
  mojarse: 30, // segundos de lluvia continua hasta estar del todo mojado
  secarse: 150, // segundos para secarse del todo con buen tiempo
  nevarEntera: 100, // segundos de nevada de intensidad 1 hasta cubrirlo todo
  derretirse: 360, // segundos con buen tiempo hasta que no quede nada
  derretirseCalor: 3, // se derrite tantas veces más rápido con el evento «calor»
  derretirseLluvia: 3, // y con la lluvia
};

const entre01 = (x) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));

/**
 * Siguiente humedad del suelo. `lluvia` (0–1): intensidad de la lluvia ahora (el evento de calle es todo o nada);
 * `derritiendo` (0–1): cuánta nieve se está derritiendo (deja el suelo a medio mojar).
 */
export function avanzarHumedad(humedad, { lluvia = 0, derritiendo = 0 } = {}, dt = 0) {
  const h = entre01(humedad);
  const objetivo = entre01(Math.max(entre01(lluvia), 0.55 * entre01(derritiendo)));
  const paso = Math.max(0, dt);
  if (objetivo > h) return Math.min(objetivo, h + paso / TIEMPOS.mojarse);
  return Math.max(objetivo, h - paso / TIEMPOS.secarse);
}

/**
 * Siguiente nieve acumulada. `nevando` (0–1): intensidad de la nevada; con `lluvia` o `calor` (booleanos) lo posado se
 * derrite más deprisa y mientras nieva con lluvia no se acumula nada. Devuelve { nieve, derritiendo (0–1) }.
 */
export function avanzarNieve(nieve, { nevando = 0, lluvia = false, calor = false } = {}, dt = 0) {
  const n = entre01(nieve);
  const paso = Math.max(0, dt);
  const cae = lluvia ? 0 : entre01(nevando);
  if (cae > 0.02) return { nieve: Math.min(1, n + (cae * paso) / TIEMPOS.nevarEntera), derritiendo: 0 };
  let velocidad = 1 / TIEMPOS.derretirse;
  if (calor) velocidad *= TIEMPOS.derretirseCalor;
  if (lluvia) velocidad *= TIEMPOS.derretirseLluvia;
  const nueva = Math.max(0, n - velocidad * paso);
  return { nieve: nueva, derritiendo: n > 0 && nueva < n ? 1 : 0 };
}

/**
 * Cómo se ve un suelo con esta humedad: { rugosidad (se multiplica por la del material seco: 1 = igual, menos = más brillante),
 * oscuro (se multiplica por el color: 1 = igual, menos = más oscuro) }.
 */
export function aspectoMojado(humedad) {
  const h = entre01(humedad);
  return { rugosidad: 1 - 0.7 * h, oscuro: 1 - 0.3 * h };
}

/**
 * Opacidad de los destellos de las luces sobre el suelo mojado (0–1): hace falta suelo mojado y luz que reflejar (noche
 * o poca luz); de día casi no se ven.
 */
export function opacidadDestello(humedad, noche) {
  return entre01(humedad) * (0.12 + 0.88 * entre01(noche));
}

/** Opacidad de los charcos (0–1): aparecen cuando el suelo ya está bastante mojado y desaparecen al secarse. */
export function opacidadCharcos(humedad) {
  return entre01((humedad - 0.25) / 0.6) * 0.6;
}

/** Cuánta nieve (0–1) se ve en el mobiliario y los coches: un poco más tarde que en los tejados y aceras. */
export function nieveEnMobiliario(nieve) {
  return entre01((nieve - 0.2) / 0.8);
}
