// Equilibrado de la carrera entera con cambio de línea (docs/comercio.md, 14): restaurante → comercio → restaurante, con el
// jugador «razonable» de politicas.mjs, sus vecinos y las estrellas que gana de verdad gastadas en el árbol.
// Uso: node herramientas/equilibrar-carrera.mjs [semillas=1,2,3] [espera=0]
//   espera: días que sigue en la última categoría después de cumplir sus misiones, antes de abrir otro negocio.
// Opciones de entorno:
//   LINEAS=-,restaurante   línea que pide en cada puerta (- = no pide ninguna); al terminar la última, acaba la partida
//   DIAS=130               días como mucho en cada línea
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { datosNegocio } from '../js/sim/datos/negocios.js';
import { aplicarAccion } from '../js/sim/acciones.js';
import { estrellasPorPrestigio, motivoNoPrestigiar } from '../js/sim/prestigio.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { formatearMonedas } from '../js/formato.js';
import { razonable } from './politicas.mjs';

const semillas = (process.argv[2] || '1,2,3').split(',').map(Number);
const espera = Number(process.argv[3] || 0);
const puertas = (process.env.LINEAS || '-,restaurante').split(',').map((x) => (x === '-' ? undefined : x));
const diasMax = Number(process.env.DIAS || 130);
const POR_HORA = INTERVALOS_POR_DIA / 24;
// En qué se gastan las estrellas: como en el equilibrio del prestigio (datos/prestigio.js), por este orden y sin ahorrar.
const ORDEN = ['propinas', 'proveedores', 'nombre_conocido', 'recetario', 'ahorros', 'fama_inicial', 'diarias', 'sin_conexion'];

function gastarEstrellas(e) {
  for (let compra = true; compra;) {
    compra = false;
    for (const id of ORDEN) {
      const r = aplicarAccion(e, { tipo: 'mejorarPrestigio', id });
      if (r.ok) { e = r.estado; compra = true; }
    }
  }
  return e;
}

/** Juega una línea detrás de otra; devuelve lo que ha pasado en cada una. */
function carrera(semilla) {
  let e = crearEstado({ semilla, nombre: 'Jugador', ahoraMs: EPOCA_MS, bots: BOTS_POR_CALLE });
  const filas = [];
  for (let puerta = 0; puerta <= puertas.length; puerta++) {
    const inicio = e.intervalo;
    const { linea, dinero } = e.locales[0];
    const fila = { linea, dinero, barrio: e.barrio.fama, dias: [], estrellas: null, ingresos: 0 };
    filas.push(fila);
    let desde = inicio;
    let categoria = 0;
    let listo = null;
    while (e.intervalo - inicio < diasMax * INTERVALOS_POR_DIA) {
      e = razonable(avanzar(e, e.intervalo + POR_HORA).estado);
      const l = e.locales[0];
      if (l.categoria !== categoria) {
        fila.dias.push((e.intervalo - desde) / INTERVALOS_POR_DIA);
        categoria = l.categoria;
        desde = e.intervalo;
      }
      if (listo === null && motivoNoPrestigiar(l) === null) {
        listo = e.intervalo;
        fila.dias.push((e.intervalo - desde) / INTERVALOS_POR_DIA);
      }
      if (listo !== null && e.intervalo - listo >= espera * INTERVALOS_POR_DIA && motivoNoPrestigiar(l) === null) break;
    }
    const l = e.locales[0];
    if (motivoNoPrestigiar(l) !== null) { fila.atascado = datosNegocio(l).categorias[l.categoria].nombre; break; }
    fila.estrellas = estrellasPorPrestigio(l);
    if (puerta === puertas.length) break;
    const r = aplicarAccion(e, { tipo: 'prestigiar', linea: puertas[puerta] });
    if (!r.ok) throw new Error(r.error);
    // Las estrellas se gastan con el local ya abierto: «Ahorros» y «Buena fama» se notan en el siguiente.
    e = gastarEstrellas(r.estado);
  }
  return filas;
}

console.log(`\nCarrera con cambio de línea (jugador razonable, ${BOTS_POR_CALLE} vecinos, ${espera} días de espera antes de cada puerta)\n`);
for (const semilla of semillas) {
  console.log(`Semilla ${semilla}`);
  for (const f of carrera(semilla)) {
    const total = f.dias.reduce((a, b) => a + b, 0);
    const e = f.estrellas;
    console.log(`  ${f.linea.padEnd(12)} abre con ${formatearMonedas(f.dinero).padStart(5)} · barrio ×${f.barrio.toFixed(2)} · días ${f.dias.map((d) => d.toFixed(1)).join(' + ')} = ${total.toFixed(1)}`
      + (e ? ` · ingresos ${formatearMonedas(e.ingresos)} · 🌟 ${e.total} (3 + ${e.raiz.toFixed(1)} + fama ${e.fama} + reseñas ${e.resenas})` : ` · sin terminar (${f.atascado})`));
  }
}
