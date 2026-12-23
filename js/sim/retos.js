// Retos de calle (docs/retos-de-calle.md): cada semana real, un objetivo común para las personas de una calle con amigos.
// Los datos (catálogo, plazos y premio) están en datos/retos.js.
//
// Estado (campos opcionales, sin subir la versión, como los de vecinos.js: léanse siempre con los ayudantes de aquí):
//   estado.barrio.retos = {
//     activos, cambio,       // la regla del anfitrión y el intervalo del último cambio (o null)
//     actual: null | { semana, id, desde, objetivo, otros, hecho,
//                      aportes: [{ local, parte, suma, base?, tarde? }] },   // otros: lo que puso quien ya no está
//     ultimo: null | { semana, id, hecho (true | false), objetivo, total, intervalo },
//     premio: null | { desde, hasta },
//     alma: null | { local (null: ya no está), nombre, semana, hasta },
//     hechos,                // retos que ha conseguido la calle
//   }
//   local.retos = { almas }  // de la PERSONA: se conserva al traspasar
// El campo no existe hasta que hay reto o el anfitrión toca la regla: en solitario, nunca. Todo sale del estado y del
// intervalo (sin azar ni reloj), y solo hay sumas, productos y divisiones: el navegador y el servidor llegan a lo mismo.
import {
  RETOS, IDS_RETOS, SEMANA, PRIMER_LUNES, MIN_PERSONAS, MIN_PLAZO, DIAS_POR_HORA, MAX_DIAS, PARTE_MINIMA, DURA_PREMIO,
  PASEANTES_PREMIO, RESENA_BUENA, RESENAS_POR_DIA, TASA_MINIMA_RESENAS, MINIMO_CLIENTES, MINIMO_INGRESOS, CLIENTES_LISTON,
  LISTON_INICIAL,
} from './datos/retos.js';
import { ESPERA_REGLA } from './datos/sabotajes.js';
import { idNegocio } from './datos/negocios.js';
import { estadisticasLocal, escalar, multiplicadorLocal } from './local.js';
import { referenciaClientes, referenciaIngresos } from './diarias.js';
import { anfitrionDe } from './anfitrion.js';
import { contextoDeCalle } from './vecinos.js';
import { MAX_REGISTRO } from './bots.js';
import { crearPrng, mezclarSemilla } from './prng.js';
import { diaDeIntervalo, INTERVALOS_POR_DIA, MS_POR_INTERVALO } from './tiempo.js';

const SAL_RETOS = 0x5e4a7a; // distingue esta semilla de la de los eventos, las misiones y las reseñas

// ---------- Semanas y catálogo ----------

/** Número de la semana real (de lunes a lunes, UTC) del intervalo i. */
export function semanaDe(i) {
  return Math.floor((i - PRIMER_LUNES) / SEMANA);
}

/** Intervalo en que acaba esa semana (el primero de la siguiente). */
export function finDeSemana(semana) {
  return PRIMER_LUNES + (semana + 1) * SEMANA;
}

/** El catálogo barajado para un ciclo (tantas semanas como retos hay). */
function barajar(semilla, ciclo) {
  const prng = crearPrng(mezclarSemilla((semilla ^ SAL_RETOS) >>> 0, ciclo >>> 0));
  const ids = [...IDS_RETOS];
  for (let k = ids.length - 1; k > 0; k--) {
    const j = Math.floor(prng() * (k + 1));
    [ids[k], ids[j]] = [ids[j], ids[k]];
  }
  return ids;
}

/** Id del reto de esa semana en la calle de semilla `semilla`: no se repite hasta que han salido todos. */
export function retoDeSemana(semilla, semana) {
  const n = IDS_RETOS.length;
  const ciclo = Math.floor(semana / n);
  const ids = barajar(semilla, ciclo);
  // El último de un ciclo no puede ser el primero del siguiente. (Nunca cambia el último: hay más de dos retos.)
  if (ids[0] === barajar(semilla, ciclo - 1)[n - 1]) [ids[0], ids[1]] = [ids[1], ids[0]];
  return ids[semana - ciclo * n];
}

// ---------- Lecturas ----------

const esPersona = (local) => Boolean(local) && !local.bot;

/** ¿Hay bastantes personas en la calle para que haya retos? (estén o no: solo decide si se enseñan) */
export function hayPersonasParaReto(estado) {
  let n = 0;
  for (const l of estado?.locales ?? []) if (esPersona(l)) n += 1;
  return n >= MIN_PERSONAS;
}

/** Índices de las personas que han pasado por la calle en la última semana (en solitario no hay presenteHasta: cuentan). */
function personasActivas(estado, i) {
  const lista = [];
  estado.locales.forEach((l, k) => {
    if (esPersona(l) && i < (l.presenteHasta ?? Infinity) + SEMANA) lista.push(k);
  });
  return lista;
}

/** La regla del anfitrión: { activos, cambio }. Sin regla escrita, encendidos. */
export function reglaRetos(estado) {
  const r = estado?.barrio?.retos;
  return { activos: r?.activos ?? true, cambio: r?.cambio ?? null };
}

/** El reto de la semana del intervalo i (también si ya se ha conseguido), o null. */
export function retoActual(estado, i) {
  const a = estado?.barrio?.retos?.actual;
  return a && a.semana === semanaDe(i) ? a : null;
}

/** Lo que lleva la calle en un reto: lo de cada uno y lo que puso quien ya no está. */
export function totalReto(actual) {
  let total = actual.otros;
  for (const a of actual.aportes) total += a.suma;
  return total;
}

/** El premio de la calle si está en marcha en el intervalo i ({ desde, hasta }), o null. */
export function premioActivo(estado, i) {
  const p = estado?.barrio?.retos?.premio;
  return p && i >= p.desde && i < p.hasta ? p : null;
}

/** Por cuánto se multiplican los paseantes de toda la calle (intervalo.js): 1 si no hay premio. */
export function factorRetos(estado, i) {
  return premioActivo(estado, i) ? PASEANTES_PREMIO : 1;
}

/** Quien tiene el título de «Alma de la calle» en el intervalo i, si sigue en la calle: { local, nombre, semana, hasta } o null. */
export function almaDe(estado, i) {
  const a = estado?.barrio?.retos?.alma;
  return a && a.local !== null && i < a.hasta && esPersona(estado.locales[a.local]) ? a : null;
}

// ---------- La parte de cada uno ----------

/** Días de juego de local abierto que se esperan de esta persona en una semana entera. */
function diasEsperados(local) {
  return Math.min(MAX_DIAS, estadisticasLocal(local).limiteHoras * DIAS_POR_HORA);
}

/** Qué parte de las últimas reseñas del local cuentan para el reto. */
function tasaResenas(local) {
  const ultimas = local.opiniones?.resenas ?? [];
  const buenas = ultimas.filter((x) => x.estrellas >= RESENA_BUENA).length;
  return Math.max(TASA_MINIMA_RESENAS, ultimas.length > 0 ? buenas / ultimas.length : 0);
}

const clientesAlDia = (local, dia) => Math.max(referenciaClientes(local, dia), MINIMO_CLIENTES);

/** Lo que se espera de este local en un día de juego para ese reto. */
function parteDeUnDia(reto, local, dia) {
  switch (reto.medida) {
    case 'clientes': return clientesAlDia(local, dia) * reto.porDia[idNegocio(local)];
    case 'ingresos': return Math.max(referenciaIngresos(local, dia), escalar(MINIMO_INGRESOS, multiplicadorLocal(local))) * reto.porDia;
    case 'resenas': return RESENAS_POR_DIA * tasaResenas(local) * reto.porDia;
    default: return reto.porDia;
  }
}

/** Con qué se compara cada día en los retos que cuentan días: la cifra de la que parte el local. undefined en los demás. */
function baseDe(reto, local, dia) {
  if (reto.medida === 'redondos') return clientesAlDia(local, dia);
  if (reto.medida === 'liston') {
    // La nota del último día o la fama, la que sea menor: la fama de un local recién abierto aún no se la ha ganado nadie.
    const { ayer } = local.stats;
    const nota = Math.min(local.fama, ayer && ayer.clientes > 0 ? ayer.sumaValoraciones / ayer.clientes : LISTON_INICIAL);
    return Math.min(4.5, Math.max(1.5, Math.floor(nota * 10) / 10 - 0.1));
  }
  return undefined;
}

/** La aportación de un local que empieza ahora, con `fraccion` de la semana por delante. */
function aporteNuevo(estado, reto, k, i, fraccion) {
  const local = estado.locales[k];
  const dia = diaDeIntervalo(i);
  const semanaEntera = reto.porSemana ?? parteDeUnDia(reto, local, dia) * diasEsperados(local);
  const aporte = { local: k, parte: Math.max(1, Math.floor(semanaEntera * fraccion)), suma: 0 };
  const base = baseDe(reto, local, dia);
  if (base !== undefined) aporte.base = base;
  return aporte;
}

/** Un objetivo que se lee bien: con dos cifras y ceros, a la baja. */
export function objetivoRedondo(n) {
  let paso = 1;
  while (n / paso >= 100) paso *= 10;
  return Math.max(1, Math.floor(n / paso) * paso);
}

/** La aportación del local k, y si no la tiene (ha llegado o vuelto a mitad de semana), una nueva que no sube el objetivo. */
function aporteDe(estado, actual, k, i) {
  let a = actual.aportes.find((x) => x.local === k);
  if (!a) {
    const fraccion = Math.max(PARTE_MINIMA, (finDeSemana(actual.semana) - i) / SEMANA);
    a = { ...aporteNuevo(estado, RETOS[actual.id], k, i, fraccion), tarde: true };
    actual.aportes.push(a);
    actual.aportes.sort((x, y) => x.local - y.local);
  }
  return a;
}

// ---------- La semana ----------

/** estado.barrio.retos, creándolo si aún no existe. Muta el estado. */
function asegurarRetos(estado) {
  estado.barrio.retos ??= { activos: true, cambio: null, actual: null, ultimo: null, premio: null, alma: null, hechos: 0 };
  return estado.barrio.retos;
}

/** Empieza el reto `id` en el intervalo i con las partes de esas personas (índices), según lo que queda de semana. Muta el estado. */
export function empezarReto(estado, id, personas, i) {
  const semana = semanaDe(i);
  const fraccion = (finDeSemana(semana) - i) / SEMANA;
  const aportes = personas.map((k) => aporteNuevo(estado, RETOS[id], k, i, fraccion));
  let partes = 0;
  for (const a of aportes) partes += a.parte;
  asegurarRetos(estado).actual = { semana, id, desde: i, objetivo: objetivoRedondo(partes), otros: 0, hecho: null, aportes };
}

/**
 * Pone al día el reto al empezar el intervalo i (intervalo.js): cierra el de la semana anterior y empieza el de esta si hay
 * personas suficientes, los retos están encendidos y queda plazo. Muta el estado.
 */
export function asegurarReto(estado, i) {
  const r = estado.barrio.retos;
  const semana = semanaDe(i);
  if (r?.actual) {
    if (r.actual.semana === semana) return;
    const { actual } = r;
    if (actual.hecho === null) {
      r.ultimo = { semana: actual.semana, id: actual.id, hecho: false, objetivo: actual.objetivo, total: totalReto(actual), intervalo: i };
    }
    r.actual = null;
  }
  if (r && (!r.activos || (r.ultimo?.hecho && r.ultimo.semana === semana))) return;
  if (!hayPersonasParaReto(estado)) return;
  if (finDeSemana(semana) - i < MIN_PLAZO) return;
  const activas = personasActivas(estado, i);
  if (activas.length < MIN_PERSONAS) return;
  empezarReto(estado, retoDeSemana(estado.semilla >>> 0, semana), activas, i);
}

/** Lo que ha hecho un local en el intervalo i para ese reto. r: su resultado; cumplidas: sus misiones diarias de este intervalo. */
function medir(reto, estado, local, r, i, franja, cumplidas, aporte) {
  switch (reto.medida) {
    case 'clientes':
      if (reto.franja && reto.franja !== franja) return 0;
      return reto.conEvento && !estado.barrio.evento?.id ? 0 : r.clientes;
    case 'ingresos': return r.ingresos;
    case 'resenas': return r.resenas ? r.resenas.filter((x) => x.estrellas >= RESENA_BUENA).length : 0;
    case 'diarias': return cumplidas ?? 0;
    case 'redondos': { // justo cuando el día pasa de la base
      const { clientes } = local.stats.hoy;
      return clientes >= aporte.base && clientes - r.clientes < aporte.base ? 1 : 0;
    }
    case 'liston': { // al cerrar el día
      if ((i + 1) % INTERVALOS_POR_DIA !== 0) return 0;
      const { clientes, sumaValoraciones } = local.stats.hoy;
      return clientes >= CLIENTES_LISTON && sumaValoraciones / clientes >= aporte.base ? 1 : 0;
    }
    default: return 0; // las ayudas se cuentan en su acción
  }
}

/** Quien más se ha pasado de su parte (a igualdad, el de menor índice), o null. */
function quienMasPone(actual) {
  let mejor = null;
  for (const a of actual.aportes) {
    if (a.suma > 0 && (!mejor || a.suma / a.parte > mejor.suma / mejor.parte)) mejor = a;
  }
  return mejor;
}

/** Si la calle ha llegado al objetivo, el premio (desde el intervalo `desde`) y el título. Muta el estado. */
function comprobar(estado, i, desde) {
  const { retos } = estado.barrio;
  const { actual } = retos;
  const total = totalReto(actual);
  if (total < actual.objetivo) return;
  actual.hecho = i;
  retos.ultimo = { semana: actual.semana, id: actual.id, hecho: true, objetivo: actual.objetivo, total, intervalo: i };
  retos.premio = { desde, hasta: desde + DURA_PREMIO };
  retos.hechos += 1;
  const mejor = quienMasPone(actual);
  if (mejor) {
    const local = estado.locales[mejor.local];
    retos.alma = { local: mejor.local, nombre: local.nombre, semana: actual.semana, hasta: finDeSemana(actual.semana + 1) };
    local.retos = { ...local.retos, almas: (local.retos?.almas ?? 0) + 1 };
  }
  // La noticia es de toda la calle, pero lleva un local de verdad: una web sin actualizar lee siempre su nombre.
  estado.registro.push({ intervalo: i, local: mejor ? mejor.local : anfitrionDe(estado), tipo: 'reto', id: actual.id });
  if (estado.registro.length > MAX_REGISTRO) estado.registro.splice(0, estado.registro.length - MAX_REGISTRO);
}

/**
 * Suma al reto lo que ha hecho cada persona en el intervalo i (intervalo.js, con todos los locales ya simulados).
 * resultados: los de simularIntervalo; cumplidas[k]: misiones diarias que ha cumplido ahora el local k. Muta el estado.
 */
export function anotarReto(estado, resultados, i, franja, cumplidas) {
  const actual = estado.barrio.retos?.actual;
  if (!actual || actual.hecho !== null) return;
  const reto = RETOS[actual.id];
  estado.locales.forEach((local, k) => {
    const r = resultados[k];
    if (!esPersona(local) || r.cerrado) return;
    const aporte = aporteDe(estado, actual, k, i);
    aporte.suma += medir(reto, estado, local, r, i, franja, cumplidas[k], aporte);
  });
  comprobar(estado, i, i + 1);
}

/** Alguien ha cobrado un minijuego de ayuda (acciones.js): cuenta si es lo que pide el reto. Muta el estado. */
export function anotarAyuda(local, contexto = {}) {
  if (!contextoDeCalle(local, contexto)) return;
  const { estado, indice, intervalo: i } = contexto;
  const actual = retoActual(estado, i);
  if (!actual || actual.hecho !== null || RETOS[actual.id].medida !== 'ayudas') return;
  aporteDe(estado, actual, indice, i).suma += 1;
  comprobar(estado, i, i);
}

// ---------- La regla ----------

/**
 * Acción `configurarRetos` { activos: true | false }: solo el anfitrión. Es una acción aparte de `configurarCalle` para que un
 * servidor sin actualizar conteste que no la conoce. Apagarlos quita el reto a medias y deja lo ya ganado; volver a
 * encenderlos pide la misma espera que los sabotajes.
 */
export function configurarRetos(local, { activos } = {}, contexto = {}) {
  const { estado, indice, intervalo: i } = contexto;
  if (!contextoDeCalle(local, contexto) || local.bot || indice !== anfitrionDe(estado)) return 'Solo el anfitrión puede cambiar las reglas de la calle.';
  if (typeof activos !== 'boolean') return 'Esa regla no es válida.';
  const regla = reglaRetos(estado);
  if (regla.activos === activos) return activos ? 'Los retos ya están encendidos.' : 'Los retos ya están apagados.';
  if (activos && regla.cambio !== null && i - regla.cambio < ESPERA_REGLA) {
    return `Acabas de apagarlos: espera ${Math.ceil(((ESPERA_REGLA - (i - regla.cambio)) * MS_POR_INTERVALO) / 60000)} min.`;
  }
  const r = asegurarRetos(estado);
  r.activos = activos;
  r.cambio = i;
  if (!activos && r.actual && r.actual.hecho === null) r.actual = null;
  return null;
}

// ---------- Alguien deja la calle ----------

/**
 * El jugador del local k se va (expulsion.js, antes de cambiar su local): lo que había puesto se queda en el reto, y lo que le
 * faltaba de su parte se quita del objetivo. Con una sola persona, el reto a medias se cancela. Muta el estado.
 */
export function olvidarEnRetos(estado, k) {
  const r = estado.barrio.retos;
  if (!r) return;
  if (r.alma?.local === k) r.alma.local = null;
  const { actual } = r;
  if (!actual) return;
  const suyo = actual.aportes.find((a) => a.local === k);
  if (suyo) {
    actual.aportes = actual.aportes.filter((a) => a !== suyo);
    actual.otros += suyo.suma;
    if (actual.hecho === null && !suyo.tarde && suyo.suma < suyo.parte) {
      actual.objetivo = objetivoRedondo(actual.objetivo - (suyo.parte - suyo.suma));
    }
  }
  if (actual.hecho === null && estado.locales.filter((l, n) => n !== k && esPersona(l)).length < MIN_PERSONAS) r.actual = null;
}
