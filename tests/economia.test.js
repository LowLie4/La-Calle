import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { aplicarAccion, costeMejora } from '../js/sim/acciones.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { MEJORAS } from '../js/sim/datos/mejoras.js';

const nuevo = () => crearEstado({ semilla: 7, nombre: 'Prueba', ahoraMs: EPOCA_MS });
const local = (e) => e.locales[e.jugador];

test('el coste de una mejora crece con el nivel', () => {
  assert.equal(costeMejora('camarero', 0), 4000);
  assert.equal(costeMejora('camarero', 1), 6200);
  assert.equal(costeMejora('camarero', 2), 9610);
  assert.ok(costeMejora('rotulo', 5) > costeMejora('rotulo', 4));
});

test('comprar sin dinero falla y no cambia nada', () => {
  const e = nuevo();
  local(e).dinero = 100;
  const r = aplicarAccion(e, { tipo: 'comprarMejora', id: 'camarero' });
  assert.equal(r.ok, false);
  assert.ok(r.error);
  assert.equal(local(e).dinero, 100);
  assert.equal(local(e).niveles.camarero, 0);
});

test('comprar resta exactamente el coste y sube el nivel sin mutar el original', () => {
  const e = nuevo();
  local(e).dinero = 10000;
  const r = aplicarAccion(e, { tipo: 'comprarMejora', id: 'camarero' });
  assert.equal(r.ok, true);
  assert.equal(local(r.estado).dinero, 10000 - 4000);
  assert.equal(local(r.estado).niveles.camarero, 1);
  assert.equal(local(e).niveles.camarero, 0);
});

test('no se puede pasar del nivel máximo', () => {
  const e = nuevo();
  local(e).dinero = 1e9;
  local(e).niveles.terraza = MEJORAS.terraza.max;
  const r = aplicarAccion(e, { tipo: 'comprarMejora', id: 'terraza' });
  assert.equal(r.ok, false);
  assert.equal(local(e).dinero, 1e9);
});

test('una mejora que no existe se rechaza', () => {
  assert.equal(aplicarAccion(nuevo(), { tipo: 'comprarMejora', id: 'cohete' }).ok, false);
  assert.equal(aplicarAccion(nuevo(), { tipo: 'bailar' }).ok, false);
});

test('precios no válidos se rechazan', () => {
  const e = nuevo();
  for (const precio of [NaN, -5, 0, 2.5, 451 * 4, Infinity, '300', null]) {
    const r = aplicarAccion(e, { tipo: 'fijarPrecio', plato: 'bocadillo_tortilla', precio });
    assert.equal(r.ok, false, `precio ${precio}`);
  }
  const ok = aplicarAccion(e, { tipo: 'fijarPrecio', plato: 'bocadillo_tortilla', precio: 520 });
  assert.equal(ok.ok, true);
  assert.equal(local(ok.estado).platos.bocadillo_tortilla.precio, 520);
});

test('investigar exige la mejora necesaria y dinero', () => {
  const e = nuevo();
  local(e).dinero = 1e7;
  assert.equal(aplicarAccion(e, { tipo: 'investigarPlato', id: 'croquetas_caseras' }).ok, false);
  // Una freidora en el almacén no basta: tiene que estar colocada.
  local(e).almacen.freidora = 1;
  assert.equal(aplicarAccion(e, { tipo: 'investigarPlato', id: 'croquetas_caseras' }).ok, false);
  local(e).plano.objetos.push({ uid: 99, tipo: 'freidora', zona: 'cocina', x: 2, y: 0, rot: 0 });
  const r = aplicarAccion(e, { tipo: 'investigarPlato', id: 'croquetas_caseras' });
  assert.equal(r.ok, true);
  assert.equal(local(r.estado).platos.croquetas_caseras.desbloqueado, true);
  assert.equal(local(r.estado).dinero, 1e7 - 12000);
  assert.equal(aplicarAccion(r.estado, { tipo: 'investigarPlato', id: 'croquetas_caseras' }).ok, false);
});

test('un plato no desbloqueado no se puede activar', () => {
  const r = aplicarAccion(nuevo(), { tipo: 'alternarPlato', plato: 'arroz_negro', activo: true });
  assert.equal(r.ok, false);
});

test('cambiar el estilo cuesta dinero y renombrar valida el nombre', () => {
  const e = nuevo();
  local(e).dinero = 1e6;
  const r = aplicarAccion(e, { tipo: 'cambiarEstilo', estilo: 'japones' });
  assert.equal(r.ok, true);
  assert.equal(local(r.estado).estilo, 'japones');
  assert.ok(local(r.estado).dinero < 1e6);
  assert.equal(aplicarAccion(e, { tipo: 'cambiarEstilo', estilo: 'marciano' }).ok, false);
  assert.equal(aplicarAccion(e, { tipo: 'renombrar', nombre: '   ' }).ok, false);
  assert.equal(local(aplicarAccion(e, { tipo: 'renombrar', nombre: '  Casa Lola ' }).estado).nombre, 'Casa Lola');
});

test('tras un día se ganan clientes y dinero', () => {
  const e = nuevo();
  const { estado, resumen } = avanzar(e, e.intervalo + INTERVALOS_POR_DIA);
  assert.equal(resumen.intervalos, INTERVALOS_POR_DIA);
  assert.ok(resumen.clientes > 20, `clientes ${resumen.clientes}`);
  assert.ok(local(estado).dinero > local(e).dinero);
  assert.ok(resumen.valoracionMedia >= 1 && resumen.valoracionMedia <= 5);
  assert.ok(Number.isInteger(local(estado).dinero));
});

test('los sueldos se descuentan', () => {
  const sin = nuevo();
  const con = nuevo();
  local(con).niveles.friegaplatos = 3;
  const a = avanzar(sin, sin.intervalo + INTERVALOS_POR_DIA);
  const b = avanzar(con, con.intervalo + INTERVALOS_POR_DIA);
  assert.ok(b.resumen.gastos > a.resumen.gastos);
});

test('sin caja los sueldos dejan el dinero en negativo (deuda)', () => {
  const e = nuevo();
  local(e).niveles.camarero = 5;
  local(e).niveles.cocinero = 3;
  local(e).dinero = 0;
  local(e).cola = Object.fromEntries(Object.keys(local(e).cola).map((k) => [k, 0]));
  const { estado, resumen } = avanzar(e, e.intervalo + 1);
  assert.ok(resumen.gastos > 0);
  assert.ok(resumen.ingresos < resumen.gastos, "sin clientes solo hay gasto");
  assert.ok(local(estado).dinero < 0, `dinero ${local(estado).dinero}`);
});
