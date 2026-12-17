import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_DIA, intervaloDesdeMs, msDesdeIntervalo,
  diaDeIntervalo, minutoDelDia, franjaDeMinuto, textoHora,
} from '../js/sim/tiempo.js';

test('el intervalo 0 empieza en la época', () => {
  assert.equal(intervaloDesdeMs(EPOCA_MS), 0);
  assert.equal(intervaloDesdeMs(EPOCA_MS + MS_POR_INTERVALO - 1), 0);
  assert.equal(intervaloDesdeMs(EPOCA_MS + MS_POR_INTERVALO), 1);
  assert.equal(msDesdeIntervalo(3), EPOCA_MS + 3 * MS_POR_INTERVALO);
});

test('un día de juego dura 30 minutos reales', () => {
  assert.equal(INTERVALOS_POR_DIA * MS_POR_INTERVALO, 30 * 60 * 1000);
  assert.equal(diaDeIntervalo(INTERVALOS_POR_DIA), 1);
  assert.equal(minutoDelDia(INTERVALOS_POR_DIA + 1), 5);
});

test('franjas horarias', () => {
  assert.equal(franjaDeMinuto(8 * 60), 'desayuno');
  assert.equal(franjaDeMinuto(12 * 60), 'entrehoras');
  assert.equal(franjaDeMinuto(14 * 60), 'comida');
  assert.equal(franjaDeMinuto(18 * 60), 'merienda');
  assert.equal(franjaDeMinuto(21 * 60), 'cena');
  assert.equal(franjaDeMinuto(3 * 60), 'noche');
});

test('textoHora', () => {
  assert.equal(textoHora(0), '00:00');
  assert.equal(textoHora(13 * 12 + 1), '13:05');
});
