import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardar, cargar, CLAVE } from '../js/guardado.js';
import { crearEstado, VERSION_ESTADO } from '../js/sim/estado.js';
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
  assert.equal(cargar(almacenFalso({ [CLAVE]: JSON.stringify({ version: 2 }) })), null);
  assert.equal(cargar(almacenFalso({ [CLAVE]: 'null' })), null);
});

test('un almacén que falla no rompe el juego', () => {
  const roto = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('lleno'); } };
  assert.equal(cargar(roto), null);
  assert.equal(guardar(roto, crearEstado({ semilla: 1, nombre: 'x', ahoraMs: EPOCA_MS }), EPOCA_MS), false);
});

test('una partida v1 (mesas y cocina por niveles) se migra con objetos en el plano y vecinos en la calle', async () => {
  const { analizarPlano } = await import('../js/sim/plano.js');
  const v1 = {
    version: 1,
    semilla: 3, intervalo: 1000, jugador: 0, barrio: { fama: 2 },
    locales: [{
      nombre: 'Casa Vieja', dinero: 123456, restoCentimos: 0.5, estilo: 'rustico', fama: 4.1, espera: 0,
      niveles: { fogon: 2, mesas: 3, barra: 1, decoracion: 2, freidora: 1, camara: 1, cocinero: 2, rotulo: 3, turno_noche: 1, terraza: 0 },
      platos: { tostada_tomate: { desbloqueado: true, activo: true, precio: 300 } },
      cola: { estudiante: 0, oficinista: 0, familia: 0, turista: 0, gourmet: 0 },
      stats: { clientesTotales: 10, ingresosTotales: 100, hoy: { dia: 0 }, ayer: null },
    }],
  };
  const a = almacenFalso({ [CLAVE]: JSON.stringify({ version: 1, guardadoEn: 0, estado: v1 }) });
  const e = cargar(a);
  assert.ok(e);
  assert.equal(e.version, VERSION_ESTADO);
  assert.equal(e.locales.length, 6, 'v2 → v3 añade los cinco vecinos');
  assert.equal(e.jugador, 0);
  assert.deepEqual(e.registro, []);
  const l = e.locales[0];
  assert.equal(l.bot, undefined);
  assert.equal(l.nombre, 'Casa Vieja');
  assert.equal(l.dinero, 123456);
  assert.equal(l.niveles.cocinero, 2);
  assert.equal(l.niveles.rotulo, 3);
  const enTotal = (tipo) => l.plano.objetos.filter((o) => o.tipo === tipo).length + (l.almacen[tipo] ?? 0);
  assert.equal(enTotal('mesa_2'), 2 + 3);
  assert.equal(enTotal('fogon'), 1 + 2);
  assert.equal(enTotal('freidora'), 1);
  assert.equal(enTotal('planta'), 2);
  assert.equal(l.poseidos.mesa_2, 5);
  assert.equal(analizarPlano(l).sinAcceso, 0);
  assert.equal(e.inicio, 1000);
});

test('una partida v2 se migra a v3: mismo local del jugador y cinco vecinos distintos', async () => {
  const { crearEstado } = await import('../js/sim/estado.js');
  const v2 = crearEstado({ semilla: 4, nombre: 'Casa Lola', ahoraMs: EPOCA_MS + 5e6 });
  v2.version = 2;
  delete v2.registro;
  v2.locales[0].dinero = 98765;
  const a = almacenFalso({ [CLAVE]: JSON.stringify({ version: 2, guardadoEn: 0, estado: v2 }) });
  const e = cargar(a);
  assert.equal(e.version, VERSION_ESTADO);
  assert.deepEqual(e.locales[0], v2.locales[0]);
  const bots = e.locales.slice(1);
  assert.equal(bots.length, 5);
  assert.equal(new Set(bots.map((b) => b.nombre)).size, 5);
  assert.equal(new Set(bots.map((b) => b.bot.estrategia)).size, 5);
  for (const b of bots) assert.equal(b.stats.hoy.dia, e.locales[0].stats.hoy.dia);
});
