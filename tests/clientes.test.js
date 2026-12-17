import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLocal, estadisticasLocal } from '../js/sim/local.js';
import { pedidoMedio, puntuacion, cuotas } from '../js/sim/clientes.js';
import { PERFILES } from '../js/sim/datos/perfiles.js';
import { PLATOS } from '../js/sim/datos/platos.js';

const estudiante = PERFILES.estudiante;
const gourmet = PERFILES.gourmet;

test('el local inicial tiene 3 platos desbloqueados y 2 mesas', () => {
  const l = crearLocal('Prueba');
  const desbloqueados = Object.entries(l.platos).filter(([, p]) => p.desbloqueado).map(([id]) => id);
  assert.deepEqual(desbloqueados.sort(), ['bocadillo_tortilla', 'ensalada_casa', 'tostada_tomate']);
  assert.equal(estadisticasLocal(l).mesas, 2);
});

test('todos los platos tienen datos válidos', () => {
  for (const [id, p] of Object.entries(PLATOS)) {
    assert.equal(p.id, id);
    assert.ok(p.precioRef > p.coste && p.coste > 0, id);
    assert.ok(p.franjas.length > 0, id);
  }
});

test('subir el precio baja la puntuación del estudiante', () => {
  const l = crearLocal('A');
  const antes = puntuacion(l, estudiante, 'comida');
  l.platos.bocadillo_tortilla.precio *= 3;
  l.platos.ensalada_casa.precio *= 3;
  assert.ok(puntuacion(l, estudiante, 'comida') < antes);
});

test('subir la calidad sube la puntuación del gourmet', () => {
  const l = crearLocal('A');
  const antes = puntuacion(l, gourmet, 'comida');
  l.plano.objetos.push({ uid: 90, tipo: 'camara', zona: 'cocina', x: 2, y: 0, rot: 0 });
  l.niveles.jefe = 2;
  assert.ok(puntuacion(l, gourmet, 'comida') > antes);
});

test('sin platos para la franja la puntuación es 0', () => {
  const l = crearLocal('A');
  for (const p of Object.values(l.platos)) p.activo = false;
  assert.equal(pedidoMedio(l, estudiante, 'comida'), null);
  assert.equal(puntuacion(l, estudiante, 'comida'), 0);
});

test('las cuotas suman menos de 1 y favorecen la puntuación mayor', () => {
  const c = cuotas([0.5, 1, 0], 1);
  assert.ok(c.every((x) => x >= 0));
  assert.ok(c.reduce((a, b) => a + b, 0) < 1);
  assert.ok(c[1] > c[0]);
  assert.equal(c[2], 0);
});

test('más mesas dan más capacidad', async () => {
  const { autocolocar, insertarObjeto } = await import('../js/sim/plano.js');
  const l = crearLocal('A');
  const antes = estadisticasLocal(l).asientos;
  for (let i = 0; i < 3; i++) {
    const p = autocolocar(l, 'mesa_2');
    assert.ok(p, 'cabe otra mesa');
    insertarObjeto(l, 'mesa_2', p.zona, p.x, p.y, p.rot);
  }
  assert.equal(estadisticasLocal(l).asientos, antes + 6);
  assert.ok(estadisticasLocal(l).capacidad > 0);
});

test('el cuello de botella inicial son las mesas', async () => {
  const { limitesCapacidad, capacidad } = await import('../js/sim/local.js');
  const l = crearLocal('A');
  const lim = limitesCapacidad(l);
  assert.equal(capacidad(l), lim.mesas);
  assert.ok(lim.mesas < lim.cocina && lim.mesas < lim.sala && lim.mesas < lim.fregado);
});
