// Elige la conexión: la de prueba (dentro de la página) o la de Supabase. null si no hay juego en línea.
import { redDisponible, modoPrueba } from './config.js';

let conexion = null;
export async function obtenerConexion() {
  if (!redDisponible) return null;
  if (!conexion) {
    conexion = modoPrueba
      ? (await import('./servidorPrueba.js')).crearConexionPrueba()
      : (await import('./supabase.js')).crearConexionSupabase();
  }
  return conexion;
}

/** ¿Vuelve el jugador de entrar (enlace del correo o Discord)? Entonces hay que cargar Supabase enseguida. */
export function vuelveDeEntrar() {
  return typeof location !== 'undefined' && /access_token=|error_description=/.test(location.hash);
}
