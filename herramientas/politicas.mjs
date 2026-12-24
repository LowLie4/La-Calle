// Formas de jugar automáticas para las herramientas de equilibrio (no forman parte del juego).
import {
  aplicarAccion, aplicarEnLocal, costeMejora, costeObjeto, costeMejoraObjeto, motivoObjetoBloqueado,
} from '../js/sim/acciones.js';
import { OBJETOS, nivelObjeto, BONUS_POR_NIVEL, esDecoracionNueva } from '../js/sim/datos/objetos.js';
import { autocolocar, analizarPlano, zonasDelLocal } from '../js/sim/plano.js';
import {
  cumpleRequisito, costeInvestigacion, limitesCapacidad, estadisticasLocal, sueldoMejora, maxMejora, maxNivelObjeto,
} from '../js/sim/local.js';
import { datosNegocio } from '../js/sim/datos/negocios.js';
import { negocioDe } from '../js/sim/negocios/index.js';
import { motivoNoSubir, mejorasDelGrupo, progresoMisiones } from '../js/sim/misiones.js';
import { PLATOS } from '../js/sim/datos/platos.js';

/** Reclama todos los premios de las misiones diarias que se puedan (el jugador razonable no se deja ninguno). */
export function reclamarDiarias(l) {
  for (const id of ['d0', 'd1', 'd2', 'bonus']) aplicarEnLocal(l, { tipo: 'reclamarDiaria', id });
}

// La decoración nueva de la 0.22.0 (con etiqueta de estilo) no entra en estas políticas, para que los informes de
// equilibrio sigan dando las mismas cifras que antes. CON_DECORACION=1 la incluye (para probar su efecto).
const omitirDecoracion = (tipo) => process.env.CON_DECORACION !== '1' && esDecoracionNueva(tipo);

/** Compra siempre lo más barato que pueda (hasta 20 compras seguidas). Devuelve el estado nuevo. */
export function codicioso(e, indice = e.jugador) {
  for (let k = 0; k < 20; k++) {
    const l = e.locales[indice];
    const { idsMejoras, idsProductos, idsObjetos } = datosNegocio(l);
    const ops = [];
    for (const id of idsMejoras) if (l.niveles[id] < maxMejora(id, l)) ops.push({ c: costeMejora(id, l.niveles[id], l), a: { tipo: 'comprarMejora', id } });
    for (const id of idsProductos) {
      const p = PLATOS[id];
      if (!l.platos[id].desbloqueado && cumpleRequisito(l, p.requiere)) ops.push({ c: costeInvestigacion(id, l), a: { tipo: 'investigarPlato', id } });
    }
    for (const tipo of idsObjetos) {
      if (motivoObjetoBloqueado(l, tipo) || omitirDecoracion(tipo)) continue;
      if (esComercio(l) && esAdorno(tipo)) continue; // lo más barato: llenaría la tienda de carteles y no cabría la segunda caja
      const c = costeObjeto(tipo, l.poseidos[tipo] ?? 0, l);
      if (c > l.dinero) continue;
      const posicion = autocolocar(l, tipo);
      if (posicion) ops.push({ c, a: { tipo: 'comprarObjeto', objeto: tipo, posicion } });
    }
    ops.sort((a, b) => a.c - b.c);
    if (!ops.length || ops[0].c > l.dinero) break;
    e = aplicarAccion(e, ops[0].a, indice).estado;
  }
  return e;
}

// --- Jugador razonable -----------------------------------------------------------------------------------
// Como los bots: compra lo que más le rinde (lo que alivia el cuello de botella del servicio, la fachada, la
// calidad…), da prioridad a lo que le piden las misiones y, cuando las cumple todas, sube de categoría.
// Siempre guarda para un día de sueldos.
//
// Mejoras de los muebles (mejorarObjeto): las valora como comprar otra unidad del mismo tipo pero con solo el
// BONUS_POR_NIVEL (15 %) de su efecto, así que las compra cuando otra unidad ya sale cara o no cabe.
// SIN_MUEBLES=1: no las compra nunca (como antes de que existieran). MUEBLES_AGRESIVO=1: las valora como una
// unidad nueva entera (sobrevalora las mejoras; sirve para ver que no rompen el equilibrio).
const PESO_MUEBLES = process.env.SIN_MUEBLES === '1' ? 0 : process.env.MUEBLES_AGRESIVO === '1' ? 1 : BONUS_POR_NIVEL;

// LLENA_SALA=1: un jugador al que le gusta el local lleno: mesas y obras (en una tienda, muebles de venta y obras) le pesan el triple.
const PESO_SALA = process.env.LLENA_SALA === '1' ? 3 : 1;
const llena = (id) => id === 'ampliacion' || id === 'terraza' || (OBJETOS[id]?.efectos.plazas ?? OBJETOS[id]?.efectos.unidades ?? 0) > 0;

const esComercio = (l) => l.linea === 'comercio';

const AYUDA = {
  mesas: new Set(['mesa_2', 'mesa_4', 'mesa_6', 'barra', 'mesa_terraza', 'ampliacion', 'terraza']),
  cocina: new Set(['fogon', 'cocinero', 'utensilios', 'paellera', 'horno', 'freidora', 'jefe']),
  sala: new Set(['camarero']),
  fregado: new Set(['fregadero', 'friegaplatos']),
};
// Lo que mejora la valoración, la fama y la visibilidad: también le interesa aunque no sea el cuello de botella.
const CALIDAD = new Set(['camara', 'camara_fria', 'jefe_tienda', 'climatizacion', 'cartel_ofertas', 'degustacion', 'escaner', 'carritos', 'jefe', 'manteles', 'planta', 'lampara', 'vitrina', 'rincon_musica', 'maceta',
  'rotulo', 'toldo', 'escaparate', 'luces', 'utensilios',
  'estatua', 'trofeos', 'lampara_cristal', 'fuente', 'piano_cola']); // los últimos, exclusivos del prestigio

function pendientes(l, analisis) {
  const ids = new Map();
  const grupo = new Set(); // mejoras que faltan para las misiones de «al máximo»
  let recetas = false;
  for (const m of datosNegocio(l).categorias[l.categoria ?? 0].misiones) {
    if (m.tipo === 'mejora' && l.niveles[m.mejora] < m.nivel) ids.set(m.mejora, 6);
    else if (m.tipo === 'objetos' && (analisis.colocados[m.objeto] ?? 0) < m.valor) ids.set(m.objeto, 6);
    else if (m.tipo === 'recetas' && Object.values(l.platos).filter((p) => p.desbloqueado).length < m.valor) recetas = true;
    else if (m.tipo === 'plazas' && analisis.plazas < m.valor) for (const id of ['mesa_2', 'mesa_4', 'mesa_6', 'barra', 'ampliacion']) ids.set(id, 4);
    else if (m.tipo === 'mejorasMax') {
      // Las que estén más cerca del máximo de la categoría.
      for (const id of datosNegocio(l).idsMejoras) {
        const max = maxMejora(id, l);
        if (l.niveles[id] < max && max - l.niveles[id] <= 3) ids.set(id, Math.max(ids.get(id) ?? 1, 4));
      }
    } else if (m.tipo === 'grupoMax') {
      for (const id of mejorasDelGrupo(m.grupo, l)) if (l.niveles[id] < maxMejora(id, l)) { ids.set(id, 6); grupo.add(id); }
    }
  }
  if (esComercio(l)) {
    // Cajas para los cajeros, y muebles y cámaras para las secciones y los proveedores que piden las misiones.
    const extra = new Set(ids.keys());
    negocioDe(l).bots.equipoDelPersonal(l, extra, analisis);
    for (const id of extra) {
      if (ids.has(id)) continue;
      ids.set(id, 6);
    }
    // Lo que no cabe quita sitio a un adorno o a un mueble repetido (se vende); si no hay ninguno, pide obras: más acera o más local.
    const zonas = new Set(); // donde va algo que piden las misiones: allí no se compra otra cosa mientras tanto
    for (const id of [...ids.keys()]) {
      if (!OBJETOS[id]) continue;
      zonas.add(OBJETOS[id].zona);
      if (!autocolocar(l, id) && !hacerSitio(l, OBJETOS[id].zona)) ids.set(OBJETOS[id].zona === 'terraza' ? 'terraza' : 'ampliacion', 6);
    }
    const soloGrupo = progresoMisiones(l, analisis).every((m) => m.hecha || m.tipo === 'grupoMax');
    return { ids, grupo, recetas, soloGrupo, zonas };
  }
  // El personal que piden las misiones necesita con qué trabajar: fogones y fregaderos.
  // Si no caben, hay que ampliar el local.
  for (const [mejora, objeto, falta] of [
    ['cocinero', 'fogon', 2 * (2 + l.niveles.cocinero) > analisis.fogones],
    ['friegaplatos', 'fregadero', l.niveles.friegaplatos >= analisis.fregaderos],
  ]) {
    if (!ids.has(mejora) || !falta) continue;
    ids.set(objeto, 6);
    if (!autocolocar(l, objeto)) ids.set('ampliacion', 6);
  }
  const soloGrupo = progresoMisiones(l, analisis).every((m) => m.hecha || m.tipo === 'grupoMax');
  return { ids, grupo, recetas, soloGrupo };
}

const esAdorno = (tipo) => Object.keys(OBJETOS[tipo].efectos).join() === 'ambiente';

/** Hace sitio en esa zona: vende un adorno (lo que solo da ambiente) o un mueble de venta repetido. ¿Había alguno? */
function hacerSitio(l, zona) {
  const { colocados } = analizarPlano(l);
  const enZona = l.plano.objetos.filter((x) => x.zona === zona);
  const o = enZona.findLast((x) => esAdorno(x.tipo)) ?? enZona.findLast((x) => OBJETOS[x.tipo].efectos.seccion && colocados[x.tipo] > 2);
  if (!o) return false;
  aplicarEnLocal(l, { tipo: 'guardarObjeto', uid: o.uid });
  aplicarEnLocal(l, { tipo: 'venderObjeto', objeto: o.tipo });
  return true;
}

/**
 * En un comercio, ¿merece la pena este mueble en la tienda? Quien juega con cabeza no llena los pasillos: con más de la
 * mitad del suelo ocupado, solo cambia de idea por una caja o por algo que le pide una misión.
 */
function llenaPasillos(l, tipo, analisis, pend, urgente) {
  const def = OBJETOS[tipo];
  if (pend.zonas.has(def.zona) && def.zona !== 'cocina' && !pend.ids.has(tipo) && !urgente) return true;
  if (def.zona !== 'sala' || def.efectos.caja || pend.ids.has(tipo)) return false;
  const { sala } = zonasDelLocal(l);
  const casillas = sala.ancho * sala.alto;
  return analisis.ocupacion + (def.ancho * def.alto) / casillas > 0.5;
}

/** Con las baldas vacías toda la tarde, reponer va antes que las misiones: ayer, más de un 10 % de lo buscado no estaba. */
function faltaGenero(l, cu) {
  const a = l.stats.ayer;
  return a?.pedidas > 0 && a.vendidas < 0.9 * a.pedidas && !['clientela', 'cajas', 'pasillos'].includes(cu);
}

function cuello(l, analisis) {
  if (esComercio(l)) return negocioDe(l).bots.cuello(l, analisis);
  const lim = limitesCapacidad(l, 8, analisis);
  let c = 'mesas';
  for (const k of ['cocina', 'sala', 'fregado']) if (lim[k] < lim[c]) c = k;
  return c;
}

/** Compra lo que más rinde, con prioridad para las misiones; sube de categoría en cuanto puede. Muta el estado. */
export function razonable(e, indice = e.jugador) {
  const l = e.locales[indice];
  if (process.env.SIN_DIARIAS !== '1') reclamarDiarias(l); // SIN_DIARIAS=1: como antes de las misiones diarias
  if (motivoNoSubir(l) === null) aplicarEnLocal(l, { tipo: 'subirCategoria' });
  for (let k = 0; k < 30; k++) {
    const analisis = analizarPlano(l);
    const reserva = estadisticasLocal(l, analisis).sueldoDia;
    const pend = pendientes(l, analisis); // (en un comercio puede vender algo para hacer sitio)
    const cu = cuello(l, analisis);
    const { idsMejoras, idsProductos, idsObjetos, bots } = negocioDe(l);
    const ayuda = esComercio(l) ? bots.ayuda[cu] : AYUDA[cu];
    const alivio = esComercio(l) && faltaGenero(l, cu) ? 15 : 3;
    const ops = [];
    const puntuar = (id, c) => ((pend.ids.get(id) ?? 1) * (ayuda.has(id) ? alivio : 1) * (CALIDAD.has(id) ? 1.5 : 1) * (llena(id) ? PESO_SALA : 1)) / Math.max(1, c);
    for (const id of idsMejoras) {
      if (l.niveles[id] >= maxMejora(id, l) || id === 'turno_noche') continue; // al máximo de la categoría
      if (id === 'cocinero' && 2 * (1 + l.niveles.cocinero) > analisis.fogones) continue;
      if (id === 'friegaplatos' && l.niveles.friegaplatos >= analisis.fregaderos) continue;
      if (esComercio(l) && bots.sinTrabajo(l, id, analisis)) continue;
      const c = costeMejora(id, l.niveles[id], l);
      ops.push({ c, s: sueldoMejora(id, l), p: puntuar(id, c), mision: pend.grupo.has(id), a: { tipo: 'comprarMejora', id } });
    }
    for (const id of idsProductos) {
      if (l.platos[id].desbloqueado || !cumpleRequisito(l, PLATOS[id].requiere, analisis)) continue;
      const c = costeInvestigacion(id, l);
      ops.push({ c, s: 0, p: (pend.recetas ? 6 : 1.5) / Math.max(1, c), a: { tipo: 'investigarPlato', id } });
    }
    for (const tipo of idsObjetos) {
      if (motivoObjetoBloqueado(l, tipo) || omitirDecoracion(tipo)) continue; // exclusivo del prestigio aún sin desbloquear
      if (esComercio(l) && llenaPasillos(l, tipo, analisis, pend, alivio > 3 && ayuda.has(tipo))) continue;
      const posicion = autocolocar(l, tipo);
      if (!posicion) continue; // no cabe
      const c = costeObjeto(tipo, l.poseidos[tipo] ?? 0, l);
      ops.push({ c, s: 0, p: puntuar(tipo, c), a: { tipo: 'comprarObjeto', objeto: tipo, posicion } });
    }
    if (PESO_MUEBLES > 0) {
      const maxNivel = maxNivelObjeto(l);
      for (const o of l.plano.objetos) {
        const nivel = nivelObjeto(o);
        if (nivel >= maxNivel) continue;
        const c = costeMejoraObjeto(o.tipo, nivel, l);
        ops.push({ c, s: 0, p: puntuar(o.tipo, c) * PESO_MUEBLES, a: { tipo: 'mejorarObjeto', uid: o.uid } });
      }
    }
    // Cuando ya solo le falta la fachada o el personal al máximo, eso va primero: ahorra para ello.
    ops.sort((a, b) => (pend.soloGrupo ? (b.mision ? 1 : 0) - (a.mision ? 1 : 0) : 0) || b.p - a.p);
    let hecho = false;
    // Compra la mejor opción; si aún no se la puede permitir, ahorra para ella (no compra otra cosa), salvo que
    // esté muy lejos de su alcance (más de 3 veces lo que tiene) y no sea lo que le falta para una misión.
    for (const o of ops) {
      if (l.dinero - o.c < reserva + o.s) {
        if (o.mision || o.c < 3 * l.dinero + 20000) break; // ahorra para esta
        continue;
      }
      if (aplicarEnLocal(l, o.a) === null) { hecho = true; break; }
    }
    if (!hecho) break;
  }
  return e;
}

/** No toca nada: el local se queda como al empezar. */
export function quieto(e) {
  return e;
}

export const POLITICAS = { codicioso, quieto, razonable };
