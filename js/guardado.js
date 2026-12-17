// Guardado local de la partida. La clave nunca se renombra.
import { VERSION_ESTADO } from './sim/estado.js';
import { migrarEstado } from './sim/migraciones.js';

export const CLAVE = 'la-calle:partida';

/** Convierte datos guardados de versiones anteriores al formato actual, o null si no se puede. */
export function migrar(datos) {
  if (!datos || typeof datos !== 'object') return null;
  const e = datos.estado;
  if (!e || typeof e !== 'object' || !Array.isArray(e.locales) || e.locales.length === 0) return null;
  if (datos.version === VERSION_ESTADO) return e;
  try {
    return migrarEstado(datos.version, e);
  } catch {
    return null;
  }
}

export function guardar(almacen, estado, ahoraMs) {
  try {
    almacen.setItem(CLAVE, JSON.stringify({ version: VERSION_ESTADO, guardadoEn: ahoraMs, estado }));
    return true;
  } catch {
    return false;
  }
}

export function cargar(almacen) {
  try {
    const texto = almacen.getItem(CLAVE);
    if (!texto) return null;
    return migrar(JSON.parse(texto));
  } catch {
    return null;
  }
}
