// Simulación agregada de un intervalo (5 min de juego) para toda la calle.
// No se simula cliente a cliente: cada perfil llega como una cantidad (fraccionaria) de personas.
import { anotarRecords } from './misiones.js';
import { asegurarDiaria, anotarDiaria, llevaDiarias } from './diarias.js';
import {
  PERFILES, IDS_PERFILES, MEZCLA_POR_FRANJA, CURVA_HORARIA, PASEANTES_BASE, PUNTUACION_FUERA,
} from './datos/perfiles.js';
import { IDS_MEJORAS } from './datos/mejoras.js';
import { estadisticasLocal, capacidad } from './local.js';
import { pedidoMedio, factores, puntuacion, cuotas, presupuestoEn } from './clientes.js';
import { asegurarOpiniones, generarResenas, anotarResenas, faltaLimpieza } from './resenas.js';
import { crearPrng, mezclarSemilla } from './prng.js';
import { diaDeIntervalo, minutoDelDia, franjaDeMinuto, INTERVALOS_POR_DIA } from './tiempo.js';

const PESO_FAMA = 40; // cuántos clientes hacen falta para mover la fama a la mitad del camino

/** Afluencia relativa (0–1) interpolada entre horas. */
export function curvaEnMinuto(min) {
  const h = Math.floor(min / 60);
  const t = (min % 60) / 60;
  const a = CURVA_HORARIA[h];
  const b = CURVA_HORARIA[(h + 1) % 24];
  return (a + (b - a) * t) / 100;
}

/** Día bueno o flojo: entre 0,9 y 1,1, fijo para cada día y semilla. */
export function variacionDia(semilla, dia) {
  return 0.9 + 0.2 * crearPrng(mezclarSemilla(semilla, dia))();
}

/** Fama del barrio: crece con las mejoras y los objetos de todos los locales (parte cooperativa). */
export function factorBarrio(locales) {
  let total = 0;
  for (const l of locales) {
    for (const id of IDS_MEJORAS) total += l.niveles[id];
    total += l.plano.objetos.length / 2;
  }
  return 1 + total / locales.length / 40;
}

export function statsVacias(dia) {
  return { dia, clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0, platos: {} };
}

function valoracion(f, espera) {
  const v = 1.5 + 1.1 * Math.min(f.calidad, 2.5) + 0.35 * Math.min(f.ambiente, 2.5) - 0.35 * Math.min(espera, 3);
  return Math.min(5, Math.max(1, v));
}

/**
 * ¿Está abierto el local en el intervalo i? En una calle con amigos, el local de un jugador cierra cuando lleva
 * más tiempo fuera que su límite sin conexión (abiertoHasta lo fija el servidor). Sin abiertoHasta, siempre abre.
 */
export function abierto(local, i) {
  return local.abiertoHasta === undefined || local.abiertoHasta === null || i < local.abiertoHasta;
}

/** Simula el intervalo `estado.intervalo` y avanza al siguiente. Muta el estado. */
export function simularIntervalo(estado) {
  const i = estado.intervalo;
  const dia = diaDeIntervalo(i);
  const franja = franjaDeMinuto(minutoDelDia(i));
  const locales = estado.locales;

  const barrio = factorBarrio(locales);
  estado.barrio.fama = barrio;
  // Cada local trae a la calle sus propios paseantes y su propia competencia de «comer en otra parte»:
  // si todos los locales fueran iguales, cada uno tendría los mismos clientes que solo en la calle.
  const n = locales.length;
  const paseantes = n * PASEANTES_BASE * curvaEnMinuto(minutoDelDia(i)) * barrio * variacionDia(estado.semilla, dia);

  // 1. Cada local: estadísticas y pedido medio por perfil.
  const datos = locales.map((local, k) => {
    if (local.stats.hoy.dia !== dia) {
      local.stats.ayer = local.stats.hoy;
      local.stats.hoy = statsVacias(dia);
    }
    // Los locales de personas llevan misiones diarias y cuentan las raciones de cada plato.
    const persona = llevaDiarias(local);
    if (persona) { asegurarDiaria(local, estado.semilla, k, dia); asegurarOpiniones(local); }
    if (!abierto(local, i)) return { local, cerrado: true, pedidos: {} };
    const stats = estadisticasLocal(local);
    const pedidos = {};
    for (const id of IDS_PERFILES) pedidos[id] = pedidoMedio(local, PERFILES[id], franja, stats.calidad, persona);
    return { local, stats, pedidos, persona };
  });

  // 2. Reparto de la demanda de cada perfil entre los locales de la calle.
  for (const id of IDS_PERFILES) {
    const demanda = (paseantes * MEZCLA_POR_FRANJA[franja][id]) / 100;
    if (demanda <= 0) continue;
    const punt = datos.map((d) => (d.pedidos[id] ? puntuacion(d.local, PERFILES[id], franja, d.stats) : 0));
    const c = cuotas(punt, PUNTUACION_FUERA, n);
    datos.forEach((d, k) => { d.local.cola[id] += demanda * c[k]; });
  }

  // 3. Servicio, cobro, valoraciones y fama.
  return datos.map(({ local, stats, pedidos, cerrado, persona }, k) => {
    if (cerrado) { // cerrado: ni clientes ni sueldos; la cola se va
      for (const id of IDS_PERFILES) local.cola[id] = 0;
      local.espera = 0;
      return { clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0 };
    }
    let enCola = 0, prep = 0;
    for (const id of IDS_PERFILES) {
      if (!pedidos[id]) { local.cola[id] = 0; continue; } // no hay nada para ellos: se van
      enCola += local.cola[id];
      prep += local.cola[id] * pedidos[id].preparacion;
    }
    const cap = capacidad(local, enCola > 0 ? prep / enCola : 8, stats.analisis);
    const servidos = Math.min(enCola, cap);
    const proporcion = enCola > 0 ? servidos / enCola : 0;

    const r = { clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0 };
    if (persona) r.platos = {};
    const muestras = persona ? [] : null; // lo servido a cada perfil, para las reseñas (resenas.js)
    const esperaAntes = local.espera;
    for (const id of IDS_PERFILES) {
      const p = pedidos[id];
      if (!p) continue;
      const s = local.cola[id] * proporcion;
      local.cola[id] -= s;
      const marchan = local.cola[id] * PERFILES[id].abandono;
      local.cola[id] -= marchan;
      r.perdidos += marchan;
      if (s > 0) {
        r.clientes += s;
        r.ingresos += s * p.precio * stats.propina; // propina de las mesas mejoradas (1 sin mejoras)
        r.gastos += s * p.coste;
        const f = factores(local, PERFILES[id], franja, p, stats);
        const v = valoracion(f, local.espera);
        r.sumaValoraciones += s * v;
        if (muestras) muestras.push({ perfil: PERFILES[id], s, pedido: p, valoracion: v, relacionPrecio: p.precio / presupuestoEn(local, PERFILES[id]) });
        if (persona) for (const [plato, parte] of p.reparto) r.platos[plato] = (r.platos[plato] ?? 0) + s * parte;
      }
    }
    r.gastos += stats.sueldoDia / INTERVALOS_POR_DIA;

    // Dinero en céntimos enteros; la parte fraccionaria se arrastra.
    const total = local.restoCentimos + r.ingresos - r.gastos;
    const entero = Math.floor(total);
    local.restoCentimos = total - entero;
    local.dinero += entero;
    // El dinero puede quedar en negativo (deuda): los sueldos se pagan aunque no haya caja y se compensa con los ingresos.

    if (r.clientes > 0) {
      const media = r.sumaValoraciones / r.clientes;
      local.fama += ((media - local.fama) * r.clientes) / (r.clientes + PESO_FAMA);
    }
    let resto = 0;
    for (const id of IDS_PERFILES) resto += local.cola[id];
    local.espera = cap > 0 ? resto / cap : 0;

    const hoy = local.stats.hoy;
    hoy.clientes += r.clientes;
    hoy.ingresos += r.ingresos;
    hoy.gastos += r.gastos;
    hoy.perdidos += r.perdidos;
    hoy.sumaValoraciones += r.sumaValoraciones;
    local.stats.clientesTotales += r.clientes;
    local.stats.ingresosTotales += r.ingresos;
    if (persona) {
      if (!hoy.platos) hoy.platos = {};
      for (const plato of Object.keys(r.platos)) hoy.platos[plato] = (hoy.platos[plato] ?? 0) + r.platos[plato];
      anotarDiaria(local, r);
      if (r.clientes > 0) {
        r.resenas = generarResenas(muestras, {
          semilla: estado.semilla, indice: k, intervalo: i, espera: esperaAntes, agobio: stats.analisis.agobio,
          limpieza: faltaLimpieza(local, enCola > 0 ? prep / enCola : 8, stats.analisis, cap > 0 ? enCola / cap : 0),
        });
        anotarResenas(local, r.resenas);
      }
    }
    anotarRecords(local);
    return r;
  });
}
