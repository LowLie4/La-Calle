// Servidor de las calles con amigos (servidor/sync.js) con el almacén en memoria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  atender, crearAlmacenMemoria, procesar, ErrorServidor, MAX_ACCIONES, MAX_LOCALES, nuevoCodigo, normalizarCodigo, huecoLibre,
} from '../servidor/sync.js';
import { avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { aplicarAccion, costeMejora } from '../js/sim/acciones.js';
import { EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_HORA_REAL } from '../js/sim/tiempo.js';
import { limiteIntervalos } from '../js/sim/sinConexion.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000; // un día cualquiera a mediodía (hora real)
const ms = (intervalos) => intervalos * MS_POR_INTERVALO;
const intervaloDe = (t) => Math.floor((t - EPOCA_MS) / MS_POR_INTERVALO);

async function calleNueva(almacen = crearAlmacenMemoria()) {
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana' }, T0, 1234);
  return { almacen, r, id: r.calle.id };
}

test('crear una calle: tú en el hueco 0, cinco bots y un código de invitación', async () => {
  const { r, almacen } = await calleNueva();
  assert.equal(r.ok, true);
  assert.equal(r.calle.indice, 0);
  assert.match(r.calle.codigo, /^[A-Z2-9]{6}$/);
  assert.equal(r.estado.locales.length, 6);
  assert.equal(r.estado.locales[0].nombre, 'Casa Ana');
  assert.equal(r.estado.locales.filter((l) => l.bot).length, 5);
  assert.ok(r.estado.locales[0].abiertoHasta > r.estado.intervalo);
  assert.deepEqual(await atender(almacen, 'ana', { op: 'calles' }, T0), { ok: true, calles: [{ ...r.calle, nombre: 'Calle Mayor' }] });
});

test('unirse con el código: la calle crece con el amigo, que empieza de cero', async () => {
  const { almacen, r, id } = await calleNueva();
  const t = T0 + ms(300);
  const u = await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo.toLowerCase(), nombreLocal: 'Bar Beto' }, t);
  assert.equal(u.calle.indice, 6, 'se pone al final: hay sitio para 8');
  assert.equal(u.estado.locales.filter((l) => l.bot).length, 5);
  const mio = u.estado.locales[u.calle.indice];
  assert.equal(mio.nombre, 'Bar Beto');
  assert.equal(mio.bot, undefined);
  assert.equal(mio.dinero, 2000);
  assert.equal(u.estado.jugador, u.calle.indice);
  assert.equal(u.estado.intervalo, intervaloDe(t));
  assert.ok(u.estado.registro.some((x) => x.tipo === 'llegada' && x.local === u.calle.indice));
  // Unirse dos veces no ocupa otro hueco.
  const otra = await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Bar Beto' }, t);
  assert.equal(otra.calle.indice, u.calle.indice);
  assert.equal((await almacen.miembros(id)).length, 2);
  await assert.rejects(atender(almacen, 'cris', { op: 'unirse', codigo: 'NOEXIS', nombreLocal: 'X' }, t), { estadoHttp: 404 });
});

test('la calle se llena: con ocho personas no cabe nadie más', async () => {
  const { almacen, r } = await calleNueva();
  for (const u of ['b', 'c', 'd', 'e', 'f', 'g', 'h']) await atender(almacen, u, { op: 'unirse', codigo: r.calle.codigo, nombreLocal: `Local ${u}` }, T0);
  await assert.rejects(atender(almacen, 'i', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'I' }, T0), { estadoHttp: 409 });
});

test('vecinos automáticos al crear: de 0 a 5; la calle crece con cada amigo hasta 8 y luego ocupa bots', async () => {
  const almacen = crearAlmacenMemoria();
  for (const bots of [-1, 6, 2.5, 'muchos']) {
    await assert.rejects(atender(almacen, 'ana', { op: 'crear', nombreCalle: 'X', nombreLocal: 'Y', bots }, T0), { estadoHttp: 400 });
  }
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Corta', nombreLocal: 'Casa Ana', bots: 2 }, T0, 77);
  assert.equal(r.estado.locales.length, 3);
  assert.equal(r.estado.locales.filter((l) => l.bot).length, 2);
  assert.equal(MAX_LOCALES, 8);
  // Los cinco primeros amigos amplían la calle (sitios del 3 al 7); los bots siguen ahí.
  const indices = [];
  for (const [n, u] of ['beto', 'cris', 'dani', 'eli', 'fran'].entries()) {
    const x = await atender(almacen, u, { op: 'unirse', codigo: r.calle.codigo, nombreLocal: `Local ${u}` }, T0 + ms(n + 1));
    indices.push(x.calle.indice);
    assert.equal(x.estado.locales[x.calle.indice].nombre, `Local ${u}`);
    assert.equal(x.estado.locales[x.calle.indice].dinero, 2000);
  }
  assert.deepEqual(indices, [3, 4, 5, 6, 7]);
  // Con la calle llena (8 locales), el siguiente ocupa el sitio de un bot; después, ya no cabe nadie.
  const e = await atender(almacen, 'eva', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Casa Eva' }, T0 + ms(7));
  assert.ok([1, 2].includes(e.calle.indice));
  assert.equal(e.estado.locales.length, 8);
  await atender(almacen, 'fede', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Casa Fede' }, T0 + ms(8));
  await assert.rejects(atender(almacen, 'gus', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'G' }, T0 + ms(9)), { estadoHttp: 409 });
  // Sin vecinos automáticos: una calle de un solo local que también acepta amigos.
  const sola = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Sola', nombreLocal: 'Casa Ana', bots: 0 }, T0, 5);
  assert.equal(sola.estado.locales.length, 1);
  const b = await atender(almacen, 'beto', { op: 'unirse', codigo: sola.calle.codigo, nombreLocal: 'Bar Beto' }, T0 + ms(3));
  assert.equal(b.calle.indice, 1);
  assert.equal(b.estado.locales[1].nombre, 'Bar Beto');
  assert.equal(b.estado.locales.length, 2);
});

test('dos amigos se unen a la vez: si el segundo sincroniza antes, el sitio del primero lo guarda un bot provisional', async () => {
  const almacen = crearAlmacenMemoria();
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 0 }, T0, 9);
  const estado = (await almacen.leerEstado(r.calle.id)).estado;
  assert.equal(huecoLibre(estado, new Set([0])), 1);
  assert.equal(huecoLibre(estado, new Set([0, 1])), 2, 'un miembro sin local todavía también ocupa su sitio');
  // Beto y Cris entran como miembros (1 y 2), pero solo Cris sincroniza.
  await almacen.anadirMiembro(r.calle.id, 'beto', 1);
  await almacen.anadirMiembro(r.calle.id, 'cris', 2);
  const c = await atender(almacen, 'cris', { op: 'sincronizar', calle: r.calle.id, acciones: [] }, T0 + ms(1));
  assert.equal(c.estado.locales.length, 3);
  assert.ok(c.estado.locales[1].bot, 'provisional');
  assert.equal(c.estado.locales[2].bot, undefined);
  const b = await atender(almacen, 'beto', { op: 'sincronizar', calle: r.calle.id, acciones: [] }, T0 + ms(2));
  assert.equal(b.estado.locales[1].bot, undefined, 'Beto sustituye al bot provisional');
  assert.equal(b.estado.locales.length, 3);
});

test('quién está conectado: cada sincronización apunta la hora y se devuelve la lista de miembros', async () => {
  const { almacen, id, r } = await calleNueva();
  assert.deepEqual(r.miembros, [{ indice: 0, nombre: null, ultimaConexion: T0 }]);
  assert.equal(r.horaServidor, T0);
  const u = await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Bar Beto' }, T0 + ms(4));
  assert.deepEqual(u.miembros.map((m) => [m.indice, m.ultimaConexion]), [[0, T0], [u.calle.indice, T0 + ms(4)]]);
  assert.ok(u.miembros.every((m) => !('usuario' in m)), 'no se enseñan los ids de usuario');
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [] }, T0 + ms(9));
  assert.equal(s.miembros.find((m) => m.indice === 0).ultimaConexion, T0 + ms(9));
  assert.equal(s.horaServidor, T0 + ms(9));
  // Un intruso no deja huella.
  await assert.rejects(atender(almacen, 'intruso', { op: 'sincronizar', calle: id, acciones: [] }, T0), { estadoHttp: 403 });
  assert.equal((await almacen.miembros(id)).length, 2);
});

test('sincronizar: las acciones válidas se aplican y las imposibles se rechazan', async () => {
  const { almacen, id, r } = await calleNueva();
  const i = r.estado.intervalo;
  const s = await atender(almacen, 'ana', {
    op: 'sincronizar', calle: id, acciones: [
      { intervalo: i + 1, accion: { tipo: 'comprarMejora', id: 'rotulo' } },
      { intervalo: i + 2, accion: { tipo: 'comprarMejora', id: 'ampliacion' } }, // cuesta 200 monedas: no hay
      { intervalo: i + 3, accion: { tipo: 'darmeDinero', cantidad: 1e9 } },
    ],
  }, T0 + ms(10));
  assert.equal(s.estado.locales[0].niveles.rotulo, 1);
  assert.equal(s.estado.locales[0].niveles.ampliacion, 0);
  assert.deepEqual(s.rechazadas.map((x) => x.n), [1, 2]);
  assert.match(s.rechazadas[0].motivo, /dinero/);
  assert.equal(s.version, 2);
  const guardadas = almacen.calles.get(id).acciones;
  assert.deepEqual(guardadas.map((a) => a.aceptada), [true, false, false]);
  assert.ok(s.estado.registro.some((x) => x.tipo === 'mejora' && x.id === 'rotulo' && x.local === 0), 'tus compras salen en el registro de la calle');
});

test('no se puede jugar en una calle ajena ni mandar basura', async () => {
  const { almacen, id } = await calleNueva();
  await assert.rejects(atender(almacen, 'intruso', { op: 'sincronizar', calle: id, acciones: [] }, T0), { estadoHttp: 403 });
  await assert.rejects(atender(almacen, null, { op: 'calles' }, T0), { estadoHttp: 401 });
  await assert.rejects(atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: 'x' }, T0), { estadoHttp: 400 });
  await assert.rejects(atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [{ intervalo: 1.5, accion: { tipo: 'x' } }] }, T0), { estadoHttp: 400 });
  const muchas = Array.from({ length: MAX_ACCIONES + 1 }, () => ({ intervalo: 1, accion: { tipo: 'renombrar', nombre: 'x' } }));
  await assert.rejects(atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: muchas }, T0), { estadoHttp: 400 });
  await assert.rejects(atender(almacen, 'ana', { op: 'borrarTodo' }, T0), ErrorServidor);
  await assert.rejects(atender(almacen, 'ana', { op: 'crear', nombreCalle: '', nombreLocal: 'x' }, T0), { estadoHttp: 400 });
});

test('el servidor coincide con el navegador: mismas acciones, mismo resultado', async () => {
  const { almacen, id, r } = await calleNueva();
  const i = r.estado.intervalo;
  const acciones = [
    { intervalo: i + 5, accion: { tipo: 'comprarMejora', id: 'rotulo' } },
    { intervalo: i + 40, accion: { tipo: 'fijarPrecio', plato: Object.keys(r.estado.locales[0].platos)[0], precio: 300 } },
  ];
  // El navegador: simula y aplica cada acción en su intervalo.
  let local = r.estado;
  for (const a of acciones) {
    local = avanzar(local, a.intervalo).estado;
    const x = aplicarAccion(local, a.accion);
    assert.equal(x.ok, true, x.error);
    local = x.estado;
  }
  local = avanzar(local, i + 100).estado;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones }, EPOCA_MS + ms(i + 100));
  // Hasta cuándo abre y cuenta como presente lo marca el servidor (marcarPresencia); el resto, igual.
  const sinCierre = (e) => JSON.stringify(e.locales.map(({ abiertoHasta, presenteHasta, ...resto }) => resto));
  assert.equal(sinCierre(s.estado), sinCierre(local));
});

test('acciones del pasado o del futuro se aplican en el intervalo del servidor o en el de ahora', async () => {
  const { almacen, id, r } = await calleNueva();
  const ahora = r.estado.intervalo + 20;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: ahora + 5000, accion: { tipo: 'renombrar', nombre: 'Del futuro' } },
    { intervalo: r.estado.intervalo - 9000, accion: { tipo: 'renombrar', nombre: 'Del pasado' } },
  ] }, EPOCA_MS + ms(ahora));
  assert.deepEqual(s.rechazadas, []);
  assert.equal(s.estado.locales[0].nombre, 'Del futuro', 'se aplican en orden: la del pasado primero');
  assert.equal(s.estado.intervalo, ahora, 'nunca se simula más allá de ahora');
});

test('dos jugadores a la vez: si otro guarda antes, se relee y se reintenta sin perder nada', async () => {
  const { almacen, id, r } = await calleNueva();
  await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
  // El almacén falla la primera escritura de Ana (como si Beto hubiera guardado justo antes).
  const guardarReal = almacen.guardarEstado;
  let fallos = 1;
  almacen.guardarEstado = async (...args) => {
    if (fallos-- > 0) {
      await atender({ ...almacen, guardarEstado: guardarReal }, 'beto', { op: 'sincronizar', calle: id,
        acciones: [{ intervalo: 0, accion: { tipo: 'renombrar', nombre: 'Bar de Beto' } }] }, T0 + ms(2));
      return false;
    }
    return guardarReal(...args);
  };
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id,
    acciones: [{ intervalo: 0, accion: { tipo: 'renombrar', nombre: 'Casa de Ana' } }] }, T0 + ms(3));
  const beto = (await almacen.miembro(id, 'beto')).indice;
  assert.equal(s.estado.locales[0].nombre, 'Casa de Ana');
  assert.equal(s.estado.locales[beto].nombre, 'Bar de Beto');
});

test('el local de quien no vuelve cierra al pasar su límite; si nadie vuelve, la calle duerme', async () => {
  const { almacen, id, r } = await calleNueva();
  const limite = limiteIntervalos(r.estado.locales[0]);
  const lejos = T0 + ms(limite * 3);
  const t0 = performance.now();
  let s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [] }, lejos);
  while (s.pendiente) s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [] }, lejos);
  const tiempo = performance.now() - t0;
  assert.equal(s.estado.intervalo, intervaloDe(lejos));
  const hoy = s.estado.locales[0].stats;
  assert.ok(hoy.clientesTotales > 0, 'mientras estaba abierto tuvo clientes');
  // Al volver, el local vuelve a abrir desde ahora.
  assert.ok(s.estado.locales[0].abiertoHasta >= intervaloDe(lejos) + limite);
  assert.ok(tiempo < 5000, `ponerse al día no tarda demasiado (${Math.round(tiempo)} ms)`);
});

test('ponerse al día va por tramos: una calle muy atrasada responde «pendiente» hasta llegar', async () => {
  const { almacen, id, r } = await calleNueva();
  await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
  // Beto deja su local abierto mucho tiempo (como si tuviera un límite enorme).
  const c = almacen.calles.get(id);
  const beto = (await almacen.miembro(id, 'beto')).indice;
  c.estado.locales[beto].abiertoHasta = c.estado.intervalo + 12 * INTERVALOS_POR_HORA_REAL;
  const t = T0 + ms(12 * INTERVALOS_POR_HORA_REAL);
  const primera = await atender(almacen, 'ana', { op: 'sincronizar', calle: id,
    acciones: [{ intervalo: intervaloDe(t), accion: { tipo: 'renombrar', nombre: 'Ana vuelve' } }] }, t);
  assert.equal(primera.pendiente, true);
  assert.deepEqual(primera.noProcesadas, [0], 'la acción queda para el siguiente envío');
  let s = primera;
  let vueltas = 0;
  while (s.pendiente && vueltas++ < 10) {
    s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id,
      acciones: [{ intervalo: intervaloDe(t), accion: { tipo: 'renombrar', nombre: 'Ana vuelve' } }] }, t);
  }
  assert.equal(s.pendiente, false);
  assert.equal(s.estado.locales[0].nombre, 'Ana vuelve');
  assert.equal(s.estado.intervalo, intervaloDe(t));
});

test('procesar respeta el presupuesto de intervalos por llamada', async () => {
  const { r } = await calleNueva();
  const estado = structuredClone(r.estado);
  const presupuesto = { restante: 50 };
  const x = procesar(estado, 0, [], estado.intervalo + 200, presupuesto);
  assert.equal(x.pendiente, true);
  assert.equal(x.estado.intervalo, r.estado.intervalo + 50);
  assert.equal(presupuesto.restante, 0);
});

test('códigos de invitación: 6 letras sin confusiones y se normalizan al escribirlos', () => {
  const c = nuevoCodigo();
  assert.match(c, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(normalizarCodigo(' ab-c 12x '), 'ABC12X');
  assert.equal(costeMejora('rotulo', 0) > 0, true);
});

test('subir de categoría en línea: rechazado sin las misiones; con ellas, sube y el local sigue abierto', async () => {
  const { cumplirMisiones } = await import('./ayudas/misiones.js');
  const { almacen, id, r } = await calleNueva();
  const i = r.estado.intervalo;
  // Sin misiones: el servidor lo rechaza aunque el navegador lo pida.
  const s1 = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: i + 1, accion: { tipo: 'subirCategoria' } },
  ] }, T0 + ms(2));
  assert.equal(s1.rechazadas.length, 1);
  assert.match(s1.rechazadas[0].motivo, /misiones/);
  assert.equal(s1.estado.locales[0].categoria, 0);
  // Con las misiones cumplidas (montado a mano en lo guardado), se acepta.
  const guardada = almacen.calles.get(id);
  cumplirMisiones(guardada.estado.locales[0]);
  const s2 = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: i + 3, accion: { tipo: 'subirCategoria' } },
  ] }, T0 + ms(4));
  assert.deepEqual(s2.rechazadas, []);
  const l = s2.estado.locales[0];
  assert.equal(l.categoria, 1);
  assert.equal(l.nombre, 'Casa Ana');
  assert.equal(l.historial.length, 1);
  assert.ok(Number.isFinite(l.abiertoHasta) && l.abiertoHasta > s2.estado.intervalo, 'conserva hasta cuándo abre');
  assert.ok(s2.estado.registro.some((x) => x.tipo === 'categoria' && x.id === 'casa_comidas' && x.local === 0));
  // Subir otra vez enseguida no se puede: las misiones de la casa de comidas están por hacer.
  const s3 = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: i + 5, accion: { tipo: 'subirCategoria' } },
  ] }, T0 + ms(200));
  assert.equal(s3.rechazadas.length, 1);
  assert.equal(s3.estado.locales[0].categoria, 1);
  assert.ok(s3.estado.locales[0].stats.clientesTotales > 0, 'el local nuevo atiende clientes');
});

test('una calle guardada en v3 se migra al leerla y se puede subir de categoría', async () => {
  const { cumplirMisiones } = await import('./ayudas/misiones.js');
  const { almacen, id, r } = await calleNueva();
  const guardada = almacen.calles.get(id);
  guardada.estado.version = 3;
  for (const l of guardada.estado.locales) { delete l.categoria; delete l.records; delete l.historial; }
  const s1 = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [] }, T0 + ms(2));
  assert.equal(s1.estado.version, VERSION_ESTADO);
  assert.ok(s1.estado.locales.every((l) => l.categoria === 0 && Array.isArray(l.historial) && l.records));
  cumplirMisiones(almacen.calles.get(id).estado.locales[0]);
  const s2 = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: r.estado.intervalo + 3, accion: { tipo: 'subirCategoria' } },
  ] }, T0 + ms(4));
  assert.deepEqual(s2.rechazadas, []);
  assert.equal(s2.estado.locales[0].categoria, 1);
});

test('el servidor también respeta el máximo de la categoría al reaplicar las compras', async () => {
  const { maxMejora } = await import('../js/sim/local.js');
  const { almacen, id, r } = await calleNueva();
  const guardada = almacen.calles.get(id);
  const l = guardada.estado.locales[0];
  l.dinero = 1e9;
  const max = maxMejora('camarero', l);
  l.niveles.camarero = max - 1;
  const i = r.estado.intervalo;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: i + 1, accion: { tipo: 'comprarMejora', id: 'camarero' } },
    { intervalo: i + 2, accion: { tipo: 'comprarMejora', id: 'camarero' } },
    { intervalo: i + 3, accion: { tipo: 'comprarMejora', id: 'jefe' } },
  ] }, T0 + ms(5));
  assert.equal(s.estado.locales[0].niveles.camarero, max);
  assert.equal(s.estado.locales[0].niveles.jefe, 0);
  assert.deepEqual(s.rechazadas.map((x) => x.motivo), ['Ya está al máximo de esta categoría.', 'Ya está al máximo de esta categoría.']);
});
