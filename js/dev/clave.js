// Contraseña del modo desarrollador.
//
// AVISO HONESTO: esto es una barrera contra curiosos, no seguridad real. Todo el código del juego va en el
// navegador de quien lo abre: cualquiera con ganas puede leerlo, saltarse la comprobación o borrar el hash guardado
// y crear otra contraseña. Lo que sí garantiza es que el modo no se activa por error, ni por una URL, ni escribiendo
// en la consola, y que la contraseña nunca se guarda (solo un resumen SHA-256 con sal).
//
// Dos modos:
//  · Contraseña de este dispositivo (por defecto): la primera vez se crea (dos veces, mínimo 6 caracteres) y se guarda
//    en localStorage['la-calle:dev-clave'] como { sal, hash } (sal aleatoria de este dispositivo). Se puede cambiar
//    desde Ajustes pidiendo la actual.
//  · Contraseña fijada en el código: si HASH_DESARROLLADOR no está vacío, la contraseña es la que dé ese hash
//    (SHA-256 hexadecimal de SAL_FIJA + contraseña) y no se puede crear ni cambiar desde la interfaz. Cómo generarlo
//    en local sin que la contraseña pase por nadie: README, sección «Modo desarrollador».
//
// Límite de intentos suave: tras FALLOS_LIBRES fallos seguidos hay que esperar (ESPERA_BASE_MS, que se duplica con
// cada fallo más, hasta ESPERA_MAX_MS). Se apunta en localStorage['la-calle:dev-intentos'].
import { T } from '../textos.js';

export const CLAVE_HASH = 'la-calle:dev-clave'; // { sal, hash }; la clave de almacenamiento no se renombra
export const CLAVE_INTENTOS = 'la-calle:dev-intentos'; // { fallos, hasta }
/** Sal de la contraseña fijada en el código. Si cambias HASH_DESARROLLADOR, usa esta misma sal para generarlo. */
export const SAL_FIJA = 'la-calle:desarrollador:v1:';
/** Hash SHA-256 hexadecimal de SAL_FIJA + contraseña. Vacío = cada dispositivo crea la suya. */
export const HASH_DESARROLLADOR = '68ebf4abdab5b852a6e83f058440ba9f2b48c8d4cdf91c4655662d76e0eb14d9';
export const MIN_CARACTERES = 6;
export const FALLOS_LIBRES = 3;
export const ESPERA_BASE_MS = 5000;
export const ESPERA_MAX_MS = 300000;

const RE_HASH = /^[0-9a-f]{64}$/;

/** SHA-256 hexadecimal de `sal + contrasena` (WebCrypto; `subtle` se puede inyectar para las pruebas). */
export async function hashClave(contrasena, sal, subtle = globalThis.crypto?.subtle) {
  if (!subtle) throw new Error('sin-webcrypto');
  const bytes = new TextEncoder().encode(`${sal}${contrasena}`);
  const resumen = new Uint8Array(await subtle.digest('SHA-256', bytes));
  return Array.from(resumen, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Compara dos cadenas sin cortar en la primera diferencia. */
export function iguales(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Sal aleatoria de 16 bytes (hexadecimal). */
function salAleatoria() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function leerJson(almacen, clave) {
  try {
    const d = JSON.parse(almacen.getItem(clave));
    return d && typeof d === 'object' ? d : null;
  } catch {
    return null;
  }
}

/**
 * Gestor de la contraseña. Todo es inyectable: almacen (localStorage), subtle (WebCrypto), azar() → sal nueva,
 * ahora() → ms, hashFijo y salFija (para probar el modo de contraseña fijada).
 */
export function crearGestorClave({
  almacen, subtle = globalThis.crypto?.subtle, azar = salAleatoria, ahora = () => Date.now(),
  hashFijo = HASH_DESARROLLADOR, salFija = SAL_FIJA,
}) {
  const textos = T.desarrollador.clave;
  const fijada = () => RE_HASH.test(hashFijo);

  function guardada() {
    const d = leerJson(almacen, CLAVE_HASH);
    return d && typeof d.sal === 'string' && RE_HASH.test(d.hash ?? '') ? d : null;
  }

  const hayClave = () => fijada() || guardada() !== null;

  function intentos() {
    const d = leerJson(almacen, CLAVE_INTENTOS);
    return { fallos: Number.isInteger(d?.fallos) && d.fallos > 0 ? d.fallos : 0, hasta: Number.isFinite(d?.hasta) ? d.hasta : 0 };
  }
  const apuntarIntentos = (fallos, hasta) => {
    try {
      if (fallos === 0) almacen.removeItem(CLAVE_INTENTOS);
      else almacen.setItem(CLAVE_INTENTOS, JSON.stringify({ fallos, hasta }));
    } catch { /* sin espacio: el límite de intentos es solo una ayuda */ }
  };

  /** Milisegundos que faltan para poder volver a intentarlo (0 si ya se puede). */
  const esperaMs = () => Math.max(0, intentos().hasta - ahora());

  function falloPor(error, extra = {}) {
    return { ok: false, error, ...extra };
  }

  async function calcular(contrasena, sal) {
    try {
      return { hash: await hashClave(contrasena, sal, subtle) };
    } catch {
      return { error: textos.sinCripto };
    }
  }

  /** Comprueba la contraseña. { ok: true } o { ok: false, error, esperaMs? }. Cuenta los fallos. */
  async function verificar(contrasena) {
    if (!hayClave()) return falloPor(textos.sinClave);
    const espera = esperaMs();
    if (espera > 0) return falloPor(textos.espera(Math.ceil(espera / 1000)), { esperaMs: espera });
    const sal = fijada() ? salFija : guardada().sal;
    const esperado = fijada() ? hashFijo : guardada().hash;
    const r = await calcular(String(contrasena ?? ''), sal);
    if (r.error) return falloPor(r.error);
    if (iguales(r.hash, esperado)) {
      apuntarIntentos(0, 0);
      return { ok: true };
    }
    const fallos = intentos().fallos + 1;
    const hasta = fallos >= FALLOS_LIBRES ? ahora() + Math.min(ESPERA_MAX_MS, ESPERA_BASE_MS * Math.pow(2, fallos - FALLOS_LIBRES)) : 0;
    apuntarIntentos(fallos, hasta);
    return falloPor(fallos >= FALLOS_LIBRES ? textos.espera(Math.ceil((hasta - ahora()) / 1000)) : textos.incorrecta,
      hasta ? { esperaMs: hasta - ahora() } : {});
  }

  function validarNueva(nueva, repetida) {
    if (typeof nueva !== 'string' || nueva.length < MIN_CARACTERES) return textos.corta(MIN_CARACTERES);
    if (nueva !== repetida) return textos.distintas;
    return null;
  }

  async function guardarNueva(nueva) {
    const sal = azar();
    const r = await calcular(nueva, sal);
    if (r.error) return falloPor(r.error);
    try {
      almacen.setItem(CLAVE_HASH, JSON.stringify({ sal, hash: r.hash }));
    } catch {
      return falloPor(T.desarrollador.errorGeneral);
    }
    apuntarIntentos(0, 0);
    return { ok: true };
  }

  /** Crea la contraseña (solo si no hay ninguna ni está fijada en el código). */
  async function crear(nueva, repetida) {
    if (fijada()) return falloPor(textos.fijada);
    if (hayClave()) return falloPor(textos.yaHay);
    const motivo = validarNueva(nueva, repetida);
    return motivo ? falloPor(motivo) : guardarNueva(nueva);
  }

  /** Cambia la contraseña pidiendo la actual (que cuenta como intento). */
  async function cambiar(actual, nueva, repetida) {
    if (fijada()) return falloPor(textos.fijada);
    if (!hayClave()) return falloPor(textos.sinClave);
    const v = await verificar(actual);
    if (!v.ok) return v;
    const motivo = validarNueva(nueva, repetida);
    return motivo ? falloPor(motivo) : guardarNueva(nueva);
  }

  return { fijada, hayClave, esperaMs, verificar, crear, cambiar };
}
