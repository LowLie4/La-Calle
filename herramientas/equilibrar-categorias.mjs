// Equilibrado de las categorías del local: un jugador «razonable» (herramientas/politicas.mjs) juega en una
// calle con los vecinos de la máquina, entra cada hora de juego, compra lo que más le rinde y sube de categoría
// en cuanto cumple las misiones. Cuenta los días de juego que pasa en cada categoría (1 día = 30 min reales).
// Uso: node herramientas/equilibrar-categorias.mjs [semillas=1,2,3] [díasMáximos=80] [detalle=0|1]
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { CATEGORIAS } from '../js/sim/datos/categorias.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { progresoMisiones } from '../js/sim/misiones.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { formatearMonedas } from '../js/formato.js';
import { razonable } from './politicas.mjs';

const semillas = (process.argv[2] || '1,2,3').split(',').map(Number);
const diasMax = Number(process.argv[3] || 80);
const detalle = process.argv[4] === '1';
const POR_HORA = INTERVALOS_POR_DIA / 24;

function partida(semilla) {
  let e = crearEstado({ semilla, nombre: 'Jugador', ahoraMs: EPOCA_MS, bots: BOTS_POR_CALLE });
  const inicio = e.intervalo;
  let cat = 0;
  let desde = e.intervalo;
  const filas = [];
  const botsSubidos = new Map();
  const hechas = {}; // id de misión → días desde que se abrió el local de esa categoría
  const famas = {}; // categoría → récord de fama al final de cada día
  while (e.intervalo - inicio < diasMax * INTERVALOS_POR_DIA) {
    e = avanzar(e, e.intervalo + POR_HORA).estado;
    const antes = e.locales[0];
    const resumenAntes = { ingresosAyer: antes.stats.ayer?.ingresos ?? 0, clientesAyer: antes.stats.ayer?.clientes ?? 0, fama: antes.fama };
    if (cat >= 0) {
      for (const m of progresoMisiones(antes)) if (m.hecha && hechas[m.id] === undefined) hechas[m.id] = (e.intervalo - desde) / INTERVALOS_POR_DIA;
      if ((e.intervalo - desde) % INTERVALOS_POR_DIA === 0) (famas[cat] ??= []).push(Math.floor(antes.records.mejorFama * 100) / 100);
    }
    e = razonable(e);
    const l = e.locales[0];
    if (l.categoria !== cat) {
      filas.push({ cat, dias: (e.intervalo - desde) / INTERVALOS_POR_DIA, ...resumenAntes });
      cat = l.categoria;
      desde = e.intervalo;
    }
    // En la última categoría no se sube: se mide cuánto tarda en cumplir sus misiones.
    if (cat === CATEGORIAS.length - 1 && progresoMisiones(l).every((m) => m.hecha)) {
      for (const m of progresoMisiones(l)) if (hechas[m.id] === undefined) hechas[m.id] = (e.intervalo - desde) / INTERVALOS_POR_DIA;
      filas.push({ cat, dias: (e.intervalo - desde) / INTERVALOS_POR_DIA, ingresosAyer: l.stats.ayer?.ingresos ?? 0, clientesAyer: l.stats.ayer?.clientes ?? 0, fama: l.fama });
      cat = -1;
      break;
    }
    e.locales.forEach((b, k) => {
      if (b.bot && (b.categoria ?? 0) > (botsSubidos.get(k) ?? 0)) {
        botsSubidos.set(k, b.categoria);
        if (detalle) console.log(`  [semilla ${semilla}] día ${((e.intervalo - inicio) / INTERVALOS_POR_DIA).toFixed(1)}: ${b.nombre} sube a ${CATEGORIAS[b.categoria].nombre}`);
      }
    });
    if (detalle && (e.intervalo - inicio) % INTERVALOS_POR_DIA === 0) {
      const p = progresoMisiones(l).filter((m) => !m.hecha).map((m) => `${m.id} ${typeof m.actual === 'number' ? Math.floor(m.actual * 10) / 10 : m.actual}/${m.objetivo}`);
      console.log(`  [semilla ${semilla}] día ${(e.intervalo - inicio) / INTERVALOS_POR_DIA} cat ${cat}: dinero ${formatearMonedas(l.dinero)}, ayer ${Math.floor(l.stats.ayer?.clientes ?? 0)} cli / ${formatearMonedas(Math.floor(l.stats.ayer?.ingresos ?? 0))}, fama ${l.fama.toFixed(2)} · faltan: ${p.join(', ')}`);
    }
  }
  const final = e.locales[0];
  const pendientes = cat >= 0 ? progresoMisiones(final).filter((m) => !m.hecha) : [];
  const bots = e.locales.filter((b) => b.bot).map((b) => b.categoria ?? 0);
  return { hechas, famas, filas, atascado: cat >= 0 ? { cat, pendientes } : null, bots };
}

const resultados = semillas.map((s) => ({ semilla: s, ...partida(s) }));
console.log(`\nDías de juego por categoría (jugador razonable, calle con ${BOTS_POR_CALLE} vecinos; 1 día = 30 min reales)\n`);
const cabecera = ['Categoría', ...resultados.map((r) => `sem. ${r.semilla}`), 'Media', 'Ingresos/día al subir', 'Clientes/día'];
console.log(cabecera.map((c, k) => (k === 0 ? c.padEnd(22) : c.padStart(k > resultados.length + 1 ? 22 : 9))).join(''));
CATEGORIAS.forEach((c, k) => {
  const dias = resultados.map((r) => r.filas.find((f) => f.cat === k)?.dias);
  const validos = dias.filter((d) => d !== undefined);
  const media = validos.length ? validos.reduce((a, b) => a + b, 0) / validos.length : NaN;
  const ingresos = resultados.map((r) => r.filas.find((f) => f.cat === k)?.ingresosAyer).filter((x) => x !== undefined);
  const clientes = resultados.map((r) => r.filas.find((f) => f.cat === k)?.clientesAyer).filter((x) => x !== undefined);
  const mediaI = ingresos.length ? ingresos.reduce((a, b) => a + b, 0) / ingresos.length : 0;
  const mediaC = clientes.length ? clientes.reduce((a, b) => a + b, 0) / clientes.length : 0;
  console.log(`${c.nombre.padEnd(22)}${dias.map((d) => (d === undefined ? '—' : d.toFixed(1)).padStart(9)).join('')}${(Number.isNaN(media) ? '—' : media.toFixed(1)).padStart(9)}`
    + `${formatearMonedas(Math.floor(mediaI)).padStart(22)}${String(Math.floor(mediaC)).padStart(22)}`);
});
console.log('\nDía (desde que se abrió ese local) en que se cumple cada misión:');
for (const c of CATEGORIAS) {
  console.log(`  ${c.nombre}`);
  for (const m of c.misiones) {
    const d = resultados.map((r) => r.hechas[m.id]);
    console.log(`    ${m.id.padEnd(24)}${d.map((x) => (x === undefined ? '—' : x.toFixed(1)).padStart(7)).join('')}`);
  }
}
if (detalle) for (const r of resultados) console.log(`Récord de fama al final de cada día (semilla ${r.semilla}):`, JSON.stringify(r.famas));
for (const r of resultados) {
  if (r.atascado) {
    console.log(`\nSemilla ${r.semilla}: sin terminar en ${diasMax} días, en ${CATEGORIAS[r.atascado.cat].nombre}. Faltan:`);
    for (const m of r.atascado.pendientes) console.log(`  · ${m.texto}: ${typeof m.actual === 'number' ? Math.floor(m.actual * 100) / 100 : m.actual} de ${m.objetivo}`);
  }
  console.log(`Semilla ${r.semilla}: categorías de los vecinos al final: ${r.bots.join(', ')}`);
}
