// La calle: vecinos que lleva la máquina, reparto de clientes entre locales y freno a la bola de nieve.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { valorInvertido, techoBots, precioBot } from '../js/sim/bots.js';
import { analizarPlano } from '../js/sim/plano.js';
import { IDS_ESTRATEGIAS, BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { MEJORAS } from '../js/sim/datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from '../js/sim/datos/platos.js';
import { OBJETOS } from '../js/sim/datos/objetos.js';
import { PRECIO_MINIMO, precioMaximo } from '../js/sim/acciones.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';

const calle = (semilla = 11) => crearEstado({ semilla, nombre: 'Casa Prueba', ahoraMs: EPOCA_MS, bots: BOTS_POR_CALLE });

test('una calle nueva tiene al jugador y cinco vecinos distintos, siempre los mismos para la misma semilla', () => {
  const e = calle();
  assert.equal(e.locales.length, 6);
  assert.equal(e.jugador, 0);
  assert.equal(e.locales[0].bot, undefined);
  const bots = e.locales.slice(1);
  assert.equal(new Set(bots.map((b) => b.nombre)).size, 5);
  assert.equal(new Set(bots.map((b) => b.bot.estrategia)).size, 5);
  for (const b of bots) assert.ok(IDS_ESTRATEGIAS.includes(b.bot.estrategia));
  assert.deepEqual(calle(), e);
  assert.notDeepEqual(calle(12).locales.map((l) => l.nombre), e.locales.map((l) => l.nombre));
});

test('los precios de los bots siguen su estrategia y están dentro de lo permitido', () => {
  for (const est of IDS_ESTRATEGIAS) {
    for (const id of IDS_PLATOS) {
      const p = precioBot(est, id);
      assert.ok(Number.isInteger(p) && p >= PRECIO_MINIMO && p <= precioMaximo(id), `${est} ${id}`);
    }
  }
  assert.ok(precioBot('economico', 'bocadillo_tortilla') < PLATOS.bocadillo_tortilla.precioRef);
  assert.ok(precioBot('gourmet', 'bocadillo_tortilla') > PLATOS.bocadillo_tortilla.precioRef);
});

test('con dos locales idénticos, cada uno tiene los mismos clientes que si estuviera solo', () => {
  const solo = crearEstado({ semilla: 5, nombre: 'A', ahoraMs: EPOCA_MS });
  const pareja = structuredClone(solo);
  pareja.locales.push(structuredClone(pareja.locales[0]));
  const a = avanzar(solo, solo.intervalo + INTERVALOS_POR_DIA).estado;
  const b = avanzar(pareja, pareja.intervalo + INTERVALOS_POR_DIA).estado;
  const cs = a.locales[0].stats.clientesTotales;
  assert.ok(cs > 10);
  for (const l of b.locales) assert.ok(Math.abs(l.stats.clientesTotales - cs) < 1e-6 * cs, `${l.stats.clientesTotales} ≠ ${cs}`);
});

test('un local mejor que su vecino se lleva más clientes que él (y el vecino, menos que solo)', () => {
  const base = crearEstado({ semilla: 5, nombre: 'A', ahoraMs: EPOCA_MS });
  const solo = avanzar(base, base.intervalo + INTERVALOS_POR_DIA).estado.locales[0].stats.clientesTotales;
  const pareja = structuredClone(base);
  const mejor = structuredClone(pareja.locales[0]);
  mejor.niveles.rotulo = 4; mejor.niveles.toldo = 3; // más vistoso, mismo servicio
  pareja.locales.push(mejor);
  const b = avanzar(pareja, pareja.intervalo + INTERVALOS_POR_DIA).estado;
  assert.ok(b.locales[1].stats.clientesTotales > b.locales[0].stats.clientesTotales);
  assert.ok(b.locales[0].stats.clientesTotales < solo);
});

test('los bots compran con las mismas reglas: dinero nunca negativo, objetos bien colocados y registro acotado', () => {
  let e = calle(21);
  for (let d = 0; d < 6; d++) e = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  const bots = e.locales.filter((l) => l.bot);
  assert.ok(bots.some((b) => valorInvertido(b) > valorInvertido(calle(21).locales[1])), 'algún bot ha invertido');
  for (const b of bots) {
    assert.ok(b.dinero >= 0);
    assert.equal(analizarPlano(b).sinAcceso, 0, `${b.nombre} tiene mesas sin paso`);
    for (const [id, n] of Object.entries(b.niveles)) assert.ok(n <= MEJORAS[id].max);
    for (const id of IDS_PLATOS) {
      const p = b.platos[id].precio;
      assert.ok(p >= PRECIO_MINIMO && p <= precioMaximo(id));
    }
  }
  assert.ok(e.registro.length > 0 && e.registro.length <= 40);
  for (const r of e.registro) {
    assert.ok(e.locales[r.local].bot);
    const catalogo = { mejora: MEJORAS, receta: PLATOS, objeto: OBJETOS }[r.tipo];
    assert.ok(catalogo && catalogo[r.id], JSON.stringify(r));
  }
});

test('freno a la bola de nieve: si el jugador no invierte, los bots no pasan del techo', () => {
  let e = calle(33);
  for (let d = 0; d < 10; d++) e = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  const techo = techoBots(e);
  for (const b of e.locales.filter((l) => l.bot)) assert.ok(valorInvertido(b) <= techo, `${b.nombre}: ${valorInvertido(b)} > ${techo}`);
});

test('la calle es determinista: misma semilla y mismo tiempo, mismo resultado', () => {
  const a = avanzar(calle(44), calle(44).intervalo + 2 * INTERVALOS_POR_DIA).estado;
  const b = avanzar(calle(44), calle(44).intervalo + 2 * INTERVALOS_POR_DIA).estado;
  assert.deepEqual(a, b);
});
