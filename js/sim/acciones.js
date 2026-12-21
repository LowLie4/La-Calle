// Acciones del jugador como funciones puras: (estado, acción) → { ok, estado } o { ok: false, error }.
// El servidor podrá reaplicarlas para validar la partida.
import { MEJORAS, IDS_MEJORAS, ESTILOS } from './datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from './datos/platos.js';
import { OBJETOS, IDS_OBJETOS, COSTE_NIVEL_OBJETO, NIVEL_MAX_OBJETO, nivelObjeto } from './datos/objetos.js';
import { comprobarColocacion, insertarObjeto } from './plano.js';
import {
  cumpleRequisito, crearLocal, escalar, multiplicadorCostes, precioReferencia, costeInvestigacion, maxMejora,
  maxNivelObjeto,
} from './local.js';
import { motivoNoSubir } from './misiones.js';
import { reclamarDiaria } from './diarias.js';
import { cobrarMinijuego } from './minijuegos.js';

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

/** Coste de mejorar un mueble de `tipo` desde `nivel` hasta nivel + 1 (COSTE_NIVEL_OBJETO × su costeBase). */
export function costeMejoraObjeto(tipo, nivel, local) {
  const porCien = COSTE_NIVEL_OBJETO[nivel - 1];
  if (porCien === undefined) return 0;
  return escalar(Math.floor((OBJETOS[tipo].costeBase * porCien) / 100), multiplicadorCostes(local));
}

/** Lo invertido en mejorar un mueble de `tipo` hasta `nivel` (a los precios de este local). */
export function invertidoEnNivel(tipo, nivel, local) {
  let total = 0;
  for (let k = 1; k < nivel; k++) total += costeMejoraObjeto(tipo, k, local);
  return total;
}

/**
 * Lo que te dan por vender una unidad guardada: la mitad de lo que costó la última y, si estaba mejorada
 * (`nivel`), también la mitad de lo invertido en sus mejoras.
 */
export function valorVenta(tipo, poseidos, local, nivel = 1) {
  if (!(poseidos > 0)) return 0;
  return Math.floor(costeObjeto(tipo, poseidos - 1, local) / 2) + Math.floor(invertidoEnNivel(tipo, nivel, local) / 2);
}

// Muebles mejorados guardados en el almacén: local.almacenNiveles = { tipo: [nivel, …] } con los niveles (> 1)
// de las unidades guardadas que estaban mejoradas; el resto de las unidades de local.almacen son de nivel 1. Al
// colocar se saca primero la de más nivel; al vender, primero las de nivel 1 y luego la de menos nivel.

/** Nivel de la unidad que se vendería ahora del almacén. */
export function nivelAVender(local, tipo) {
  const lista = local.almacenNiveles?.[tipo] ?? [];
  if ((local.almacen[tipo] ?? 0) > lista.length || lista.length === 0) return 1;
  return Math.min(...lista);
}

function sacarNivelGuardado(local, tipo, mayor) {
  const lista = local.almacenNiveles?.[tipo];
  if (!lista || lista.length === 0) return 1;
  if (!mayor && (local.almacen[tipo] ?? 0) > lista.length) return 1;
  let k = 0;
  for (let i = 1; i < lista.length; i++) if (mayor ? lista[i] > lista[k] : lista[i] < lista[k]) k = i;
  const [nivel] = lista.splice(k, 1);
  if (lista.length === 0) delete local.almacenNiveles[tipo];
  return nivel;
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
  return total + invertidoEnMuebles(local);
}

/** Lo invertido en mejorar los muebles (colocados y guardados). Sin local en `precios`, a precios del bar. */
export function invertidoEnMuebles(local, precios = undefined) {
  let total = 0;
  for (const o of local.plano.objetos) {
    const n = nivelObjeto(o);
    if (n > 1) total += invertidoEnNivel(o.tipo, n, precios);
  }
  for (const [tipo, lista] of Object.entries(local.almacenNiveles ?? {})) {
    if (!Object.hasOwn(OBJETOS, tipo)) continue;
    for (const n of lista) total += invertidoEnNivel(tipo, n, precios);
  }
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
    const nivel = sacarNivelGuardado(local, tipo, true);
    local.almacen[tipo] -= 1;
    if (local.almacen[tipo] === 0) delete local.almacen[tipo];
    insertarObjeto(local, tipo, zona, x, y, rot);
    if (nivel > 1) local.plano.objetos[local.plano.objetos.length - 1].nivel = nivel;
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
    const nivel = nivelObjeto(o);
    if (nivel > 1) { // se guarda con su nivel: al colocarlo otra vez lo conserva
      if (!local.almacenNiveles) local.almacenNiveles = {};
      (local.almacenNiveles[o.tipo] ??= []).push(nivel);
    }
    return null;
  },
  /** Sube un nivel un mueble colocado ({ uid }), hasta el máximo que permite la categoría del local. */
  mejorarObjeto(local, { uid }) {
    const o = Number.isInteger(uid) ? local.plano.objetos.find((obj) => obj.uid === uid) : null;
    if (!o) return 'Ese objeto no está en el local.';
    const nivel = nivelObjeto(o);
    if (nivel >= NIVEL_MAX_OBJETO) return 'Ya está al nivel máximo.';
    if (nivel >= maxNivelObjeto(local)) return 'Ya está al máximo de esta categoría.';
    const coste = costeMejoraObjeto(o.tipo, nivel, local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    o.nivel = nivel + 1;
    return null;
  },
  venderObjeto(local, { objeto: tipo }) {
    if (!Object.hasOwn(OBJETOS, tipo)) return 'Ese objeto no existe.';
    if (!(local.almacen[tipo] > 0)) return 'Solo se puede vender lo que está en el almacén.';
    const nivel = sacarNivelGuardado(local, tipo, false);
    local.dinero += valorVenta(tipo, local.poseidos[tipo], local, nivel);
    local.poseidos[tipo] -= 1;
    local.almacen[tipo] -= 1;
    if (local.almacen[tipo] === 0) delete local.almacen[tipo];
    return null;
  },
  /**
   * Con todas las misiones cumplidas, se traspasa el local y se vuelve a empezar en uno de la categoría
   * siguiente (que da más dinero). Se conservan el nombre, el historial, el día en curso de las estadísticas
   * y lo que no es del local en sí (si es un bot, y hasta cuándo abre y cuenta su dueño como presente en una calle
   * con amigos).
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
    // Hasta cuándo cuenta el dueño como presente y la cuenta de su ausencia (ausencia.js) son de la persona.
    if (local.presenteHasta !== undefined) nuevo.presenteHasta = local.presenteHasta;
    if (local.netoAusente !== undefined) nuevo.netoAusente = local.netoAusente;
    // Las misiones diarias y la racha son del jugador, no del local: siguen igual en el nuevo.
    if (local.diaria !== undefined) nuevo.diaria = local.diaria;
    if (local.racha !== undefined) nuevo.racha = local.racha;
    // Los límites de los minijuegos también son de la persona: traspasar no reinicia el cupo del día.
    if (local.minijuegos !== undefined) nuevo.minijuegos = local.minijuegos;
    for (const k of Object.keys(local)) delete local[k];
    Object.assign(local, nuevo);
    return null;
  },
  /** Cobra el premio de una misión diaria cumplida ({ id: 'd0' | 'd1' | 'd2' | 'bonus' }). Solo una vez. */
  reclamarDiaria(local, { id }) {
    if (typeof id !== 'string') return 'Esa misión diaria no existe.';
    return reclamarDiaria(local, id);
  },
  /**
   * Cobra un minijuego de ayuda ({ juego, resultado: 'bien' | 'perfecto' }). Depende del reloj (cupo diario y espera
   * entre cobros), así que necesita el intervalo en el contexto: lo ponen aplicarAccion y el servidor; sin él, no cobra.
   */
  cobrarMinijuego(local, accion, contexto) {
    return cobrarMinijuego(local, accion, contexto?.intervalo);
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
export function aplicarEnLocal(local, accion, contexto = {}) {
  const manejador = accion && Object.hasOwn(MANEJADORES, accion.tipo) ? MANEJADORES[accion.tipo] : null;
  if (!manejador) return 'Acción desconocida.';
  return manejador(local, accion, contexto);
}

export function aplicarAccion(estado, accion, indiceLocal = estado.jugador) {
  const manejador = accion && Object.hasOwn(MANEJADORES, accion.tipo) ? MANEJADORES[accion.tipo] : null;
  if (!manejador) return error('Acción desconocida.');
  const nuevo = structuredClone(estado);
  const fallo = manejador(nuevo.locales[indiceLocal], accion, { intervalo: estado.intervalo });
  return fallo ? error(fallo) : { ok: true, estado: nuevo };
}
