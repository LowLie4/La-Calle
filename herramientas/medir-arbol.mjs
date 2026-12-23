// Equilibrio del árbol del prestigio (docs/arbol-prestigio.md, 5): cuánto dura una vuelta entera, desde que se abre el primer
// local de la línea hasta que se cumplen las misiones del último, según los nodos que se lleven. Juega el jugador «razonable»
// de politicas.mjs, con 5 vecinos y entrando cada hora de juego.
// Uso: node herramientas/medir-arbol.mjs [semillas=1,2,3,4,5,6,7,8] [casos=nada,viejo,entero]
//   casos: nada · viejo (las 8 de siempre) · nuevos (los otros 22) · entero · entero+minijuegos (cobra 4 perfectos al día) ·
//          entero+sala, viejo+sala y nada+sala (un jugador que llena el local de mesas) · una rama (servicio, negocio…) · un nodo (ruta_combinada…) ·
//          @ramas y @nodos (todas y todos) · @tabla (la tabla 5.4 del diseño)
// Opciones de entorno:
//   LINEA=comercio     lo mismo con la línea de comercio (tienda de barrio → supermercado, con el barrio ya crecido)
//   VUELTAS=3          vueltas hechas: ponen la dificultad (3 o más, el tope del 12 %; 1, la de la segunda vuelta)
//   HILOS=4            partidas a la vez
// «% de la 1.ª» compara cada semilla consigo misma sin prestigio (con la misma forma de jugar). OBJETIVO: árbol entero entre el
// 40 y el 50 % de media y ninguna semilla por debajo del 38 %; con una medida de `entero`, la herramienta dice si se cumple.
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { IDS_ARBOL, IDS_MEJORAS_PRESTIGIO, IDS_RAMAS, MEJORAS_PRESTIGIO, COSTE_ARBOL, prestigioInicial } from '../js/sim/datos/prestigio.js';
import { aplicarApertura, motivoNoPrestigiar } from '../js/sim/prestigio.js';
import { aplicarEnLocal } from '../js/sim/acciones.js';
import { datosNegocio } from '../js/sim/datos/negocios.js';
import { OBJETOS } from '../js/sim/datos/objetos.js';
import { progresoMisiones } from '../js/sim/misiones.js';
import { autocolocar } from '../js/sim/plano.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { razonable } from './politicas.mjs';
import { calleDeComercio } from './equilibrar-comercio.mjs';

const POR_HORA = INTERVALOS_POR_DIA / 24;
const DIAS_MAXIMOS = 160;
const [MINIMO_MEDIA, MAXIMO_MEDIA, MINIMO_SEMILLA] = [40, 50, 38];

/** Nodos (al máximo) de un caso; null: la primera vuelta, sin prestigio. */
function nodosDe(caso) {
  const base = caso.split('+')[0];
  if (base === 'primera') return null;
  if (base === 'nada') return [];
  if (base === 'viejo') return IDS_MEJORAS_PRESTIGIO;
  if (base === 'nuevos') return IDS_ARBOL.filter((id) => !IDS_MEJORAS_PRESTIGIO.includes(id));
  if (base === 'entero') return IDS_ARBOL;
  if (IDS_RAMAS.includes(base)) return IDS_ARBOL.filter((id) => MEJORAS_PRESTIGIO[id].rama === base);
  if (IDS_ARBOL.includes(base)) return [base];
  throw new Error(`Caso desconocido: ${caso}`);
}

/**
 * El jugador automático a veces llena una zona y se queda para siempre sin sitio para el último mueble que piden las misiones
 * (el segundo puesto del mercadillo). Una persona quitaría algo: cuando solo falta eso y no cabe, guarda y vende un mueble de ahí.
 */
export function desatascar(l) {
  const { misiones } = datosNegocio(l).categorias[l.categoria ?? 0];
  const progreso = progresoMisiones(l);
  const faltan = misiones.filter((m, k) => !progreso[k].hecha);
  if (!faltan.length || faltan.some((m) => m.tipo !== 'objetos' || autocolocar(l, m.objeto))) return;
  const pedidos = new Set(misiones.filter((m) => m.tipo === 'objetos').map((m) => m.objeto));
  const { zona } = OBJETOS[faltan[0].objeto];
  const sobra = l.plano.objetos.findLast((o) => o.zona === zona && !pedidos.has(o.tipo));
  if (!sobra) return;
  aplicarEnLocal(l, { tipo: 'guardarObjeto', uid: sobra.uid });
  aplicarEnLocal(l, { tipo: 'venderObjeto', objeto: sobra.tipo });
}

/** Juega una vuelta y devuelve los días que tarda en cumplir las misiones de la última categoría (null si no llega). */
function vuelta({ semilla, caso, linea, vueltas }) {
  const e0 = linea === 'comercio' ? calleDeComercio({ semilla }) : crearEstado({ semilla, nombre: 'Jugador', ahoraMs: EPOCA_MS, bots: BOTS_POR_CALLE });
  const nodos = nodosDe(caso);
  if (nodos) {
    const l = e0.locales[0];
    l.prestigio = { ...prestigioInicial(), total: COSTE_ARBOL, vueltas, mejoras: Object.fromEntries(nodos.map((id) => [id, MEJORAS_PRESTIGIO[id].max])) };
    aplicarApertura(l);
  }
  const conMinijuegos = caso.endsWith('+minijuegos');
  const [juego] = datosNegocio(e0.locales[0]).idsMinijuegos;
  const inicio = e0.intervalo;
  let e = e0;
  while (e.intervalo - inicio < DIAS_MAXIMOS * INTERVALOS_POR_DIA) {
    e = avanzar(e, e.intervalo + POR_HORA).estado;
    if (conMinijuegos) aplicarEnLocal(e.locales[0], { tipo: 'cobrarMinijuego', juego, resultado: 'perfecto' }, { intervalo: e.intervalo });
    e = razonable(e);
    desatascar(e.locales[0]);
    if (motivoNoPrestigiar(e.locales[0]) === null) return (e.intervalo - inicio) / INTERVALOS_POR_DIA;
  }
  return null;
}

if (!isMainThread && workerData?.medirArbol) {
  parentPort.on('message', (tarea) => parentPort.postMessage({ ...tarea, dias: vuelta(tarea) }));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const semillas = (process.argv[2] || '1,2,3,4,5,6,7,8').split(',').map(Number);
  const GRUPOS = {
    '@ramas': IDS_RAMAS, '@nodos': IDS_ARBOL.filter((id) => !MEJORAS_PRESTIGIO[id].sabotajes && !MEJORAS_PRESTIGIO[id].cosmetico),
    '@tabla': ['nada', 'viejo', 'nuevos', 'entero', 'entero+minijuegos', 'entero+sala', 'viejo+sala'],
  };
  const casos = (process.argv[3] || 'nada,viejo,entero').split(',').flatMap((c) => GRUPOS[c] ?? [c]);
  casos.forEach(nodosDe); // los que no existan, fuera antes de empezar
  const linea = process.env.LINEA || 'restaurante';
  const vueltas = Number(process.env.VUELTAS || 3);
  const conSala = (caso) => caso.endsWith('+sala');
  const primeras = [...new Set(casos.map((c) => (conSala(c) ? 'primera+sala' : 'primera')))];
  const tareas = [...primeras, ...casos].flatMap((caso) => semillas.map((semilla) => ({ caso, semilla, linea, vueltas })));
  const dias = new Map();
  const clave = (caso, semilla) => `${caso}|${semilla}`;

  // Cada hilo juega partidas de una en una. Los que llenan la sala van en hilos aparte: politicas.mjs lee LLENA_SALA al cargarse.
  const colas = [tareas.filter((t) => !conSala(t.caso)), tareas.filter((t) => conSala(t.caso))];
  const hilos = Math.max(1, Number(process.env.HILOS || cpus().length));
  for (const [k, cola] of colas.entries()) {
    await Promise.all(Array.from({ length: Math.min(hilos, cola.length) }, () => new Promise((listo, mal) => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { medirArbol: true }, env: { ...process.env, LLENA_SALA: k ? '1' : '0' } });
      const seguir = () => { const t = cola.shift(); if (t) w.postMessage(t); else { w.terminate(); listo(); } };
      w.on('message', (r) => { dias.set(clave(r.caso, r.semilla), r.dias); seguir(); });
      w.on('error', mal);
      seguir();
    })));
  }

  const media = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const cifra = (x) => (x === null ? '—' : x.toFixed(1));
  console.log(`\nÁrbol del prestigio · línea ${linea} · dificultad de ${vueltas} ${vueltas === 1 ? 'vuelta' : 'vueltas'} · semillas ${semillas.join(', ')}\n`);
  console.log(`${'Caso'.padEnd(20)}${semillas.map((s) => `s${s}`.padStart(7)).join('')}${'Media'.padStart(8)}${'% de la 1.ª'.padStart(13)}${'Rango'.padStart(12)}`);
  for (const caso of [...primeras, ...casos]) {
    const suyos = semillas.map((s) => dias.get(clave(caso, s)));
    const primera = conSala(caso) ? 'primera+sala' : 'primera';
    const por = semillas.map((s, k) => (suyos[k] === null || dias.get(clave(primera, s)) === null ? null : (100 * suyos[k]) / dias.get(clave(primera, s))));
    const v = por.filter((x) => x !== null);
    const d = suyos.filter((x) => x !== null);
    console.log(`${caso.padEnd(20)}${suyos.map((x) => cifra(x).padStart(7)).join('')}${(d.length ? cifra(media(d)) : '—').padStart(8)}`
      + `${(v.length ? `${media(v).toFixed(1)} %` : '—').padStart(13)}${(v.length ? `${Math.min(...v).toFixed(0)}–${Math.max(...v).toFixed(0)}` : '').padStart(12)}`);
    if (caso === 'entero') {
      const bien = v.length === semillas.length && media(v) >= MINIMO_MEDIA && media(v) <= MAXIMO_MEDIA && Math.min(...v) >= MINIMO_SEMILLA;
      console.log(`${''.padEnd(20)}${bien ? '✔ cumple el objetivo' : `✘ fuera del objetivo (${MINIMO_MEDIA}–${MAXIMO_MEDIA} % de media, ninguna por debajo del ${MINIMO_SEMILLA} %)`}`);
    }
  }
}
