// Partida de pruebas del modo desarrollador: una partida local aparte, guardada en su propia clave, que nunca
// toca la partida real (`la-calle:partida`, js/guardado.js) ni habla con el servidor. Aquí vive solo lo que no
// depende del DOM: guardar, cargar, exportar e importar la partida de pruebas y la sesión que entra y sale de ella.
import { crearEstado, VERSION_ESTADO } from '../sim/estado.js';
import { migrar } from '../guardado.js';
import { BOTS_POR_CALLE } from '../sim/datos/bots.js';
import { T } from '../textos.js';

/** Clave de la partida de pruebas. No se renombra nunca (es lo que se conserva entre sesiones). */
export const CLAVE_DESARROLLO = 'la-calle:desarrollo';
const MAX_TEXTO = 8 * 1024 * 1024; // un texto de importación más grande que esto no es una partida

/** Ajustes del modo que se guardan con la partida de pruebas. programado: { dia, id } del evento forzado de mañana. */
export function ajustesIniciales() {
  return { dineroInfinito: false, programado: null };
}

export function normalizarAjustes(a) {
  const p = a?.programado;
  return {
    dineroInfinito: a?.dineroInfinito === true,
    programado: p && Number.isInteger(p.dia) && (p.id === null || typeof p.id === 'string') ? { dia: p.dia, id: p.id } : null,
  };
}

/** Guarda la partida de pruebas. Solo escribe CLAVE_DESARROLLO. Devuelve si pudo. */
export function guardarDesarrollo(almacen, estado, ajustes, ahoraMs) {
  try {
    almacen.setItem(CLAVE_DESARROLLO, JSON.stringify({
      version: VERSION_ESTADO, guardadoEn: ahoraMs, estado, dev: normalizarAjustes(ajustes),
    }));
    return true;
  } catch {
    return false;
  }
}

/** Carga la partida de pruebas: { estado, ajustes } o null si no hay (o está dañada). */
export function cargarDesarrollo(almacen) {
  try {
    const texto = almacen.getItem(CLAVE_DESARROLLO);
    if (!texto) return null;
    const datos = JSON.parse(texto);
    const estado = migrar(datos);
    return estado ? { estado, ajustes: normalizarAjustes(datos.dev) } : null;
  } catch {
    return null;
  }
}

export function borrarDesarrollo(almacen) {
  try {
    almacen.removeItem(CLAVE_DESARROLLO);
  } catch { /* nada que borrar */ }
}

function semillaAlAzar() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

/** Una partida de pruebas nueva (con vecinos, como una de verdad). */
export function crearPartidaPruebas({ nombre, ahoraMs = Date.now(), semilla = semillaAlAzar(), bots = BOTS_POR_CALLE } = {}) {
  return crearEstado({ semilla, nombre: nombre ?? T.nombrePorDefecto, ahoraMs, bots });
}

// ---------- Exportar e importar como texto ----------

/** La partida de pruebas como texto (el mismo formato que se guarda, sin la clave). */
export function exportarTexto(estado, ajustes = ajustesIniciales(), ahoraMs = Date.now()) {
  return JSON.stringify({ version: VERSION_ESTADO, guardadoEn: ahoraMs, estado, dev: normalizarAjustes(ajustes) });
}

/** Lee un texto exportado: { ok: true, estado, ajustes } o { ok: false, error }. No escribe nada. */
export function importarTexto(texto) {
  const g = T.desarrollador.guardado;
  if (typeof texto !== 'string' || texto.trim() === '') return { ok: false, error: g.textoVacio };
  if (texto.length > MAX_TEXTO) return { ok: false, error: g.textoInvalido };
  try {
    const datos = JSON.parse(texto);
    const estado = migrar(datos);
    const l = estado?.locales?.[estado.jugador];
    if (!l || !l.niveles || !l.plano || !Number.isInteger(estado.intervalo)) return { ok: false, error: g.textoInvalido };
    return { ok: true, estado, ajustes: normalizarAjustes(datos.dev) };
  } catch {
    return { ok: false, error: g.textoInvalido };
  }
}

// ---------- La sesión: entrar y salir ----------

/**
 * Sesión del modo desarrollador. `entrar(estadoReal)` guarda en memoria una copia de la partida real, carga (o crea)
 * la de pruebas y pone el reloj en su sitio; mientras está activa, lo único que se guarda es la de pruebas.
 * `salir(estadoPruebas)` guarda la de pruebas y devuelve la copia de la partida real, tal cual estaba.
 * Nunca escribe en la clave de la partida real ni llama al servidor.
 */
export function crearSesionDesarrollo({ almacen, reloj, ahoraMs = () => Date.now(), crearPartida = crearPartidaPruebas }) {
  let activa = false;
  let real = null;
  let ajustes = ajustesIniciales();

  const guardar = (estado) => (activa ? guardarDesarrollo(almacen, estado, ajustes, ahoraMs()) : false);

  return {
    activa: () => activa,
    ajustes: () => ajustes,
    /** Cambia (parcialmente) los ajustes del modo; se guardan con la próxima escritura. */
    cambiarAjustes(parcial) {
      ajustes = normalizarAjustes({ ...ajustes, ...parcial });
      return ajustes;
    },
    /** Entra: devuelve el estado de la partida de pruebas. */
    entrar(estadoReal) {
      if (activa) throw new Error('Ya estás en el modo desarrollador.');
      real = structuredClone(estadoReal);
      const cargada = cargarDesarrollo(almacen);
      const estado = cargada?.estado ?? crearPartida({ nombre: real.locales[real.jugador]?.nombre, ahoraMs: ahoraMs() });
      ajustes = cargada?.ajustes ?? ajustesIniciales();
      reloj.reiniciar();
      reloj.fijarIntervalo(estado.intervalo); // sigue donde se quedó: no se simula el tiempo que pasó fuera
      activa = true;
      guardar(estado);
      return estado;
    },
    /** Sale: guarda la partida de pruebas y devuelve la real. */
    salir(estadoPruebas) {
      if (!activa) throw new Error('No estás en el modo desarrollador.');
      guardar(estadoPruebas);
      activa = false;
      reloj.reiniciar();
      const r = real;
      real = null;
      return r;
    },
    guardar,
    /** Copia de la partida real (la que se dejó al entrar), para «copiar mi partida real aquí». */
    copiaReal: () => (real ? structuredClone(real) : null),
    /** Borra la partida de pruebas guardada y empieza otra nueva; devuelve su estado. */
    reiniciar() {
      if (!activa) throw new Error('No estás en el modo desarrollador.');
      borrarDesarrollo(almacen);
      ajustes = ajustesIniciales();
      const estado = crearPartida({ nombre: real?.locales?.[real.jugador]?.nombre, ahoraMs: ahoraMs() });
      reloj.fijarIntervalo(estado.intervalo);
      return estado;
    },
    /** Sustituye la partida de pruebas por otra (importada o copiada) y la guarda; devuelve su estado. */
    reemplazar(estado, nuevosAjustes = ajustesIniciales()) {
      if (!activa) throw new Error('No estás en el modo desarrollador.');
      ajustes = normalizarAjustes(nuevosAjustes);
      reloj.fijarIntervalo(estado.intervalo);
      guardar(estado);
      return estado;
    },
  };
}
