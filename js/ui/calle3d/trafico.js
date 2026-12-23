// Reglas del tráfico y de los bichos de la calle en 3D (sin DOM ni three.js, para poder probarlas). Es solo decorado:
// los coches, las bicis, los perros y las palomas no deciden nada del juego. Unidades: 1 = una casilla del plano; x crece
// a lo largo de la calle; velocidades en casillas por segundo. Un «vehículo» es { x, sentido (+1 | -1), v (≥ 0, módulo),
// vmax, largo }; la cebra es { x (centro), ancho, ocupada (hay alguien cruzando) }.

export const MODELOS_VEHICULO = {
  sedan: { largo: 1.5, vmax: [2.6, 3.8], carril: 0 },
  furgoneta: { largo: 1.95, vmax: [2.2, 3.1], carril: 0 },
  utilitario: { largo: 1.25, vmax: [2.8, 4.0], carril: 0 },
  moto: { largo: 0.9, vmax: [3.0, 4.2], carril: 0.5 },
  bici: { largo: 0.75, vmax: [1.3, 1.9], carril: 0.62 },
};
export const COCHES = ['sedan', 'furgoneta', 'utilitario'];

export const DECEL_COMODA = 3.5; // con la que frena un coche normal (casillas/s²)
export const DECEL_MAX = 8; // lo más que puede frenar de golpe
export const ACEL = 2.2;
export const HUECO_MIN = 0.7; // hueco que se deja con el de delante parado
export const MARGEN_LINEA = 0.45; // dónde se para antes de la cebra

/** z del centro del carril del sentido dado (+1: carril de la acera; -1: carril de enfrente), con el desplazamiento del modelo. */
export function carrilZ(sentido, { acera, calzada }, tipo = 'sedan') {
  const dentro = MODELOS_VEHICULO[tipo]?.carril ?? 0;
  return sentido > 0 ? acera + 1.05 - dentro : acera + calzada - 1.05 + dentro;
}

/** Modelo para un vehículo nuevo: casi siempre un coche; una moto o una bici de vez en cuando si la calidad las admite. */
export function elegirModelo(azar, { bici = false } = {}) {
  const r = azar();
  if (bici && r < 0.08) return 'bici';
  if (bici && r < 0.14) return 'moto';
  return COCHES[Math.floor(azar() * COCHES.length) % COCHES.length];
}

/** Velocidad máxima de un vehículo de ese modelo, con un número entre 0 y 1. */
export function velocidadMaxima(modelo, u) {
  const [a, b] = (MODELOS_VEHICULO[modelo] ?? MODELOS_VEHICULO.sedan).vmax;
  return a + (b - a) * Math.min(1, Math.max(0, u));
}

/** Hueco entre el parachoques de `c` y la parte de atrás de `delante` (negativo: se tocan). */
export function huecoHasta(c, delante) {
  return (delante.x - c.x) * c.sentido - (delante.largo + c.largo) / 2;
}

/** El vehículo que va justo delante de `c` en su mismo sentido, o null. */
export function delanteDe(c, todos) {
  let mejor = null;
  let distancia = Infinity;
  for (const o of todos) {
    if (o === c || o.sentido !== c.sentido) continue;
    const d = (o.x - c.x) * c.sentido;
    if (d > 0 && d < distancia) { mejor = o; distancia = d; }
  }
  return mejor;
}

/** Distancia (en el sentido de la marcha) desde el morro de `c` hasta la línea de parada de la cebra (negativa: ya la pasó). */
export function distanciaALinea(c, cebra) {
  const linea = cebra.x - c.sentido * (cebra.ancho / 2 + MARGEN_LINEA);
  const morro = c.x + c.sentido * c.largo / 2;
  return (linea - morro) * c.sentido;
}

/**
 * A qué velocidad quiere ir `c` (módulo): la suya, o menos si tiene a alguien delante (no lo toca: frena con la distancia
 * de seguridad) o si hay gente cruzando por la cebra y aún no ha llegado a la línea de parada.
 */
export function velocidadObjetivo(c, { delante = null, cebra = null } = {}) {
  let objetivo = c.vmax;
  if (delante) {
    const libre = Math.max(0, huecoHasta(c, delante) - HUECO_MIN);
    objetivo = Math.min(objetivo, Math.sqrt(delante.v * delante.v + 2 * DECEL_COMODA * libre));
  }
  if (cebra?.ocupada) {
    const d = distanciaALinea(c, cebra);
    if (d >= -0.4) objetivo = Math.min(objetivo, d > 0 ? Math.sqrt(2 * DECEL_COMODA * d) : 0);
  }
  return objetivo;
}

/** Acelera o frena hacia la velocidad objetivo con los límites de un coche. */
export function avanzarVelocidad(v, objetivo, dt) {
  if (objetivo > v) return Math.min(objetivo, v + ACEL * Math.max(0, dt));
  return Math.max(objetivo, v - DECEL_MAX * Math.max(0, dt));
}

/**
 * ¿Puede alguien empezar a cruzar por la cebra? No si un vehículo está encima de ella o llega demasiado cerca para parar
 * antes de la línea (así nadie tiene que frenar de golpe).
 */
export function puedeCruzar(cebra, vehiculos) {
  for (const o of vehiculos) {
    const izq = Math.min(o.x - o.largo / 2, o.x + o.largo / 2);
    const der = Math.max(o.x - o.largo / 2, o.x + o.largo / 2);
    if (der > cebra.x - cebra.ancho / 2 - 0.3 && izq < cebra.x + cebra.ancho / 2 + 0.3) return false; // encima
    const d = distanciaALinea(o, cebra);
    if (d >= -0.4 && d < (o.v * o.v) / (2 * DECEL_COMODA) + 0.8) return false; // llega y no le da tiempo a parar
  }
  return true;
}

/** ¿Hay sitio para que aparezca un vehículo nuevo en `x`, yendo en `sentido`? (nada de su sentido cerca). */
export function puedeAparecer(vehiculos, sentido, x, largo) {
  return !vehiculos.some((o) => o.sentido === sentido && Math.abs(o.x - x) < 6 + (o.largo + largo) / 2);
}

/** Cuántos vehículos quiere la calle: entre 1 y el tope, según la afluencia (0–1). */
export function vehiculosObjetivo(tope, afluencia) {
  if (!(tope > 0)) return 0;
  const a = Math.min(1, Math.max(0, Number.isFinite(afluencia) ? afluencia : 0));
  return Math.max(1, Math.round(tope * (0.3 + 0.7 * a)));
}

// ---------- Palomas y perros ----------

/** La primera amenaza (peatón o vehículo, con x y z) a menos de `radio` de la paloma, o null. */
export function amenazaCercana(paloma, amenazas, radio = 1.1) {
  for (const a of amenazas) {
    const dx = a.x - paloma.x, dz = a.z - paloma.z;
    if (dx * dx + dz * dz < radio * radio) return a;
  }
  return null;
}

/** ¿Hay alguien a menos de `radio` de la paloma? Entonces sale volando. */
export function debeHuir(paloma, amenazas, radio = 1.1) {
  return amenazaCercana(paloma, amenazas, radio) !== null;
}

/**
 * Un perro que sigue a su dueño con la correa floja: se mueve hacia un punto junto a él (delante, algo apartado) con
 * suavidad. Devuelve { x, z, rumbo } nuevos. `dueno` = { x, z, sentido (+1 | -1: hacia dónde camina) }.
 */
export function seguirDueno(perro, dueno, dt) {
  const objX = dueno.x + dueno.sentido * 0.62;
  const objZ = dueno.z + 0.28;
  const k = Math.min(1, Math.max(0, dt) * 5);
  const x = perro.x + (objX - perro.x) * k;
  const z = perro.z + (objZ - perro.z) * k;
  const rumbo = Math.hypot(objX - perro.x, objZ - perro.z) > 0.05 ? Math.atan2(objX - perro.x, objZ - perro.z) : perro.rumbo ?? 0;
  return { x, z, rumbo };
}

/** Segundos hasta la próxima vez de algo aleatorio (un claxon, un ladrido): entre `min` y `max`. */
export function esperaAleatoria(azar, min, max) {
  return min + azar() * Math.max(0, max - min);
}

/** El tejado (o el balcón) donde se sienta el gato: un índice estable entre 0 y n - 1, a partir de una semilla. */
export function sitioDelGato(n, semilla) {
  if (!(n > 0)) return -1;
  return Math.abs(Math.floor(semilla)) % n;
}
