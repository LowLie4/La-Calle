// Mide cuánto quita cada sabotaje si nadie lo arregla (docs/sabotaje.md, sección 3): en cada categoría, lanzado a la peor
// hora del día, en tantos por cien de las ventas de un día. Tiene que quedar por debajo del 1 % de media.
// Uso: node herramientas/medir-sabotaje.mjs [semillas=1,2,3,4,5,6,7,8] [sabotaje,sabotaje…=todos]
//
// Cómo: el jugador razonable (politicas.mjs) hace la carrera en una calle con cinco vecinos y se guarda su estado al
// empezar el día de en medio de cada categoría. Desde ahí se simula un día sin que nadie compre nada (los vecinos
// tampoco: así la única diferencia es el sabotaje), con y sin él, lanzándolo cada media hora de 7:00 a 23:30. La pérdida
// cuenta las 24 horas que siguen, así que incluye lo que arrastra la fama. En `proveedor` son gastos de más, no ventas.
// El razonable apenas usa la terraza: para `palomas` se le pone una con un tercio de las plazas (conTerraza).
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { simularIntervalo } from '../js/sim/intervalo.js';
import { CATEGORIAS } from '../js/sim/datos/categorias.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { SABOTAJES, IDS_SABOTAJES, CENA_DESDE, CENA_HASTA } from '../js/sim/datos/sabotajes.js';
import { ponerSabotaje } from '../js/sim/sabotajes.js';
import { analizarPlano, autocolocar, insertarObjeto } from '../js/sim/plano.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, minutoDelDia } from '../js/sim/tiempo.js';
import { razonable } from './politicas.mjs';

const semillas = (process.argv[2] || '1,2,3,4,5,6,7,8').split(',').map(Number);
const ids = process.argv[3] ? process.argv[3].split(',') : IDS_SABOTAJES;
const DIAS_MAXIMOS = 90;
const MEDIA_HORA = 6;

/** Estado al empezar el día de en medio que pasa la partida en cada categoría. */
function puntosDePartida(semilla) {
  let e = crearEstado({ semilla, nombre: 'Jugador', ahoraMs: EPOCA_MS, bots: BOTS_POR_CALLE, sabotajes: true });
  const dias = CATEGORIAS.map(() => []);
  for (let h = 0; h < DIAS_MAXIMOS * 24; h++) {
    if (h % 24 === 0) {
      const lista = dias[e.locales[0].categoria];
      lista.push(e);
      if (e.locales[0].categoria === CATEGORIAS.length - 1 && lista.length > 16) break;
    }
    e = razonable(avanzar(e, e.intervalo + 12).estado);
  }
  return dias.map((lista) => lista[Math.floor(lista.length / 2)] ?? null);
}

/** Simula n intervalos sin que compre nadie: ventas y gastos del jugador. Muta el estado. */
function pasar(e, n) {
  let ventas = 0;
  let gastos = 0;
  for (let k = 0; k < n; k++) {
    const r = simularIntervalo(e)[0];
    ventas += r.ingresos;
    gastos += r.gastos;
    e.intervalo += 1;
  }
  return { ventas, gastos };
}

/** El mismo estado con mesas de terraza en el local del jugador, hasta un tercio de sus plazas (o las que quepan). */
function conTerraza(inicio) {
  const e = structuredClone(inicio);
  const l = e.locales[0];
  l.niveles.terraza = 3;
  for (let k = 0; k < 40; k++) {
    const a = analizarPlano(l);
    if ((a.plazasTerraza ?? 0) * 3 >= a.plazas) break;
    const p = autocolocar(l, 'mesa_terraza');
    if (!p) break;
    insertarObjeto(l, 'mesa_terraza', p.zona, p.x, p.y, p.rot);
    l.poseidos.mesa_terraza = (l.poseidos.mesa_terraza ?? 0) + 1;
  }
  return e;
}

/** Pérdida (tantos por cien de las ventas del día) de cada sabotaje de `ids` lanzado a su peor hora en este estado. */
function medir(inicio, ids) {
  const e = structuredClone(inicio);
  const peor = Object.fromEntries(ids.map((id) => [id, { perdida: -Infinity, hora: null }]));
  pasar(e, 7 * 12);
  for (let k = 0; k < 34; k++) { // de 7:00 a 23:30
    const min = minutoDelDia(e.intervalo);
    const sin = pasar(structuredClone(e), INTERVALOS_POR_DIA);
    for (const id of ids) {
      const s = SABOTAJES[id];
      if (s.requiere === 'cena' && (min < CENA_DESDE || min >= CENA_HASTA)) continue;
      const con = structuredClone(e);
      ponerSabotaje(con, 0, id, con.intervalo);
      const r = pasar(con, INTERVALOS_POR_DIA);
      const perdida = (100 * (id === 'proveedor' ? r.gastos - sin.gastos : sin.ventas - r.ventas)) / sin.ventas;
      if (perdida > peor[id].perdida) peor[id] = { perdida, hora: min };
    }
    pasar(e, MEDIA_HORA);
  }
  return peor;
}

const deTerraza = ids.filter((id) => SABOTAJES[id].requiere === 'terraza');
const deDentro = ids.filter((id) => SABOTAJES[id].requiere !== 'terraza');
const medidas = semillas.map((semilla) => puntosDePartida(semilla).map((e) => (e
  ? { ...medir(e, deDentro), ...(deTerraza.length ? medir(conTerraza(e), deTerraza) : {}) } : null)));
const hora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
console.log(`Ventas de un día que quita cada sabotaje sin arreglar, a la peor hora (%, media de ${semillas.length} semillas; entre paréntesis, la peor)\n`);
console.log(['Sabotaje'.padEnd(18), ...CATEGORIAS.map((c) => c.nombre.slice(0, 14).padStart(16)), 'Media'.padStart(8), 'Coste'.padStart(7), 'Peor hora'.padStart(11)].join(''));
let bien = true;
for (const id of ids) {
  const todas = [];
  const horas = {};
  const columnas = CATEGORIAS.map((_, c) => {
    const filas = medidas.map((m) => m[c]?.[id]).filter((x) => x && Number.isFinite(x.perdida));
    if (!filas.length) return '—'.padStart(16);
    for (const f of filas) { todas.push(f.perdida); horas[f.hora] = (horas[f.hora] ?? 0) + 1; }
    const media = filas.reduce((a, f) => a + f.perdida, 0) / filas.length;
    if (media > 1) bien = false;
    return `${media.toFixed(2)} (${Math.max(...filas.map((f) => f.perdida)).toFixed(2)})`.padStart(16);
  });
  const media = todas.reduce((a, b) => a + b, 0) / Math.max(1, todas.length);
  const masVeces = Object.keys(horas).sort((a, b) => horas[b] - horas[a])[0];
  console.log([id.padEnd(18), ...columnas, media.toFixed(2).padStart(8), (SABOTAJES[id].coste / 10).toFixed(1).padStart(7),
    (masVeces === undefined ? '—' : hora(Number(masVeces))).padStart(11)].join(''));
}
console.log(bien ? '\nTodas las categorías quedan en el 1 % o menos de media.' : '\n¡Ojo! Hay alguna categoría por encima del 1 % de media.');
