// Simulador de equilibrio de la calle: el jugador juega con una política automática y los vecinos con sus
// estrategias. Sirve para ver si alguien se escapa (bola de nieve) o si la calle se queda dormida.
// Uso: node herramientas/equilibrio.mjs [días=20] [política=codicioso|quieto] [semilla=7]
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { valorInvertido } from '../js/sim/bots.js';
import { ESTRATEGIAS, BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { formatearMonedas, formatearNumero } from '../js/formato.js';
import { POLITICAS } from './politicas.mjs';

const dias = Number(process.argv[2] || 20);
const nombrePolitica = process.argv[3] || 'codicioso';
const semilla = Number(process.argv[4] || 7);
const politica = POLITICAS[nombrePolitica];
if (!politica) throw new Error(`Política desconocida: ${nombrePolitica} (usa ${Object.keys(POLITICAS).join(' o ')})`);

let e = crearEstado({ semilla, nombre: 'Jugador', ahoraMs: EPOCA_MS, bots: BOTS_POR_CALLE });
const inicio = performance.now();
const ancho = (t, n) => String(t).slice(0, n).padEnd(n);
const derecha = (t, n) => String(t).padStart(n);

function informe(dia) {
  const filas = e.locales.map((l) => ({
    nombre: l.bot ? `${l.nombre} (${ESTRATEGIAS[l.bot.estrategia].nombre})` : `${l.nombre} [${nombrePolitica}]`,
    dinero: l.dinero,
    invertido: valorInvertido(l),
    fama: l.fama,
    clientes: l.stats.ayer?.clientes ?? 0,
  }));
  const total = filas.reduce((a, f) => a + f.clientes, 0) || 1;
  console.log(`\nDía ${dia} (${(dia / 2).toFixed(1)} h reales) · fama del barrio ×${e.barrio.fama.toFixed(2)}`);
  console.log(`  ${ancho('Local', 44)}${derecha('Monedas', 12)}${derecha('Invertido', 12)}${derecha('Fama', 6)}${derecha('Clientes', 10)}${derecha('Cuota', 7)}`);
  for (const f of filas.sort((a, b) => b.clientes - a.clientes)) {
    console.log(`  ${ancho(f.nombre, 44)}${derecha(formatearMonedas(f.dinero), 12)}${derecha(formatearMonedas(f.invertido), 12)}`
      + `${derecha(f.fama.toFixed(2), 6)}${derecha(formatearNumero(Math.floor(f.clientes)), 10)}${derecha(`${((100 * f.clientes) / total).toFixed(0)} %`, 7)}`);
  }
  const cs = filas.map((f) => f.clientes);
  const mayor = Math.max(...cs), menor = Math.min(...cs);
  console.log(`  Reparto: el que más tiene ${menor > 0 ? (mayor / menor).toFixed(1) : '∞'} veces los clientes del que menos.`);
}

for (let d = 1; d <= dias; d++) {
  // El jugador entra cada hora de juego, como haría alguien que juega a ratos.
  for (let t = 0; t < INTERVALOS_POR_DIA; t += 12) {
    e = avanzar(e, e.intervalo + 12).estado;
    e = politica(e);
  }
  if (d <= 2 || d === dias || d % Math.max(1, Math.floor(dias / 6)) === 0) informe(d);
}
console.log(`\n${dias} días simulados en ${((performance.now() - inicio) / 1000).toFixed(1)} s.`);
