// Herramientas del modo desarrollador: funciones que reciben el estado de la PARTIDA DE PRUEBAS y devuelven otro
// (o lo mutan, si se dice) para saltar de local, poner dinero, desbloquearlo todo, tocar el prestigio o mover el
// tiempo. Solo llaman a la simulación (crearLocal, avanzar, autocolocar…); no están dentro de js/sim porque no son
// deterministas ni forman parte de las reglas. Nada de esto se usa con la partida real.
import { avanzar, statsIniciales } from '../sim/estado.js';
import { crearBots } from '../sim/bots.js';
import { NOMBRES_BOTS } from '../sim/datos/bots.js';
import { MAX_LOCALES } from '../sim/datos/calle.js';
import {
  crearLocal, estadisticasLocal, limitesCapacidad, maxMejora, maxNivelObjeto,
} from '../sim/local.js';
import { DATOS_NEGOCIOS, datosNegocio, idNegocio } from '../sim/datos/negocios.js';
import { ESPECIALES, DURA_VISITA } from '../sim/datos/especiales.js';
import { OBJETOS } from '../sim/datos/objetos.js';
import { SECCIONES, IDS_SECCIONES } from '../sim/datos/comercio/productos.js';
import { IDS_PERFILES } from '../sim/datos/perfiles.js';
import { EVENTOS, IDS_EVENTOS } from '../sim/datos/eventos.js';
import {
  LINEAS, LINEA_RESTAURANTE, LINEA_COMERCIO, IDS_ARBOL, IDS_RAMAS, MEJORAS_PRESTIGIO,
} from '../sim/datos/prestigio.js';
import { analizarPlano, autocolocar, insertarObjeto, DENSIDAD_COMODA } from '../sim/plano.js';
import {
  cuelloComercio, preparacionTipica, proximoReparto, seccionesAbiertas, surtidoDelDia, DENSIDAD_COMODA_TIENDA,
} from '../sim/negocios/comercio.js';
import { convertirDiaria } from '../sim/diarias.js';
import { asegurarPrestigio } from '../sim/prestigio.js';
import { asegurarOpiniones } from '../sim/resenas.js';
import { asegurarEvento } from '../sim/eventos.js';
import { progresoMisiones } from '../sim/misiones.js';
import { empezarReto, olvidarEnRetos } from '../sim/retos.js';
import { RETOS } from '../sim/datos/retos.js';
import { minijuegosVacios } from '../sim/minijuegos.js';
import { SABOTAJES } from '../sim/datos/sabotajes.js';
import { DEFENSAS } from '../sim/datos/defensas.js';
import {
  admiteSabotajes, asegurarSabotajes, ponerSabotaje, sabotajeActivo, defensaLista, malaFama, reglaSabotajes, sabotajesVacios,
} from '../sim/sabotajes.js';
import {
  INTERVALOS_POR_DIA, MINUTOS_POR_INTERVALO, MS_POR_INTERVALO, diaDeIntervalo, textoHora,
} from '../sim/tiempo.js';
import { formatearMonedas, formatearNumero } from '../formato.js';
import { T } from '../textos.js';

const local = (estado) => estado.locales[estado.jugador];
const clon = (estado) => structuredClone(estado);
const esComercio = (l) => l.linea === LINEA_COMERCIO;
const categoriaDe = (l) => datosNegocio(l).categorias[l.categoria ?? 0];

// ---------- Líneas y categorías ----------

/**
 * Líneas de negocio con sus categorías: las de LINEAS que tienen sus datos registrados (datos/negocios.js). Una línea
 * nueva aparece sola al registrarla; mientras no tenga categorías, no se ofrece. [{ id, nombre, icono, categorias: [{ indice, id, nombre, icono }] }]
 */
export function catalogoLineas() {
  const lineas = [];
  for (const l of Object.values(LINEAS)) {
    const lista = Object.hasOwn(DATOS_NEGOCIOS, l.id) ? DATOS_NEGOCIOS[l.id].categorias : [];
    const categorias = lista.map((c, indice) => ({ indice, id: c.id, nombre: c.nombre, icono: c.icono }));
    if (categorias.length > 0) lineas.push({ id: l.id, nombre: l.nombre, icono: l.icono, categorias });
  }
  return lineas;
}

// ---------- Construirlo todo ----------

/** Qué se coloca y cuántas unidades como mucho (las mesas de sala, las de terraza y los fogones, hasta donde quepan). */
const PLAN_COCINA = [['horno', 1], ['freidora', 1], ['paellera', 1], ['camara', 2], ['fregadero', 3], ['fogon', 99]];
const PLAN_DECORACION = [['rincon_musica', 1], ['vitrina', 1], ['lampara', 2], ['planta', 2]];
const PLAN_TERRAZA = [['mesa_terraza', 99], ['maceta', 2]];
const PLAN_MESAS = [['mesa_6', 99], ['mesa_4', 99], ['mesa_2', 99]];
// En un comercio: primero un mueble de cada sección, luego las cajas y la trastienda, y al final estanterías hasta que agobie.
const PLAN_SECCIONES = [['estanteria', 1], ['nevera', 1], ['expositor_fresco', 1], ['estanteria_hogar', 1], ['mesa_bazar', 1], ['congelador', 1]];
const PLAN_TRASTIENDA = [['camara_fria', 3], ['estanteria_almacen', 99]];
const PLAN_ACERA = [['puesto_fruta', 2], ['puesto_ropa', 1], ['maceta', 2]];
const PLAN_RELLENO = ['estanteria', 'nevera', 'expositor_fresco', 'estanteria_hogar', 'congelador', 'mesa_bazar'];
export const UNIDADES_ALMACEN = 2; // de cada objeto, para colocar a mano

/** Todas las recetas conocidas y en la carta (o todos los proveedores y sus productos a la venta). Muta el local. */
export function desbloquearRecetas(l) {
  for (const id of datosNegocio(l).idsProductos) {
    l.platos[id].desbloqueado = true;
    l.platos[id].activo = true;
  }
}

/** Todas las mejoras al máximo de la categoría del local (las que ya estaban por encima, se quedan). Muta el local. */
export function desbloquearMejoras(l) {
  for (const id of datosNegocio(l).idsMejoras) l.niveles[id] = Math.max(l.niveles[id], maxMejora(id, l));
}

/** Estanterías y trastienda llenas (solo en un comercio). Muta el local. */
export function llenarExistencias(l) {
  if (!esComercio(l)) return;
  const a = analizarPlano(l);
  l.existencias = { ...a.capacidadSeccion };
  l.reservas = a.capacidadTrastienda;
}

/** Plazas que piden las misiones de la categoría (0 si ninguna). */
function plazasQuePiden(l) {
  const misiones = categoriaDe(l)?.misiones ?? [];
  return Math.max(0, ...misiones.filter((m) => m.tipo === 'plazas').map((m) => m.valor));
}

/**
 * Compra y coloca los muebles lo mejor posible (en un comercio, todas las secciones que se pueden abrir, una caja por
 * cajero y género de sobra; en un restaurante, cocina equipada, algo de decoración, terraza y mesas hasta que la
 * sala no esté agobiada o se llegue a las plazas que piden las misiones), sube cada uno al nivel máximo de la
 * categoría y deja UNIDADES_ALMACEN de cada objeto (también los exclusivos del prestigio) en el almacén para colocar
 * a mano. No gasta dinero. Muta el local.
 */
export function construirMuebles(l) {
  const colocar = (tipo) => {
    if ((OBJETOS[tipo].desdeCategoria ?? 0) > (l.categoria ?? 0)) return false;
    const sitio = autocolocar(l, tipo);
    if (!sitio) return false;
    insertarObjeto(l, tipo, sitio.zona, sitio.x, sitio.y, sitio.rot);
    l.poseidos[tipo] = (l.poseidos[tipo] ?? 0) + 1;
    return true;
  };
  const rellenar = (plan, quiere = () => true) => {
    for (const [tipo, max] of plan) {
      for (let k = 0; k < max && quiere(); k++) if (!colocar(tipo)) break;
    }
  };
  const objetivoPlazas = plazasQuePiden(l);
  const sigueHuecoDeMesas = () => {
    const a = analizarPlano(l);
    return a.densidad < DENSIDAD_COMODA || a.plazas < objetivoPlazas;
  };
  if (esComercio(l)) {
    const holgada = () => analizarPlano(l).ocupacion < DENSIDAD_COMODA_TIENDA;
    rellenar(PLAN_SECCIONES);
    rellenar([['caja', Math.max(0, 1 + l.niveles.cajero - (analizarPlano(l).colocados.caja ?? 0))], ['caja_auto', 2]]);
    rellenar(PLAN_TRASTIENDA);
    rellenar(PLAN_ACERA);
    let puesto = true;
    while (puesto && holgada()) {
      puesto = false;
      for (const tipo of PLAN_RELLENO) if (holgada() && colocar(tipo)) puesto = true;
    }
  } else {
    rellenar(PLAN_COCINA);
    rellenar(PLAN_DECORACION);
    rellenar(PLAN_TERRAZA);
    rellenar(PLAN_MESAS, sigueHuecoDeMesas);
  }
  const nivel = maxNivelObjeto(l);
  if (nivel > 1) for (const o of l.plano.objetos) o.nivel = nivel;
  if (esComercio(l)) llenarExistencias(l);
  for (const tipo of datosNegocio(l).idsObjetos) {
    l.almacen[tipo] = (l.almacen[tipo] ?? 0) + UNIDADES_ALMACEN;
    l.poseidos[tipo] = (l.poseidos[tipo] ?? 0) + UNIDADES_ALMACEN;
  }
}

/** Mejoras, recetas y muebles de golpe (el orden importa: las obras amplían el espacio antes de colocar). Muta el local. */
export function construirTodo(l) {
  desbloquearRecetas(l);
  desbloquearMejoras(l);
  construirMuebles(l);
}

/** Fama al máximo (y el récord). Muta el local. */
export function famaMaxima(l) {
  l.fama = 5;
  l.records.mejorFama = 5;
}

/** Reseñas: al menos 120 con una nota media de 4,5 (lo que pide el extra de prestigio). Muta el local. */
export function resenasBuenas(l) {
  asegurarOpiniones(l);
  const o = l.opiniones;
  o.total = Math.max(o.total, 120);
  o.sumaEstrellas = Math.max(o.sumaEstrellas, Math.ceil(o.total * 4.5));
}

/** Cumple las misiones de la categoría: marca los récords y construye lo que piden. Muta el local. */
export function cumplirMisiones(l) {
  const r = l.records ??= { mejorDiaClientes: 0, mejorDiaIngresos: 0, mejorFama: 0 };
  for (const m of categoriaDe(l).misiones) {
    if (m.tipo === 'clientesDia') r.mejorDiaClientes = Math.max(r.mejorDiaClientes, m.valor);
    else if (m.tipo === 'ingresosDia') r.mejorDiaIngresos = Math.max(r.mejorDiaIngresos, m.valor);
    else if (m.tipo === 'surtidoDia') r.mejorSurtido = Math.max(r.mejorSurtido ?? 0, m.valor);
    else if (m.tipo === 'clientesTotales') l.stats.clientesTotales = Math.max(l.stats.clientesTotales, m.valor);
    else if (m.tipo === 'fama') { r.mejorFama = Math.max(r.mejorFama, m.valor); l.fama = Math.max(l.fama, m.valor); }
  }
  desbloquearRecetas(l);
  desbloquearMejoras(l);
  construirMuebles(l);
}

/** Cuántas misiones de la categoría siguen sin cumplirse. */
export function misionesPendientes(l) {
  return progresoMisiones(l).filter((m) => !m.hecha).length;
}

/** Aplica `cambio(local)` a una copia del estado y la devuelve. */
export function sobreLocal(estado, cambio) {
  const e = clon(estado);
  cambio(local(e), e);
  return e;
}

/** Recetas, mejoras, muebles, misiones, fama y reseñas de golpe. */
export function desbloquearTodo(estado) {
  return sobreLocal(estado, (l) => {
    cumplirMisiones(l);
    famaMaxima(l);
    resenasBuenas(l);
  });
}

// ---------- Ir a un local ----------

/**
 * Cambia el local del jugador por uno nuevo de esa línea y categoría (con crearLocal), conservando lo de la persona:
 * nombre, estilo, aspecto, prestigio, misiones diarias y racha e historial. `todoConstruido` lo deja montado del
 * todo (construirTodo). Lanza un Error si la línea o la categoría no existen.
 */
export function irALocal(estado, { linea = LINEA_RESTAURANTE, categoria = 0, todoConstruido = false } = {}) {
  const cat = catalogoLineas().find((x) => x.id === linea)?.categorias.find((c) => c.indice === categoria);
  if (!cat) throw new Error(`No existe la categoría ${categoria} de la línea «${linea}».`);
  const e = clon(estado);
  const viejo = local(e);
  const nuevo = crearLocal(viejo.nombre, categoria, linea);
  nuevo.estilo = viejo.estilo;
  if (viejo.apariencia !== undefined) nuevo.apariencia = viejo.apariencia;
  for (const k of ['prestigio', 'diaria', 'racha', 'historial', 'sabotajes', 'vecindad', 'especiales', 'retos']) if (viejo[k] !== undefined) nuevo[k] = viejo[k];
  if (nuevo.diaria) convertirDiaria(nuevo.diaria, nuevo); // las que piden un plato que en la línea nueva no existe
  asegurarSabotajes(nuevo).activos = []; // las defensas y el sabotaje activo eran del local anterior
  nuevo.stats = statsIniciales(e.intervalo);
  asegurarOpiniones(nuevo);
  if (todoConstruido) construirTodo(nuevo);
  e.locales[e.jugador] = nuevo;
  return e;
}

// ---------- Cuántos locales tiene la calle ----------

/**
 * Deja la calle de pruebas con `total` locales (de 1 a MAX_LOCALES), para ver una de 7 u 8 sin reunir a los amigos: añade
 * al final vecinos automáticos con nombres que no estén ya o quita los últimos. El tuyo no se toca nunca.
 */
export function fijarLocales(estado, total) {
  if (!Number.isInteger(total) || total <= estado.jugador || total > MAX_LOCALES) throw new Error(`La calle tiene de 1 a ${MAX_LOCALES} locales.`);
  const e = clon(estado);
  for (let k = total; k < e.locales.length; k++) olvidarEnRetos(e, k);
  e.locales.length = Math.min(e.locales.length, total);
  e.registro = e.registro.filter((r) => r.local < total && (r.con === undefined || r.con < total));
  if (e.barrio.alianzas) e.barrio.alianzas = e.barrio.alianzas.filter((x) => x.a < total && x.b < total);
  const nombres = new Set(e.locales.map((l) => l.nombre));
  const nuevos = crearBots(e.semilla, statsIniciales(e.intervalo), NOMBRES_BOTS.length).filter((l) => !nombres.has(l.nombre));
  while (e.locales.length < total) e.locales.push(nuevos.shift());
  return e;
}

// ---------- Dinero ----------

/** El dinero infinito deja el local en TOPE y lo repone si baja de UMBRAL (céntimos). */
export const DINERO_TOPE = 1e12;
export const DINERO_UMBRAL = 1e11;

export const monedas = (n) => Math.round(n * 100);

export function sumarDinero(estado, centimos) {
  if (!Number.isFinite(centimos)) throw new Error('La cantidad no es válida.');
  return sobreLocal(estado, (l) => { l.dinero += centimos; });
}

export function fijarDinero(estado, centimos) {
  if (!Number.isFinite(centimos) || centimos < 0) throw new Error('La cantidad no es válida.');
  return sobreLocal(estado, (l) => { l.dinero = centimos; l.restoCentimos = 0; });
}

/** Con dinero infinito, repone el dinero si ha bajado de DINERO_UMBRAL. Muta el estado; devuelve si hizo algo. */
export function reponerDinero(estado, ajustes) {
  const l = local(estado);
  if (!ajustes?.dineroInfinito || l.dinero >= DINERO_UMBRAL) return false;
  l.dinero = DINERO_TOPE;
  return true;
}

// ---------- Prestigio ----------

const entero = (v) => Number.isInteger(v) && v >= 0 && v <= 999999;

/** Pone el saldo de estrellas, el total ganado y las vueltas. Lanza un Error si no son enteros ≥ 0. */
export function fijarPrestigio(estado, { estrellas, total, vueltas }) {
  if (![estrellas, total, vueltas].every(entero)) throw new Error(T.desarrollador.prestigio.invalido);
  return sobreLocal(estado, (l) => {
    const p = asegurarPrestigio(l);
    p.estrellas = estrellas;
    p.total = total;
    p.vueltas = vueltas;
  });
}

/** Quita los nodos del árbol comprados (no devuelve estrellas) y deja como nuevo el reparto: comodín y vez de la vuelta. */
export function quitarMejorasPrestigio(estado) {
  return sobreLocal(estado, (l) => {
    const p = asegurarPrestigio(l);
    p.mejoras = {};
    delete p.reinicio;
  });
}

/** Pone al máximo, sin gastar estrellas, todo el árbol del prestigio o, con `rama`, una de sus ramas (lo que aún no se vende, no). */
export function llenarArbol(estado, rama = null) {
  if (rama !== null && !IDS_RAMAS.includes(rama)) throw new Error(`No existe la rama «${rama}».`);
  return sobreLocal(estado, (l) => {
    const p = asegurarPrestigio(l);
    for (const id of IDS_ARBOL) {
      const m = MEJORAS_PRESTIGIO[id];
      if (m.listo !== false && (rama === null || m.rama === rama)) p.mejoras[id] = m.max;
    }
  });
}

/** Pone los ingresos acumulados del local (céntimos), de los que salen las estrellas al abrir un negocio nuevo. */
export function fijarIngresosLocal(estado, centimos) {
  if (!Number.isFinite(centimos) || centimos < 0) throw new Error(T.desarrollador.prestigio.invalido);
  return sobreLocal(estado, (l) => { l.stats.ingresosTotales = centimos; });
}

/** Ingresos acumulados (céntimos) con los que un jugador normal termina cada línea: dan las estrellas de una partida de verdad. */
const INGRESOS_AL_TERMINAR = { [LINEA_RESTAURANTE]: 70000000, [LINEA_COMERCIO]: 155000000 };

/**
 * Lleva la partida al final de una línea (última categoría, misiones cumplidas e ingresos de una partida normal), lista para
 * abrir un negocio nuevo. `yaComercio` dice si la persona ya terminó antes el comercio: false borra del historial los
 * comercios terminados (el siguiente negocio es, por fuerza, una tienda) y true apunta uno si falta (se puede elegir línea).
 * Sin él, el historial no se toca.
 */
export function terminarLinea(estado, { linea = LINEA_RESTAURANTE, yaComercio } = {}) {
  const ultima = DATOS_NEGOCIOS[linea]?.ultimaCategoria;
  if (ultima === undefined) throw new Error(`No existe la línea «${linea}».`);
  const esFin = (h) => h.linea === LINEA_COMERCIO && h.estrellas !== undefined;
  return sobreLocal(irALocal(estado, { linea, categoria: ultima }), (l) => {
    cumplirMisiones(l);
    l.stats.ingresosTotales = Math.max(l.stats.ingresosTotales, INGRESOS_AL_TERMINAR[linea] ?? 0);
    l.historial ??= [];
    if (yaComercio === false) l.historial = l.historial.filter((h) => !esFin(h));
    else if (yaComercio === true && !l.historial.some(esFin)) {
      l.historial.push({
        linea: LINEA_COMERCIO, categoria: DATOS_NEGOCIOS[LINEA_COMERCIO].ultimaCategoria, clientes: 40000,
        ingresos: INGRESOS_AL_TERMINAR[LINEA_COMERCIO], invertido: 0, estrellas: 9,
      });
    }
  });
}

// ---------- Tiempo ----------

export const INTERVALOS_POR_HORA = 60 / MINUTOS_POR_INTERVALO;
export const MAX_INTERVALOS_DE_GOLPE = 14 * INTERVALOS_POR_DIA;

/**
 * Pone en el estado el evento de calle programado (`programado` = { dia, id }) cuando llega su día, para que el cambio
 * de día no lo pise con el que sale de la semilla. Muta el estado. Devuelve si el programado sigue vigente.
 */
export function aplicarProgramado(estado, programado) {
  const dia = diaDeIntervalo(estado.intervalo);
  const ev = asegurarEvento(estado, dia);
  if (!programado || programado.dia < ev.dia) return false;
  if (programado.dia === ev.dia) ev.id = programado.id;
  else if (programado.dia === ev.dia + 1) ev.proximo = programado.id;
  return true;
}

/**
 * Avanza `n` intervalos simulando de verdad (sin recortes de ausencia), día a día para respetar el evento
 * programado. Devuelve { estado, resumen: { intervalos, clientes, ingresos, gastos } }.
 */
export function avanzarIntervalos(estado, n, programado = null) {
  if (!Number.isInteger(n) || n < 0 || n > MAX_INTERVALOS_DE_GOLPE) throw new Error(T.desarrollador.tiempo.invalido);
  const hasta = estado.intervalo + n;
  let e = clon(estado);
  const resumen = { intervalos: 0, clientes: 0, ingresos: 0, gastos: 0 };
  aplicarProgramado(e, programado);
  while (e.intervalo < hasta) {
    const finDia = (diaDeIntervalo(e.intervalo) + 1) * INTERVALOS_POR_DIA;
    const r = avanzar(e, Math.min(hasta, finDia));
    e = r.estado;
    resumen.intervalos += r.resumen.intervalos;
    resumen.clientes += r.resumen.clientes;
    resumen.ingresos += r.resumen.ingresos;
    resumen.gastos += r.resumen.gastos;
    aplicarProgramado(e, programado);
  }
  return { estado: e, resumen };
}

/** Intervalos que faltan para la próxima vez que sea esa hora (0 si ya lo es). */
export function intervalosHastaHora(estado, horas, minutos = 0) {
  if (!Number.isInteger(horas) || horas < 0 || horas > 23 || !Number.isInteger(minutos) || minutos < 0 || minutos > 59) {
    throw new Error(T.desarrollador.tiempo.horaInvalida);
  }
  const t = Math.floor((horas * 60 + minutos) / MINUTOS_POR_INTERVALO);
  const hoy = diaDeIntervalo(estado.intervalo) * INTERVALOS_POR_DIA + t;
  return (hoy >= estado.intervalo ? hoy : hoy + INTERVALOS_POR_DIA) - estado.intervalo;
}

/** Texto corto de lo ocurrido en un avance, para el mensaje del panel. */
export function textoResumenAvance(r) {
  const dias = Math.floor(r.intervalos / INTERVALOS_POR_DIA);
  const horas = Math.floor((r.intervalos % INTERVALOS_POR_DIA) / INTERVALOS_POR_HORA);
  const tiempo = [dias ? `${dias} d` : '', horas || !dias ? `${horas} h` : ''].filter(Boolean).join(' ');
  return `${tiempo} · ${formatearNumero(Math.floor(r.clientes))} clientes · ${formatearMonedas(r.ingresos - r.gastos)} monedas netas`;
}

// ---------- Eventos de calle ----------

/** Eventos para elegir: [{ id, nombre, icono }]. */
export function listaEventos() {
  return IDS_EVENTOS.map((id) => ({ id, nombre: EVENTOS[id].nombre, icono: EVENTOS[id].icono }));
}

/**
 * Fuerza el evento de hoy y/o el de mañana (id de EVENTOS, o null para un día normal; undefined = no tocar).
 * Devuelve { estado, programado }: `programado` ({ dia, id } del de mañana, o el que se pasó) hay que guardarlo y
 * pasárselo a avanzarIntervalos y aplicarProgramado para que el cambio de día no lo pise.
 */
export function forzarEvento(estado, { hoy, manana } = {}, programadoAnterior = null) {
  for (const id of [hoy, manana]) {
    if (id !== undefined && id !== null && !Object.hasOwn(EVENTOS, id)) throw new Error('Ese evento no existe.');
  }
  const e = clon(estado);
  const ev = e.barrio.evento ?? asegurarEvento(e, diaDeIntervalo(e.intervalo));
  let programado = programadoAnterior;
  if (hoy !== undefined) ev.id = hoy;
  if (manana !== undefined) {
    ev.proximo = manana;
    programado = { dia: ev.dia + 1, id: manana };
  }
  return { estado: e, programado };
}

// ---------- Clientes y estadísticas ----------

export const COLA_LLENA = 40;

/** Rellena las colas del local del jugador (clientes esperando de cada perfil). */
export function llenarClientes(estado) {
  return sobreLocal(estado, (l) => {
    for (const id of IDS_PERFILES) l.cola[id] = Math.max(l.cola[id], COLA_LLENA);
  });
}

/** Cupo de los minijuegos de ayuda a cero (la partida de pruebas no tiene límite). Muta el estado. */
export function reiniciarCupoMinijuegos(estado) {
  local(estado).minijuegos = minijuegosVacios();
}

// ---------- Clientes especiales ----------

/** Trae ya a tu local al cliente especial `id` (js/sim/especiales.js), sin sorteo ni esperar a su hora. */
export function traerEspecial(estado, id) {
  if (!Object.hasOwn(ESPECIALES, id ?? '')) throw new Error('Ese personaje no existe.');
  const { linea } = ESPECIALES[id];
  if (linea !== idNegocio(local(estado))) throw new Error(T.especiales.desarrollador.otraLinea);
  const e = clon(estado);
  const b = (e.barrio.especiales ??= { desde: e.intervalo, enCurso: [] });
  const desde = e.intervalo - 1; // como si hubiera entrado en el último intervalo simulado: se le ve llegar desde ya
  b.enCurso = [...b.enCurso.filter((v) => v.id !== id), { id, linea, local: e.jugador, desde, fin: desde + DURA_VISITA }];
  return e;
}

/** Los que están de visita en tu local puntúan y se van en el siguiente intervalo. */
export function despedirEspeciales(estado) {
  const e = clon(estado);
  const suyos = (e.barrio.especiales?.enCurso ?? []).filter((v) => v.local === e.jugador);
  if (!suyos.length) throw new Error(T.especiales.desarrollador.nadie);
  for (const v of suyos) v.fin = e.intervalo;
  return e;
}

// ---------- Sabotajes ----------
// Para ver los efectos sin un segundo jugador: se saltan todas las reglas (js/sim/sabotajes.js). Al usarlas, la partida de
// pruebas pasa a permitir los sabotajes, que en solitario no sirven para nada más.

function conSabotajes(estado, cambio) {
  return sobreLocal(estado, (l, e) => {
    e.barrio.sabotaje = { ...(e.barrio.sabotaje ?? reglaSabotajes()), activo: true };
    asegurarSabotajes(l);
    cambio(l, e);
  });
}

/** Recibe ya el sabotaje `id` (sustituye al que hubiera). conCamara: consta el autor, que es el primer vecino. */
export function forzarSabotaje(estado, id, { conCamara = false } = {}) {
  if (!Object.hasOwn(SABOTAJES, id)) throw new Error('Ese sabotaje no existe.');
  if (!admiteSabotajes(local(estado))) throw new Error('Los comercios no entran en las bromas de la calle.');
  return conSabotajes(estado, (l, e) => {
    const vecino = e.locales.findIndex((_, k) => k !== e.jugador);
    ponerSabotaje(e, e.jugador, id, e.intervalo, conCamara && vecino >= 0 ? vecino : undefined);
  });
}

export function quitarSabotaje(estado) {
  return conSabotajes(estado, (l) => { l.sabotajes.activos = []; });
}

/** Pone la defensa `id` gratis o la quita si ya estaba. */
export function alternarDefensa(estado, id) {
  if (!Object.hasOwn(DEFENSAS, id)) throw new Error('Esa defensa no existe.');
  return conSabotajes(estado, (l, e) => {
    if (defensaLista(l, id, e.intervalo)) delete l.defensas[id];
    else l.defensas[id] = id === 'alarma' ? { lista: e.intervalo } : id === 'vigilante' ? { hasta: e.intervalo + INTERVALOS_POR_DIA } : true;
  });
}

export function fijarMalaFama(estado, valor) {
  if (!Number.isInteger(valor) || valor < 0 || valor > 100) throw new Error('La mala fama va de 0 a 100.');
  return conSabotajes(estado, (l, e) => { l.sabotajes.malaFama = { valor, desde: e.intervalo }; });
}

export function borrarProteccion(estado) {
  return conSabotajes(estado, (l) => { l.sabotajes.protegidoHasta = 0; });
}

export const NOMBRE_VECINO_PRUEBA = 'Vecina de prueba';

/**
 * Para ver y probar el diálogo de sabotear sin un segundo jugador (js/ui/panelSabotajes.js): una COPIA de la partida con
 * un vecino humano ficticio al final de la calle y los sabotajes permitidos. El vecino es un duplicado del local del
 * jugador (así los tamaños son iguales y no salta «es mucho más pequeño»), sin sabotajes ni defensas, y con cámara o
 * alarma si se piden. No toca la partida: devuelve { estado (la copia), indice (del vecino ficticio) }.
 * Para «Buen vecino» (js/ui/panelVecinos.js): conBroma (tiene una pintada que limpiar), propone (te ha propuesto una alianza)
 * y aliado (ya lo sois; manda sobre `propone`).
 */
export function vecinoDePrueba(estado, { conCamara = false, conAlarma = false, conBroma = false, propone = false, aliado = false } = {}) {
  const copia = structuredClone(estado);
  copia.barrio.sabotaje = { activo: true, cambio: null };
  const mio = copia.locales[copia.jugador];
  asegurarSabotajes(mio);
  const vecino = structuredClone(mio);
  vecino.nombre = NOMBRE_VECINO_PRUEBA;
  delete vecino.bot;
  delete vecino.presenteHasta;
  vecino.dinero = Math.max(vecino.dinero, 0);
  vecino.sabotajes = sabotajesVacios();
  vecino.defensas = {};
  if (conCamara) vecino.defensas.videocamara = true;
  if (conAlarma) vecino.defensas.alarma = { lista: copia.intervalo };
  copia.locales.push(vecino);
  const indice = copia.locales.length - 1;
  const i = copia.intervalo;
  delete vecino.vecindad;
  delete copia.barrio.alianzas;
  copia.barrio.anfitrion = copia.jugador; // para probar a ceder el puesto
  delete copia.barrio.cesion;
  if (conBroma) ponerSabotaje(copia, indice, 'mancha', i - SABOTAJES.mancha.minimo); // ya se puede limpiar
  if (aliado) copia.barrio.alianzas = [{ a: indice, b: copia.jugador, desde: i, fin: null }];
  else if (propone) vecino.vecindad = { propuesta: { a: copia.jugador, intervalo: i }, propuso: i };
  return { estado: copia, indice };
}

/** Lo que se puede forzar con un reto de calle: empezarlo, dejarlo casi conseguido, conseguido o en la semana pasada. */
export const SITUACIONES_RETO = ['empezar', 'casi', 'cumplido', 'fallido'];

/**
 * Pone en la partida de pruebas el reto `id` en esa situación (de SITUACIONES_RETO). Si no hay otra persona, añade una vecina de
 * prueba (en una calle llena, en el sitio del último vecino). Conseguido y fallido los resuelve el motor en el intervalo siguiente.
 */
export function forzarReto(estado, id, situacion) {
  if (!Object.hasOwn(RETOS, id) || !SITUACIONES_RETO.includes(situacion)) throw new Error('Ese reto no existe.');
  let e = clon(estado);
  if (!e.locales.some((l, k) => k !== e.jugador && !l.bot)) {
    const { estado: conVecina, indice } = vecinoDePrueba(e);
    const vecina = conVecina.locales[indice];
    if (e.locales.length < MAX_LOCALES) e.locales.push(vecina);
    else e.locales[e.locales.length - 1] = vecina;
  }
  e = quitarSoloRetos(e);
  empezarReto(e, id, e.locales.map((_, k) => k).filter((k) => !e.locales[k].bot), e.intervalo);
  const { actual } = e.barrio.retos;
  let partes = 0;
  for (const a of actual.aportes) partes += a.parte;
  const lleva = { empezar: 0, casi: 0.98, cumplido: 1, fallido: 0.6 }[situacion];
  actual.aportes.forEach((a, n) => {
    // El primero pone algo más de su parte y el último algo menos, para que se vea quién va por delante.
    const reparto = actual.aportes.length < 2 ? 1 : 1 + 0.2 * (1 - (2 * n) / (actual.aportes.length - 1));
    a.suma = a.parte * lleva * reparto;
  });
  // El reparto de arriba no suma justo lo pedido si las partes son distintas: se ajusta en la del último.
  const total = actual.aportes.reduce((s, a) => s + a.suma, 0);
  const ultimo = actual.aportes.at(-1);
  ultimo.suma = Math.max(0, ultimo.suma + actual.objetivo * lleva - total);
  if (situacion === 'cumplido') ultimo.suma += 1; // que ningún decimal lo deje a las puertas
  if (situacion === 'fallido') actual.semana -= 1;
  return e;
}

function quitarSoloRetos(estado) {
  const e = clon(estado);
  delete e.barrio.retos;
  return e;
}

/** Quita los retos y a la vecina de prueba de la partida de pruebas. */
export function quitarRetos(estado) {
  const e = quitarSoloRetos(estado);
  const k = e.locales.findIndex((l, n) => n !== e.jugador && !l.bot && l.nombre === NOMBRE_VECINO_PRUEBA);
  if (k === -1 || k !== e.locales.length - 1) return e; // si ya no es la última, se queda: quitarla movería a los demás de sitio
  return fijarLocales(e, e.locales.length - 1);
}

/** Sabotaje activo del local del jugador en una línea, con lo que le queda en minutos reales. */
export function textoSabotaje(estado) {
  const activo = sabotajeActivo(local(estado));
  if (!activo) return 'Ninguno';
  const s = Math.round((activo.queda * MS_POR_INTERVALO) / 1000);
  const { icono, nombre } = SABOTAJES[activo.id];
  return `${icono} ${nombre} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const decimales = (x, d = 1) => x.toFixed(d).replace('.', ',');

/** Lo propio de un comercio en las estadísticas, en lugar de las plazas y las mesas. */
function filasComercio(estado, l, s) {
  const t = T.desarrollador.estadisticas;
  const a = s.analisis;
  const { hoy, ayer } = l.stats;
  const encontrado = (dia) => { const x = surtidoDelDia(dia); return x === null ? '—' : `${decimales(x)} %`; };
  const existencias = IDS_SECCIONES.filter((k) => a.capacidadSeccion[k] > 0)
    .map((k) => `${SECCIONES[k].icono} ${formatearNumero(Math.floor(l.existencias[k]))}/${formatearNumero(Math.floor(a.capacidadSeccion[k]))}`);
  return [
    { id: 'cajas', etiqueta: t.cajas, valor: `${s.cajasAtendidas} con cajero · ${s.cajasAuto} automáticas (valen ${decimales(s.cajasEquivalentes)})` },
    { id: 'reposicion', etiqueta: t.reposicion, valor: `${decimales(s.reposicion)} unidades por intervalo` },
    { id: 'secciones', etiqueta: t.secciones, valor: `${seccionesAbiertas(l, a).length} de ${IDS_SECCIONES.length}` },
    { id: 'existencias', etiqueta: t.existencias, valor: existencias.join(' · ') || '—' },
    { id: 'reservas', etiqueta: t.reservas, valor: `${formatearNumero(Math.floor(l.reservas))}/${formatearNumero(Math.floor(a.capacidadTrastienda))}` },
    { id: 'camion', etiqueta: t.camion, valor: textoHora(proximoReparto(l, estado.intervalo - 1)) },
    { id: 'surtidoHoy', etiqueta: t.surtidoHoy, valor: encontrado(hoy) },
    { id: 'surtidoAyer', etiqueta: t.surtidoAyer, valor: encontrado(ayer) },
    { id: 'perdidosHoy', etiqueta: t.perdidosHoy, valor: formatearNumero(Math.floor(hoy.perdidos)) },
    { id: 'muebles', etiqueta: t.muebles, valor: `${a.puestos.filter((p) => p.usable).length} (sin paso: ${a.sinAcceso})` },
  ];
}

/** Filas de solo lectura con lo que sabe el juego del local del jugador: [{ id, etiqueta, valor }]. */
export function filasEstadisticas(estado) {
  const l = local(estado);
  const t = T.desarrollador.estadisticas;
  const s = estadisticasLocal(l);
  const comercio = esComercio(l);
  const lim = limitesCapacidad(l, comercio ? preparacionTipica(l) : 8, s.analisis);
  const cuello = comercio ? cuelloComercio(l, s.analisis) : Object.entries(lim).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  const cola = IDS_PERFILES.reduce((n, id) => n + l.cola[id], 0);
  const ev = estado.barrio?.evento;
  const dia = diaDeIntervalo(estado.intervalo) - diaDeIntervalo(estado.inicio) + 1;
  const cat = categoriaDe(l);
  return [
    { id: 'dia', etiqueta: t.dia, valor: `Día ${dia} · ${textoHora(estado.intervalo)}` },
    { id: 'categoria', etiqueta: t.categoria, valor: `${cat.icono} ${cat.nombre}` },
    { id: 'dinero', etiqueta: t.dinero, valor: `🪙 ${formatearMonedas(l.dinero)}` },
    { id: 'fama', etiqueta: t.fama, valor: `${decimales(l.fama, 2)} ⭐` },
    { id: 'famaBarrio', etiqueta: t.famaBarrio, valor: decimales(estado.barrio?.fama ?? 0, 2) },
    { id: 'ambiente', etiqueta: t.ambiente, valor: decimales(s.ambiente) },
    { id: 'capacidad', etiqueta: t.capacidad, valor: decimales(s.capacidad, 2) },
    { id: 'cuello', etiqueta: t.cuello, valor: T.limites[cuello] ?? SECCIONES[cuello]?.nombre ?? cuello },
    { id: 'calidad', etiqueta: t.calidad, valor: decimales(s.calidad, 2) },
    { id: 'visibilidad', etiqueta: t.visibilidad, valor: decimales(s.visibilidad, 2) },
    ...(comercio ? filasComercio(estado, l, s) : [
      { id: 'plazas', etiqueta: t.plazas, valor: decimales(s.asientos, 0) },
      { id: 'mesas', etiqueta: t.mesas, valor: String(s.mesas) },
    ]),
    { id: 'cola', etiqueta: t.cola, valor: decimales(cola) },
    { id: 'espera', etiqueta: t.espera, valor: decimales(l.espera ?? 0, 2) },
    { id: 'clientesHoy', etiqueta: t.clientesHoy, valor: formatearNumero(Math.floor(l.stats.hoy.clientes)) },
    { id: 'ingresosHoy', etiqueta: t.ingresosHoy, valor: `🪙 ${formatearMonedas(l.stats.hoy.ingresos)}` },
    { id: 'gastosHoy', etiqueta: t.gastosHoy, valor: `🪙 ${formatearMonedas(l.stats.hoy.gastos)}` },
    { id: 'ingresosTotales', etiqueta: t.ingresosTotales, valor: `🪙 ${formatearMonedas(l.stats.ingresosTotales)}` },
    { id: 'evento', etiqueta: t.evento, valor: ev?.id ? `${EVENTOS[ev.id].icono} ${EVENTOS[ev.id].nombre}` : 'Día normal' },
    { id: 'sabotaje', etiqueta: t.sabotaje, valor: textoSabotaje(estado) },
    { id: 'malaFama', etiqueta: t.malaFama, valor: String(malaFama(l, estado.intervalo)) },
    { id: 'semilla', etiqueta: t.semilla, valor: String(estado.semilla) },
  ];
}
