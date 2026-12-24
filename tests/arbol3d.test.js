// Lo que se ve del árbol de prestigio (docs/arbol-prestigio.md, 8.6): las opciones de «Colección», la placa de oro de la fachada y el
// gorro dorado de los cocineros. Sin navegador: un `document` falso da lienzos que aceptan todo, así que esto comprueba que se
// construye, no cómo se ve. Los camareros que encadenan mesas están en servicioCadenas.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado } from '../js/sim/estado.js';
import { aplicarAccion, costeAspecto } from '../js/sim/acciones.js';
import { CATALOGO_APARIENCIA } from '../js/sim/datos/apariencia.js';
import { MEJORAS_PRESTIGIO } from '../js/sim/datos/prestigio.js';
import { EPOCA_MS } from '../js/sim/tiempo.js';
import { aparienciaVisible } from '../js/ui/aspecto.js';
import { escenaCalleDe, placaOroDe } from '../js/ui/escena.js';
import { estadisticasLocal } from '../js/sim/local.js';

const pincel = () => new Proxy({}, {
  get: (o, k) => (k in o ? o[k] : (...a) => (k === 'measureText' ? { width: 10 } : String(k).startsWith('create') ? { addColorStop() {} }
    : k === 'getImageData' ? { data: new Uint8ClampedArray(a[2] * a[3] * 4) } : undefined)),
  set: (o, k, v) => { o[k] = v; return true; },
});
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: pincel }) };
const { crearPersonaje } = await import('../js/ui/interior3d/personajes.js');
const { COLOR_GORRO_ORO } = await import('../js/ui/interior3d/personajesModelo.js');
const { texturaPlacaOro } = await import('../js/ui/calle3d/texturasCalle.js');

const DE_COLECCION = Object.entries(CATALOGO_APARIENCIA).flatMap(([campo, l]) => l.filter((o) => o.requiereNodo).map((o) => ({ campo, o })));
function partida(mejoras = {}) {
  const e = crearEstado({ semilla: 7, nombre: 'Casa Prueba', ahoraMs: EPOCA_MS, bots: 3 });
  e.locales[0].dinero = 10 ** 6;
  e.locales[0].prestigio = { estrellas: 0, total: 20, vueltas: 2, mejoras };
  return e;
}

test('«Colección» abre dos opciones por nivel, al final de cada lista y pagando su precio', () => {
  assert.deepEqual(DE_COLECCION.map(({ campo, o }) => [campo, o.id, ...o.requiereNodo]), [
    ['paredes', 'terciopelo', 'coleccion', 2], ['suelo', 'marmol', 'coleccion', 2], ['toldo', 'raso', 'coleccion', 3],
    ['rotulo', 'cristal', 'coleccion', 3], ['uniformeSala', 'gala', 'coleccion', 1], ['uniformeCocina', 'gala', 'coleccion', 1],
  ]);
  for (let n = 1; n <= MEJORAS_PRESTIGIO.coleccion.max; n++) {
    assert.equal(DE_COLECCION.filter(({ o }) => o.requiereNodo[1] <= n).length, MEJORAS_PRESTIGIO.coleccion.valores[n], `nivel ${n}`);
  }
  for (const { campo, o } of DE_COLECCION) {
    assert.equal(CATALOGO_APARIENCIA[campo].at(-1).id, o.id);
    const accion = { tipo: 'personalizar', campo, valor: o.id };
    const antes = partida({ coleccion: o.requiereNodo[1] - 1 });
    const no = aplicarAccion(antes, accion);
    assert.equal(no.ok, false, o.id);
    assert.match(no.error, /Colección \(nivel \d\)/);
    const si = aplicarAccion(partida({ coleccion: o.requiereNodo[1] }), accion);
    assert.equal(si.ok, true, si.error);
    assert.equal(si.estado.locales[0].apariencia[campo], o.id);
    assert.equal(si.estado.locales[0].dinero, 10 ** 6 - costeAspecto(campo, o.id, antes.locales[0]));
    // Lo elegido se conserva al repartir de nuevo las estrellas; volver a elegirlo pide otra vez el nodo.
    const sinNodo = aplicarAccion(si.estado, { tipo: 'reiniciarArbol' });
    assert.equal(sinNodo.ok, true, sinNodo.error);
    assert.equal(sinNodo.estado.locales[0].apariencia[campo], o.id);
    const base = aplicarAccion(sinNodo.estado, { ...accion, valor: 'base' }).estado;
    assert.equal(aplicarAccion(base, accion).ok, false);
  }
});

test('los vecinos automáticos no lucen las opciones del árbol', () => {
  const reservadas = new Set(DE_COLECCION.map(({ campo, o }) => `${campo}:${o.id}`));
  for (let i = 0; i < 300; i++) {
    const ap = aparienciaVisible({ nombre: `Vecino ${i}`, bot: { estrategia: 'equilibrado' } });
    for (const campo of Object.keys(CATALOGO_APARIENCIA)) assert.ok(!reservadas.has(`${campo}:${ap[campo]}`), `${campo}:${ap[campo]}`);
  }
});

test('placa de oro: solo con su nodo, con los negocios abiertos y una textura por número', () => {
  const [l, bot] = partida().locales;
  assert.equal(placaOroDe(l), 0);
  assert.equal(placaOroDe(bot), 0);
  l.prestigio.mejoras.placa_oro = 1;
  assert.equal(placaOroDe(l), 2);
  assert.equal(placaOroDe({ ...l, prestigio: { ...l.prestigio, vueltas: 0 } }), 1, 'nunca un cero en la placa');
  assert.equal(escenaCalleDe(l, estadisticasLocal(l)).linea, 'restaurante');
  assert.equal(texturaPlacaOro(3), texturaPlacaOro(3), 'se comparte');
  assert.notEqual(texturaPlacaOro(3), texturaPlacaOro(4));
  assert.equal(texturaPlacaOro(500), texturaPlacaOro(99));
});

test('gorro dorado: solo los cocineros, solo con «Equipo de oro» y solo con el uniforme de siempre', () => {
  const dorado = (...a) => {
    let hay = false;
    crearPersonaje(...a).traverse((o) => { if (o.isMesh && `#${o.material.color.getHexString()}` === COLOR_GORRO_ORO) hay = true; });
    return hay;
  };
  assert.equal(dorado('cocinero', 3), false);
  assert.equal(dorado('cocinero', 3, null, true), true);
  assert.equal(dorado('cocinero', 3, '#c0392b', true), false);
  assert.equal(dorado('camarero', 3, null, true), false);
});

test('todo el árbol está a la venta: ya no queda nada en «Muy pronto»', () => {
  for (const m of Object.values(MEJORAS_PRESTIGIO)) assert.notEqual(m.listo, false, m.id);
});
