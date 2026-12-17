import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPrng, mezclarSemilla } from '../js/sim/prng.js';

test('misma semilla, misma secuencia', () => {
  const a = crearPrng(42), b = crearPrng(42);
  for (let i = 0; i < 100; i++) assert.equal(a(), b());
});

test('distinta semilla, distinta secuencia y valores en [0,1)', () => {
  const a = crearPrng(1), b = crearPrng(2);
  let iguales = 0;
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.ok(x >= 0 && x < 1);
    if (x === b()) iguales++;
  }
  assert.ok(iguales < 5);
});

test('mezclarSemilla es estable y devuelve un uint32', () => {
  assert.equal(mezclarSemilla(1, 2), mezclarSemilla(1, 2));
  assert.notEqual(mezclarSemilla(1, 2), mezclarSemilla(2, 1));
  const s = mezclarSemilla(123456, 789);
  assert.ok(Number.isInteger(s) && s >= 0 && s < 2 ** 32);
});
