// En qué gasta el dinero un vecino automático con un comercio (lo llama decidirBot, bots.js). Las reglas, las acciones y el
// dinero son los de cualquiera; lo que cambia frente a un restaurante es el criterio. Un restaurante se llena de mesas; en
// una tienda, llenar el suelo es quedarse sin pasillos y sin sitio para la segunda caja. Por eso un tendero:
//  - no pasa de media tienda ocupada, salvo con una caja, con lo que le piden sus misiones o si le falta género;
//  - si algo que necesita no cabe, vende un adorno o un mueble repetido y, si no tiene ninguno, pide obras;
//  - ahorra para lo que más le conviene en lugar de gastar en lo primero que puede pagar;
//  - mejora los muebles que ya tiene cuando otro igual no cabe o sale caro.
//
// Determinista: todo sale del local y del generador de la decisión (un número por cada compra que se mira, siempre en el
// orden de las listas del negocio). Lo guardado en `sitios` solo ahorra cuentas: no cambia ninguna decisión.
import { ESTRATEGIAS } from './datos/bots.js';
import { PLATOS } from './datos/platos.js';
import { OBJETOS, BONUS_POR_NIVEL, esDecoracionNueva, nivelObjeto } from './datos/objetos.js';
import { datosNegocio } from './datos/negocios.js';
import { negocioDe } from './negocios/index.js';
import { cumpleRequisito, costeInvestigacion, estadisticasLocal, maxMejora, maxNivelObjeto, sueldoMejora } from './local.js';
import { analizarPlano, autocolocar, zonasDelLocal } from './plano.js';
import { aplicarEnLocal, costeMejora, costeMejoraObjeto, costeObjeto } from './acciones.js';
import { mejorasDelGrupo, progresoMisiones } from './misiones.js';

export const COMPRAS_TENDERO = 6; // como mucho en cada decisión
const SUELO_OCUPADO = 0.5; // parte de la tienda que se ocupa sin una buena razón
const ADORNOS_IGUALES = 4;
// Parte del techo de inversión para lo que no piden las misiones, mientras quede algo que comprar para ellas: si se gastara
// entero en adornos, el último cajero ya no cabría en él y la tienda no subiría nunca de categoría.
const PARTE_LIBRE = 0.8;
const PESO_MISION = 6;
const PESO_AYUDA = 3; // lo que alivia lo que frena a la tienda…
const PESO_SIN_GENERO = 15; // …y si lo que pasa es que ayer faltó género, por delante de las misiones
const PESO_RECETA = 1.5;
const PESO_LUCE = 1.5;
const PESO_FAMA = 3; // lo mismo, cuando a las misiones les falta la fama
// Lo que sube la valoración, la fama o la clientela: interesa aunque no sea lo que frena.
const LUCE = new Set([
  'camara_fria', 'jefe_tienda', 'climatizacion', 'cartel_ofertas', 'degustacion', 'escaner', 'carritos', 'planta', 'lampara',
  'maceta', 'rotulo', 'toldo', 'escaparate', 'luces',
]);

const esAdorno = (tipo) => Object.keys(OBJETOS[tipo].efectos).join() === 'ambiente';

/** Lo que un vecino automático puede llegar a comprar (ni exclusivos del prestigio, ni decoración con estilo). */
const seVende = (local, tipo) => !OBJETOS[tipo].requierePrestigio && !esDecoracionNueva(tipo)
  && (OBJETOS[tipo].desdeCategoria ?? 0) <= (local.categoria ?? 0);

// Buscar sitio es lo caro: se guarda mientras no cambie nada de lo que mira autocolocar.
const sitios = new WeakMap(); // local → { firma, tipos: Map(tipo → posición o null) }

function sitioPara(local, tipo) {
  let niveles = 0;
  for (const o of local.plano.objetos) niveles += nivelObjeto(o);
  const firma = [local.categoria, local.niveles.ampliacion, local.niveles.terraza, local.plano.siguienteUid, local.plano.objetos.length, niveles].join();
  let guardado = sitios.get(local);
  if (!guardado || guardado.firma !== firma) {
    guardado = { firma, tipos: new Map() };
    sitios.set(local, guardado);
  }
  if (!guardado.tipos.has(tipo)) guardado.tipos.set(tipo, autocolocar(local, tipo));
  const p = guardado.tipos.get(tipo);
  return p && { ...p };
}

/**
 * Vende algo de esa zona para hacer sitio: un adorno, un mueble de venta repetido o, en la acera (es pequeña), un puesto que
 * no pidan las misiones (`pedidos`). ¿Había algo?
 */
function hacerSitio(local, zona, pedidos) {
  const { colocados } = analizarPlano(local);
  const enZona = local.plano.objetos.filter((o) => o.zona === zona);
  const o = enZona.findLast((x) => esAdorno(x.tipo)) ?? enZona.findLast((x) => OBJETOS[x.tipo].efectos.seccion && colocados[x.tipo] > 2)
    ?? (zona === 'terraza' ? enZona.findLast((x) => !pedidos.has(x.tipo)) : undefined);
  if (!o) return false;
  aplicarEnLocal(local, { tipo: 'guardarObjeto', uid: o.uid });
  aplicarEnLocal(local, { tipo: 'venderObjeto', objeto: o.tipo });
  return true;
}

/**
 * Lo que piden las misiones: { ids, recetas (¿faltan productos?), alMaximo (mejoras de las misiones «al máximo»), zonas
 * (donde va algo pendiente), fama (¿falta?), soloAlMaximo (¿es lo único que falta?) }. Si algo no cabe, hace sitio o añade las obras.
 */
function pendientes(local, analisis) {
  const ids = new Set();
  const alMaximo = new Set();
  let recetas = false;
  const negocio = negocioDe(local);
  for (const m of negocio.categorias[local.categoria ?? 0].misiones) {
    if (m.tipo === 'mejora' && local.niveles[m.mejora] < m.nivel) ids.add(m.mejora);
    else if (m.tipo === 'objetos' && (analisis.colocados[m.objeto] ?? 0) < m.valor) ids.add(m.objeto);
    else if (m.tipo === 'recetas' && Object.values(local.platos).filter((p) => p.desbloqueado).length < m.valor) recetas = true;
    else if (m.tipo === 'grupoMax') {
      for (const id of mejorasDelGrupo(m.grupo, local)) if (local.niveles[id] < maxMejora(id, local)) { ids.add(id); alMaximo.add(id); }
    }
  }
  negocio.bots.equipoDelPersonal(local, ids, analisis);
  const zonas = new Set();
  for (const id of [...ids]) {
    if (!Object.hasOwn(OBJETOS, id)) continue;
    const { zona } = OBJETOS[id];
    zonas.add(zona);
    if (!sitioPara(local, id) && !hacerSitio(local, zona, ids)) ids.add(zona === 'terraza' ? 'terraza' : 'ampliacion');
  }
  const faltan = progresoMisiones(local).filter((m) => !m.hecha);
  return {
    ids, alMaximo, recetas, zonas,
    fama: faltan.some((m) => m.tipo === 'fama'), soloAlMaximo: faltan.every((m) => m.tipo === 'grupoMax'),
  };
}

/** ¿Quitaría este mueble sitio a los pasillos o a algo que piden las misiones? */
function estorba(local, tipo, analisis, pend, urgente) {
  const def = OBJETOS[tipo];
  if (pend.ids.has(tipo)) return false;
  if (esAdorno(tipo) && (analisis.colocados[tipo] ?? 0) >= ADORNOS_IGUALES) return true;
  if (pend.zonas.has(def.zona) && def.zona !== 'cocina' && !urgente) return true;
  if (def.zona !== 'sala' || def.efectos.caja) return false;
  const { sala } = zonasDelLocal(local);
  return analisis.ocupacion + (def.ancho * def.alto) / (sala.ancho * sala.alto) > SUELO_OCUPADO;
}

/** ¿Faltó ayer más de un 10 % de lo que se buscaba por no reponer, no haber almacén o no haber más estanterías? */
function faltaGenero(local, cuello) {
  const { ayer } = local.stats;
  return ayer?.pedidas > 0 && ayer.vendidas < 0.9 * ayer.pedidas && !['clientela', 'cajas', 'pasillos'].includes(cuello);
}

/** Compras posibles, de más a menos apetecible: [{ coste, sueldo, puntos, mision, alMaximo, accion }]. */
function opciones(local, analisis, pend, r) {
  const { idsMejoras, idsProductos, idsObjetos, bots } = negocioDe(local);
  const { pesos } = ESTRATEGIAS[local.bot.estrategia];
  const peso = (id) => pesos[id] ?? 1;
  const cuello = bots.cuello(local, analisis);
  const ayuda = bots.ayuda[cuello];
  const urgente = faltaGenero(local, cuello);
  const luce = pend.fama ? PESO_FAMA : PESO_LUCE;
  const alivio = urgente ? PESO_SIN_GENERO : PESO_AYUDA;
  const puntuar = (id, coste, parte = 1) => (parte * peso(id) * (pend.ids.has(id) ? PESO_MISION : 1) * (ayuda.has(id) ? alivio : 1)
    * (LUCE.has(id) ? luce : 1) * (0.85 + 0.3 * r())) / Math.max(1, coste);
  const lista = [];
  for (const id of idsMejoras) {
    if (local.niveles[id] >= maxMejora(id, local) || peso(id) === 0 || bots.sinTrabajo(local, id, analisis)) continue;
    const coste = costeMejora(id, local.niveles[id], local);
    lista.push({ coste, sueldo: sueldoMejora(id, local), puntos: puntuar(id, coste), mision: pend.ids.has(id), alMaximo: pend.alMaximo.has(id), accion: { tipo: 'comprarMejora', id } });
  }
  for (const id of idsProductos) {
    if (local.platos[id].desbloqueado || !cumpleRequisito(local, PLATOS[id].requiere, analisis)) continue;
    const coste = costeInvestigacion(id, local);
    const puntos = puntuar('receta', coste, pend.recetas ? PESO_MISION : PESO_RECETA);
    lista.push({ coste, sueldo: 0, puntos, mision: pend.recetas, alMaximo: false, accion: { tipo: 'investigarPlato', id } });
  }
  for (const tipo of idsObjetos) {
    if (!seVende(local, tipo) || peso(tipo) === 0 || estorba(local, tipo, analisis, pend, urgente && ayuda.has(tipo))) continue;
    const coste = costeObjeto(tipo, local.poseidos[tipo] ?? 0, local);
    lista.push({ coste, sueldo: 0, puntos: puntuar(tipo, coste), mision: pend.ids.has(tipo), alMaximo: false, accion: { tipo: 'comprarObjeto', objeto: tipo } });
  }
  const tope = maxNivelObjeto(local);
  for (const o of local.plano.objetos) {
    const nivel = nivelObjeto(o);
    if (nivel >= tope) continue;
    const coste = costeMejoraObjeto(o.tipo, nivel, local);
    lista.push({ coste, sueldo: 0, puntos: puntuar(o.tipo, coste, BONUS_POR_NIVEL), mision: false, alMaximo: false, accion: { tipo: 'mejorarObjeto', uid: o.uid } });
  }
  // Cuando ya solo faltan la fachada o el personal al máximo, eso va primero.
  const primero = (x) => (pend.soloAlMaximo && x.alMaximo ? 1 : 0);
  return lista.sort((a, b) => primero(b) - primero(a) || b.puntos - a.puntos);
}

/**
 * Hace las compras de una decisión (muta el local). r: el generador de la decisión. invertido y techo: lo que lleva gastado en
 * este local y lo más que puede gastar (techoBots). hecha(accion): se llama después de cada compra.
 */
export function comprarComoTendero(local, r, { invertido, techo, hecha }) {
  const factor = datosNegocio(local).categorias[local.categoria ?? 0].costes; // el techo va a precios de la primera categoría
  for (let compras = 0; compras < COMPRAS_TENDERO; compras++) {
    let analisis = analizarPlano(local);
    const pend = pendientes(local, analisis);
    analisis = analizarPlano(local); // puede haber vendido algo para hacer sitio
    const reserva = estadisticasLocal(local, analisis).sueldoDia; // siempre guarda para un día de sueldos
    const libre = pend.ids.size > 0 || pend.recetas ? techo * PARTE_LIBRE : techo;
    let comprado = false;
    for (const { coste, sueldo, mision, alMaximo, accion } of opciones(local, analisis, pend, r)) {
      const costeBase = Math.floor((coste * 100) / factor);
      if (invertido + costeBase > (mision ? techo : libre)) continue;
      if (accion.tipo === 'comprarObjeto') {
        accion.posicion = sitioPara(local, accion.objeto);
        if (!accion.posicion) continue;
      }
      if (local.dinero - coste < reserva + sueldo) {
        // Ahorra para esto, salvo que quede muy lejos: entonces, mientras tanto, mira lo siguiente.
        if (alMaximo || coste < 3 * local.dinero + 20000) return;
        continue;
      }
      if (aplicarEnLocal(local, accion) !== null) continue;
      invertido += costeBase;
      hecha(accion);
      comprado = true;
      break;
    }
    if (!comprado) return;
  }
}
