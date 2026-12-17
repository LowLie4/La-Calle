import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado } from '../js/sim/estado.js';
import { ponerseAlDia, limiteIntervalos } from '../js/sim/sinConexion.js';
import { EPOCA_MS, INTERVALOS_POR_HORA_REAL, msDesdeIntervalo } from '../js/sim/tiempo.js';

const HORA = 3600000;
const inicio = EPOCA_MS + 7 * HORA;
const nuevo = () => crearEstado({ semilla: 5, nombre: 'Prueba', ahoraMs: inicio });

test('el límite empieza en 4 horas y sube 2 por nivel de encargado de noche, hasta 24', () => {
  const e = nuevo();
  assert.equal(limiteIntervalos(e.locales[0]), 4 * INTERVALOS_POR_HORA_REAL);
  e.locales[0].niveles.turno_noche = 3;
  assert.equal(limiteIntervalos(e.locales[0]), 10 * INTERVALOS_POR_HORA_REAL);
  e.locales[0].niveles.turno_noche = 10;
  assert.equal(limiteIntervalos(e.locales[0]), 24 * INTERVALOS_POR_HORA_REAL);
});

test('10 horas fuera con límite de 4: se simulan 4 horas y el resto queda cerrado', () => {
  const e = nuevo();
  const ahora = msDesdeIntervalo(e.intervalo) + 10 * HORA;
  const { estado, resumen, ausenciaMs } = ponerseAlDia(e, ahora);
  assert.equal(resumen.intervalos, 4 * INTERVALOS_POR_HORA_REAL);
  assert.equal(resumen.cerrados, 6 * INTERVALOS_POR_HORA_REAL);
  assert.equal(estado.intervalo, e.intervalo + 10 * INTERVALOS_POR_HORA_REAL);
  assert.equal(ausenciaMs, 10 * HORA);
  assert.ok(resumen.clientes > 0);
  assert.ok(resumen.ingresos > 0);
  assert.ok(resumen.valoracionMedia >= 1 && resumen.valoracionMedia <= 5);
});

test('con el reloj hacia atrás no se simula nada', () => {
  const e = nuevo();
  const { estado, resumen, ausenciaMs } = ponerseAlDia(e, inicio - 5 * HORA);
  assert.equal(resumen.intervalos, 0);
  assert.equal(estado.intervalo, e.intervalo);
  assert.equal(ausenciaMs, 0);
  assert.deepEqual(estado, e);
});

test('una ausencia corta se simula entera', () => {
  const e = nuevo();
  const { resumen } = ponerseAlDia(e, msDesdeIntervalo(e.intervalo) + 30 * 60000);
  assert.equal(resumen.intervalos, INTERVALOS_POR_HORA_REAL / 2);
  assert.equal(resumen.cerrados, 0);
});
