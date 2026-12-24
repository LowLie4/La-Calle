// Misiones diarias y racha: un motivo para volver cada día de juego (30 minutos reales).
//
// Cada día de juego (diaDeIntervalo), cada local de una persona (los bots no) recibe tres misiones cortas: una
// fácil, una media y una difícil. Se eligen con el generador repetible a partir de una semilla estable (la de
// la partida, el índice del local y el día), así que el navegador y el servidor sacan exactamente las mismas.
// Las cifras se escalan con lo que hizo el local ayer (y con sus récords de esta categoría), y los premios,
// con el multiplicador de su categoría.
//
// Las misiones se cumplen solas mientras el local trabaja (también sin conexión), pero el premio hay que
// reclamarlo (acción `reclamarDiaria`) antes de que acabe el día: al empezar el día siguiente, lo que no se
// ha reclamado se pierde. Con las tres cumplidas se puede reclamar además un premio extra.
//
// Racha: días de juego seguidos en los que el local cumple AL MENOS UNA misión diaria (no hace falta
// reclamarla). Se pierde si un día no se cumple ninguna (por ejemplo, porque el local estuvo cerrado al pasar
// el límite sin conexión). Cada día de racha a partir del segundo sube un 10 % los premios de las misiones
// diarias, con un tope de +50 %. Es un premio en monedas, no en ingresos, para no alterar el equilibrio de
// las categorías (herramientas/equilibrar-categorias.mjs).
//
// Estado (por local de persona):
//   local.diaria = { dia, misiones: [{ id, nivel, tipo, objetivo, plato?, minClientes?, hecha, reclamada }],
//                    cuenta: { clientes, ingresos, sumaValoraciones, platos: { id: raciones } }, bonus }
//   local.racha  = { dias, ultimoDia }  (ultimoDia: último día con alguna misión diaria cumplida, o null)
// Los ids de las misiones del día ('d0', 'd1', 'd2') y de los niveles no se renombran: se guardan.
import { crearPrng, mezclarSemilla } from './prng.js';
import { escalar, multiplicadorLocal } from './local.js';
import { valorPrestigio } from './datos/prestigio.js';
import { PLATOS } from './datos/platos.js';
import { datosNegocio } from './datos/negocios.js';

export const NIVELES_DIARIA = ['facil', 'media', 'dificil'];

/** Premio de cada nivel (céntimos de un bar de barrio; se escala con el multiplicador de la categoría). */
export const PREMIOS_DIARIA = { facil: 1000, media: 2000, dificil: 4000, bonus: 3000 };

export const RACHA_POR_DIA = 10; // % de premio por cada día de racha a partir del segundo
export const RACHA_TOPE = 30; // % máximo

// Qué tipos puede tocar en cada nivel (la difícil no repite un tipo ya elegido ese día).
const TIPOS = {
  facil: ['clientesDia', 'platosDia'],
  media: ['ingresosDia', 'valoracionDia'],
  dificil: ['clientesDia', 'ingresosDia', 'platosDia'],
};
// Proporción (en tantos por cien) de la referencia que pide cada nivel.
const PROPORCION = { facil: 40, media: 70, dificil: 110 };

const PISO_CLIENTES = 100; // referencia mínima de clientes al día
const PISO_INGRESOS = 40000; // referencia mínima de ingresos al día (céntimos de bar; se escala)

/** ¿Lleva este local misiones diarias? (Solo los de personas.) */
export function llevaDiarias(local) {
  return !local.bot;
}

function cuentaVacia() {
  return { clientes: 0, ingresos: 0, sumaValoraciones: 0, platos: {} };
}

/** Semilla de las misiones de un local en un día: la de la partida, el índice del local y el día. */
export function semillaDiaria(semilla, indice, dia) {
  return mezclarSemilla(mezclarSemilla(semilla >>> 0, indice + 1), dia >>> 0);
}

function elegir(prng, lista) {
  return lista[Math.floor(prng() * lista.length)];
}

/** Las estadísticas de ayer (el día `dia` − 1) si el local tuvo clientes; si no, null. */
function statsDeAyer(local, dia) {
  const ayer = local.stats?.ayer;
  return ayer && ayer.dia === dia - 1 && ayer.clientes > 0 ? ayer : null;
}

/**
 * Lo que ingresa el local en un día, como referencia (céntimos): lo de ayer, la mitad de su récord o el mínimo de su
 * categoría, lo que sea mayor. La usan las misiones diarias y los precios de los sabotajes (sabotajes.js).
 */
export function referenciaIngresos(local, dia) {
  return Math.max(
    statsDeAyer(local, dia)?.ingresos ?? 0, (local.records?.mejorDiaIngresos ?? 0) / 2, escalar(PISO_INGRESOS, multiplicadorLocal(local)),
  );
}

/** Los clientes que tiene el local en un día, como referencia: los de ayer, la mitad de su récord o el mínimo. */
export function referenciaClientes(local, dia) {
  return Math.max(statsDeAyer(local, dia)?.clientes ?? 0, (local.records?.mejorDiaClientes ?? 0) / 2, PISO_CLIENTES);
}

/** Genera las tres misiones del día `dia` para un local (no lo muta). */
export function generarDiaria(local, semilla, indice, dia) {
  const prng = crearPrng(semillaDiaria(semilla, indice, dia));
  const ayer = statsDeAyer(local, dia);
  const refClientes = referenciaClientes(local, dia);
  const refIngresos = referenciaIngresos(local, dia);
  const refValoracion = ayer ? ayer.sumaValoraciones / ayer.clientes : local.fama;
  const activos = datosNegocio(local).idsProductos.filter((id) => local.platos[id]?.desbloqueado && local.platos[id]?.activo);

  const usados = new Set();
  const misiones = NIVELES_DIARIA.map((nivel, n) => {
    let posibles = TIPOS[nivel].filter((t) => !usados.has(t) && (t !== 'platosDia' || activos.length > 0));
    if (!posibles.length) posibles = ['clientesDia'];
    const tipo = elegir(prng, posibles);
    usados.add(tipo);
    const p = PROPORCION[nivel];
    const m = { id: `d${n}`, nivel, tipo, objetivo: 0, hecha: false, reclamada: false };
    if (tipo === 'clientesDia') m.objetivo = Math.max(5, Math.floor((refClientes * p) / 100));
    else if (tipo === 'ingresosDia') m.objetivo = Math.max(100, Math.floor((refIngresos * p) / 10000) * 100);
    else if (tipo === 'platosDia') {
      m.plato = elegir(prng, activos);
      const ref = ayer?.platos?.[m.plato] > 0 ? ayer.platos[m.plato] : refClientes / activos.length;
      m.objetivo = Math.max(5, Math.floor((ref * p) / 100));
    } else { // valoracionDia: la valoración media de ayer menos una décima, con un mínimo de clientes
      m.objetivo = Math.min(4.8, Math.max(1.5, Math.floor(refValoracion * 10) / 10 - 0.1));
      m.objetivo = Math.round(m.objetivo * 10) / 10;
      m.minClientes = Math.max(5, Math.floor(refClientes / 2));
    }
    return m;
  });
  return { dia, misiones, cuenta: cuentaVacia(), bonus: false };
}

/** Si el local aún no tiene las misiones de `dia`, se las da (lo de días anteriores sin reclamar se pierde). */
export function asegurarDiaria(local, semilla, indice, dia) {
  if (!llevaDiarias(local)) return;
  if (!local.racha) local.racha = { dias: 0, ultimoDia: null };
  if (local.diaria && local.diaria.dia === dia) return;
  local.diaria = generarDiaria(local, semilla, indice, dia);
  // La racha se rompe si ayer no se cumplió ninguna (se guarda a cero para que se vea así).
  if (local.racha.ultimoDia === null || local.racha.ultimoDia < dia - 1) local.racha.dias = 0;
}

/**
 * Al pasar a un local de otra línea de negocio, las misiones de hoy que piden un producto que allí no existe se cambian
 * por una de clientes del mismo nivel (las ya cumplidas se quedan como están). Muta `diaria`; devuelve la misma.
 */
export function convertirDiaria(diaria, local) {
  if (!diaria) return diaria;
  const { idsProductos } = datosNegocio(local);
  diaria.misiones = diaria.misiones.map((m) => {
    if (m.tipo !== 'platosDia' || m.hecha || idsProductos.includes(m.plato)) return m;
    const { plato, ...resto } = m;
    // Cuenta también a los clientes de hoy en el local de antes.
    return { ...resto, tipo: 'clientesDia', objetivo: Math.floor((PISO_CLIENTES * PROPORCION[m.nivel]) / 100) };
  });
  for (const id of Object.keys(diaria.cuenta.platos)) if (!idsProductos.includes(id)) delete diaria.cuenta.platos[id];
  return diaria;
}

/** Valor actual de una misión diaria (lo que se compara con su objetivo). */
export function valorDiaria(d, m) {
  const c = d.cuenta;
  switch (m.tipo) {
    case 'clientesDia': return c.clientes;
    case 'ingresosDia': return c.ingresos;
    case 'platosDia': return c.platos[m.plato] ?? 0;
    case 'valoracionDia': return c.clientes > 0 ? c.sumaValoraciones / c.clientes : 0;
    default: return 0;
  }
}

function cumplida(d, m) {
  if (m.tipo === 'valoracionDia') return d.cuenta.clientes >= m.minClientes && valorDiaria(d, m) >= m.objetivo;
  return valorDiaria(d, m) >= m.objetivo;
}

/** Racha vigente en el día `dia` (0 si se rompió). */
export function rachaVigente(local, dia) {
  const r = local.racha;
  if (!r || r.ultimoDia === null || r.ultimoDia === undefined || r.ultimoDia < dia - 1) return 0;
  return r.dias;
}

/** Porcentaje extra de los premios por la racha (0, 10, 20… hasta RACHA_TOPE). */
export function extraRacha(dias) {
  return Math.min(RACHA_TOPE, Math.max(0, dias - 1) * RACHA_POR_DIA);
}

/**
 * Suma lo de un intervalo a las misiones del día (lo llama la simulación con el resultado del local):
 * r = { clientes, ingresos, sumaValoraciones, platos: { id: raciones } }. Marca las que se cumplen y la racha.
 * Devuelve cuántas se acaban de cumplir (las cuentan los retos de calle, retos.js).
 */
export function anotarDiaria(local, r) {
  const d = local.diaria;
  if (!d) return 0;
  let nuevas = 0;
  const c = d.cuenta;
  c.clientes += r.clientes;
  c.ingresos += r.ingresos;
  c.sumaValoraciones += r.sumaValoraciones;
  for (const m of d.misiones) {
    if (m.tipo === 'platosDia' && r.platos?.[m.plato]) c.platos[m.plato] = (c.platos[m.plato] ?? 0) + r.platos[m.plato];
  }
  for (const m of d.misiones) {
    if (m.hecha || !cumplida(d, m)) continue;
    m.hecha = true;
    nuevas += 1;
    if (!local.racha) local.racha = { dias: 0, ultimoDia: null };
    if (local.racha.ultimoDia !== d.dia) {
      local.racha.dias = local.racha.ultimoDia === d.dia - 1 ? local.racha.dias + 1 : 1;
      local.racha.ultimoDia = d.dia;
    }
  }
  return nuevas;
}

/**
 * Premio (céntimos) de un nivel ('facil', 'media', 'dificil' o 'bonus') para este local hoy, con la racha y la
 * «Clientela fiel» del prestigio (datos/prestigio.js; 0 sin ella).
 */
export function premioDiaria(local, nivel) {
  const base = escalar(PREMIOS_DIARIA[nivel] ?? 0, multiplicadorLocal(local));
  const dias = local.diaria ? rachaVigente(local, local.diaria.dia) : 0;
  return escalar(base, 100 + extraRacha(dias) + valorPrestigio(local, 'diarias'));
}

/** ¿Están las tres misiones del día cumplidas? */
export function todasHechas(d) {
  return Boolean(d) && d.misiones.every((m) => m.hecha);
}

/** ¿Hay algún premio diario por reclamar? */
export function diariaPorReclamar(local) {
  const d = local.diaria;
  if (!d) return false;
  return d.misiones.some((m) => m.hecha && !m.reclamada) || (todasHechas(d) && !d.bonus);
}

/** Reclama el premio de la misión `id` ('d0'…'d2') o el extra ('bonus'). Muta el local; null si va bien. */
export function reclamarDiaria(local, id) {
  const d = local.diaria;
  if (!d) return 'No tienes misiones diarias.';
  if (id === 'bonus') {
    if (d.bonus) return 'Ya has reclamado el premio extra de hoy.';
    if (!todasHechas(d)) return 'Cumple las tres misiones de hoy para el premio extra.';
    local.dinero += premioDiaria(local, 'bonus');
    d.bonus = true;
    return null;
  }
  const m = d.misiones.find((x) => x.id === id);
  if (!m) return 'Esa misión diaria no existe.';
  if (m.reclamada) return 'Ya has reclamado esa misión.';
  if (!m.hecha) return 'Todavía no has cumplido esa misión.';
  local.dinero += premioDiaria(local, m.nivel);
  m.reclamada = true;
  return null;
}

/** Texto corto de una misión diaria (para la interfaz). */
export function textoDiaria(m) {
  switch (m.tipo) {
    case 'clientesDia': return `Atiende a ${m.objetivo} clientes hoy`;
    case 'ingresosDia': return `Cobra ${Math.round(m.objetivo / 100)} monedas hoy`;
    case 'platosDia': return `${PLATOS[m.plato]?.seccion ? 'Vende' : 'Sirve'} ${m.objetivo} × ${PLATOS[m.plato]?.nombre.toLowerCase() ?? m.plato} hoy`;
    case 'valoracionDia': return `Valoración media de ${String(m.objetivo).replace('.', ',')} ★ hoy (mín. ${m.minClientes} clientes)`;
    default: return m.id;
  }
}

/** Resumen de las misiones de un día ya terminado (para «Mientras no estabas»). */
export function resumenDiaria(d) {
  const hechas = d.misiones.filter((m) => m.hecha).length;
  const reclamadas = d.misiones.filter((m) => m.reclamada).length;
  return { dia: d.dia, total: d.misiones.length, hechas, reclamadas, sinReclamar: hechas - reclamadas + (todasHechas(d) && !d.bonus ? 1 : 0) };
}
