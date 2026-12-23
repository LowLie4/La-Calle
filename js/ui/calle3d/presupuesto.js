// Presupuesto gráfico de las mejoras de la calle en 3D (clima, vida, temporada y cámara) por calidad. Es solo aritmética
// (sin three.js ni DOM) para poder probarla. En BAJA todo lo nuevo es mínimo o se apaga; el móvil debe ir fluido.
// Los topes son por calle (no por local): con 8 locales no hay más bichos, solo se reparten en más calle.
// Las claves de calidad son las de siempre: 'baja' | 'media' | 'alta' (ajuste «la-calle:calidad»).

export const PRESUPUESTO_CALLE = {
  baja: {
    // Clima: en baja solo se moja el asfalto (cambia el material) y la nieve se acumula en tejados y aceras.
    charcos: 0, ondas: 0, destellos: false, nieveEnMobiliario: false,
    // Vida: peatones que cruzan por el paso de cebra, y nada más.
    cruces: 1, bici: false, perros: 0, palomas: 0, gato: false, sonidoAmbiente: false,
    // Temporada: solo lo que va en la fachada (una malla para toda la calle).
    densidadDeco: 0.45, decoBalcones: false, decoArboles: false, hojas: 0, petalos: 0,
  },
  media: {
    charcos: 8, ondas: 14, destellos: true, nieveEnMobiliario: true,
    cruces: 2, bici: true, perros: 1, palomas: 4, gato: true, sonidoAmbiente: true,
    densidadDeco: 0.8, decoBalcones: true, decoArboles: true, hojas: 36, petalos: 0,
  },
  alta: {
    charcos: 16, ondas: 30, destellos: true, nieveEnMobiliario: true,
    cruces: 3, bici: true, perros: 2, palomas: 8, gato: true, sonidoAmbiente: true,
    densidadDeco: 1, decoBalcones: true, decoArboles: true, hojas: 90, petalos: 40,
  },
};

/** Presupuesto de una calidad (una desconocida usa la media, como el resto de la vista). */
export function presupuestoCalle(calidad) {
  return PRESUPUESTO_CALLE[calidad] ?? PRESUPUESTO_CALLE.media;
}

/**
 * Cuántos de «algo» (palomas, perros…) caben en una calle con tantos locales y a tanta afluencia (0–1): nunca pasa del tope
 * de la calidad y, con la calle vacía de gente, baja a la mitad. Siempre es un entero entre 0 y el tope.
 */
export function cuantosCaben(tope, afluencia = 1) {
  if (!(tope > 0)) return 0;
  const a = Math.min(1, Math.max(0, Number.isFinite(afluencia) ? afluencia : 1));
  return Math.min(tope, Math.max(1, Math.round(tope * (0.5 + 0.5 * a))));
}

/**
 * Cuántas bombillas, farolillos o banderines se ponen en un tramo de fachada de `ancho` casillas: más densidad, más cosas,
 * pero siempre un mínimo para que se note y un tope para no llenar la malla (por local).
 */
export function elementosDeTramo(ancho, densidad, porCasilla = 4, maximo = 40) {
  const n = Math.round(Math.max(0, ancho) * porCasilla * Math.min(1, Math.max(0, densidad)));
  return Math.min(maximo, Math.max(densidad > 0 ? 2 : 0, n));
}

// ---------- Ajuste «Vida en la calle» ----------
export const CLAVE_VIDA = 'la-calle:vida-calle';

/** ¿Está activada la vida extra de la calle (bicis, perros, palomas, gato, claxon y ladridos) en los ajustes? (Sí por defecto.) */
export function leerVida(almacen) {
  try { return almacen?.getItem(CLAVE_VIDA) !== 'no'; } catch { return true; }
}

export function guardarVida(almacen, activa) {
  try { almacen?.setItem(CLAVE_VIDA, activa ? 'si' : 'no'); } catch { /* sin espacio: no pasa nada */ }
}
