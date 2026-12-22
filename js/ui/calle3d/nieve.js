// Lógica pura de la nieve de Navidad de la calle en 3D (sin DOM ni three.js, para poder probarla):
//  - enTemporadaNavidena(fecha): del 1 de diciembre al 6 de enero (inclusive), con la fecha local;
//  - faseNevada(t, ciclo): en qué fase está una nevada y con qué intensidad (0–1) a los t segundos de empezar el ciclo;
//  - crearCiclo(azar) / crearNevadas(azar): ciclos con duraciones e intensidad máxima variables y el reloj que los encadena;
//  - leerNieve / guardarNieve: el ajuste «Nieve de Navidad» (clave la-calle:nieve, 'si' | 'no').
// Es solo parte visual: usa Math.random (por defecto) y la fecha real del navegador; no toca js/sim ni lo guardado de la partida.

export const CLAVE_NIEVE = 'la-calle:nieve';

/** ¿Es temporada de nieve navideña? Del 1 de diciembre al 6 de enero, ambos incluidos. */
export function enTemporadaNavidena(fecha = new Date()) {
  const mes = fecha.getMonth(); // 0 = enero … 11 = diciembre
  const dia = fecha.getDate();
  return mes === 11 || (mes === 0 && dia <= 6);
}

/** ¿Está activada la nieve en los ajustes? (Sí por defecto: solo un «no» guardado la apaga.) */
export function leerNieve(almacen) {
  try { return almacen?.getItem(CLAVE_NIEVE) !== 'no'; } catch { return true; }
}

export function guardarNieve(almacen, activa) {
  try { almacen?.setItem(CLAVE_NIEVE, activa ? 'si' : 'no'); } catch { /* sin espacio: no pasa nada */ }
}

const entre = (azar, a, b) => a + azar() * (b - a);
const suave = (x) => x * x * (3 - 2 * x); // 0..1 con arranque y final suaves

/**
 * Un ciclo de nevada, en segundos: despejado (1–3 min), empieza (10–15 s), nieva (45–120 s), amaina (10–15 s).
 * `maximo` es la intensidad más alta que alcanza (0,3 = nevada fina; 1 = fuerte). Llama a `azar` siempre 5 veces, en este orden.
 */
export function crearCiclo(azar = Math.random) {
  return {
    despejado: entre(azar, 60, 180),
    subida: entre(azar, 10, 15),
    nieva: entre(azar, 45, 120),
    amaina: entre(azar, 10, 15),
    maximo: entre(azar, 0.3, 1),
  };
}

export const duracionCiclo = (c) => c.despejado + c.subida + c.nieva + c.amaina;

/** Fase e intensidad (0–1) a los t segundos del inicio del ciclo. Fuera del ciclo (t < 0 o t ≥ total): despejado. */
export function faseNevada(t, ciclo) {
  if (!(t >= 0)) return { fase: 'despejado', intensidad: 0 };
  let r = t;
  if (r < ciclo.despejado) return { fase: 'despejado', intensidad: 0 };
  r -= ciclo.despejado;
  if (r < ciclo.subida) return { fase: 'empieza', intensidad: ciclo.maximo * suave(r / ciclo.subida) };
  r -= ciclo.subida;
  if (r < ciclo.nieva) return { fase: 'nieva', intensidad: ciclo.maximo };
  r -= ciclo.nieva;
  if (r < ciclo.amaina) return { fase: 'amaina', intensidad: ciclo.maximo * (1 - suave(r / ciclo.amaina)) };
  return { fase: 'despejado', intensidad: 0 };
}

/**
 * El reloj de nevadas: empieza en un punto cualquiera de un ciclo (no siempre despejado) y, al acabar uno, empieza otro.
 * avanzar(dt) devuelve { fase, intensidad }. forzar(true) deja la nevada fuerte y fija; forzar(false) la despeja; forzar(null) vuelve a lo normal.
 */
export function crearNevadas(azar = Math.random) {
  let ciclo = crearCiclo(azar);
  let t = azar() * duracionCiclo(ciclo);
  let forzado = null;
  function avanzar(dt) {
    if (forzado !== null) return forzado ? { fase: 'nieva', intensidad: 1 } : { fase: 'despejado', intensidad: 0 };
    t += Math.max(0, dt);
    for (let guardia = 0; guardia < 4 && t >= duracionCiclo(ciclo); guardia++) {
      t -= duracionCiclo(ciclo);
      ciclo = crearCiclo(azar);
    }
    if (t >= duracionCiclo(ciclo)) t = 0; // un dt enorme: empieza el ciclo de cero
    return faseNevada(t, ciclo);
  }
  return { avanzar, forzar: (v) => { forzado = v === null || v === undefined ? null : Boolean(v); }, ciclo: () => ({ ...ciclo }), tiempo: () => t };
}
