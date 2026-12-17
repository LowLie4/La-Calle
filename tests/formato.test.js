import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatearNumero, formatearMonedas, formatearEstrellas } from '../js/formato.js';

test('formatearNumero agrupa con punto por debajo del millón', () => {
  assert.equal(formatearNumero(0), '0');
  assert.equal(formatearNumero(999), '999');
  assert.equal(formatearNumero(1240), '1.240');
  assert.equal(formatearNumero(18300), '18.300');
  assert.equal(formatearNumero(999999), '999.999');
  assert.equal(formatearNumero(-1500), '-1.500');
});

test('formatearNumero usa sufijos para números grandes', () => {
  assert.equal(formatearNumero(1240000), '1,24 M');
  assert.equal(formatearNumero(12500000), '12,5 M');
  assert.equal(formatearNumero(2.5e9), '2,5 mil M');
  assert.equal(formatearNumero(3e12), '3 B');
  assert.equal(formatearNumero(4.56e15), '4,56 mil B');
});

test('formatearMonedas pasa de céntimos a monedas', () => {
  assert.equal(formatearMonedas(250), '2,50');
  assert.equal(formatearMonedas(5), '0,05');
  assert.equal(formatearMonedas(1830000), '18.300');
  assert.equal(formatearMonedas(-250), '-2,50');
});

test('formatearEstrellas usa coma decimal', () => {
  assert.equal(formatearEstrellas(4.3), '4,3');
  assert.equal(formatearEstrellas(5), '5,0');
});
