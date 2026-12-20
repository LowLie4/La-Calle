import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';

function archivos(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p) : p.endsWith('.js') ? [p] : [];
  });
}

test('el núcleo de simulación no usa funciones no deterministas', () => {
  const prohibido = [
    /Math\.(random|exp|expm1|pow|log|log2|log10|log1p|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|cbrt|hypot)\b/,
    /\*\*/, /Date\.now/, /new Date/, /performance\./, /localStorage/, /document\./, /window\./,
  ];
  for (const f of archivos('js/sim')) {
    const codigo = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const re of prohibido) assert.ok(!re.test(codigo), `${f} usa ${re}`);
  }
});

const base = () => crearEstado({ semilla: 1, nombre: 'Prueba', ahoraMs: EPOCA_MS });

test('dos ejecuciones dan exactamente el mismo resultado', () => {
  const a = avanzar(base(), INTERVALOS_POR_DIA * 2);
  const b = avanzar(base(), INTERVALOS_POR_DIA * 2);
  assert.deepEqual(a, b);
});

test('avanzar en dos tramos es igual que en uno', () => {
  const uno = avanzar(base(), 576).estado;
  const parte = avanzar(base(), 200).estado;
  const dos = avanzar(parte, 576).estado;
  assert.deepEqual(dos, uno);
});

test('valor de referencia tras un día (si cambia, la economía ha cambiado)', () => {
  const { estado, resumen } = avanzar(base(), INTERVALOS_POR_DIA);
  const l = estado.locales[0];
  assert.deepEqual(
    { dinero: l.dinero, fama: l.fama.toFixed(6), clientes: resumen.clientes.toFixed(6) },
    REFERENCIA,
  );
});

// Semilla 1, día 0: llegan turistas (evento de calle). Antes de los eventos: 40006, '2.360714', '113.188370'.
const REFERENCIA = { dinero: 40103, fama: '2.311031', clientes: '113.442423' };

test('un día normal (sin evento de calle) da exactamente lo mismo que antes de existir los eventos', () => {
  // Semilla 42, día 0: día normal. Valores de la versión 0.13.0 (sin eventos), con y sin vecinos.
  for (const [bots, dinero, fama, clientes] of [[0, 40175, '2.265191', '113.629647'], [5, 40152, '2.276371', '113.569713']]) {
    const inicio = crearEstado({ semilla: 42, nombre: 'Prueba', ahoraMs: EPOCA_MS, bots });
    assert.equal(inicio.barrio.evento.id, null);
    const { estado, resumen } = avanzar(inicio, INTERVALOS_POR_DIA);
    const l = estado.locales[0];
    assert.deepEqual({ dinero: l.dinero, fama: l.fama.toFixed(6), clientes: resumen.clientes.toFixed(6) }, { dinero, fama, clientes });
  }
});
