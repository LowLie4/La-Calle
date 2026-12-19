// Partida en línea del navegador (js/red/enLinea.js) contra el servidor de verdad (servidor/sync.js) en memoria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { crearPartidaEnLinea, PREFIJO_CACHE } from '../js/red/enLinea.js';
import { avanzar } from '../js/sim/estado.js';
import { aplicarAccion } from '../js/sim/acciones.js';
import { EPOCA_MS, MS_POR_INTERVALO, intervaloDesdeMs } from '../js/sim/tiempo.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;

function almacenNavegador() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), mapa: m };
}

async function preparar() {
  const servidor = crearAlmacenMemoria();
  const reloj = { ahora: T0 };
  const c = await atender(servidor, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana' }, T0, 77);
  const llamadas = [];
  const llamar = async (p) => {
    llamadas.push(p);
    try { return await atender(servidor, 'ana', structuredClone(p), reloj.ahora); } catch (e) { return { ok: false, error: e.message, estadoHttp: e.estadoHttp }; }
  };
  const partida = crearPartidaEnLinea({ calle: c.calle, llamar, almacen: almacenNavegador() });
  return { servidor, reloj, c, llamar, llamadas, partida, estado: c.estado };
}

/** Lo que hace la página: pone el estado al día y aplica la acción, apuntándola en la cola. */
function jugar(partida, estado, hastaMs, accion) {
  let e = avanzar(estado, intervaloDesdeMs(hastaMs)).estado;
  const r = aplicarAccion(e, accion);
  assert.equal(r.ok, true, r.error);
  partida.anotar(e.intervalo, accion);
  return r.estado;
}

test('la acción predicha llega al servidor y el estado del navegador acaba igual que el suyo', async () => {
  const { partida, reloj, servidor, c, estado: inicial } = await preparar();
  reloj.ahora = T0 + 40 * MS_POR_INTERVALO;
  const estado = jugar(partida, inicial, reloj.ahora, { tipo: 'comprarMejora', id: 'rotulo' });
  assert.equal(partida.info().pendientes, 1);
  const r = await partida.sincronizar();
  assert.equal(r.ok, true);
  assert.deepEqual(r.rechazadas, []);
  assert.equal(partida.info().pendientes, 0);
  assert.equal(r.estado.locales[0].niveles.rotulo, 1);
  const enServidor = (await servidor.leerEstado(c.calle.id)).estado;
  assert.deepEqual({ ...r.estado, jugador: 0 }, { ...enServidor, jugador: 0 });
  assert.equal(r.estado.locales[0].dinero, estado.locales[0].dinero); // la predicción acertó
  assert.equal(r.aceptadas, 1, 'cuenta las acciones aceptadas (para avisar a los vecinos)');
  // Quién está conectado: la hora del servidor pasada al reloj del navegador.
  const [yo] = partida.miembros();
  assert.equal(yo.indice, 0);
  assert.ok(Math.abs(yo.ultimaConexion - Date.now()) < 5000, 'recién conectado según el reloj de este navegador');
  const r2 = await partida.sincronizar();
  assert.equal(r2.aceptadas, 0);
});

test('las acciones hechas mientras la petición va y vuelve no se pierden', async () => {
  const { partida, reloj, servidor, c, estado: inicial } = await preparar();
  reloj.ahora = T0 + 20 * MS_POR_INTERVALO;
  const estado = jugar(partida, inicial, reloj.ahora, { tipo: 'comprarMejora', id: 'rotulo' });
  let soltar;
  const parada = new Promise((res) => { soltar = res; });
  const llamarLento = async (p) => { await parada; return atender(servidor, 'ana', structuredClone(p), reloj.ahora); };
  const lenta = crearPartidaEnLinea({ calle: c.calle, llamar: llamarLento, almacen: almacenNavegador() });
  lenta.anotar(estado.intervalo, { tipo: 'comprarMejora', id: 'rotulo' });
  const enCurso = lenta.sincronizar();
  lenta.anotar(estado.intervalo, { tipo: 'renombrar', nombre: 'Casa Ana II' }); // mientras tanto
  soltar();
  const r = await enCurso;
  assert.equal(r.ok, true);
  assert.equal(r.estado.locales[0].niveles.rotulo, 1);
  assert.equal(r.estado.locales[0].nombre, 'Casa Ana II'); // reaplicada sobre el estado del servidor
  assert.equal(lenta.info().pendientes, 1);
  const r2 = await lenta.sincronizar();
  assert.equal(r2.estado.locales[0].nombre, 'Casa Ana II');
  assert.equal(lenta.info().pendientes, 0);
  assert.equal((await servidor.leerEstado(c.calle.id)).estado.locales[0].nombre, 'Casa Ana II');
});

test('si el servidor rechaza una acción, manda él y se cuenta el motivo', async () => {
  const { partida, reloj, estado } = await preparar();
  reloj.ahora = T0 + 10 * MS_POR_INTERVALO;
  // El navegador se ha inventado dinero: la compra que «predice» no la puede pagar de verdad.
  const trampa = structuredClone(estado);
  trampa.locales[0].dinero = 10_000_000;
  jugar(partida, trampa, reloj.ahora, { tipo: 'comprarMejora', id: 'ampliacion' });
  const r = await partida.sincronizar();
  assert.equal(r.ok, true);
  assert.equal(r.rechazadas.length, 1);
  assert.equal(r.rechazadas[0].accion.id, 'ampliacion');
  assert.match(r.rechazadas[0].motivo, /\S/);
  assert.equal(r.estado.locales[0].niveles.ampliacion ?? 0, 0);
  assert.ok(r.estado.locales[0].dinero < 10_000_000);
});

test('sin servidor (o sin sesión) la cola se queda para luego y se guarda en el navegador', async () => {
  const { c, estado } = await preparar();
  const almacen = almacenNavegador();
  const partida = crearPartidaEnLinea({ calle: c.calle, llamar: async () => ({ ok: false, error: 'Sin conexión con el servidor.', sinRed: true }), almacen });
  partida.anotar(estado.intervalo, { tipo: 'renombrar', nombre: 'Otra' });
  const r = await partida.sincronizar();
  assert.equal(r.ok, false);
  assert.equal(r.sinRed, true);
  assert.equal(partida.info().pendientes, 1);
  partida.guardar(estado);
  assert.ok(almacen.mapa.has(PREFIJO_CACHE + c.calle.id));
  assert.equal(almacen.mapa.has('la-calle:partida'), false); // la partida en solitario no se toca
  const otra = crearPartidaEnLinea({ calle: c.calle, llamar: async () => ({ ok: false }), almacen });
  assert.deepEqual(otra.cargar().locales[0].nombre, estado.locales[0].nombre);
  assert.equal(otra.info().pendientes, 1);
});

test('una cola de más de 60 acciones se manda en varias vueltas', async () => {
  const { partida, reloj, llamadas, estado } = await preparar();
  reloj.ahora = T0 + 5 * MS_POR_INTERVALO;
  for (let k = 0; k < 75; k++) partida.anotar(estado.intervalo, { tipo: 'renombrar', nombre: `Casa ${k}` });
  const vueltas = [];
  const r = await partida.sincronizar((v) => vueltas.push(v));
  assert.equal(r.ok, true);
  assert.equal(llamadas.length, 2);
  assert.deepEqual(vueltas, [1]);
  assert.equal(r.estado.locales[0].nombre, 'Casa 74');
  assert.equal(partida.info().pendientes, 0);
});
