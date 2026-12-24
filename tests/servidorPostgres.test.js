// El servidor contra un Postgres de verdad (con las migraciones aplicadas). Solo corre si hay BD_PRUEBA,
// por ejemplo con: BD_PRUEBA=postgres://postgres:prueba@localhost:54329/prueba npm test
// (herramientas/probar-bd.sh prepara la base de datos en Docker).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atender } from '../servidor/sync.js';
import { crearAlmacenPostgres } from '../servidor/almacenPostgres.js';
import { crearAvisador } from '../servidor/avisos.js';
import { TIPOS_AVISO } from '../servidor/textoAviso.js';
import { EPOCA_MS, MS_POR_INTERVALO } from '../js/sim/tiempo.js';

const URL_BD = process.env.BD_PRUEBA;
const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;

test('calles con amigos sobre Postgres: crear, unirse, sincronizar y choques de versión', { skip: !URL_BD && 'sin BD_PRUEBA' }, async () => {
  const { default: postgres } = await import('postgres');
  const sql = postgres(URL_BD, { max: 2, onnotice: () => {} });
  try {
    const [ana, beto] = [crypto.randomUUID(), crypto.randomUUID()];
    await sql`insert into auth.users (id, email) values (${ana}, 'ana@prueba.test'), (${beto}, 'beto@prueba.test')`;
    const almacen = crearAlmacenPostgres(sql);
    const c = await atender(almacen, ana, { op: 'crear', nombreCalle: 'Calle del Sol', nombreLocal: 'Casa Ana' }, T0, 99);
    assert.match(c.calle.codigo, /^[A-Z2-9]{6}$/);
    const u = await atender(almacen, beto, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'Bar Beto' }, T0 + 5 * MS_POR_INTERVALO);
    assert.equal(u.estado.locales[u.calle.indice].nombre, 'Bar Beto');
    // Quién está conectado: la última conexión de cada uno (y el nombre del perfil, si lo hay).
    assert.deepEqual(u.miembros.map((m) => [m.indice, m.ultimaConexion]), [[0, T0], [u.calle.indice, T0 + 5 * MS_POR_INTERVALO]]);
    assert.equal(u.miembros[0].nombre, 'ana');
    const s = await atender(almacen, ana, { op: 'sincronizar', calle: c.calle.id, acciones: [
      { intervalo: c.estado.intervalo + 6, accion: { tipo: 'comprarMejora', id: 'rotulo' } },
      { intervalo: c.estado.intervalo + 6, accion: { tipo: 'comprarMejora', id: 'noExiste' } },
    ] }, T0 + 10 * MS_POR_INTERVALO);
    assert.equal(s.estado.locales[0].niveles.rotulo, 1);
    assert.equal(s.rechazadas.length, 1);
    assert.equal(s.miembros.find((m) => m.indice === 0).ultimaConexion, T0 + 10 * MS_POR_INTERVALO);
    const [{ n }] = await sql`select count(*)::int as n from public.acciones where calle_id = ${c.calle.id}`;
    assert.equal(n, 2);
    // Una calle con dos vecinos automáticos crece cuando llega un amigo.
    const corta = await atender(almacen, ana, { op: 'crear', nombreCalle: 'Calle Corta', nombreLocal: 'Casa Ana', bots: 2 }, T0, 7);
    assert.equal(corta.estado.locales.length, 3);
    const u2 = await atender(almacen, beto, { op: 'unirse', codigo: corta.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
    assert.equal(u2.calle.indice, 3);
    assert.equal(u2.estado.locales.length, 4);
    // Guardar con una versión vieja no pisa nada.
    assert.equal(await almacen.guardarEstado(c.calle.id, s.estado, 1), false);
    const calles = await atender(almacen, beto, { op: 'calles' }, T0);
    assert.deepEqual(calles.calles.map((x) => x.nombre), ['Calle del Sol', 'Calle Corta']);
    // El estado guardado es el que devuelve el servidor (salvo de quién es la vista).
    const [fila] = await sql`select version, estado from public.estados where calle_id = ${c.calle.id}`;
    assert.equal(fila.version, s.version);
    assert.equal(fila.estado.locales[0].niveles.rotulo, 1);
    // Misiones diarias y racha (v5): viajan en el JSON del estado tal cual, y reclamar pasa por el servidor.
    assert.deepEqual(fila.estado.locales[0].diaria, s.estado.locales[0].diaria);
    assert.deepEqual(fila.estado.locales[0].racha, s.estado.locales[0].racha);
    // Reseñas (v6): local.opiniones viaja en el JSON; los vecinos automáticos no llevan.
    assert.ok(fila.estado.locales[0].opiniones);
    assert.deepEqual(fila.estado.locales[0].opiniones, s.estado.locales[0].opiniones);
    assert.ok(fila.estado.locales.filter((l) => l.bot).every((l) => l.opiniones === undefined));
    const conHecha = structuredClone(fila.estado);
    conHecha.locales[0].diaria.misiones[0].hecha = true;
    const resena = { intervalo: s.estado.intervalo - 1, estrellas: 2, causa: 'espera', frase: 7, autor: 3 };
    conHecha.locales[0].opiniones.resenas.push(resena);
    conHecha.locales[0].opiniones.total += 1;
    assert.equal(await almacen.guardarEstado(c.calle.id, conHecha, fila.version), true);
    const dinero = conHecha.locales[0].dinero;
    const rec = await atender(almacen, ana, { op: 'sincronizar', calle: c.calle.id, acciones: [
      { intervalo: s.estado.intervalo, accion: { tipo: 'reclamarDiaria', id: 'd0' } },
      { intervalo: s.estado.intervalo, accion: { tipo: 'reclamarDiaria', id: 'd0' } },
    ] }, T0 + 10 * MS_POR_INTERVALO);
    assert.equal(rec.rechazadas.length, 1);
    assert.equal(rec.estado.locales[0].diaria.misiones[0].reclamada, true);
    assert.ok(rec.estado.locales[0].dinero > dinero);
    assert.deepEqual(rec.estado.locales[0].opiniones.resenas.find((r) => r.frase === 7 && r.autor === 3), resena, 'la reseña guardada sigue ahí');
    const [tras] = await sql`select estado from public.estados where calle_id = ${c.calle.id}`;
    assert.deepEqual(tras.estado.locales[0].opiniones, rec.estado.locales[0].opiniones);
    // Niveles de los muebles (v7): mejorarObjeto se repite en el servidor y el `nivel` viaja en el JSON.
    const [antesMejora] = await sql`select version, estado from public.estados where calle_id = ${c.calle.id}`;
    const conCaja = structuredClone(antesMejora.estado);
    conCaja.locales[0].dinero = 1000000;
    assert.equal(await almacen.guardarEstado(c.calle.id, conCaja, antesMejora.version), true);
    const mej = await atender(almacen, ana, { op: 'sincronizar', calle: c.calle.id, acciones: [
      { intervalo: rec.estado.intervalo, accion: { tipo: 'mejorarObjeto', uid: 3 } },
      { intervalo: rec.estado.intervalo, accion: { tipo: 'mejorarObjeto', uid: 3 } }, // el bar solo llega al nivel 2
    ] }, T0 + 10 * MS_POR_INTERVALO);
    assert.deepEqual(mej.rechazadas.map((x) => x.motivo), ['Ya está al máximo de esta categoría.']);
    const [conNivel] = await sql`select estado from public.estados where calle_id = ${c.calle.id}`;
    assert.equal(conNivel.estado.locales[0].plano.objetos.find((o) => o.uid === 3).nivel, 2);
    assert.deepEqual(conNivel.estado.locales[0].plano, mej.estado.locales[0].plano);
  } finally {
    await sql.end();
  }
});

test('quitar a alguien de la calle sobre Postgres: el estado y el miembro, los dos o ninguno', { skip: !URL_BD && 'sin BD_PRUEBA' }, async () => {
  const { default: postgres } = await import('postgres');
  const sql = postgres(URL_BD, { max: 2, onnotice: () => {} });
  try {
    const [ana, beto, cris] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    await sql`insert into auth.users (id, email) values (${ana}, 'ana-quita@prueba.test'), (${beto}, 'beto-quita@prueba.test'), (${cris}, 'cris-quita@prueba.test')`;
    const almacen = crearAlmacenPostgres(sql);
    const c = await atender(almacen, ana, { op: 'crear', nombreCalle: 'Calle Corta', nombreLocal: 'Casa Ana', bots: 0 }, T0, 3);
    const calle = c.calle.id;
    await atender(almacen, beto, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
    const { version, estado } = await almacen.leerEstado(calle);
    // Con una versión vieja no pasa nada.
    assert.equal(await almacen.quitarMiembro(calle, beto, { ...estado, semilla: 1 }, version - 1), false);
    assert.equal((await almacen.miembro(calle, beto)).indice, 1);
    assert.deepEqual(await almacen.leerEstado(calle), { version, estado });
    const r = await atender(almacen, ana, { op: 'expulsar', calle, objetivo: 1, nombre: 'Bar Beto' }, T0 + 5 * MS_POR_INTERVALO);
    assert.equal(r.version, version + 1);
    assert.ok(r.estado.locales[1].bot);
    assert.deepEqual(r.miembros.map((m) => m.indice), [0]);
    assert.equal(await almacen.miembro(calle, beto), null);
    assert.ok((await almacen.leerEstado(calle)).estado.locales[1].bot);
    await assert.rejects(atender(almacen, beto, { op: 'sincronizar', calle, acciones: [] }, T0 + 6 * MS_POR_INTERVALO), { estadoHttp: 403 });
    // Otra persona entra y se va sola.
    const k = await atender(almacen, cris, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'Bar Cris' }, T0 + 7 * MS_POR_INTERVALO);
    const s = await atender(almacen, cris, { op: 'expulsar', calle, objetivo: k.calle.indice }, T0 + 8 * MS_POR_INTERVALO);
    assert.equal(s.salida, true);
    assert.deepEqual((await atender(almacen, cris, { op: 'calles' }, T0)).calles, []);
  } finally {
    await sql.end();
  }
});

test('chat de calle sobre Postgres: guardar, listar, límite de frecuencia y permisos', { skip: !URL_BD && 'sin BD_PRUEBA' }, async () => {
  const { default: postgres } = await import('postgres');
  const sql = postgres(URL_BD, { max: 2, onnotice: () => {} });
  try {
    const [ana, beto, cris] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    await sql`insert into auth.users (id, email, raw_user_meta_data) values
      (${ana}, 'ana-chat@prueba.test', '{"full_name":"Ana Chat"}'), (${beto}, 'beto-chat@prueba.test', '{}'), (${cris}, 'cris-chat@prueba.test', '{}')`;
    const almacen = crearAlmacenPostgres(sql);
    const c = await atender(almacen, ana, { op: 'crear', nombreCalle: 'Calle del Chat', nombreLocal: 'Casa Ana' }, T0, 5);
    await atender(almacen, beto, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
    const [{ version: versionAntes }] = await sql`select version from public.estados where calle_id = ${c.calle.id}`;
    const e1 = await atender(almacen, ana, { op: 'enviarMensaje', calle: c.calle.id, texto: '  Hola, vecinos <b>x</b> ' }, T0 + 1000);
    assert.equal(e1.mensaje.texto, 'Hola, vecinos <b>x</b>');
    assert.equal(e1.mensaje.nombre, 'Ana Chat');
    assert.equal(e1.mensaje.mio, true);
    assert.equal(typeof e1.mensaje.id, 'number', 'el id bigint llega como número');
    await assert.rejects(atender(almacen, ana, { op: 'enviarMensaje', calle: c.calle.id, texto: 'otra' }, T0 + 1500), { estadoHttp: 429 });
    const e2 = await atender(almacen, beto, { op: 'enviarMensaje', calle: c.calle.id, texto: 'Buenas' }, T0 + 1600);
    assert.equal(e2.mensaje.indice, (await almacen.miembro(c.calle.id, beto)).indice);
    await atender(almacen, ana, { op: 'enviarMensaje', calle: c.calle.id, texto: 'Ya paso un segundo' }, T0 + 2000);
    const lista = await atender(almacen, beto, { op: 'listarMensajes', calle: c.calle.id }, T0 + 3000);
    assert.deepEqual(lista.mensajes.map((m) => [m.texto, m.mio]), [['Hola, vecinos <b>x</b>', false], ['Buenas', true], ['Ya paso un segundo', false]]);
    assert.equal(lista.mensajes[0].nombre, 'Ana Chat', 'el nombre sale del perfil');
    const nuevos = await atender(almacen, beto, { op: 'listarMensajes', calle: c.calle.id, desde: e2.mensaje.id }, T0 + 3000);
    assert.deepEqual(nuevos.mensajes.map((m) => m.texto), ['Ya paso un segundo']);
    await assert.rejects(atender(almacen, cris, { op: 'listarMensajes', calle: c.calle.id }, T0), { estadoHttp: 403 });
    await assert.rejects(atender(almacen, cris, { op: 'enviarMensaje', calle: c.calle.id, texto: 'me cuelo' }, T0 + 9000), { estadoHttp: 403 });
    // La partida no se ha tocado y borrar la calle borra sus mensajes (on delete cascade).
    const [{ version: versionDespues }] = await sql`select version from public.estados where calle_id = ${c.calle.id}`;
    assert.equal(versionDespues, versionAntes);
    const [{ n }] = await sql`select count(*)::int as n from public.mensajes where calle_id = ${c.calle.id}`;
    assert.equal(n, 3);
    await sql`delete from public.calles where id = ${c.calle.id}`;
    const [{ restan }] = await sql`select count(*)::int as restan from public.mensajes where calle_id = ${c.calle.id}`;
    assert.equal(restan, 0);
  } finally {
    await sql.end();
  }
});

test('suscripciones a los avisos sobre Postgres: guardar, reservar sin carreras, enviar y borrar las muertas', { skip: !URL_BD && 'sin BD_PRUEBA' }, async () => {
  const { default: postgres } = await import('postgres');
  const sql = postgres(URL_BD, { max: 3, onnotice: () => {} });
  try {
    const [ana, beto] = [crypto.randomUUID(), crypto.randomUUID()];
    await sql`insert into auth.users (id, email) values (${ana}, 'ana-avisos@prueba.test'), (${beto}, 'beto-avisos@prueba.test')`;
    const almacen = crearAlmacenPostgres(sql);
    const enviados = [];
    const detras = [];
    const fallos = [];
    let codigo = 201;
    const avisador = crearAvisador({
      almacen, publica: 'PUBLICA', segundoPlano: (p) => detras.push(p), alFallar: (e) => fallos.push(e),
      enviar: async (s, contenido) => { enviados.push({ a: s.usuario, endpoint: s.endpoint, ...JSON.parse(contenido) }); return codigo; },
    });
    const pedir = (usuario, peticion, t) => atender(almacen, usuario, peticion, t, 5, avisador);
    const c = await pedir(ana, { op: 'crear', nombreCalle: 'Calle de los Avisos', nombreLocal: 'Casa Ana' }, T0);
    await pedir(beto, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
    const endpoint = `https://fcm.googleapis.com/fcm/send/${beto}`;
    const suscripcion = { endpoint, p256dh: 'B'.padEnd(87, 'A'), auth: 'C'.repeat(22) };
    await pedir(beto, { op: 'guardarSuscripcion', suscripcion, zona: 'Europe/Madrid', silencio: { desde: 1380, hasta: 480 }, apagados: ['alianza'] }, T0);
    const [s] = await almacen.suscripcionesDe([beto, ana]);
    assert.deepEqual({ ...s, id: null }, { id: null, usuario: beto, ...suscripcion, zona: 'Europe/Madrid', silencio: { desde: 1380, hasta: 480 }, apagados: ['alianza'] });
    // Repetirla la actualiza (también para quitar el silencio), sin crear otra.
    await pedir(beto, { op: 'guardarSuscripcion', suscripcion, zona: 'UTC' }, T0 + 1000);
    const suyas = await almacen.suscripcionesDe([beto]);
    assert.deepEqual(suyas.map((x) => [x.id, x.zona, x.silencio, x.apagados]), [[s.id, 'UTC', null, []]]);
    // Reservar es atómico: de varias a la vez, solo una.
    const reservas = await Promise.all([1, 2, 3].map(() => almacen.reservarAviso(s.id, 'broma', T0, 1000)));
    assert.equal(reservas.filter(Boolean).length, 1);
    assert.equal(await almacen.reservarAviso(s.id, 'broma', T0 + 999, 1000), false);
    assert.equal(await almacen.reservarAviso(s.id, 'broma', T0 + 1000, 1000), true);
    // Un mensaje de Ana avisa a Beto, sin su texto.
    await pedir(ana, { op: 'enviarMensaje', calle: c.calle.id, texto: 'secreto' }, T0 + 60000);
    await Promise.all(detras);
    assert.deepEqual(fallos, []);
    assert.deepEqual(enviados.map((e) => [e.a, e.tipo, e.calle]), [[beto, 'chat', c.calle.id]]);
    // Si el servicio de push dice que ya no existe, se borra.
    codigo = 410;
    await pedir(ana, { op: 'enviarMensaje', calle: c.calle.id, texto: 'otro' }, T0 + 60000 + TIPOS_AVISO.chat.espera);
    await Promise.all(detras);
    assert.deepEqual(await almacen.suscripcionesDe([beto]), []);
    // El mismo navegador con otra cuenta: pasa a la última. Tope por persona y borrado de la propia.
    const datos = { ...suscripcion, zona: 'UTC', apagados: [], silencio: null };
    await almacen.guardarSuscripcion(beto, datos, T0, 10);
    await almacen.guardarSuscripcion(ana, datos, T0 + 1, 10);
    assert.deepEqual([(await almacen.suscripcionesDe([beto])).length, (await almacen.suscripcionesDe([ana])).length], [0, 1]);
    for (let n = 0; n < 3; n++) await almacen.guardarSuscripcion(ana, { ...datos, endpoint: `${endpoint}-${n}` }, T0 + 2 + n, 2);
    assert.deepEqual((await almacen.suscripcionesDe([ana])).map((x) => x.endpoint).sort(), [`${endpoint}-1`, `${endpoint}-2`]);
    await almacen.borrarSuscripcion(beto, `${endpoint}-1`);
    assert.equal((await almacen.suscripcionesDe([ana])).length, 2, 'nadie borra la de otro');
    await almacen.borrarSuscripcion(ana, `${endpoint}-1`);
    assert.equal((await almacen.suscripcionesDe([ana])).length, 1);
    // La tabla no admite otros servidores, y borrar la cuenta borra lo suyo.
    await assert.rejects(almacen.guardarSuscripcion(ana, { ...datos, endpoint: 'https://malo.test/x' }, T0, 10), { code: '23514' });
    await sql`delete from auth.users where id = ${ana}`;
    assert.deepEqual(await almacen.suscripcionesDe([ana]), []);
  } finally {
    await sql.end();
  }
});
