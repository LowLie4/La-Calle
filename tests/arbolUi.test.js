// Vista del árbol de habilidades (js/ui/modeloArbol.js y js/ui/arbol.js): estados de los nodos, qué te frena, qué cambia en tu
// local, flechas del teclado, HTML del diálogo (sin DOM) y los consejos con la plantilla al máximo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado } from '../js/sim/estado.js';
import { crearLocal, estadisticasLocal, limitesCapacidad, maxMejora } from '../js/sim/local.js';
import { IDS_ARBOL, IDS_MEJORAS_PRESTIGIO, MEJORAS_PRESTIGIO, COSTE_ARBOL, prestigioInicial, valoresNodo } from '../js/sim/datos/prestigio.js';
import {
  COSTE_CON_CONFIRMACION, ORDEN_NODOS, consejoAlMaximo, efectoEnTuLocal, hitosGratis, loQueFrena, modeloArbol, modeloNodo, nodoVecino, nodosComprables,
  preparacionMedia, resumenBonos, textoValorPrestigio,
} from '../js/ui/modeloArbol.js';
import { ZOOMS, htmlCabecera, htmlFicha, htmlMapa, htmlRepartir, trazoRequisito } from '../js/ui/arbol.js';
import { renderPestana } from '../js/ui/paneles.js';
import { T } from '../js/textos.js';

const local = ({ estrellas = 0, mejoras = {}, categoria = 1, linea, total = 0, vueltas = 1 } = {}) => ({
  ...crearLocal('Casa Ana', categoria, linea), prestigio: { ...prestigioInicial(), estrellas, total, vueltas, mejoras },
});
const alMaximo = () => Object.fromEntries(IDS_ARBOL.map((id) => [id, MEJORAS_PRESTIGIO[id].max]));
const texto = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const LINEAS = [undefined, 'comercio'];

test('estados de un nodo: bloqueado, libre, empezado y al máximo, con el motivo y lo que falta', () => {
  const l = local({ estrellas: 1, mejoras: { manos_rapidas: 1, propinas: 5 } });
  assert.equal(modeloNodo(l, 'propinas').estado, 'maximo');
  assert.equal(modeloNodo(l, 'propinas').coste, null);
  const empezado = modeloNodo(l, 'manos_rapidas');
  assert.deepEqual([empezado.estado, empezado.comprable, empezado.faltan, empezado.coste], ['empezado', true, 0, 1]);
  const bloqueado = modeloNodo(l, 'sala_agil');
  assert.deepEqual([bloqueado.estado, bloqueado.comprable, bloqueado.faltan], ['bloqueado', false, 0]);
  assert.match(bloqueado.motivo, /Manos rápidas \(nivel 2\)/);
  const caro = modeloNodo(local({ estrellas: 1, mejoras: { manos_rapidas: 1, ruta_combinada: 1 } }), 'ruta_combinada');
  assert.deepEqual([caro.estado, caro.comprable, caro.faltan, caro.motivo], ['empezado', false, 1, T.arbol.faltan(1)]);
});

test('con el servidor sin actualizar, los nodos nuevos salen apagados y los 8 de siempre se pueden comprar', () => {
  const l = local({ estrellas: 9 });
  assert.ok(nodosComprables(l) > nodosComprables(l, { sinServidor: true }));
  assert.equal(nodosComprables(l, { sinServidor: true }), IDS_MEJORAS_PRESTIGIO.length);
  const n = modeloNodo(l, 'manos_rapidas', { sinServidor: true });
  assert.deepEqual([n.estado, n.comprable, n.motivo], ['bloqueado', false, T.arbol.servidorViejo]);
  assert.equal(modeloNodo(l, 'propinas', { sinServidor: true }).comprable, true);
  assert.equal(modeloArbol(l, { sinServidor: true }).reinicio.motivo, T.arbol.servidorViejo);
});

test('cada valor de cada nodo tiene su texto en las dos líneas', () => {
  for (const linea of ['restaurante', 'comercio']) {
    for (const id of IDS_ARBOL) {
      const valores = valoresNodo(id, linea);
      const textos = valores.map((v) => textoValorPrestigio(id, v, linea));
      for (const t of textos) assert.ok(t.length > 4 && !/undefined|NaN/.test(t), `${id} (${linea}): ${t}`);
      assert.equal(new Set(textos).size, textos.length, `${id}: cada nivel dice algo distinto`);
    }
  }
  assert.equal(textoValorPrestigio('buen_trato', 6), '+0,06 ⭐ en cada valoración');
  assert.doesNotMatch(IDS_ARBOL.map((id) => textoValorPrestigio(id, MEJORAS_PRESTIGIO[id].valores.at(-1), 'comercio')).join(' '), /camarer|cociner|plato/);
});

test('qué cambia en tu local: antes y después, con las cuentas del motor', () => {
  const l = local({ mejoras: { manos_rapidas: 1 } });
  const [sala] = efectoEnTuLocal(l, 'ruta_combinada');
  const lim = (x) => limitesCapacidad(x, preparacionMedia(x)).sala.toFixed(2).replace('.', ',');
  assert.deepEqual([sala.que, sala.antes, sala.despues], [T.limites.sala, lim(l), lim(local({ mejoras: { manos_rapidas: 1, ruta_combinada: 1 } }))]);
  assert.notEqual(sala.antes, sala.despues);
  assert.equal(efectoEnTuLocal(l, 'equipo_de_oro').length, 3);
  assert.deepEqual(efectoEnTuLocal(local({ mejoras: { manitas: 2 } }), 'manitas'), [], 'al máximo no hay siguiente');
  assert.deepEqual(l.prestigio.mejoras, { manos_rapidas: 1 }, 'mirar no compra');
  for (const linea of LINEAS) for (const id of IDS_ARBOL) for (const e of efectoEnTuLocal(local({ linea }), id)) {
    assert.ok(e.que && e.antes && e.despues && !/undefined|NaN/.test(e.que + e.antes + e.despues), `${id} en ${linea}`);
  }
});

test('qué te frena: con la carta de verdad, y si casi nadie se va, lo que falta es clientela', () => {
  const l = local({ categoria: 2 });
  const stats = estadisticasLocal(l);
  const prep = preparacionMedia(l, stats);
  assert.ok(prep > 2 && prep < 40);
  const lim = limitesCapacidad(l, prep, stats.analisis);
  const f = loQueFrena(l, stats);
  assert.equal(lim[f.id], Math.min(...Object.values(lim)));
  l.stats = { ayer: { clientes: 300, perdidos: 1 } };
  assert.equal(loQueFrena(l, stats).id, 'clientela');
  assert.ok(loQueFrena(l, stats).nodos.includes('nombre_conocido'));
  l.stats.ayer.perdidos = 60;
  assert.equal(loQueFrena(l, stats).id, f.id);
  // Muchas mesas y cocina de sobra: frenan los camareros, y lo dicen los nodos que los alivian.
  l.niveles.camarero = 0;
  l.niveles.cocinero = 5;
  l.niveles.utensilios = 10;
  const conSala = loQueFrena(l);
  if (conSala.id === 'sala') assert.deepEqual(conSala.nodos, ['manos_rapidas', 'ruta_combinada', 'equipo_de_oro']);
  const lleno = loQueFrena({ ...l, prestigio: { ...prestigioInicial(), mejoras: alMaximo() } });
  assert.deepEqual(lleno.nodos, [], 'lo ya comprado no se recomienda');
  const tienda = loQueFrena(local({ linea: 'comercio' }));
  assert.ok(T.arbol.frenos[tienda.id]);
});

test('resumen de lo que llevas: vacío sin nodos, entero con el árbol lleno y con las palabras de cada línea', () => {
  assert.deepEqual(resumenBonos(local()), []);
  const r = resumenBonos(local({ mejoras: alMaximo() }));
  for (const x of ['🛎️ +17 % camareros', '🔁 −50 % de paseo', '🔥 +20 % cocina', '💰 +30 % ingresos', '😊 +0,13 ⭐ de trato']) assert.ok(r.includes(x), x);
  assert.doesNotMatch(resumenBonos(local({ mejoras: alMaximo(), linea: 'comercio' })).join(' '), /camarer|cocina|mesas/);
});

test('flechas: se sigue la rama, se cambia de fila y desde cualquier nodo se llega a todos', () => {
  assert.equal(new Set(ORDEN_NODOS).size, IDS_ARBOL.length);
  assert.equal(nodoVecino('propinas', 'ArrowRight'), 'buen_ojo');
  assert.equal(nodoVecino('buen_ojo', 'ArrowRight'), 'casa_grande');
  assert.equal(nodoVecino('casa_grande', 'ArrowLeft'), 'buen_ojo');
  assert.equal(nodoVecino('casa_grande', 'ArrowRight'), 'casa_grande');
  assert.equal(nodoVecino('propinas', 'ArrowDown'), 'proveedores');
  assert.equal(nodoVecino('propinas', 'ArrowUp'), 'manitas', 'de la primera fila de una rama a la última de la anterior');
  assert.equal(nodoVecino(ORDEN_NODOS[0], 'ArrowUp'), ORDEN_NODOS[0]);
  assert.equal(nodoVecino('buen_genero', 'Home'), 'propinas');
  assert.equal(nodoVecino('ahorros', 'End'), 'casa_grande');
  for (const desde of IDS_ARBOL) {
    const vistos = new Set([desde]);
    for (const id of vistos) for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) vistos.add(nodoVecino(id, k));
    assert.equal(vistos.size, IDS_ARBOL.length, `desde ${desde}`);
  }
});

test('el mapa: los 30 nodos una vez, un solo tabulador, sin «disabled» y con todo dicho para un lector de pantalla', () => {
  for (const linea of LINEAS) {
    const m = modeloArbol(local({ estrellas: 3, mejoras: { manos_rapidas: 1, propinas: 5 }, linea }));
    const html = htmlMapa(m, 'manitas');
    assert.doesNotMatch(html, /undefined|NaN|\[object/);
    for (const id of IDS_ARBOL) assert.equal(html.split(`data-nodo="${id}"`).length, 2, id);
    assert.equal(html.match(/tabindex="0"/g).length, 1);
    assert.match(html, /data-nodo="manitas" tabindex="0" aria-current="true"/);
    assert.doesNotMatch(html, /\sdisabled/);
    assert.equal((html.match(/aria-disabled="true"/g) ?? []).length, m.nodos.filter((n) => n.estado === 'bloqueado').length);
    assert.equal(html.match(/data-linea=/g).length, IDS_ARBOL.filter((id) => MEJORAS_PRESTIGIO[id].exige).length);
    assert.match(html, /aria-label="Manos rápidas, nivel 1 de 3, rama Servicio\. Disponible por 1 estrella\."/);
    for (const [, id] of html.matchAll(/aria-describedby="([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
  }
  assert.match(htmlMapa(modeloArbol(local()), 'manitas'), /Gratis, por tu prestigio/);
});

test('las líneas de los requisitos salen de un nodo y llegan al otro sin pasar por detrás de un tercero', () => {
  assert.match(trazoRequisito({ columna: 1, fila: 1 }, { columna: 2, fila: 1 }), /^M9\.25 2H12\.45$/);
  assert.match(trazoRequisito({ columna: 1, fila: 1 }, { columna: 2, fila: 2 }), /^M9\.25 2H10\.85V6\.8H12\.45$/);
  for (const id of IDS_ARBOL) {
    const m = MEJORAS_PRESTIGIO[id];
    if (!m.exige) continue;
    const antes = MEJORAS_PRESTIGIO[m.exige[0]];
    const enMedio = IDS_ARBOL.filter((x) => { // el tramo largo va por la fila del destino
      const n = MEJORAS_PRESTIGIO[x];
      return n.rama === m.rama && n.fila === m.fila && n.columna > antes.columna && n.columna < m.columna;
    });
    assert.deepEqual(enMedio, [], id);
  }
});

test('la ficha: ahora y siguiente, el motivo, el segundo toque de lo caro y nada que comprar al máximo', () => {
  const l = local({ estrellas: 9, mejoras: { propinas: 4 } });
  const caro = modeloNodo(l, 'propinas');
  assert.ok(caro.coste >= COSTE_CON_CONFIRMACION);
  const html = htmlFicha(caro, { efecto: efectoEnTuLocal(l, 'propinas') });
  assert.match(texto(html), /Ahora: \+16 % de lo que cobras/);
  assert.match(texto(html), /Siguiente: \+20 % de lo que cobras/);
  assert.match(texto(html), /×1,16 → ×1,20/);
  assert.match(html, /Mejorar 🌟 3/);
  assert.match(htmlFicha(caro, { seguro: true }), /¿Seguro\? 🌟 3/);
  assert.match(htmlFicha(caro, { error: 'No <b>va</b>' }), /No &lt;b&gt;va&lt;\/b&gt;/);
  const bloqueado = htmlFicha(modeloNodo(l, 'casa_grande'));
  assert.match(bloqueado, /aria-disabled="true"/);
  assert.match(bloqueado, /id="arbol-motivo">🔒 Antes necesitas Buen ojo para la caja \(nivel 2\)/);
  const lleno = htmlFicha(modeloNodo(local({ mejoras: { propinas: 5 } }), 'propinas'));
  assert.doesNotMatch(lleno, /data-arbol="comprar"/);
  assert.match(htmlFicha(modeloNodo(l, 'persiana')), new RegExp(T.arbol.soloSabotajes));
});

test('cabecera y repartir de nuevo: saldo, tope del zoom, comodín, fin de vuelta y por qué no se puede', () => {
  const m = modeloArbol(local({ estrellas: 4, mejoras: { propinas: 3 } }));
  assert.match(texto(htmlCabecera(m, 1)), new RegExp(`🌟 4 para gastar 4 de ${COSTE_ARBOL} gastadas`));
  assert.match(htmlCabecera(m, ZOOMS[0]), /data-arbol="alejar"[^>]* disabled/);
  assert.match(htmlCabecera(m, ZOOMS.at(-1)), /data-arbol="acercar"[^>]* disabled/);
  assert.match(htmlRepartir(m), /Solo puedes hacerlo una vez en mitad de una vuelta/);
  assert.match(htmlRepartir(m), /data-arbol="siRepartir">Recuperar 🌟 4/);
  assert.match(htmlRepartir({ ...m, reinicio: { motivo: null, modo: 'fin' } }), /al terminar la próxima vuelta/);
  const sin = htmlRepartir(modeloArbol(local()));
  assert.match(sin, /No tienes nada que reiniciar/);
  assert.doesNotMatch(sin, /siRepartir/);
});

test('hitos gratis: los exclusivos por estrellas ganadas y las opciones del aspecto por vueltas', () => {
  const h = hitosGratis(local({ total: 10, vueltas: 1 }));
  assert.equal(h.length, 7);
  assert.deepEqual(h.slice(0, 5).map((x) => x.conseguido), [true, true, true, false, false]);
  const de = (nombre) => h.find((x) => x.nombre.toLowerCase().includes(nombre)).conseguido;
  assert.deepEqual([de('marco dorado'), de('oro y marfil')], [true, false]);
});

test('la pestaña Misiones lleva al árbol y resume lo comprado, en las dos líneas', () => {
  for (const linea of LINEAS) {
    const e = crearEstado({ semilla: 4, nombre: 'Ana', ahoraMs: Date.UTC(2026, 5, 1), bots: 0 });
    e.locales[0] = { ...e.locales[0], ...crearLocal('Ana', 0, linea), stats: e.locales[0].stats, prestigio: { estrellas: 1, total: 3, vueltas: 1, mejoras: { propinas: 1 } } };
    const html = renderPestana('misiones', e, null, null, {});
    assert.match(html, /data-accion="abrirArbol"/);
    assert.match(html, /mejoras a tu alcance/);
    assert.match(html, /💰 \+4 % ingresos/);
    assert.doesNotMatch(html, /undefined|NaN/);
    assert.doesNotMatch(html, /data-accion="mejorarPrestigio"/, 'se compra en el árbol');
  }
});

test('con la plantilla al máximo el consejo ya no pide contratar a otro', () => {
  const l = local({ categoria: 1 });
  assert.equal(consejoAlMaximo(l, 'sala'), null);
  l.niveles.camarero = maxMejora('camarero', l);
  assert.match(consejoAlMaximo(l, 'sala'), /acerca las mesas al pase.*«Manos rápidas» o «Ruta combinada»/);
  assert.doesNotMatch(consejoAlMaximo({ ...l, prestigio: { ...prestigioInicial(), mejoras: alMaximo() } }, 'sala'), /estrellas/);
  assert.equal(consejoAlMaximo(l, 'mesas'), null);
  assert.equal(consejoAlMaximo(l, 'fregado'), null);
  const tienda = local({ linea: 'comercio' });
  tienda.niveles.cajero = maxMejora('cajero', tienda);
  assert.match(consejoAlMaximo(tienda, 'cajas'), /cajeros posibles/);
});
