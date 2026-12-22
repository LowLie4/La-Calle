// Restaurantes vecinos que lleva la máquina. Deciden dentro de la simulación (también sin conexión), con
// las mismas acciones y reglas que el jugador y con el generador aleatorio repetible: dada la semilla, una
// calle evoluciona siempre igual.
//
// Para que nadie se escape: un bot no invierte más de lo que ha invertido el jugador que más
// lleva (más un pequeño margen), así que la calle crece contigo sin aplastarte ni quedarse dormida.
// Las inversiones se cuentan a precios del bar de barrio, para comparar locales de categorías distintas. Del
// jugador cuenta toda su carrera (también los locales que ya traspasó): al subir de categoría vuelve a empezar,
// pero los vecinos no se quedan parados esperándole. Del bot cuenta solo su local actual.
//
// Los bots también suben de categoría cuando cumplen sus misiones (dan prioridad a lo que les falta para ellas).
import { BOTS_POR_CALLE, NOMBRES_BOTS, ESTRATEGIAS, IDS_ESTRATEGIAS } from './datos/bots.js';
import { IDS_MEJORAS } from './datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from './datos/platos.js';
import { IDS_OBJETOS, OBJETOS, esDecoracionNueva } from './datos/objetos.js';
import { CATEGORIAS } from './datos/categorias.js';
import {
  crearLocal, cumpleRequisito, limitesCapacidad, estadisticasLocal, precioReferencia, costeInvestigacion, sueldoMejora,
  maxMejora,
} from './local.js';
import { analizarPlano, autocolocar } from './plano.js';
import {
  aplicarEnLocal, costeMejora, costeObjeto, PRECIO_MINIMO, precioMaximo, inversionBase, inversionCarrera,
  invertidoEnMuebles,
} from './acciones.js';
import { motivoNoSubir, mejorasDelGrupo } from './misiones.js';
import { crearPrng, mezclarSemilla } from './prng.js';

export const PERIODO_BOTS = 12; // intervalos entre decisiones de cada bot (una hora de juego)
const MAX_COMPRAS = 3; // compras como mucho en cada decisión
export const TECHO_PORCENTAJE = 100;
export const TECHO_MARGEN = 5000; // céntimos: margen para que los bots arranquen aunque el jugador no compre nada
export const MAX_REGISTRO = 40;
const OBJETOS_NOTABLES = new Set(['mesa_6', 'vitrina', 'rincon_musica', 'horno', 'camara', 'paellera',
  'estatua', 'trofeos', 'lampara_cristal', 'fuente', 'piano_cola']); // los últimos, exclusivos del prestigio

function barajar(lista, r) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Precio que pone un bot a un plato según su estrategia (y la categoría de su local). */
export function precioBot(estrategia, idPlato, local) {
  const p = Math.floor((precioReferencia(idPlato, local) * ESTRATEGIAS[estrategia].precio) / 100);
  return Math.min(precioMaximo(idPlato, local), Math.max(PRECIO_MINIMO, p));
}

/** Prepara un local recién abierto (o recién subido de categoría) para un bot: estilo y precios. */
function prepararLocalBot(local, estrategia) {
  local.bot = { estrategia };
  local.estilo = ESTRATEGIAS[estrategia].estilo;
  for (const id of IDS_PLATOS) local.platos[id].precio = precioBot(estrategia, id, local);
}

/** Crea los locales de los bots (nombres y estrategias distintos, elegidos con la semilla). */
export function crearBots(semilla, statsIniciales, n = BOTS_POR_CALLE) {
  const r = crearPrng(mezclarSemilla(semilla, 0xb075));
  const nombres = barajar(NOMBRES_BOTS, r);
  const estrategias = barajar(IDS_ESTRATEGIAS, r);
  const bots = [];
  for (let k = 0; k < n; k++) {
    const estrategia = estrategias[k % estrategias.length];
    const local = crearLocal(nombres[k % nombres.length]);
    prepararLocalBot(local, estrategia);
    local.stats = structuredClone(statsIniciales);
    bots.push(local);
  }
  return bots;
}

/** Lo que lleva gastado un local en mejoras, objetos y recetas, a los precios de su categoría (céntimos). */
export function valorInvertido(local) {
  let total = 0;
  for (const id of IDS_MEJORAS) for (let k = 0; k < local.niveles[id]; k++) total += costeMejora(id, k, local);
  for (const tipo of IDS_OBJETOS) for (let k = 0; k < (local.poseidos[tipo] ?? 0); k++) total += costeObjeto(tipo, k, local);
  for (const id of IDS_PLATOS) if (local.platos[id].desbloqueado && !PLATOS[id].inicial) total += costeInvestigacion(id, local);
  return total + invertidoEnMuebles(local, local);
}

/**
 * Inversión máxima (a precios del bar) que se permite un bot en su local actual: depende de la carrera del
 * jugador (o jugadores) que más lleva.
 */
export function techoBots(estado) {
  let mayor = 0;
  for (const l of estado.locales) if (!l.bot) mayor = Math.max(mayor, inversionCarrera(l));
  return Math.floor((mayor * TECHO_PORCENTAJE) / 100) + TECHO_MARGEN;
}

/** Lo que piden las misiones de montaje que le faltan al local: ids de mejoras y objetos, y si le faltan recetas. */
function pendientesMisiones(local, analisis) {
  const ids = new Set();
  let recetas = false;
  const cat = CATEGORIAS[local.categoria ?? 0];
  for (const m of cat.misiones) {
    if (m.tipo === 'mejora' && local.niveles[m.mejora] < m.nivel) ids.add(m.mejora);
    else if (m.tipo === 'objetos' && (analisis.colocados[m.objeto] ?? 0) < m.valor) ids.add(m.objeto);
    else if (m.tipo === 'recetas' && Object.values(local.platos).filter((p) => p.desbloqueado).length < m.valor) recetas = true;
    else if (m.tipo === 'plazas' && analisis.plazas < m.valor) for (const id of ['mesa_2', 'mesa_4', 'barra']) ids.add(id);
    else if (m.tipo === 'grupoMax') {
      for (const id of mejorasDelGrupo(m.grupo)) if (local.niveles[id] < maxMejora(id, local)) ids.add(id);
    }
  }
  // El personal que piden las misiones necesita con qué trabajar: fogones y fregaderos.
  if (ids.has('cocinero') && 2 * (2 + local.niveles.cocinero) > analisis.fogones) ids.add('fogon');
  if (ids.has('friegaplatos') && local.niveles.friegaplatos >= analisis.fregaderos) ids.add('fregadero');
  return { ids, recetas };
}

/** Qué parte del local frena el servicio: 'mesas', 'cocina', 'sala' o 'fregado'. */
function cuelloDeBotella(local, analisis) {
  const lim = limitesCapacidad(local, 8, analisis);
  let cuello = 'mesas';
  for (const k of ['cocina', 'sala', 'fregado']) if (lim[k] < lim[cuello]) cuello = k;
  return cuello;
}

const AYUDA = {
  mesas: new Set(['mesa_2', 'mesa_4', 'mesa_6', 'barra', 'mesa_terraza', 'ampliacion', 'terraza']),
  cocina: new Set(['fogon', 'cocinero', 'utensilios', 'paellera', 'horno', 'freidora', 'jefe']),
  sala: new Set(['camarero']),
  fregado: new Set(['fregadero', 'friegaplatos']),
};

/** Compras posibles con su puntuación (más alta = más apetecible). */
function candidatos(local, analisis, r) {
  const est = ESTRATEGIAS[local.bot.estrategia];
  const peso = (id) => est.pesos[id] ?? 1;
  const cuello = cuelloDeBotella(local, analisis);
  const n = local.niveles;
  const lista = [];
  const pend = pendientesMisiones(local, analisis);
  const mision = (id) => (pend.ids.has(id) || (id === 'receta' && pend.recetas) ? 3 : 1);
  const puntuar = (id, coste) => (peso(id) * mision(id) * (AYUDA[cuello].has(id) ? 3 : 1) * (0.75 + 0.5 * r())) / Math.max(1, coste);

  for (const id of IDS_MEJORAS) {
    if (n[id] >= maxMejora(id, local) || peso(id) === 0) continue; // al máximo de su categoría
    // Personal que no tendría con qué trabajar.
    if (id === 'cocinero' && 2 * (1 + n.cocinero) > analisis.fogones) continue;
    if (id === 'friegaplatos' && n.friegaplatos >= analisis.fregaderos) continue;
    const coste = costeMejora(id, n[id], local);
    lista.push({ coste, puntos: puntuar(id, coste), accion: { tipo: 'comprarMejora', id } });
  }
  for (const id of IDS_PLATOS) {
    const p = PLATOS[id];
    if (local.platos[id].desbloqueado || peso('receta') === 0 || !cumpleRequisito(local, p.requiere, analisis)) continue;
    const coste = costeInvestigacion(id, local);
    lista.push({ coste, puntos: puntuar('receta', coste), accion: { tipo: 'investigarPlato', id } });
  }
  for (const tipo of IDS_OBJETOS) {
    // Los exclusivos del prestigio y la decoración nueva (0.22.0) no son para los bots (y no se miran: así no
    // gastan números del generador y su secuencia de compras es la de siempre).
    if (peso(tipo) === 0 || OBJETOS[tipo].requierePrestigio || esDecoracionNueva(tipo)) continue;
    const coste = costeObjeto(tipo, local.poseidos[tipo] ?? 0, local);
    lista.push({ coste, puntos: puntuar(tipo, coste), accion: { tipo: 'comprarObjeto', objeto: tipo } });
  }
  return lista.sort((a, b) => b.puntos - a.puntos);
}

/** Apunta en el registro de la calle las compras que se notan (mejoras, recetas y objetos notables). */
export function anotar(estado, indice, accion, local) {
  let entrada = null;
  if (accion.tipo === 'subirCategoria') entrada = { tipo: 'categoria', id: CATEGORIAS[local.categoria].id };
  else if (accion.tipo === 'prestigiar') entrada = { tipo: 'prestigio', id: local.linea ?? 'restaurante', nivel: local.prestigio?.vueltas ?? 1 };
  else if (accion.tipo === 'comprarMejora') entrada = { tipo: 'mejora', id: accion.id, nivel: local.niveles[accion.id] };
  else if (accion.tipo === 'investigarPlato') entrada = { tipo: 'receta', id: accion.id };
  else if (accion.tipo === 'comprarObjeto' && OBJETOS_NOTABLES.has(accion.objeto)) entrada = { tipo: 'objeto', id: accion.objeto };
  if (!entrada) return;
  estado.registro.push({ intervalo: estado.intervalo, local: indice, ...entrada });
  if (estado.registro.length > MAX_REGISTRO) estado.registro.splice(0, estado.registro.length - MAX_REGISTRO);
}

// Objetos que no caben en el plano de cada bot (mientras el plano no cambie, siguen sin caber).
// Probar a colocarlos es caro; esto no cambia ninguna decisión, solo evita repetir la búsqueda.
const noCaben = new WeakMap();

function colocacion(local, tipo) {
  let memo = noCaben.get(local);
  if (!memo || memo.uid !== local.plano.siguienteUid || memo.tam !== local.niveles.ampliacion * 4 + local.niveles.terraza) {
    memo = { uid: local.plano.siguienteUid, tam: local.niveles.ampliacion * 4 + local.niveles.terraza, tipos: new Set() };
    noCaben.set(local, memo);
  }
  if (memo.tipos.has(tipo)) return null;
  const p = autocolocar(local, tipo);
  if (!p) memo.tipos.add(tipo);
  return p;
}

/** Un bot decide qué comprar (muta el estado). Si ya cumple sus misiones, antes sube de categoría. */
export function decidirBot(estado, indice, techo = techoBots(estado)) {
  const local = estado.locales[indice];
  if (motivoNoSubir(local) === null) {
    const accion = { tipo: 'subirCategoria' };
    if (aplicarEnLocal(local, accion) === null) {
      prepararLocalBot(local, local.bot.estrategia);
      anotar(estado, indice, accion, local);
      noCaben.delete(local);
    }
  }
  const r = crearPrng(mezclarSemilla(estado.semilla ^ Math.imul(indice + 1, 0x51ed27), estado.intervalo));
  let invertido = inversionBase(local);
  const factor = CATEGORIAS[local.categoria ?? 0].costes; // el techo va a precios del bar
  for (let compras = 0; compras < MAX_COMPRAS; compras++) {
    const analisis = analizarPlano(local);
    const reserva = estadisticasLocal(local, analisis).sueldoDia; // siempre guarda para un día de sueldos
    let hecho = false;
    for (const c of candidatos(local, analisis, r)) {
      const sueldoNuevo = c.accion.tipo === 'comprarMejora' ? sueldoMejora(c.accion.id, local) : 0;
      if (local.dinero - c.coste < reserva + sueldoNuevo) continue;
      const costeBase = Math.floor((c.coste * 100) / factor);
      if (invertido + costeBase > techo) continue;
      if (c.accion.tipo === 'comprarObjeto') {
        const posicion = colocacion(local, c.accion.objeto);
        if (!posicion) continue; // no cabe: quizá otra cosa sí
        c.accion.posicion = posicion;
      }
      if (aplicarEnLocal(local, c.accion) !== null) continue;
      if (c.accion.tipo === 'investigarPlato') local.platos[c.accion.id].precio = precioBot(local.bot.estrategia, c.accion.id, local);
      invertido += costeBase;
      anotar(estado, indice, c.accion, local);
      hecho = true;
      break;
    }
    if (!hecho) return;
  }
}

/** Turno de los bots antes de simular el intervalo actual: cada uno decide una vez por hora de juego. */
export function turnoBots(estado) {
  let techo = null;
  estado.locales.forEach((local, k) => {
    if (!local.bot || (estado.intervalo + k * 2) % PERIODO_BOTS !== 0) return;
    techo ??= techoBots(estado);
    decidirBot(estado, k, techo);
  });
}

/** Locales que juega la máquina (índices). */
export function indicesBots(estado) {
  return estado.locales.flatMap((l, k) => (l.bot ? [k] : []));
}

