// Acciones del jugador como funciones puras: (estado, acción) → { ok, estado } o { ok: false, error }.
// El servidor podrá reaplicarlas para validar la partida.
import { MEJORAS, ESTILOS } from './datos/mejoras.js';
import { PLATOS } from './datos/platos.js';
import { OBJETOS } from './datos/objetos.js';
import { comprobarColocacion, insertarObjeto } from './plano.js';
import { cumpleRequisito, crearLocal } from './local.js';
import { motivoNoSubir } from './misiones.js';

export function costeMejora(id, nivel) {
  const m = MEJORAS[id];
  let c = m.costeBase;
  for (let k = 0; k < nivel; k++) c = Math.floor((c * m.crecimiento) / 100);
  return c;
}

/** Precio de la siguiente unidad de un objeto, sabiendo cuántas tienes ya. */
export function costeObjeto(tipo, poseidos) {
  const o = OBJETOS[tipo];
  let c = o.costeBase;
  for (let k = 0; k < poseidos; k++) c = Math.floor((c * o.crecimiento) / 100);
  return c;
}

/** Lo que te dan por vender una unidad guardada: la mitad de lo que costó la última. */
export function valorVenta(tipo, poseidos) {
  return poseidos > 0 ? Math.floor(costeObjeto(tipo, poseidos - 1) / 2) : 0;
}

export function costeEstilo(local) {
  const decoracion = local.plano.objetos.filter((o) => (OBJETOS[o.tipo].efectos.ambiente ?? 0) > 0).length;
  return 5000 + 1000 * decoracion;
}

export const PRECIO_MINIMO = 10;
export function precioMaximo(idPlato) {
  return PLATOS[idPlato].precioRef * 4;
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
    const coste = costeMejora(id, nivel);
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
    if (local.dinero < p.investigacion) return 'No tienes dinero suficiente.';
    local.dinero -= p.investigacion;
    local.platos[id].desbloqueado = true;
    local.platos[id].activo = true;
    return null;
  },
  fijarPrecio(local, { plato, precio }) {
    if (!PLATOS[plato]) return 'Ese plato no existe.';
    if (typeof precio !== 'number' || !Number.isInteger(precio)) return 'El precio no es válido.';
    if (precio < PRECIO_MINIMO || precio > precioMaximo(plato)) return 'Ese precio está fuera de lo razonable.';
    local.platos[plato].precio = precio;
    return null;
  },
  alternarPlato(local, { plato, activo }) {
    if (!PLATOS[plato]) return 'Ese plato no existe.';
    if (!local.platos[plato].desbloqueado) return 'Todavía no conoces esa receta.';
    local.platos[plato].activo = Boolean(activo);
    return null;
  },
  cambiarEstilo(local, { estilo }) {
    if (!ESTILOS[estilo]) return 'Ese estilo no existe.';
    if (local.estilo === estilo) return 'Ya tienes ese estilo.';
    const coste = costeEstilo(local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    local.estilo = estilo;
    return null;
  },
  comprarObjeto(local, { objeto: tipo, posicion }) {
    if (!Object.hasOwn(OBJETOS, tipo)) return 'Ese objeto no existe.';
    if (posicion) {
      const fallo = comprobarColocacion(local, tipo, posicion.zona, posicion.x, posicion.y, posicion.rot);
      if (fallo) return fallo;
    }
    const tiene = local.poseidos[tipo] ?? 0;
    const coste = costeObjeto(tipo, tiene);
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
    local.dinero += valorVenta(tipo, local.poseidos[tipo]);
    local.poseidos[tipo] -= 1;
    local.almacen[tipo] -= 1;
    if (local.almacen[tipo] === 0) delete local.almacen[tipo];
    return null;
  },
  /**
   * Con todas las misiones cumplidas, se traspasa el local y se vuelve a empezar en uno de la categoría
   * siguiente (que da más dinero). Se conservan el nombre, el historial y el día en curso de las estadísticas.
   */
  subirCategoria(local) {
    const motivo = motivoNoSubir(local);
    if (motivo) return motivo;
    const anterior = { categoria: local.categoria, clientes: local.stats?.clientesTotales ?? 0, ingresos: local.stats?.ingresosTotales ?? 0 };
    const nuevo = crearLocal(local.nombre, local.categoria + 1);
    nuevo.historial = [...(local.historial ?? []), anterior];
    nuevo.stats = local.stats
      ? { clientesTotales: 0, ingresosTotales: 0, hoy: { ...local.stats.hoy, clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0 }, ayer: null }
      : undefined;
    if (local.bot) nuevo.bot = local.bot;
    for (const k of Object.keys(local)) delete local[k];
    Object.assign(local, nuevo);
    return null;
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
