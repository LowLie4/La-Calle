// Acciones del jugador como funciones puras: (estado, acción) → { ok, estado } o { ok: false, error }.
// El servidor podrá reaplicarlas para validar la partida.
import { MEJORAS, IDS_MEJORAS, ESTILOS } from './datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from './datos/platos.js';
import { OBJETOS, IDS_OBJETOS } from './datos/objetos.js';
import { comprobarColocacion, insertarObjeto } from './plano.js';
import {
  cumpleRequisito, crearLocal, escalar, multiplicadorCostes, precioReferencia, costeInvestigacion, maxMejora,
} from './local.js';
import { motivoNoSubir } from './misiones.js';
import { reclamarDiaria } from './diarias.js';

// Los costes dependen de la categoría del local (multiplicadorCostes). El último parámetro, `local`, es
// opcional: sin él se dan las cifras del bar de barrio.

/** Coste de subir la mejora `id` desde `nivel` hasta nivel + 1. */
export function costeMejora(id, nivel, local) {
  const m = MEJORAS[id];
  let c = m.costeBase;
  for (let k = 0; k < nivel; k++) c = Math.floor((c * m.crecimiento) / 100);
  return escalar(c, multiplicadorCostes(local));
}

/** Precio de la siguiente unidad de un objeto, sabiendo cuántas tienes ya. */
export function costeObjeto(tipo, poseidos, local) {
  const o = OBJETOS[tipo];
  let c = o.costeBase;
  for (let k = 0; k < poseidos; k++) c = Math.floor((c * o.crecimiento) / 100);
  return escalar(c, multiplicadorCostes(local));
}

/** Lo que te dan por vender una unidad guardada: la mitad de lo que costó la última. */
export function valorVenta(tipo, poseidos, local) {
  return poseidos > 0 ? Math.floor(costeObjeto(tipo, poseidos - 1, local) / 2) : 0;
}

export function costeEstilo(local) {
  const decoracion = local.plano.objetos.filter((o) => (OBJETOS[o.tipo].efectos.ambiente ?? 0) > 0).length;
  return escalar(5000 + 1000 * decoracion, multiplicadorCostes(local));
}

export const PRECIO_MINIMO = 10;
/** Precio más alto que se puede poner a un plato en este local: 4 veces su precio de referencia. */
export function precioMaximo(idPlato, local) {
  return precioReferencia(idPlato, local) * 4;
}

/**
 * Lo que lleva gastado un local en mejoras, objetos y recetas, contado a precios del bar de barrio (céntimos).
 * Así se comparan locales de categorías distintas. (valorInvertido, en bots.js, lo da a precios del local.)
 */
export function inversionBase(local) {
  let total = 0;
  for (const id of IDS_MEJORAS) for (let k = 0; k < local.niveles[id]; k++) total += costeMejora(id, k);
  for (const tipo of IDS_OBJETOS) for (let k = 0; k < (local.poseidos[tipo] ?? 0); k++) total += costeObjeto(tipo, k);
  for (const id of IDS_PLATOS) if (local.platos[id].desbloqueado && !PLATOS[id].inicial) total += PLATOS[id].investigacion;
  return total;
}

/** Inversión de toda la carrera del local (los anteriores del historial y el actual), a precios del bar. */
export function inversionCarrera(local) {
  let total = inversionBase(local);
  for (const h of local.historial ?? []) total += h.invertido ?? 0;
  return total;
}

function error(texto) {
  return { ok: false, error: texto };
}

const MANEJADORES = {
  comprarMejora(local, { id }) {
    const m = MEJORAS[id];
    if (!m) return 'Esa mejora no existe.';
    const nivel = local.niveles[id];
    if (nivel >= m.max) return 'Ya está al máximo.';
    if (nivel >= maxMejora(id, local)) return 'Ya está al máximo de esta categoría.';
    const coste = costeMejora(id, nivel, local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    local.niveles[id] = nivel + 1;
    return null;
  },
  investigarPlato(local, { id }) {
    const p = PLATOS[id];
    if (!p) return 'Ese plato no existe.';
    if (local.platos[id].desbloqueado) return 'Ya conoces esa receta.';
    if (!cumpleRequisito(local, p.requiere)) return 'Te falta equipo para esta receta.';
    const coste = costeInvestigacion(id, local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    local.platos[id].desbloqueado = true;
    local.platos[id].activo = true;
    return null;
  },
  fijarPrecio(local, { plato, precio }) {
    if (!PLATOS[plato]) return 'Ese plato no existe.';
    if (typeof precio !== 'number' || !Number.isInteger(precio)) return 'El precio no es válido.';
    if (precio < PRECIO_MINIMO || precio > precioMaximo(plato, local)) return 'Ese precio está fuera de lo razonable.';
    local.platos[plato].precio = precio;
    return null;
  },
  alternarPlato(local, { plato, activo }) {
    if (!PLATOS[plato]) return 'Ese plato no existe.';
    if (!local.platos[plato].desbloqueado) return 'Todavía no conoces esa receta.';
    local.platos[plato].activo = Boolean(activo);
    return null;
  },
  /** Ya no se puede redecorar: el estilo se elige al traspasar el local a la siguiente categoría (subirCategoria). */
  cambiarEstilo() {
    return 'El estilo solo se cambia al traspasar el local a la siguiente categoría.';
  },
  comprarObjeto(local, { objeto: tipo, posicion }) {
    if (!Object.hasOwn(OBJETOS, tipo)) return 'Ese objeto no existe.';
    if (posicion) {
      const fallo = comprobarColocacion(local, tipo, posicion.zona, posicion.x, posicion.y, posicion.rot);
      if (fallo) return fallo;
    }
    const tiene = local.poseidos[tipo] ?? 0;
    const coste = costeObjeto(tipo, tiene, local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    local.poseidos[tipo] = tiene + 1;
    if (posicion) insertarObjeto(local, tipo, posicion.zona, posicion.x, posicion.y, posicion.rot);
    else local.almacen[tipo] = (local.almacen[tipo] ?? 0) + 1;
    return null;
  },
  colocarObjeto(local, { objeto: tipo, zona, x, y, rot }) {
    if (!Object.hasOwn(OBJETOS, tipo)) return 'Ese objeto no existe.';
    if (!(local.almacen[tipo] > 0)) return 'No tienes ninguno guardado.';
    const fallo = comprobarColocacion(local, tipo, zona, x, y, rot);
    if (fallo) return fallo;
    local.almacen[tipo] -= 1;
    if (local.almacen[tipo] === 0) delete local.almacen[tipo];
    insertarObjeto(local, tipo, zona, x, y, rot);
    return null;
  },
  moverObjeto(local, { uid, x, y, rot }) {
    const o = local.plano.objetos.find((obj) => obj.uid === uid);
    if (!o) return 'Ese objeto no está en el local.';
    const fallo = comprobarColocacion(local, o.tipo, o.zona, x, y, rot, uid);
    if (fallo) return fallo;
    o.x = x; o.y = y; o.rot = rot;
    return null;
  },
  guardarObjeto(local, { uid }) {
    const i = local.plano.objetos.findIndex((obj) => obj.uid === uid);
    if (i < 0) return 'Ese objeto no está en el local.';
    const [o] = local.plano.objetos.splice(i, 1);
    local.almacen[o.tipo] = (local.almacen[o.tipo] ?? 0) + 1;
    return null;
  },
  venderObjeto(local, { objeto: tipo }) {
    if (!Object.hasOwn(OBJETOS, tipo)) return 'Ese objeto no existe.';
    if (!(local.almacen[tipo] > 0)) return 'Solo se puede vender lo que está en el almacén.';
    local.dinero += valorVenta(tipo, local.poseidos[tipo], local);
    local.poseidos[tipo] -= 1;
    local.almacen[tipo] -= 1;
    if (local.almacen[tipo] === 0) delete local.almacen[tipo];
    return null;
  },
  /**
   * Con todas las misiones cumplidas, se traspasa el local y se vuelve a empezar en uno de la categoría
   * siguiente (que da más dinero). Se conservan el nombre, el historial, el día en curso de las estadísticas
   * y lo que no es del local en sí (si es un bot y hasta cuándo abre en una calle con amigos).
   */
  subirCategoria(local, { estilo } = {}) {
    const motivo = motivoNoSubir(local);
    if (motivo) return motivo;
    if (estilo !== undefined && !ESTILOS[estilo]) return 'Ese estilo no existe.';
    const anterior = {
      categoria: local.categoria,
      clientes: Math.floor(local.stats?.clientesTotales ?? 0),
      ingresos: Math.floor(local.stats?.ingresosTotales ?? 0),
      invertido: inversionBase(local),
    };
    const nuevo = crearLocal(local.nombre, local.categoria + 1);
    nuevo.estilo = estilo ?? local.estilo; // el estilo del nuevo local se elige al traspasar (por defecto, el de ahora)
    nuevo.historial = [...(local.historial ?? []), anterior];
    nuevo.stats = local.stats
      ? { clientesTotales: 0, ingresosTotales: 0, hoy: { ...local.stats.hoy, clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0 }, ayer: null }
      : undefined;
    if (local.bot) nuevo.bot = local.bot;
    if (local.abiertoHasta !== undefined) nuevo.abiertoHasta = local.abiertoHasta;
    // Las misiones diarias y la racha son del jugador, no del local: siguen igual en el nuevo.
    if (local.diaria !== undefined) nuevo.diaria = local.diaria;
    if (local.racha !== undefined) nuevo.racha = local.racha;
    for (const k of Object.keys(local)) delete local[k];
    Object.assign(local, nuevo);
    return null;
  },
  /** Cobra el premio de una misión diaria cumplida ({ id: 'd0' | 'd1' | 'd2' | 'bonus' }). Solo una vez. */
  reclamarDiaria(local, { id }) {
    if (typeof id !== 'string') return 'Esa misión diaria no existe.';
    return reclamarDiaria(local, id);
  },
  renombrar(local, { nombre }) {
    const limpio = typeof nombre === 'string' ? nombre.trim() : '';
    if (limpio.length < 1 || limpio.length > 32) return 'El nombre debe tener entre 1 y 32 caracteres.';
    local.nombre = limpio;
    return null;
  },
};

/**
 * Aplica una acción directamente sobre un local (lo muta). Devuelve null si va bien o el motivo del fallo.
 * La usan los bots dentro de la simulación, donde clonar toda la calle en cada compra sería caro.
 */
export function aplicarEnLocal(local, accion) {
  const manejador = accion && Object.hasOwn(MANEJADORES, accion.tipo) ? MANEJADORES[accion.tipo] : null;
  if (!manejador) return 'Acción desconocida.';
  return manejador(local, accion);
}

export function aplicarAccion(estado, accion, indiceLocal = estado.jugador) {
  const manejador = accion && Object.hasOwn(MANEJADORES, accion.tipo) ? MANEJADORES[accion.tipo] : null;
  if (!manejador) return error('Acción desconocida.');
  const nuevo = structuredClone(estado);
  const fallo = manejador(nuevo.locales[indiceLocal], accion);
  return fallo ? error(fallo) : { ok: true, estado: nuevo };
}
