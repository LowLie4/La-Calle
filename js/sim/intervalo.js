// Simulación agregada de un intervalo (5 min de juego) para toda la calle.
// No se simula cliente a cliente: cada perfil llega como una cantidad (fraccionaria) de personas.
//
// Cada línea de negocio de la calle es un mercado aparte (quien sale a comer no compite con quien sale a comprar):
// sus locales traen sus propios paseantes y se los reparten entre ellos. Lo propio de cada negocio son los datos y
// los ganchos de negocios/index.js; un gancho null se salta, sin cuentas de más.
import { anotarRecords } from './misiones.js';
import { asegurarDiaria, anotarDiaria, llevaDiarias } from './diarias.js';
import { IDS_PERFILES, CURVA_HORARIA } from './datos/perfiles.js';
import { datosNegocio, idNegocio } from './datos/negocios.js';
import { NEGOCIOS } from './negocios/index.js';
import { estadisticasLocal, capacidad, limitesCapacidad } from './local.js';
import { pedidoMedio, factores, puntuacion, cuotas, presupuestoEn } from './clientes.js';
import { asegurarOpiniones, generarResenas, anotarResenas } from './resenas.js';
import { crearPrng, mezclarSemilla } from './prng.js';
import { netoConAusencia } from './ausencia.js';
import {
  asegurarEvento, efectosDelDia, factorDemanda, analisisConEvento, factorAtraccion, factorEspera, factorCoste,
  ajusteSanidad,
} from './eventos.js';
import {
  NEUTRO, efectosSabotaje, analisisConSabotaje, factorMalaFama, pasarSabotajes,
} from './sabotajes.js';
import { factorVecindad } from './vecinos.js';
import { bonoPrestigio } from './datos/prestigio.js';
import { factorPromo, mediaComentada, pasarEspeciales } from './especiales.js';
import { asegurarReto, factorRetos, anotarReto } from './retos.js';
import { diaDeIntervalo, minutoDelDia, franjaDeMinuto, INTERVALOS_POR_DIA } from './tiempo.js';

/** Afluencia relativa (0–1) interpolada entre horas (curva: 24 valores, 0–100; por defecto, la del restaurante). */
export function curvaEnMinuto(min, curva = CURVA_HORARIA) {
  const h = Math.floor(min / 60);
  const t = (min % 60) / 60;
  const a = curva[h];
  const b = curva[(h + 1) % 24];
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
    for (const id of datosNegocio(l).idsMejoras) total += l.niveles[id];
    total += l.plano.objetos.length / 2;
  }
  return 1 + total / locales.length / 40;
}

export function statsVacias(dia) {
  return { dia, clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0, platos: {} };
}

/**
 * ¿Está abierto el local en el intervalo i? El local de un jugador cierra cuando lleva más tiempo fuera que su
 * límite sin conexión (abiertoHasta lo fija marcarPresencia, en sinConexion.js: el servidor en una calle con amigos
 * y ponerseAlDia durante una ausencia en solitario). Sin abiertoHasta, siempre abre.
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
  // Evento de calle del día (el mismo para todos los locales); se rota al empezar el día.
  const idEvento = asegurarEvento(estado, dia).id;
  // Reto de la semana (retos.js): solo con dos personas o más. El premio, si lo hay, trae más gente a toda la calle.
  asegurarReto(estado, i);
  const fiesta = factorRetos(estado, i);

  const barrio = factorBarrio(locales);
  estado.barrio.fama = barrio;
  // 0. El mercado de cada línea de negocio presente en la calle, en el orden de NEGOCIOS.
  // Cada local trae a la calle sus propios paseantes y su propia competencia de «comer en otra parte»:
  // si todos los locales fueran iguales, cada uno tendría los mismos clientes que solo en la calle.
  const lineas = locales.map(idNegocio);
  const mercados = {};
  for (const linea of Object.keys(NEGOCIOS)) {
    const n = lineas.filter((l) => l === linea).length;
    if (n === 0) continue;
    const negocio = NEGOCIOS[linea];
    mercados[linea] = {
      n, negocio, ev: efectosDelDia(idEvento, linea), // el evento es el mismo, pero cada línea puede notarlo distinto
      paseantes: n * negocio.paseantesBase * curvaEnMinuto(minutoDelDia(i), negocio.curvaHoraria) * barrio * variacionDia(estado.semilla, dia),
    };
  }
  if (fiesta !== 1) for (const m of Object.values(mercados)) m.paseantes *= fiesta;

  // 1. Cada local: estadísticas y pedido medio por perfil.
  const datos = locales.map((local, k) => {
    const mercado = mercados[lineas[k]];
    const { negocio, ev } = mercado;
    if (local.stats.hoy.dia !== dia) {
      if (negocio.alCerrarDia) negocio.alCerrarDia(local, local.stats.hoy);
      local.stats.ayer = local.stats.hoy;
      local.stats.hoy = statsVacias(dia);
    }
    // Los locales de personas llevan misiones diarias y cuentan las raciones de cada plato.
    const persona = llevaDiarias(local);
    if (persona) { asegurarDiaria(local, estado.semilla, k, dia); asegurarOpiniones(local); }
    if (!abierto(local, i)) return { local, mercado, cerrado: true, pedidos: {} };
    // Sabotaje activo y mala fama del dueño (sabotajes.js). Sin ellos, ni una operación de más: el resultado es el de siempre.
    const sab = efectosSabotaje(estado, local, i, franja);
    const reputacion = factorMalaFama(estado, local, i);
    const vecindad = factorVecindad(estado, local, k, i); // recomendaciones y alianzas (vecinos.js): 1 si no hay
    let stats = estadisticasLocal(local);
    if (sab !== NEUTRO) stats = { ...stats, ambiente: stats.ambiente * sab.ambiente };
    if (negocio.alEmpezarIntervalo) negocio.alEmpezarIntervalo(local, i, stats);
    const pedidos = {};
    for (const id of IDS_PERFILES) pedidos[id] = pedidoMedio(local, ev.perfiles[id], franja, stats.calidad, persona, stats);
    // Con evento: plazas que se usan hoy (la lluvia deja la terraza casi vacía) y cuánto atrae el local.
    let analisis = analisisConEvento(ev, stats.analisis);
    let atraccion = factorAtraccion(ev, local, stats.analisis);
    if (sab !== NEUTRO) { analisis = analisisConSabotaje(sab, analisis); atraccion *= sab.atraccion; }
    if (reputacion !== 1) atraccion *= reputacion;
    if (vecindad !== 1) atraccion *= vecindad;
    const promo = factorPromo(local, i); // un cliente especial lo ha enseñado por ahí (especiales.js): 1 si no
    if (promo !== 1) atraccion *= promo;
    return { local, mercado, stats, pedidos, persona, analisis, atraccion, sab };
  });

  // 2. Reparto de la demanda de cada perfil entre los locales de cada mercado.
  for (const mercado of Object.values(mercados)) {
    const { n, negocio, ev, paseantes } = mercado;
    const suyos = datos.filter((d) => d.mercado === mercado);
    for (const id of IDS_PERFILES) {
      const demanda = (paseantes * negocio.mezclaPorFranja[franja][id] * factorDemanda(ev, franja, id)) / 100;
      if (demanda <= 0) continue;
      const punt = suyos.map((d) => (d.pedidos[id] ? puntuacion(d.local, ev.perfiles[id], franja, d.stats, d.pedidos[id]) * d.atraccion : 0));
      const c = cuotas(punt, negocio.puntuacionFuera, n);
      suyos.forEach((d, k) => { d.local.cola[id] += demanda * c[k]; });
    }
  }

  // 3. Servicio, cobro, valoraciones y fama.
  const cumplidas = []; // misiones diarias que cumple cada local en este intervalo (para el reto de la calle)
  const resultados = datos.map(({ local, mercado, stats, pedidos, cerrado, persona, analisis, sab }, k) => {
    const { negocio, ev } = mercado;
    const { perfiles } = ev;
    if (cerrado) { // cerrado: ni clientes ni sueldos; la cola se va
      for (const id of IDS_PERFILES) local.cola[id] = 0;
      local.espera = 0;
      return { clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0, cerrado: true };
    }
    let enCola = 0, prep = 0;
    for (const id of IDS_PERFILES) {
      if (!pedidos[id]) { local.cola[id] = 0; continue; } // no hay nada para ellos: se van
      enCola += local.cola[id];
      prep += local.cola[id] * pedidos[id].preparacion;
    }
    let cap = capacidad(local, enCola > 0 ? prep / enCola : 8, analisis);
    if (sab !== NEUTRO) cap *= sab.capacidad;
    // Inspección de sanidad: ir con holgura (en un restaurante, de fregado) suma valoración; al límite, resta.
    let extra = ev.efectos.sanidad ? ajusteSanidad(ev, negocio.holguraSanidad(limitesCapacidad(local, enCola > 0 ? prep / enCola : 8, analisis), local, analisis)) : 0;
    const espera = factorEspera(ev);
    let coste = factorCoste(ev);
    if (sab !== NEUTRO) { extra += sab.valoracion; coste *= sab.coste; }
    // Árbol del prestigio: mejor trato (centésimas de estrella) y género más barato. Sin esos nodos, ni una operación de más.
    const trato = bonoPrestigio(local, 'trato');
    if (trato > 0) extra += trato / 100;
    const genero = bonoPrestigio(local, 'genero');
    if (genero > 0) coste *= 1 - genero / 100;
    const servidos = Math.min(enCola, cap);
    const proporcion = enCola > 0 ? servidos / enCola : 0;

    const r = { clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0 };
    if (persona) r.platos = {};
    const muestras = persona ? [] : null; // lo servido a cada perfil, para las reseñas (resenas.js)
    const esperaAntes = local.espera;
    // Lo servido a cada perfil. Primero todos, porque lo que se vende puede depender del conjunto (negocio.vender).
    const servido = [];
    for (const id of IDS_PERFILES) {
      const p = pedidos[id];
      if (!p) continue;
      const s = local.cola[id] * proporcion;
      local.cola[id] -= s;
      const marchan = local.cola[id] * perfiles[id].abandono;
      local.cola[id] -= marchan;
      r.perdidos += marchan;
      if (s > 0) servido.push({ id, s, pedido: p });
    }
    if (negocio.vender) negocio.vender(local, servido, stats);
    for (const { id, s, pedido: p } of servido) {
      r.clientes += s;
      r.ingresos += s * p.precio * stats.propina; // propina de las mesas mejoradas (1 sin mejoras)
      r.gastos += s * p.coste * coste; // el día de mercado, ingredientes más baratos
      const f = factores(local, perfiles[id], franja, p, stats);
      const v = negocio.valoracion(f, p, local.espera, espera, extra, local);
      r.sumaValoraciones += s * v;
      if (muestras) muestras.push({ perfil: perfiles[id], s, pedido: p, valoracion: v, relacionPrecio: p.precio / presupuestoEn(local, perfiles[id]) });
      if (persona) for (const [plato, parte] of p.reparto) r.platos[plato] = (r.platos[plato] ?? 0) + s * parte;
    }
    r.gastos += stats.sueldoDia / INTERVALOS_POR_DIA;

    // Sin el dueño (más allá de la gracia), solo se cobra una parte de lo ganado (ausencia.js). r.recorte: lo
    // que se ha dejado de ganar por eso en este intervalo (las cifras de ingresos y gastos no cambian).
    // Con el dueño presente, la cuenta es la de siempre (mismo orden de operaciones, mismo redondeo).
    const bruto = r.ingresos - r.gastos;
    const neto = netoConAusencia(local, i, bruto);
    if (neto !== bruto) r.recorte = bruto - neto;
    // Dinero en céntimos enteros; la parte fraccionaria se arrastra.
    const total = neto === bruto ? local.restoCentimos + r.ingresos - r.gastos : local.restoCentimos + neto;
    const entero = Math.floor(total);
    local.restoCentimos = total - entero;
    local.dinero += entero;
    // El dinero puede quedar en negativo (deuda): los sueldos se pagan aunque no haya caja y se compensa con los ingresos.

    if (r.clientes > 0) {
      const media = mediaComentada(local, i, r.sumaValoraciones / r.clientes); // lo que cuente un cliente especial (especiales.js)
      local.fama += ((media - local.fama) * r.clientes) / (r.clientes + negocio.pesoFama);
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
      cumplidas[k] = anotarDiaria(local, r);
      if (r.clientes > 0) {
        r.resenas = generarResenas(muestras, {
          semilla: estado.semilla, indice: k, intervalo: i, espera: esperaAntes, agobio: stats.analisis.agobio,
          limpieza: negocio.falta(local, enCola > 0 ? prep / enCola : 8, analisis, cap > 0 ? enCola / cap : 0),
          evento: ev.id, negocio, local,
        });
        anotarResenas(local, r.resenas);
      }
    }
    anotarRecords(local);
    pasarSabotajes(estado, local, i);
    return r;
  });
  // 4. Clientes especiales (especiales.js), si la calle los tiene: llegan, se van y dejan lo suyo.
  if (estado.barrio.especiales) pasarEspeciales(estado, i, datos, resultados);
  anotarReto(estado, resultados, i, franja, cumplidas);
  return resultados;
}
