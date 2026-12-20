// Chat de calle: validación del texto, límite de frecuencia, permisos y que no toca la partida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atender, crearAlmacenMemoria, ESPERA_MENSAJE_MS, MAX_HISTORIAL } from '../servidor/sync.js';
import { limpiarMensaje, MAX_MENSAJE } from '../servidor/textoMensaje.js';
import { EPOCA_MS } from '../js/sim/tiempo.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;

/** Una calle con Ana (creadora) y Beto (se une). */
async function calleDeDos() {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana' }, T0, 1234);
  await atender(almacen, 'beto', { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
  return { almacen, id: c.calle.id };
}
const enviar = (almacen, usuario, calle, texto, t) => atender(almacen, usuario, { op: 'enviarMensaje', calle, texto }, t);
const listar = (almacen, usuario, calle, extra = {}) => atender(almacen, usuario, { op: 'listarMensajes', calle, ...extra }, T0);

test('limpiarMensaje: recorta, junta espacios y quita caracteres de control', () => {
  assert.deepEqual(limpiarMensaje('  hola   mundo \n '), { ok: true, texto: 'hola mundo' });
  assert.deepEqual(limpiarMensaje('uno\ndos\u0000tres\t\tcuatro'), { ok: true, texto: 'uno dos tres cuatro' });
  assert.deepEqual(limpiarMensaje('<b>x</b>'), { ok: true, texto: '<b>x</b>' }); // el HTML no se toca aquí: se escapa al pintarlo
});

test('limpiarMensaje: vacío, no texto y demasiado largo', () => {
  for (const malo of ['', '   ', '\n\t', null, undefined, 42, {}, ['a']]) assert.equal(limpiarMensaje(malo).ok, false, String(malo));
  assert.equal(limpiarMensaje('x'.repeat(MAX_MENSAJE)).ok, true);
  assert.equal(limpiarMensaje('x'.repeat(MAX_MENSAJE + 1)).ok, false);
  // Los caracteres se cuentan como los cuenta Postgres (char_length): un emoji es uno solo.
  assert.equal(limpiarMensaje('😀'.repeat(MAX_MENSAJE)).ok, true);
  assert.equal(limpiarMensaje('😀'.repeat(MAX_MENSAJE + 1)).ok, false);
  assert.equal(limpiarMensaje('\ud800 suelto').ok, false, 'un sustituto suelto no es texto válido');
  // El recorte va antes de contar: 280 letras con espacios alrededor valen.
  assert.equal(limpiarMensaje(`  ${'y'.repeat(MAX_MENSAJE)}  `).ok, true);
});

test('enviar un mensaje: lo guarda y lo ven los dos miembros', async () => {
  const { almacen, id } = await calleDeDos();
  const r = await enviar(almacen, 'ana', id, '  Hola, vecino  ', T0 + 5000);
  assert.equal(r.ok, true);
  assert.equal(r.mensaje.texto, 'Hola, vecino');
  assert.equal(r.mensaje.mio, true);
  assert.equal(r.mensaje.indice, 0);
  assert.equal(r.mensaje.creado, T0 + 5000);
  const deBeto = await listar(almacen, 'beto', id);
  assert.equal(deBeto.mensajes.length, 1);
  assert.equal(deBeto.mensajes[0].texto, 'Hola, vecino');
  assert.equal(deBeto.mensajes[0].mio, false, 'para Beto, el mensaje es de otro');
  assert.equal((await listar(almacen, 'ana', id)).mensajes[0].mio, true);
  // Nadie ve ids de usuario.
  assert.ok(!JSON.stringify(deBeto).includes('"usuario"'));
});

test('validación en el servidor: vacío, largo y no texto se rechazan con 400', async () => {
  const { almacen, id } = await calleDeDos();
  for (const texto of ['', '   ', undefined, 7, 'x'.repeat(MAX_MENSAJE + 1)]) {
    await assert.rejects(enviar(almacen, 'ana', id, texto, T0), { estadoHttp: 400 });
  }
  assert.equal((await listar(almacen, 'ana', id)).mensajes.length, 0, 'lo rechazado no se guarda');
  assert.equal((await enviar(almacen, 'ana', id, 'x'.repeat(MAX_MENSAJE), T0)).ok, true);
  await assert.rejects(atender(almacen, 'ana', { op: 'enviarMensaje', texto: 'hola' }, T0), { estadoHttp: 400 }); // sin calle
});

test('solo los miembros escriben y leen; sin sesión, 401', async () => {
  const { almacen, id } = await calleDeDos();
  await assert.rejects(enviar(almacen, 'cris', id, 'me cuelo', T0), { estadoHttp: 403 });
  await assert.rejects(listar(almacen, 'cris', id), { estadoHttp: 403 });
  await assert.rejects(enviar(almacen, 'ana', 'calle-que-no-existe', 'hola', T0), { estadoHttp: 403 });
  await assert.rejects(atender(almacen, null, { op: 'enviarMensaje', calle: id, texto: 'hola' }, T0), { estadoHttp: 401 });
  await assert.rejects(atender(almacen, null, { op: 'listarMensajes', calle: id }, T0), { estadoHttp: 401 });
  assert.equal((await listar(almacen, 'ana', id)).mensajes.length, 0);
});

test('límite de frecuencia: un mensaje por segundo y usuario', async () => {
  const { almacen, id } = await calleDeDos();
  await enviar(almacen, 'ana', id, 'uno', T0);
  await assert.rejects(enviar(almacen, 'ana', id, 'dos', T0 + 500), (e) => e.estadoHttp === 429 && e.message === 'Vas muy rápido, espera un momento.');
  await assert.rejects(enviar(almacen, 'ana', id, 'dos', T0 + ESPERA_MENSAJE_MS - 1), { estadoHttp: 429 });
  // El rechazado no cuenta como mensaje ni reinicia la espera.
  assert.equal((await enviar(almacen, 'ana', id, 'dos', T0 + ESPERA_MENSAJE_MS)).ok, true);
  // Beto tiene su propio contador.
  assert.equal((await enviar(almacen, 'beto', id, 'hola', T0 + 10)).ok, true);
  assert.deepEqual((await listar(almacen, 'ana', id)).mensajes.map((m) => m.texto), ['uno', 'dos', 'hola']);
});

test('listar: los últimos 100 por defecto, y solo los nuevos con «desde»', async () => {
  const { almacen, id } = await calleDeDos();
  for (let n = 1; n <= 130; n++) await enviar(almacen, n % 2 ? 'ana' : 'beto', id, `mensaje ${n}`, T0 + n * 2000);
  const todos = (await listar(almacen, 'ana', id)).mensajes;
  assert.equal(MAX_HISTORIAL, 100);
  assert.equal(todos.length, 100);
  assert.equal(todos[0].texto, 'mensaje 31');
  assert.equal(todos[99].texto, 'mensaje 130');
  assert.deepEqual(todos.map((m) => m.id), [...todos.map((m) => m.id)].sort((a, b) => a - b), 'del más viejo al más nuevo');
  const nuevos = (await listar(almacen, 'ana', id, { desde: todos[96].id })).mensajes;
  assert.deepEqual(nuevos.map((m) => m.texto), ['mensaje 128', 'mensaje 129', 'mensaje 130']);
  assert.equal((await listar(almacen, 'ana', id, { desde: todos[99].id })).mensajes.length, 0);
  assert.equal((await listar(almacen, 'ana', id, { limite: 5 })).mensajes.length, 5);
  for (const malo of [{ desde: -1 }, { desde: 1.5 }, { desde: 'x' }, { limite: 0 }, { limite: 101 }, { limite: 'x' }]) {
    await assert.rejects(listar(almacen, 'ana', id, malo), { estadoHttp: 400 }, JSON.stringify(malo));
  }
});

test('el chat no toca la partida: ni el estado ni su versión cambian', async () => {
  const { almacen, id } = await calleDeDos();
  const antes = structuredClone({ version: almacen.calles.get(id).version, estado: almacen.calles.get(id).estado });
  await enviar(almacen, 'ana', id, 'hola', T0 + 1);
  await enviar(almacen, 'beto', id, 'buenas', T0 + 2);
  await listar(almacen, 'ana', id);
  assert.deepEqual({ version: almacen.calles.get(id).version, estado: almacen.calles.get(id).estado }, antes);
  assert.equal(almacen.calles.get(id).acciones.length, 0, 'no se registran como acciones de la partida');
});

test('una acción de chat no se acepta como acción de simulación (y no se guarda ningún mensaje)', async () => {
  const { almacen, id } = await calleDeDos();
  const intervalo = almacen.calles.get(id).estado.intervalo;
  const r = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo, accion: { tipo: 'enviarMensaje', texto: 'colado' } },
    { intervalo, accion: { tipo: 'listarMensajes' } },
  ] }, T0 + 10);
  assert.equal(r.ok, true);
  assert.equal(r.rechazadas.length, 2, 'las dos se rechazan como acciones desconocidas');
  assert.equal((await listar(almacen, 'ana', id)).mensajes.length, 0);
});
