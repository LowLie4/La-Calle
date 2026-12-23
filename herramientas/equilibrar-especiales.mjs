// Cuánto dejan los clientes especiales (js/sim/especiales.js), en varias semillas.
// Uso: node herramientas/equilibrar-especiales.mjs [días=40] [semillas=1,2,3,4] [políticas=razonable,quieto] [líneas=restaurante,comercio] [vecinos=5]
// Dos medidas por partida:
//   1. Jugando: la política juega esos días con especiales. visitas/día y contentos (4 o 5 estrellas), los que ha atendido;
//      propinas, lo que han dejado en % de los ingresos; tope, lo que habrían dejado si TODOS se fueran con 5 estrellas.
//   2. Quieto: desde el último día de la partida SIN especiales, otros DIAS_QUIETO sin comprar nada, con y sin ellos. Así se ve
//      lo que mueven la fama y la promoción: ingresos y clientes (en %) y fama (en puntos). Comparar dos partidas enteras no sirve:
//      una moneda de más cambia el orden de las compras y a los 40 días hay diferencias del 30 % en los dos sentidos.
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { estrenarEspeciales, propinaDe } from '../js/sim/especiales.js';
import { ESPECIALES, ESTRELLAS_BUENA } from '../js/sim/datos/especiales.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { POLITICAS } from './politicas.mjs';

const lista = (texto, defecto) => (texto || defecto).split(',');
const dias = Number(process.argv[2] || 40);
const semillas = lista(process.argv[3], '1,2,3,4').map(Number);
const politicas = lista(process.argv[4], 'razonable,quieto');
const lineas = lista(process.argv[5], 'restaurante,comercio');
const vecinos = Number(process.argv[6] ?? 5);
const PASO = 12; // la política decide cada hora de juego
const DIAS_QUIETO = 12;

const estrenar = (e) => estrenarEspeciales(e.locales[0], {}, { estado: e, indice: 0, intervalo: e.intervalo });

/** Juega `cuantos` días con una política desde el estado `e` (lo cambia de sitio, no lo muta) y suma lo que interesa. */
function jugar(e, cuantos, politica) {
  const r = { ingresos: 0, clientes: 0, visitas: 0, buenas: 0, propinas: 0, tope: 0, fama: 0, pasos: 0 };
  const hasta = e.intervalo + cuantos * INTERVALOS_POR_DIA;
  while (e.intervalo < hasta) {
    const { estado, resumen } = avanzar(e, e.intervalo + PASO);
    e = estado;
    r.ingresos += resumen.ingresos;
    r.clientes += resumen.clientes;
    r.fama += e.locales[0].fama;
    r.pasos += 1;
    for (const v of resumen.especiales ?? []) {
      r.visitas += 1;
      if (v.estrellas >= ESTRELLAS_BUENA) r.buenas += 1;
      r.propinas += v.propina;
      r.tope += propinaDe(e.locales[0], ESPECIALES[v.id], 5);
    }
    e = POLITICAS[politica](e);
  }
  r.fama /= r.pasos;
  r.estado = e;
  return r;
}

const pct = (x) => `${(100 * x).toFixed(2)} %`;
const col = (t, n) => String(t).padStart(n);
console.log(`${dias} días de juego, ${vecinos} vecinos automáticos`);
console.log(`${''.padEnd(30)}${col('visitas/día', 12)}${col('contentos', 11)}${col('propinas', 10)}${col('tope', 9)}  |${col('ingresos', 10)}${col('clientes', 10)}${col('fama', 8)}`);
for (const linea of lineas) {
  for (const politica of politicas) {
    const filas = semillas.map((semilla) => {
      const nueva = () => crearEstado({ semilla, nombre: 'Jugador', ahoraMs: EPOCA_MS, bots: vecinos, linea });
      const inicial = nueva();
      estrenar(inicial);
      const con = jugar(inicial, dias, politica);
      const punto = jugar(nueva(), dias, politica).estado;
      const quietoSin = jugar(structuredClone(punto), DIAS_QUIETO, 'quieto');
      estrenar(punto);
      const quietoCon = jugar(punto, DIAS_QUIETO, 'quieto');
      const f = {
        visitas: con.visitas / dias, buenas: con.visitas ? con.buenas / con.visitas : 0, propinas: con.propinas / con.ingresos, tope: con.tope / con.ingresos,
        ingresos: quietoCon.ingresos / quietoSin.ingresos - 1, clientes: quietoCon.clientes / quietoSin.clientes - 1, fama: quietoCon.fama - quietoSin.fama,
      };
      console.log(fila(`${linea} ${politica} s${semilla}`, f));
      return f;
    });
    const media = Object.fromEntries(Object.keys(filas[0]).map((k) => [k, filas.reduce((a, f) => a + f[k], 0) / filas.length]));
    console.log(fila(`${linea} ${politica} MEDIA`, media));
  }
}

function fila(nombre, f) {
  return `${nombre.padEnd(30)}${col(f.visitas.toFixed(2), 12)}${col(pct(f.buenas), 11)}${col(pct(f.propinas), 10)}${col(pct(f.tope), 9)}  |`
    + `${col(pct(f.ingresos), 10)}${col(pct(f.clientes), 10)}${col(f.fama.toFixed(3), 8)}`;
}
