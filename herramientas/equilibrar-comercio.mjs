// Equilibrado de la línea de comercio: lo mismo que equilibrar-categorias.mjs, con una tienda de barrio. Al comercio se
// llega desde una calle ya crecida (tras el prestigio), así que los vecinos arrancan con el barrio a la fama que se pida.
// Uso: node herramientas/equilibrar-comercio.mjs [semillas=1,2,3] [díasMáximos=80] [detalle=0|1]
// Opciones de entorno:
//   BARRIO=1.4|2.2|3   fama del barrio al abrir (por defecto, 3: la de una calle cuyo jugador acaba de dejar el lujo)
//   POLITICA=razonable|codicioso|quieto   (herramientas/politicas.mjs)
//   PRECIO=100         precio de todo, en tantos por cien del de referencia
//   HASTA=0..3         para al terminar esa categoría (por defecto, la última)
import { fileURLToPath } from 'node:url';
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { CATEGORIAS_COMERCIO } from '../js/sim/datos/comercio/categorias.js';
import { IDS_PRODUCTOS } from '../js/sim/datos/comercio/productos.js';
import { MEJORAS, IDS_MEJORAS } from '../js/sim/datos/mejoras.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { factorBarrio } from '../js/sim/intervalo.js';
import { precioReferencia } from '../js/sim/local.js';
import { progresoMisiones, motivoNoSubir } from '../js/sim/misiones.js';
import { aplicarEnLocal } from '../js/sim/acciones.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { formatearMonedas } from '../js/formato.js';
import { POLITICAS } from './politicas.mjs';

const POR_HORA = INTERVALOS_POR_DIA / 24;

/** Una calle con una tienda de barrio recién abierta y vecinos con mejoras hasta que el barrio llega a esa fama. */
export function calleDeComercio({ semilla, barrio = 3, bots = BOTS_POR_CALLE }) {
  const e = crearEstado({ semilla, nombre: 'Jugador', ahoraMs: EPOCA_MS, bots, linea: 'comercio' });
  const vecinos = e.locales.filter((l) => l.bot);
  const ids = [...IDS_MEJORAS].sort((a, b) => MEJORAS[a].sueldo - MEJORAS[b].sueldo); // el personal, al final (cobra)
  for (let sube = true; sube && factorBarrio(e.locales) < barrio;) {
    sube = false;
    for (const l of vecinos) {
      const id = ids.find((x) => l.niveles[x] < MEJORAS[x].max);
      if (!id || factorBarrio(e.locales) >= barrio) continue;
      l.niveles[id] += 1;
      sube = true;
    }
  }
  return e;
}

/** Pone todos los productos al `porCien` de su precio de referencia. */
export function ponerPrecios(local, porCien) {
  for (const id of IDS_PRODUCTOS) aplicarEnLocal(local, { tipo: 'fijarPrecio', plato: id, precio: Math.floor((precioReferencia(id, local) * porCien) / 100) });
}

/** Juega una partida; devuelve los días de cada categoría y lo que se ha medido por el camino. */
export function partidaDeComercio({ semilla, barrio, politica = 'razonable', precio = 100, diasMax = 80, hasta = CATEGORIAS_COMERCIO.length - 1, alDia = null }) {
  let e = calleDeComercio({ semilla, barrio });
  const jugar = POLITICAS[politica];
  const inicio = e.intervalo;
  let desde = e.intervalo;
  let cat = 0;
  const filas = [];
  const hechas = {};
  let famas = [];
  if (precio !== 100) ponerPrecios(e.locales[0], precio);
  while (e.intervalo - inicio < diasMax * INTERVALOS_POR_DIA) {
    e = avanzar(e, e.intervalo + POR_HORA).estado;
    const l = e.locales[0];
    const dias = (e.intervalo - desde) / INTERVALOS_POR_DIA;
    famas.push(l.fama);
    for (const m of progresoMisiones(l)) if (m.hecha && hechas[m.id] === undefined) hechas[m.id] = dias;
    if ((e.intervalo - inicio) % INTERVALOS_POR_DIA === 0) alDia?.(e, (e.intervalo - inicio) / INTERVALOS_POR_DIA);
    const ultima = cat === CATEGORIAS_COMERCIO.length - 1;
    if (ultima ? progresoMisiones(l).every((m) => m.hecha) : motivoNoSubir(l) === null) {
      const ayer = l.stats.ayer ?? {};
      filas.push({ cat, dias, ingresos: ayer.ingresos ?? 0, clientes: ayer.clientes ?? 0, gastos: ayer.gastos ?? 0, fama: famas.reduce((a, b) => a + b, 0) / famas.length, barrio: e.barrio.fama, totales: l.stats.ingresosTotales });
      if (cat >= hasta) return { filas, hechas, atascado: null, estado: e };
      if (politica !== 'razonable') aplicarEnLocal(l, { tipo: 'subirCategoria' });
    }
    e = jugar(e);
    if (e.locales[0].categoria !== cat) {
      cat = e.locales[0].categoria;
      desde = e.intervalo;
      famas = [];
    }
    if (precio !== 100) ponerPrecios(e.locales[0], precio);
  }
  return { filas, hechas, atascado: { cat, pendientes: progresoMisiones(e.locales[0]).filter((m) => !m.hecha) }, estado: e };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const semillas = (process.argv[2] || '1,2,3').split(',').map(Number);
  const diasMax = Number(process.argv[3] || 80);
  const detalle = process.argv[4] === '1';
  const barrio = Number(process.env.BARRIO || 3);
  const politica = process.env.POLITICA || 'razonable';
  const precio = Number(process.env.PRECIO || 100);
  const hasta = Number(process.env.HASTA || CATEGORIAS_COMERCIO.length - 1);
  const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const cifra = (x, n = 1) => (x === undefined || Number.isNaN(x) ? '—' : x.toFixed(n));
  const resultados = semillas.map((semilla) => partidaDeComercio({
    semilla, barrio, politica, precio, diasMax, hasta,
    alDia: !detalle ? null : ((e, dia) => {
      const l = e.locales[0];
      const a = l.stats.ayer ?? l.stats.hoy;
      const faltan = progresoMisiones(l).filter((m) => !m.hecha).map((m) => `${m.id} ${Math.floor(m.actual * 10) / 10}/${m.objetivo}`);
      console.log(`  [semilla ${semilla}] día ${dia} cat ${l.categoria}: dinero ${formatearMonedas(l.dinero)}, ayer ${Math.floor(a.clientes)} cli (${Math.floor(a.perdidos)} se van) / ${formatearMonedas(Math.floor(a.ingresos))}, encontrado ${cifra((100 * a.vendidas) / a.pedidas, 0)} %, fama ${l.fama.toFixed(2)} · faltan: ${faltan.join(', ')}`);
    }),
  }));
  console.log(`\nComercio: días de juego por categoría (jugador ${politica}, barrio ×${barrio} al abrir, precios al ${precio} %)\n`);
  console.log(['Categoría'.padEnd(18), ...semillas.map((s) => `s${s}`.padStart(6)), 'Media'.padStart(8), 'Ingr./día'.padStart(12), 'Cli./día'.padStart(10), 'Fama media'.padStart(12)].join(''));
  CATEGORIAS_COMERCIO.slice(0, hasta + 1).forEach((c, k) => {
    const filas = resultados.map((r) => r.filas.find((f) => f.cat === k));
    const v = filas.filter(Boolean);
    console.log(c.nombre.padEnd(18) + filas.map((f) => cifra(f?.dias).padStart(6)).join('') + cifra(media(v.map((f) => f.dias))).padStart(8)
      + formatearMonedas(Math.floor(media(v.map((f) => f.ingresos)) || 0)).padStart(12) + cifra(media(v.map((f) => f.clientes)), 0).padStart(10) + cifra(media(v.map((f) => f.fama)), 2).padStart(12));
  });
  const totales = resultados.map((r) => (r.atascado ? undefined : r.filas.reduce((a, f) => a + f.dias, 0)));
  console.log('Total'.padEnd(18) + totales.map((t) => cifra(t).padStart(6)).join('') + cifra(media(totales.filter((t) => t !== undefined))).padStart(8));
  console.log('\nDía (desde que se abrió ese local) en que se cumple cada misión:');
  for (const c of CATEGORIAS_COMERCIO.slice(0, hasta + 1)) for (const m of c.misiones) {
    console.log(`  ${m.id.padEnd(24)}${resultados.map((r) => cifra(r.hechas[m.id]).padStart(6)).join('')}`);
  }
  resultados.forEach((r, k) => {
    if (r.atascado) console.log(`Semilla ${semillas[k]}: sin terminar en ${diasMax} días (${CATEGORIAS_COMERCIO[r.atascado.cat].nombre}): ${r.atascado.pendientes.map((m) => `${m.id} ${Math.floor(m.actual * 100) / 100}/${m.objetivo}`).join(', ')}`);
  });
}
