// Acciones del jugador como funciones puras: (estado, acción) → { ok, estado } o { ok: false, error }.
// El servidor podrá reaplicarlas para validar la partida.
import { MEJORAS, ESTILOS } from './datos/mejoras.js';
import { PLATOS } from './datos/platos.js';
import { datosNegocio, idNegocio } from './datos/negocios.js';
import {
  opcionDe, aparienciaInicial, CAMPOS_APARIENCIA, MAPA_ICONOS_LOGO, MAPA_COLORES_LOGO, COSTE_ICONO_LOGO, COSTE_COLOR_LOGO,
} from './datos/apariencia.js';
import { OBJETOS, COSTE_NIVEL_OBJETO, NIVEL_MAX_OBJETO, nivelObjeto, esDecoracionNueva } from './datos/objetos.js';
import { comprobarColocacion, insertarObjeto } from './plano.js';
import {
  cumpleRequisito, crearLocal, escalar, multiplicadorCostes, precioReferencia, costeInvestigacion, maxMejora,
  maxNivelObjeto,
} from './local.js';
import { motivoNoSubir } from './misiones.js';
import { reclamarDiaria, convertirDiaria } from './diarias.js';
import { cobrarMinijuego } from './minijuegos.js';
import {
  prestigioDe, bonoPrestigio, nivelPrestigio, textosMejoraPrestigio, lineaDe, LINEA_RESTAURANTE, LINEA_COMERCIO,
} from './datos/prestigio.js';
import {
  motivoNoPrestigiar, motivoNoElegirLinea, estrellasPorPrestigio, destinoPrestigio, aplicarApertura, asegurarPrestigio,
  mejorarPrestigio, reiniciarArbol,
} from './prestigio.js';
import {
  sabotajesAlReabrir, sabotear, arreglarSabotaje, echarMano, comprarDefensa, configurarCalle,
} from './sabotajes.js';
import { recomendar, alianza, admiteVecindad, cerrarTratos } from './vecinos.js';
import { cederAnfitrion } from './anfitrion.js';
import { estrenarEspeciales } from './especiales.js';
import { configurarRetos, anotarAyuda } from './retos.js';

// Los costes dependen de la categoría del local (multiplicadorCostes). El último parámetro, `local`, es
// opcional: sin él se dan las cifras del bar de barrio.
//
// Cada línea de negocio (datos/negocios.js) tiene sus mejoras, objetos y productos: una acción con un id de otra
// línea se rechaza igual que si no existiera. Los catálogos se consultan por id; las listas, por negocio.
const tieneMejora = (local, id) => datosNegocio(local).idsMejoras.includes(id);
const tieneObjeto = (local, tipo) => datosNegocio(local).idsObjetos.includes(tipo);
const tieneProducto = (local, id) => datosNegocio(local).idsProductos.includes(id);
// Lo que en un restaurante son platos y recetas, en un comercio son productos y proveedores.
const TEXTOS = {
  [LINEA_RESTAURANTE]: {
    noExiste: 'Ese plato no existe.', yaConocido: 'Ya conoces esa receta.', faltaEquipo: 'Te falta equipo para esta receta.',
    noConocido: 'Todavía no conoces esa receta.',
  },
  [LINEA_COMERCIO]: {
    noExiste: 'Ese producto no existe.', yaConocido: 'Ya trabajas con ese proveedor.',
    faltaEquipo: 'Te falta equipo para trabajar con ese proveedor.', noConocido: 'Todavía no trabajas con ese proveedor.',
  },
};
const textos = (local) => TEXTOS[idNegocio(local)] ?? TEXTOS[LINEA_RESTAURANTE];

/** Coste de subir la mejora `id` desde `nivel` hasta nivel + 1. */
export function costeMejora(id, nivel, local) {
  const m = MEJORAS[id];
  let c = m.costeBase;
  for (let k = 0; k < nivel; k++) c = Math.floor((c * m.crecimiento) / 100);
  return escalar(c, multiplicadorCostes(local));
}

/**
 * `coste` (céntimos) con la rebaja de un canal del árbol del prestigio: `decoracion` («Decorador») o `exclusivos` («Pieza única»).
 * Sin local (precios del bar: inversionBase, el techo de los vecinos) o sin esos nodos, el mismo coste.
 */
function conRebaja(coste, canal, local) {
  const rebaja = bonoPrestigio(local, canal);
  return rebaja > 0 ? escalar(coste, 100 - rebaja) : coste;
}

/** Canal del árbol que rebaja un mueble: los exclusivos, el suyo; lo que da ambiente y no plazas ni género, el de la decoración. */
function canalDeRebaja({ requierePrestigio, efectos }) {
  if (requierePrestigio) return 'exclusivos';
  return efectos.ambiente > 0 && !efectos.plazas && !efectos.seccion ? 'decoracion' : null;
}

/** Precio de la siguiente unidad de un objeto, sabiendo cuántas tienes ya. */
export function costeObjeto(tipo, poseidos, local) {
  const o = OBJETOS[tipo];
  let c = o.costeBase;
  for (let k = 0; k < poseidos; k++) c = Math.floor((c * o.crecimiento) / 100);
  return conRebaja(escalar(c, multiplicadorCostes(local)), canalDeRebaja(o), local);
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

/**
 * Lo que cuesta pasar el elemento `campo` del aspecto (paredes, suelo, toldo, rotulo, uniformeSala o uniformeCocina) a la
 * opción `valor` en este local (céntimos). 0 si es la básica; si no existe, 0 (la acción lo rechaza antes).
 */
export function costeAspecto(campo, valor, local) {
  const o = opcionDe(campo, valor);
  return o ? conRebaja(escalar(o.coste, multiplicadorCostes(local)), 'decoracion', local) : 0;
}

/**
 * Lo que cuesta poner el logo { icono, color } sobre el actual (céntimos): el icono, si cambia a uno de verdad, y el
 * color, si cambia a uno que no es el básico y hay icono. Sin icono no hay logo, y todo sale gratis.
 */
export function costeLogo(actual, icono, color, local) {
  if (icono === 'ninguno') return 0;
  let base = 0;
  if (icono !== actual.icono) base += COSTE_ICONO_LOGO;
  if (color !== actual.color && color !== 'base') base += COSTE_COLOR_LOGO;
  return conRebaja(escalar(base, multiplicadorCostes(local)), 'decoracion', local);
}

/**
 * ¿Se puede comprar este objeto? Los que tienen `desdeCategoria` (índice de categoría de su línea de negocio; ninguno
 * del restaurante) piden que el local haya llegado a ella. Los exclusivos (`requierePrestigio` en datos/objetos.js) piden
 * haber ganado en total al menos esas estrellas de prestigio. null si se puede; si no, el motivo.
 */
export function motivoObjetoBloqueado(local, tipo) {
  if (local.bot && esDecoracionNueva(tipo)) return 'Los vecinos automáticos no compran decoración.';
  const desde = OBJETOS[tipo]?.desdeCategoria;
  if (desde && (local.categoria ?? 0) < desde) return `Disponible a partir de: ${datosNegocio(local).categorias[desde].nombre.toLowerCase()}.`;
  const req = OBJETOS[tipo]?.requierePrestigio;
  if (!req) return null;
  if (local.bot) return 'Los vecinos automáticos no compran objetos de prestigio.';
  if (prestigioDe(local).total < req) return `Se desbloquea con ${req} estrellas de prestigio ganadas.`;
  return null;
}

/**
 * ¿Se puede elegir esta opción del aspecto? Las exclusivas piden haber abierto al menos esas veces un negocio nuevo
 * (`requiereVueltas` en datos/apariencia.js) o tener un nodo del árbol (`requiereNodo: [id, nivel]`). Solo se mira al
 * elegirla: la que ya se lleva puesta se queda aunque se reparta de nuevo el árbol. null si se puede; si no, el motivo.
 */
export function motivoOpcionBloqueada(local, opcion) {
  if (opcion?.requiereNodo) {
    const [id, nivel] = opcion.requiereNodo;
    if (nivelPrestigio(local, id) < nivel) return `Se desbloquea con ${textosMejoraPrestigio(id, lineaDe(local)).nombre} (nivel ${nivel}), en el árbol del prestigio.`;
  }
  const req = opcion?.requiereVueltas;
  if (!req || prestigioDe(local).vueltas >= req) return null;
  return req === 1 ? 'Se desbloquea al abrir tu primer negocio nuevo (prestigio).' : `Se desbloquea al abrir ${req} negocios nuevos (prestigio).`;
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
  const { idsMejoras, idsObjetos, idsProductos } = datosNegocio(local);
  let total = 0;
  for (const id of idsMejoras) for (let k = 0; k < local.niveles[id]; k++) total += costeMejora(id, k);
  for (const tipo of idsObjetos) for (let k = 0; k < (local.poseidos[tipo] ?? 0); k++) total += costeObjeto(tipo, k);
  for (const id of idsProductos) if (local.platos[id].desbloqueado && !PLATOS[id].inicial) total += PLATOS[id].investigacion;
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

/**
 * Inversión de la carrera del local en la vuelta actual (los locales anteriores del historial y el actual), a precios
 * del bar. Tras abrir un negocio nuevo (prestigio) se empieza a contar otra vez: los locales del historial hasta el
 * último que cerró con estrellas (campo `estrellas`) son de vueltas anteriores. Sin prestigio es toda la carrera.
 */
export function inversionCarrera(local) {
  const actual = inversionBase(local);
  let total = actual;
  for (const h of local.historial ?? []) total = h.estrellas !== undefined ? actual : total + (h.invertido ?? 0);
  return total;
}

function error(texto) {
  return { ok: false, error: texto };
}

/**
 * Cambia el local por `nuevo` (recién creado con crearLocal) al traspasar o al prestigiar. El local nuevo lleva el
 * estilo elegido (por defecto, el de ahora), el historial con el local que se deja (más `extra`, p. ej. las estrellas
 * ganadas al prestigiar), el día en curso de las estadísticas y lo que no es del local en sí: si es un bot, hasta
 * cuándo abre y cuenta su dueño como presente, y lo de la persona (diarias, racha, minijuegos, aspecto y prestigio,
 * que además da sus ventajas de apertura, y sus sabotajes). Muta `local`. `intervalo`: el de la acción, si se sabe.
 */
export function reabrir(local, nuevo, estilo, intervalo, extra = {}) {
  const otraLinea = idNegocio(nuevo) !== idNegocio(local);
  const anterior = {
    ...(idNegocio(local) === LINEA_RESTAURANTE ? {} : { linea: idNegocio(local) }), // sin el campo, un restaurante
    categoria: local.categoria,
    clientes: Math.floor(local.stats?.clientesTotales ?? 0),
    ingresos: Math.floor(local.stats?.ingresosTotales ?? 0),
    invertido: inversionBase(local),
    ...extra,
  };
  nuevo.estilo = estilo ?? local.estilo; // el estilo del nuevo local se elige al traspasar (por defecto, el de ahora)
  nuevo.historial = [...(local.historial ?? []), anterior];
  const { pedidas, vendidas, ...hoy } = local.stats?.hoy ?? {}; // lo buscado y encontrado hoy es del local que se deja
  if (otraLinea && hoy.platos) hoy.platos = {};
  nuevo.stats = local.stats
    ? { clientesTotales: 0, ingresosTotales: 0, hoy: { ...hoy, clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0 }, ayer: null }
    : undefined;
  if (local.bot) nuevo.bot = local.bot;
  if (local.abiertoHasta !== undefined) nuevo.abiertoHasta = local.abiertoHasta;
  // Hasta cuándo cuenta el dueño como presente y la cuenta de su ausencia (ausencia.js) son de la persona.
  if (local.presenteHasta !== undefined) nuevo.presenteHasta = local.presenteHasta;
  if (local.netoAusente !== undefined) nuevo.netoAusente = local.netoAusente;
  // Las misiones diarias y la racha son del jugador, no del local: siguen igual en el nuevo.
  if (local.diaria !== undefined) nuevo.diaria = otraLinea ? convertirDiaria(local.diaria, nuevo) : local.diaria;
  if (local.racha !== undefined) nuevo.racha = local.racha;
  // Los límites de los minijuegos también son de la persona: traspasar no reinicia el cupo del día.
  if (local.minijuegos !== undefined) nuevo.minijuegos = local.minijuegos;
  // El aspecto (paredes, logo, uniformes…) también es de la persona: se conserva al traspasar.
  if (local.apariencia !== undefined) nuevo.apariencia = local.apariencia;
  // El prestigio (estrellas, vueltas y mejoras permanentes) es de la persona; da sus ventajas al abrir.
  if (local.prestigio !== undefined) {
    nuevo.prestigio = local.prestigio;
    aplicarApertura(nuevo);
  }
  // Los topes, las esperas y la mala fama de los sabotajes son de la persona: traspasar no los reinicia. Las defensas son
  // del local: se quedan en él.
  if (!local.bot) {
    nuevo.sabotajes = sabotajesAlReabrir(local, intervalo);
    nuevo.defensas = {};
    // Las recomendaciones, propuestas y esperas de buen vecino, también de la persona (las alianzas están en el barrio).
    if (local.vecindad !== undefined) nuevo.vecindad = local.vecindad;
    // Y los clientes especiales que ha conocido (especiales.js): la gente vuelve por la persona, no por las paredes.
    if (local.especiales !== undefined) nuevo.especiales = local.especiales;
    if (local.retos !== undefined) nuevo.retos = local.retos; // los títulos de «Alma de la calle»
  }
  for (const k of Object.keys(local)) delete local[k];
  Object.assign(local, nuevo);
}

const MANEJADORES = {
  comprarMejora(local, { id }) {
    if (!tieneMejora(local, id)) return 'Esa mejora no existe.';
    const m = MEJORAS[id];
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
    if (!tieneProducto(local, id)) return textos(local).noExiste;
    const p = PLATOS[id];
    if (local.platos[id].desbloqueado) return textos(local).yaConocido;
    if (!cumpleRequisito(local, p.requiere)) return textos(local).faltaEquipo;
    const coste = costeInvestigacion(id, local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    local.platos[id].desbloqueado = true;
    local.platos[id].activo = true;
    return null;
  },
  fijarPrecio(local, { plato, precio }) {
    if (!tieneProducto(local, plato)) return textos(local).noExiste;
    if (typeof precio !== 'number' || !Number.isInteger(precio)) return 'El precio no es válido.';
    if (precio < PRECIO_MINIMO || precio > precioMaximo(plato, local)) return 'Ese precio está fuera de lo razonable.';
    local.platos[plato].precio = precio;
    return null;
  },
  alternarPlato(local, { plato, activo }) {
    if (!tieneProducto(local, plato)) return textos(local).noExiste;
    if (!local.platos[plato].desbloqueado) return textos(local).noConocido;
    local.platos[plato].activo = Boolean(activo);
    return null;
  },
  /** Ya no se puede redecorar: el estilo se elige al traspasar el local a la siguiente categoría (subirCategoria). */
  cambiarEstilo() {
    return 'El estilo solo se cambia al traspasar el local a la siguiente categoría.';
  },
  comprarObjeto(local, { objeto: tipo, posicion }) {
    if (!tieneObjeto(local, tipo)) return 'Ese objeto no existe.';
    const fallo = motivoObjetoBloqueado(local, tipo);
    if (fallo) return fallo;
    if (posicion) {
      const malColocado = comprobarColocacion(local, tipo, posicion.zona, posicion.x, posicion.y, posicion.rot);
      if (malColocado) return malColocado;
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
    if (!tieneObjeto(local, tipo)) return 'Ese objeto no existe.';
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
    if (!tieneObjeto(local, tipo)) return 'Ese objeto no existe.';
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
   * con amigos; lo de la persona: diarias, racha, minijuegos, aspecto y prestigio).
   */
  subirCategoria(local, { estilo } = {}, contexto) {
    const motivo = motivoNoSubir(local);
    if (motivo) return motivo;
    if (estilo !== undefined && (typeof estilo !== 'string' || !Object.hasOwn(ESTILOS, estilo))) return 'Ese estilo no existe.';
    const nuevo = crearLocal(local.nombre, local.categoria + 1, local.linea);
    reabrir(local, nuevo, estilo, contexto?.intervalo);
    return null;
  },
  /**
   * Prestigio («Abrir un nuevo negocio», prestigio.js): con todas las misiones de la última categoría cumplidas, se
   * cierra el local y se vuelve a empezar en el destino del prestigio (destinoPrestigio: la primera vez, una tienda de
   * barrio), con las estrellas que da el local final (más cuanto más ha ingresado). Se pierde todo lo del local, igual que
   * al traspasar, y se conserva lo de la persona y su prestigio. { estilo?, linea? }: el estilo del nuevo local, como al
   * traspasar, y su línea de negocio, que solo se puede mandar cuando toca elegir (si no, se rechaza).
   */
  prestigiar(local, { estilo, linea } = {}, contexto) {
    const motivo = motivoNoPrestigiar(local);
    if (motivo) return motivo;
    if (estilo !== undefined && (typeof estilo !== 'string' || !Object.hasOwn(ESTILOS, estilo))) return 'Ese estilo no existe.';
    const sinEleccion = motivoNoElegirLinea(local, linea);
    if (sinEleccion) return sinEleccion;
    const ganadas = estrellasPorPrestigio(local).total;
    const destino = destinoPrestigio(local, linea);
    const p = asegurarPrestigio(local);
    local.prestigio = {
      ...p, estrellas: p.estrellas + ganadas, total: p.total + ganadas, vueltas: p.vueltas + 1, mejoras: { ...p.mejoras },
    };
    const nuevo = crearLocal(local.nombre, destino.categoria, destino.linea);
    reabrir(local, nuevo, estilo, contexto?.intervalo, { estrellas: ganadas });
    if (contexto?.estado && !admiteVecindad(local)) cerrarTratos(contexto.estado, contexto.indice);
    return null;
  },
  /** Compra un nivel de un nodo del árbol del prestigio ({ id }, datos/prestigio.js) con estrellas. */
  mejorarPrestigio(local, { id } = {}) {
    return mejorarPrestigio(local, id);
  },
  /** Reparte de nuevo el árbol: devuelve todas las estrellas gastadas (una vez al final de cada vuelta y un comodín). */
  reiniciarArbol(local) {
    return reiniciarArbol(local);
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
    const motivo = cobrarMinijuego(local, accion, contexto?.intervalo);
    if (motivo === null) anotarAyuda(local, contexto); // puede contar para el reto de la calle
    return motivo;
  },
  /**
   * Cambia el aspecto del local (puramente cosmético): { campo, valor } para paredes, suelo, toldo, rotulo,
   * uniformeSala o uniformeCocina, o { campo: 'logo', icono, color } (lo que falte se queda como está). Cobra el coste
   * de la opción elegida (gratis la básica y la que ya tienes). Los vecinos automáticos no personalizan.
   */
  personalizar(local, { campo, valor, icono, color } = {}) {
    if (local.bot) return 'Los vecinos automáticos no personalizan su local.';
    if (typeof campo !== 'string') return 'Ese elemento del aspecto no existe.';
    const ap = local.apariencia ??= aparienciaInicial();
    if (campo === 'logo') {
      const actual = ap.logo ?? { icono: 'ninguno', color: 'base' };
      const nuevoIcono = icono === undefined ? actual.icono : icono;
      const nuevoColor = color === undefined ? actual.color : color;
      if (typeof nuevoIcono !== 'string' || !Object.hasOwn(MAPA_ICONOS_LOGO, nuevoIcono)) return 'Ese icono de logo no existe.';
      if (typeof nuevoColor !== 'string' || !Object.hasOwn(MAPA_COLORES_LOGO, nuevoColor)) return 'Ese color de logo no existe.';
      if (nuevoIcono === 'ninguno') { // sin icono no hay logo: el color se queda como estaba
        if (actual.icono === 'ninguno' && nuevoColor !== actual.color) return 'Elige primero un icono para el logo.';
        ap.logo = { icono: 'ninguno', color: actual.color };
        return null;
      }
      if (nuevoIcono === actual.icono && nuevoColor === actual.color) return null; // ya es el actual
      const coste = costeLogo(actual, nuevoIcono, nuevoColor, local);
      if (local.dinero < coste) return 'No tienes dinero suficiente.';
      local.dinero -= coste;
      ap.logo = { icono: nuevoIcono, color: nuevoColor };
      return null;
    }
    if (!CAMPOS_APARIENCIA.includes(campo)) return 'Ese elemento del aspecto no existe.';
    const opcion = opcionDe(campo, valor);
    if (!opcion) return 'Esa opción de aspecto no existe.';
    if (ap[campo] === valor) return null; // ya es el actual: no cuesta ni cambia nada
    const bloqueo = motivoOpcionBloqueada(local, opcion);
    if (bloqueo) return bloqueo;
    const coste = costeAspecto(campo, valor, local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    ap[campo] = valor;
    return null;
  },
  renombrar(local, { nombre }) {
    const limpio = typeof nombre === 'string' ? nombre.trim() : '';
    if (limpio.length < 1 || limpio.length > 32) return 'El nombre debe tener entre 1 y 32 caracteres.';
    local.nombre = limpio;
    return null;
  },
  // Sabotajes entre jugadores (sabotajes.js, docs/sabotaje.md). Necesitan el contexto con la calle entera.
  /** Gasta una broma a otro jugador de la calle: { objetivo (índice de su local), sabotaje (id) }. */
  sabotear,
  /** Quita el sabotaje que tiene tu local: { uid, modo: 'minijuego', resultado } o { uid, modo: 'pagar' }. */
  arreglarSabotaje,
  /** Compra una defensa para tu local: { id } (datos/defensas.js). */
  comprarDefensa,
  /** Reglas de la calle: { sabotajes: true | false }. Solo el anfitrión. */
  configurarCalle,
  /** Retos de calle: { activos: true | false }. Solo el anfitrión (retos.js, docs/retos-de-calle.md). */
  configurarRetos,
  /** El anfitrión cede el puesto a otro jugador de la calle: { objetivo (índice de su local) } (anfitrion.js). */
  cederAnfitrion,
  // Buen vecino (docs/sabotaje.md, sección 15). También necesitan la calle entera, y ninguna mueve dinero.
  /** Arregla jugando el sabotaje de otro: { objetivo (índice de su local), uid, resultado: 'bien' | 'perfecto' }. */
  echarMano,
  /** Recomienda a otro jugador: { objetivo }. Los dos atraen algo más de gente un rato. */
  recomendar,
  /** Alianza con otro jugador: { paso: 'proponer' | 'retirar' | 'aceptar' | 'rechazar' | 'romper', objetivo }. */
  alianza,
  /** Desde ahora vienen clientes especiales a la calle. La manda sola la web al abrir una partida que no los tiene. */
  estrenarEspeciales,
};

/**
 * Aplica una acción directamente sobre un local (lo muta). Devuelve null si va bien o el motivo del fallo.
 * La usan los bots dentro de la simulación, donde clonar toda la calle en cada compra sería caro, y el servidor.
 * contexto: { intervalo, estado, indice, solicitado?, ahora? }. `estado` es la calle de verdad: un sabotaje cambia también
 * el local del otro. `solicitado` y `ahora` los pone solo el servidor (cuándo dice el navegador que la hizo y qué hora es).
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
  const fallo = manejador(nuevo.locales[indiceLocal], accion, { intervalo: estado.intervalo, estado: nuevo, indice: indiceLocal });
  return fallo ? error(fallo) : { ok: true, estado: nuevo };
}
