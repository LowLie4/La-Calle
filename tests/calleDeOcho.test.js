// Calles de hasta 8 locales (js/sim/datos/calle.js): el límite, cómo crece una calle de 6, que la demanda se reparte igual y
// que una calle de 6 o menos no nota nada; también la colocación en 3D (la parte sin three.js), los textos del panel de amigos
// y la herramienta de desarrollador para verla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  atender, crearAlmacenMemoria, huecoLibre, MAX_LOCALES as DEL_SERVIDOR, PRESUPUESTO_INTERVALOS, presupuestoDe,
} from '../servidor/sync.js';
import { MAX_LOCALES } from '../js/sim/datos/calle.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { crearEstado, avanzar } from '../js/sim/estado.js';
import { inversionBase } from '../js/sim/acciones.js';
import { EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { renderAmigos } from '../js/red/panelAmigos.js';
import {
  disposicionCalle3D, encuadreCalle, factorLejania, ANCHO_JUGADOR, ANCHO_VECINO, DIST_MAX,
} from '../js/ui/calle3d/disposicion.js';
import { fijarLocales } from '../js/dev/herramientas.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const ms = (intervalos) => intervalos * MS_POR_INTERVALO;

async function calleCon(bots) {
  const almacen = crearAlmacenMemoria();
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana', bots }, T0, 1234);
  const unir = (u, t = T0) => atender(almacen, u, { op: 'unirse', codigo: r.calle.codigo, nombreLocal: `Local ${u}` }, t);
  return { almacen, id: r.calle.id, unir, sync: (u, t) => atender(almacen, u, { op: 'sincronizar', calle: r.calle.id, acciones: [] }, t) };
}

// ---------- Límite y crecimiento ----------

test('el límite es 8 y sale de un solo sitio; al crear siguen siendo 5 vecinos como mucho', async () => {
  assert.equal(MAX_LOCALES, 8);
  assert.equal(DEL_SERVIDOR, MAX_LOCALES);
  assert.equal(BOTS_POR_CALLE, 5);
  await assert.rejects(calleCon(6), { estadoHttp: 400 });
});

test('una calle de seis personas crece a 7 y a 8; la novena recibe «La calle está llena»', async () => {
  const { almacen, id, unir, sync } = await calleCon(0);
  for (const u of ['b', 'c', 'd', 'e', 'f']) await unir(u);
  const seis = (await sync('ana', T0 + ms(300))).estado;
  assert.equal(seis.locales.length, 6);
  const g = await unir('g', T0 + ms(300));
  assert.equal(g.calle.indice, 6);
  assert.deepEqual(g.estado.locales.slice(0, 6).map((l) => l.nombre), seis.locales.map((l) => l.nombre), 'los de siempre siguen en su sitio');
  assert.deepEqual(g.estado.locales.slice(0, 6).map((l) => l.dinero), seis.locales.map((l) => l.dinero));
  const h = await unir('h', T0 + ms(301));
  assert.equal(h.calle.indice, 7);
  assert.equal(h.estado.locales.length, 8);
  assert.ok(h.estado.locales.every((l) => !l.bot));
  await assert.rejects(unir('i', T0 + ms(302)), (e) => e.estadoHttp === 409 && /La calle está llena/.test(e.message));
  assert.equal((await almacen.miembros(id)).length, 8);
  // Y todos pueden seguir jugando.
  for (const [k, u] of ['ana', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].entries()) {
    const r = await sync(u, T0 + ms(310 + k));
    assert.equal(r.calle.indice, k);
    assert.equal(r.estado.jugador, k);
  }
});

test('con vecinos automáticos, primero crece y solo con 8 locales se queda el del que menos ha invertido', async () => {
  const { almacen, id, unir, sync } = await calleCon(5);
  const t = T0 + ms(600);
  assert.equal((await unir('b', t)).calle.indice, 6);
  const c = await unir('c', t);
  assert.equal(c.calle.indice, 7);
  assert.equal(c.estado.locales.filter((l) => l.bot).length, 5, 'todavía no se ha quitado a nadie');
  const { estado } = await sync('ana', t);
  const menos = Math.min(...estado.locales.filter((l) => l.bot).map(inversionBase));
  const d = await unir('d', t);
  assert.equal(inversionBase(estado.locales[d.calle.indice]), menos);
  assert.equal(d.estado.locales.length, 8);
  for (const u of ['e', 'f', 'g', 'h']) await unir(u, t);
  await assert.rejects(unir('i', t), { estadoHttp: 409 });
  assert.equal((await almacen.miembros(id)).length, 8);
});

test('huecoLibre: el primer sitio al final, sin repetir los que ya tienen dueño, y null si no queda ninguno', () => {
  const calle = (personas, bots) => ({ locales: [...Array(personas).fill({}), ...Array(bots).fill({ bot: true, niveles: {}, platos: {}, muebles: [], poseidos: {}, categoria: 0 })] });
  assert.equal(huecoLibre(calle(6, 0), new Set([0, 1, 2, 3, 4, 5])), 6);
  assert.equal(huecoLibre(calle(6, 0), new Set([0, 1, 2, 3, 4, 5, 6])), 7, 'el 6 ya es de alguien que aún no ha abierto');
  assert.equal(huecoLibre(calle(6, 0), new Set([0, 1, 2, 3, 4, 5, 6, 7])), null);
  assert.equal(huecoLibre(calle(8, 0), new Set([0, 1, 2, 3, 4, 5, 6, 7])), null);
  assert.equal(huecoLibre(calle(1, 0), new Set([0])), 1);
});

test('la CPU por llamada no crece con la calle: el presupuesto es el de siempre hasta 6 locales y menor con más', async () => {
  const de = (n) => presupuestoDe({ locales: Array(n).fill({}) }).restante;
  for (let n = 1; n <= 6; n++) assert.equal(de(n), PRESUPUESTO_INTERVALOS);
  for (const n of [7, 8]) {
    assert.ok(Number.isInteger(de(n)));
    assert.ok(de(n) * n <= PRESUPUESTO_INTERVALOS * 6 && de(n) * n > PRESUPUESTO_INTERVALOS * 6 - n);
  }
  // Y una calle de 8 muy atrasada llega igual, en más llamadas.
  const { almacen, id, unir, sync } = await calleCon(0);
  for (const u of ['b', 'c', 'd', 'e', 'f', 'g', 'h']) await unir(u);
  const guardada = almacen.calles.get(id).estado;
  const inicio = guardada.intervalo;
  guardada.locales[1].abiertoHasta = inicio + 10000;
  const lejos = T0 + ms(5000);
  const primera = await sync('ana', lejos);
  assert.equal(primera.pendiente, true);
  assert.equal(primera.estado.intervalo, inicio + de(8));
  const segunda = await sync('ana', lejos);
  assert.equal(segunda.pendiente, false);
  assert.equal(segunda.estado.intervalo, inicio + 5000);
});

// ---------- Demanda y determinismo ----------

/** Una calle de n locales de persona iguales, sin vecinos automáticos. */
function calleDeIguales(n, semilla = 5) {
  const e = crearEstado({ semilla, nombre: 'Local 0', ahoraMs: EPOCA_MS, bots: 0 });
  const molde = structuredClone(e.locales[0]);
  while (e.locales.length < n) e.locales.push({ ...structuredClone(molde), nombre: `Local ${e.locales.length}` });
  return e;
}

test('demanda: cada local trae sus paseantes, así que con 8 toca a los mismos clientes que con 6', () => {
  const porLocal = (n) => {
    const { estado } = avanzar(calleDeIguales(n), calleDeIguales(n).intervalo + 4 * INTERVALOS_POR_DIA);
    return estado.locales.reduce((s, l) => s + l.stats.clientesTotales, 0) / n;
  };
  const seis = porLocal(6);
  assert.ok(seis > 0);
  for (const n of [7, 8]) {
    const x = porLocal(n);
    assert.ok(Math.abs(x / seis - 1) < 0.05, `con ${n}: ${x.toFixed(1)} por local; con 6: ${seis.toFixed(1)}`);
  }
});

test('determinismo con 8 locales: de una vez, a trozos y guardando por medio, lo mismo', () => {
  const inicio = () => fijarLocales(crearEstado({ semilla: 9, nombre: 'Ana', ahoraMs: EPOCA_MS, bots: 5 }), 8);
  const fin = inicio().intervalo + 2 * INTERVALOS_POR_DIA;
  const uno = avanzar(inicio(), fin).estado;
  let e = inicio();
  for (const paso of [5, 7, 100, 333]) e = JSON.parse(JSON.stringify(avanzar(e, e.intervalo + paso).estado));
  assert.deepEqual(avanzar(e, fin).estado, uno);
});

// ---------- Calle en 3D (sin three.js) ----------

test('3D: los locales van pegados, sin huecos ni solapes, con el tuyo más ancho y una sola vez cada uno', () => {
  for (let n = 1; n <= MAX_LOCALES; n++) {
    for (let jugador = 0; jugador < n; jugador++) {
      const d = disposicionCalle3D(n, jugador);
      assert.deepEqual(d.map((h) => h.indice).sort((a, b) => a - b), Array.from({ length: n }, (_, k) => k));
      let x = 0;
      for (const h of d) {
        assert.ok(Math.abs(h.x0 - x) < 1e-9);
        assert.equal(h.ancho, h.indice === jugador ? ANCHO_JUGADOR : ANCHO_VECINO);
        x += h.ancho;
      }
    }
  }
});

test('3D: hasta 6 locales el encuadre es el de siempre; con más, la cámara y el suelo llegan más lejos', () => {
  for (let n = 1; n <= 6; n++) assert.deepEqual(encuadreCalle(n), { distMax: DIST_MAX, margen: 30, trasera: 20 });
  assert.equal(DIST_MAX, 34);
  const largo = (n) => ANCHO_JUGADOR + ANCHO_VECINO * (n - 1);
  let antes = encuadreCalle(6);
  for (const n of [7, 8]) {
    const c = encuadreCalle(n);
    assert.ok(Math.abs(c.distMax / largo(n) - 34 / largo(6)) < 1e-9, 'se ve la misma parte de la calle');
    assert.ok(c.distMax > antes.distMax && c.margen > antes.margen && c.trasera > antes.trasera);
    antes = c;
  }
  assert.equal(factorLejania(9), 1);
  assert.equal(factorLejania(34), 1);
  assert.ok(factorLejania(encuadreCalle(8).distMax) > 1.3 && factorLejania(encuadreCalle(8).distMax) < 1.35);
});

// ---------- Interfaz y herramienta de desarrollador ----------

test('panel de amigos: dice que caben 8 y ofrece de 0 a 5 vecinos', () => {
  const html = renderAmigos({ sesion: { nombre: 'Ana', email: 'ana@prueba.test' }, calles: [], actual: null, nombreLocal: 'Casa Ana' });
  assert.match(html, /sitio para 8 locales/);
  assert.doesNotMatch(html, /calle llena\)/, 'con 5 vecinos ya no está llena');
  assert.deepEqual([...html.matchAll(/<option value="(\d)"/g)].map((x) => x[1]).sort(), ['0', '1', '2', '3', '4', '5']);
});

test('desarrollador: poner la calle de pruebas a 8 locales y volver a 6', () => {
  const nueva = crearEstado({ semilla: 3, nombre: 'Ana', ahoraMs: EPOCA_MS, bots: 5 });
  const antes = avanzar(nueva, nueva.intervalo + INTERVALOS_POR_DIA).estado;
  const copia = structuredClone(antes);
  const ocho = fijarLocales(antes, 8);
  assert.deepEqual(antes, copia, 'no toca el estado que recibe');
  assert.equal(ocho.locales.length, 8);
  assert.equal(new Set(ocho.locales.map((l) => l.nombre)).size, 8, 'sin nombres repetidos');
  assert.ok(ocho.locales.slice(6).every((l) => l.bot));
  assert.deepEqual(ocho.locales.slice(0, 6), antes.locales);
  const luego = avanzar(ocho, ocho.intervalo + INTERVALOS_POR_DIA).estado;
  const seis = fijarLocales(luego, 6);
  assert.equal(seis.locales.length, 6);
  assert.ok(seis.registro.every((r) => r.local < 6));
  assert.ok(avanzar(seis, seis.intervalo + 50).estado.locales.length === 6);
  for (const mal of [0, 9, 2.5, NaN]) assert.throws(() => fijarLocales(antes, mal));
});
