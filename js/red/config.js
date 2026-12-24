// Configuración del juego en línea. Las claves vienen del entorno de Vite al construir (VITE_SUPABASE_URL y
// VITE_SUPABASE_ANON_KEY); la clave anónima es pública. Sin ellas, el juego en línea no aparece.
const entorno = import.meta.env ?? {};

export const URL_SUPABASE = (entorno.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '');
export const CLAVE_ANONIMA = entorno.VITE_SUPABASE_ANON_KEY ?? '';
/** Clave pública VAPID de los avisos con el juego cerrado (docs/avisos.md). Sin ella, esa parte queda apagada. */
export const CLAVE_AVISOS_PUSH = (entorno.VITE_VAPID_PUBLICA ?? '').trim().replace(/=+$/, '');
/** Modo de prueba (solo con `npm run dev`): un servidor de mentira dentro de la página, para las pruebas automáticas. */
export const modoPrueba = Boolean(entorno.DEV) && typeof location !== 'undefined'
  && new URLSearchParams(location.search).has('red-prueba');
export const redDisponible = modoPrueba || Boolean(URL_SUPABASE && CLAVE_ANONIMA);
