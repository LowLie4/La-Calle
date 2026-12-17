import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardar, cargar, CLAVE } from '../js/guardado.js';
import { crearEstado } from '../js/sim/estado.js';
import { EPOCA_MS } from '../js/sim/tiempo.js';

function almacenFalso(inicial = {}) {
  const datos = { ...inicial };
  return {
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => { datos[k] = String(v); },
    removeItem: (k) => { delete datos[k]; },
    datos,
  };
}

test('la clave de guardado es estable', () => {
  assert.equal(CLAVE, 'la-calle:partida');
});

test('guardar y cargar devuelve el mismo estado', () => {
  const a = almacenFalso();
  const e = crearEstado({ semilla: 9, nombre: 'Casa Lola', ahoraMs: EPOCA_MS + 1e6 });
  guardar(a, e, EPOCA_MS + 2e6);
  const datos = JSON.parse(a.datos[CLAVE]);
  assert.equal(datos.guardadoEn, EPOCA_MS + 2e6);
  assert.deepEqual(cargar(a), e);
});

test('sin partida, JSON corrupto o versión desconocida devuelven null', () => {
  assert.equal(cargar(almacenFalso()), null);
  assert.equal(cargar(almacenFalso({ [CLAVE]: '{esto no es json' })), null);
  assert.equal(cargar(almacenFalso({ [CLAVE]: JSON.stringify({ version: 999, estado: {} }) })), null);
  assert.equal(cargar(almacenFalso({ [CLAVE]: JSON.stringify({ version: 1 }) })), null);
  assert.equal(cargar(almacenFalso({ [CLAVE]: 'null' })), null);
});

test('un almacén que falla no rompe el juego', () => {
  const roto = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('lleno'); } };
  assert.equal(cargar(roto), null);
  assert.equal(guardar(roto, crearEstado({ semilla: 1, nombre: 'x', ahoraMs: EPOCA_MS }), EPOCA_MS), false);
});
