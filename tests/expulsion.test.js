// Quitar a alguien de una calle con amigos y salir de ella (js/sim/expulsion.js, `op: 'expulsar'` de servidor/sync.js,
// js/red/enLinea.js y los textos de la interfaz; docs/sabotaje.md, sección 18). El diálogo se comprueba a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atender, crearAlmacenMemoria, MAX_LOCALES } from '../servidor/sync.js';
import { convertirEnBot, ERROR_NO_ES_DE_LA_CALLE, esAnfitrion, sitioDejado } from '../js/sim/expulsion.js';
import { avanzar } from '../js/sim/estado.js';
import { aplicarAccion, inversionBase } from '../js/sim/acciones.js';
import { crearLocal } from '../js/sim/local.js';
import { NOMBRES_BOTS, IDS_ESTRATEGIAS } from '../js/sim/datos/bots.js';
import { ponerSabotaje, sabotajeActivo } from '../js/sim/sabotajes.js';
import { aliadoDe } from '../js/sim/vecinos.js';
import { EPOCA_MS, MS_POR_INTERVALO, intervaloDesdeMs } from '../js/sim/tiempo.js';
import { AVISO_SERVIDOR_ANTIGUO, crearPartidaEnLinea, PREFIJO_CACHE } from '../js/red/enLinea.js';
import { renderAmigos } from '../js/red/panelAmigos.js';
import { renderPestana, textoNovedad } from '../js/ui/paneles.js';
import { avisosDeVecinos } from '../js/ui/textosVecinos.js';
import { avisoFuera, motivoSinExpulsar, puedeQuitar, textosDialogo } from '../js/ui/textosExpulsion.js';
import { T } from '../js/textos.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const ms = (intervalos) => T0 + intervalos * MS_POR_INTERVALO;
const AMIGOS = ['beto', 'cris', 'dani', 'eva', 'fede', 'ines', 'juan'];

/** Calle solo de personas: Ana (la anfitriona, local 0) y tantos amigos como se pida, en los locales 1, 2… Sin decir cuántos, llena. */
async function calleDePersonas(cuantos = MAX_LOCALES - 1) {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana', bots: 0, sabotajes: true }, T0, 31);
  for (const u of AMIGOS.slice(0, cuantos)) {
    await atender(almacen, u, { op: 'unirse', codigo: c.calle.codigo, nombreLocal: `Bar ${u}` }, T0);
  }
  const id = c.calle.id;
  return {
    almacen, id, codigo: c.calle.codigo,
    pedir: (usuario, peticion, t = ms(10)) => atender(almacen, usuario, { calle: id, ...peticion }, t),
    guardado: () => structuredClone(almacen.calles.get(id).estado),
    calle: () => almacen.calles.get(id),
  };
}

/** Estado de una calle con tres personas y una vida en común: alianza, propuestas, recomendaciones y bromas. */
async function calleConTratos() {
  const { guardado } = await calleDePersonas(3);
  const e = guardado();
  const i = e.intervalo;
  e.locales[1].dinero = 987654;
  e.locales[1].niveles.rotulo = 3;
  e.locales[1].prestigio.estrellas = 4;
  e.barrio.alianzas = [{ a: 1, b: 2, desde: i, fin: null }];
  e.locales[1].vecindad = { recomienda: { a: 0, intervalo: i } };
  e.locales[0].vecindad = { recomendado: { por: 1, intervalo: i }, propuesta: { a: 1, intervalo: i }, propuso: i };
  e.locales[3].vecindad = { recomienda: { a: 1, intervalo: i }, rechazo: { a: 1, intervalo: i }, esperaAlianza: i + 5 };
  ponerSabotaje(e, 1, 'mancha', i);
  ponerSabotaje(e, 3, 'basura', i); // la ha puesto el local 1, sin que lo grabara nadie
  e.locales[1].sabotajes.enviados = [{ id: 'basura', a: 3, intervalo: i, coste: 100, resultado: 'hecho' }];
  e.locales[0].sabotajes.recibidos = [{ uid: 1, id: 'mancha', intervalo: i - 90, fin: i - 80, como: 'limpio', de: 1, ayuda: 1 }];
  e.locales[0].sabotajes.enviados = [{ id: 'mancha', a: 1, intervalo: i, coste: 100, resultado: 'hecho' }];
  e.locales[0].sabotajes.revanchas = [{ contra: 1, hasta: i + 90 }, { contra: 2, hasta: i + 90 }];
  return e;
}

// ---------- js/sim/expulsion.js ----------

test('esAnfitrion: el local 0 mientras no se ceda; después, el cedido', () => {
  const e = { locales: [{}, {}, {}], barrio: {} };
  assert.equal(esAnfitrion(e, 0), true);
  e.barrio.anfitrion = 2;
  assert.deepEqual([esAnfitrion(e, 0), esAnfitrion(e, 2)], [false, true]);
  e.barrio.anfitrion = undefined;
  for (const k of [1, 5, -1, null, undefined, '0']) assert.equal(esAnfitrion(e, k), false, String(k));
  assert.equal(esAnfitrion(null, 0), false);
});

test('convertirEnBot: un vecino automático nuevo, sin nada de la persona, y siempre el mismo', async () => {
  const e = await calleConTratos();
  const otra = structuredClone(e);
  assert.equal(convertirEnBot(e, 1), true);
  convertirEnBot(otra, 1);
  assert.deepEqual(e, otra, 'determinista');
  const bot = e.locales[1];
  assert.ok(IDS_ESTRATEGIAS.includes(bot.bot.estrategia));
  assert.ok(NOMBRES_BOTS.includes(bot.nombre));
  const limpio = crearLocal(bot.nombre);
  assert.equal(bot.dinero, limpio.dinero);
  assert.deepEqual(bot.niveles, limpio.niveles);
  assert.deepEqual(bot.plano, limpio.plano);
  assert.equal(bot.stats.clientesTotales, 0);
  assert.equal(bot.stats.hoy.clientes, 0);
  for (const campo of ['prestigio', 'sabotajes', 'defensas', 'vecindad', 'abiertoHasta', 'presenteHasta', 'netoAusente', 'racha', 'diaria', 'opiniones']) {
    assert.equal(bot[campo], undefined, campo);
  }
  // Y la calle sigue su curso.
  const luego = avanzar(e, e.intervalo + 300).estado;
  assert.equal(luego.locales.length, 4);
  assert.ok(luego.locales[1].bot);
});

test('convertirEnBot: el nombre no lo lleva nadie en la calle, tampoco quien se va', async () => {
  const { guardado } = await calleDePersonas(5);
  const base = guardado();
  // Seis personas con nombres de vecino automático (y con otras mayúsculas): quedan ocho libres.
  NOMBRES_BOTS.slice(0, 6).forEach((n, k) => { base.locales[k].nombre = k % 2 ? n.toUpperCase() : ` ${n} `; });
  for (let semilla = 0; semilla < 60; semilla++) {
    const e = { ...structuredClone(base), semilla };
    for (const k of [1, 2, 3, 4, 5]) convertirEnBot(e, k);
    const nombres = e.locales.map((l) => l.nombre.trim().toLowerCase());
    assert.equal(new Set(nombres).size, 6, nombres.join(', '));
  }
  for (let semilla = 0; semilla < 60; semilla++) { // y, si puede ser, con otra manera de llevar el local
    const e = { ...guardado(), semilla };
    convertirEnBot(e, 1);
    convertirEnBot(e, 2);
    assert.notEqual(e.locales[1].bot.estrategia, e.locales[2].bot.estrategia);
  }
  for (let k = 0; k < NOMBRES_BOTS.length; k++) { // nunca el del que se acaba de ir
    const e = structuredClone(base);
    e.locales[1].nombre = NOMBRES_BOTS[k];
    convertirEnBot(e, 1);
    assert.notEqual(e.locales[1].nombre, NOMBRES_BOTS[k]);
  }
});

test('convertirEnBot: un comercio también deja paso a un restaurante', async () => {
  const { guardado } = await calleDePersonas(2);
  const e = guardado();
  const tienda = crearLocal('Ultramarinos', 1, 'comercio');
  for (const k of ['prestigio', 'stats', 'sabotajes', 'defensas', 'abiertoHasta', 'presenteHasta']) tienda[k] = e.locales[1][k];
  e.locales[1] = tienda;
  assert.equal(convertirEnBot(e, 1), true);
  assert.equal(e.locales[1].linea, 'restaurante');
  assert.equal(e.locales[1].existencias, undefined);
  assert.ok(IDS_ESTRATEGIAS.includes(e.locales[1].bot.estrategia));
  avanzar(e, e.intervalo + 50);
});

test('convertirEnBot: cierra los tratos con quien se va, sin penalizar a nadie', async () => {
  const e = await calleConTratos();
  const i = e.intervalo;
  convertirEnBot(e, 1);
  const [ana, , cris, dani] = e.locales;
  assert.deepEqual(e.barrio.alianzas, []);
  assert.equal(aliadoDe(e, 2, i), null);
  assert.equal(cris.vecindad?.esperaAlianza, undefined, 'Cris puede aliarse con otro ya');
  assert.deepEqual(ana.vecindad, { recomendado: { por: null, intervalo: i } }, 'ni propuesta ni espera; lo que atrae de más, sí');
  assert.deepEqual(dani.vecindad, { recomienda: { a: null, intervalo: i }, esperaAlianza: i + 5 }, 'sus esperas son suyas');
  // Bromas: la que había puesto se retira y nadie apunta ya a su sitio.
  assert.equal(sabotajeActivo(dani), null);
  assert.equal(dani.sabotajes.recibidos.at(-1).como, 'retirado');
  assert.equal(ana.sabotajes.recibidos[0].de, null);
  assert.equal(ana.sabotajes.recibidos[0].ayuda, null);
  assert.equal(ana.sabotajes.enviados[0].a, null);
  assert.deepEqual(ana.sabotajes.revanchas, [{ contra: 2, hasta: i + 90 }]);
  // Una propuesta de alianza nueva funciona a la primera.
  const r = aplicarAccion(e, { tipo: 'alianza', paso: 'proponer', objetivo: 2 }, 0);
  assert.equal(r.ok, true, r.error);
});

test('convertirEnBot: las bromas y las alianzas de los demás no se tocan', async () => {
  const { guardado } = await calleDePersonas(4);
  const e = guardado();
  const i = e.intervalo;
  ponerSabotaje(e, 3, 'mancha', i);
  e.locales[2].sabotajes.enviados = [{ id: 'mancha', a: 3, intervalo: i, coste: 100, resultado: 'hecho' }];
  e.barrio.alianzas = [{ a: 0, b: 4, desde: i, fin: null }];
  const antes = structuredClone(e);
  convertirEnBot(e, 1);
  for (const k of [0, 2, 3, 4]) assert.deepEqual(e.locales[k], antes.locales[k], `local ${k}`);
  assert.deepEqual(e.barrio, antes.barrio);
  assert.equal(e.registro.length, antes.registro.length + 1);
  for (const campo of ['version', 'semilla', 'intervalo', 'inicio', 'jugador']) assert.equal(e[campo], antes[campo], campo);
  assert.deepEqual(Object.keys(e).sort(), Object.keys(antes).sort(), 'ningún campo nuevo en el estado');
});

test('convertirEnBot: ni un vecino automático ni un sitio que no existe', async () => {
  const { guardado } = await calleDePersonas(2);
  const e = guardado();
  convertirEnBot(e, 2);
  const antes = structuredClone(e);
  for (const k of [2, 3, -1, undefined]) assert.equal(convertirEnBot(e, k), false, String(k));
  assert.deepEqual(e, antes);
});

test('novedades: «ha dejado la calle», y lo que hizo sigue llevando su nombre', async () => {
  const { guardado } = await calleDePersonas(2);
  const e = guardado();
  e.registro.push({ intervalo: e.intervalo, local: 1, tipo: 'mejora', id: 'rotulo', nivel: 2 });
  e.registro.push({ intervalo: e.intervalo, local: 2, tipo: 'recomendacion', con: 1 });
  convertirEnBot(e, 1);
  const textos = e.registro.map((r) => textoNovedad(e, r));
  assert.equal(textos.at(-1), 'Bar beto ha dejado la calle.');
  assert.ok(textos.some((x) => /^Bar beto ha mejorado/.test(x)), textos.join('\n'));
  assert.ok(textos.some((x) => /Bar cris .*Bar beto/.test(x)), textos.join('\n'));
  assert.ok(!textos.some((x) => x.includes(e.locales[1].nombre)), 'el vecino nuevo no carga con nada');
  assert.equal(sitioDejado(e, 1), true);
  assert.equal(sitioDejado(e, 2), false);
  // El registro no crece sin fin.
  for (let k = 0; k < 60; k++) e.registro.push({ intervalo: e.intervalo, local: 0, tipo: 'receta', id: 'x' });
  convertirEnBot(e, 2);
  assert.equal(e.registro.length, 40);
  assert.equal(e.registro.at(-1).tipo, 'salida');
});

test('avisosDeVecinos: no se vuelve a anunciar la recomendación de quien ya no está', async () => {
  const e = await calleConTratos();
  assert.ok(avisosDeVecinos(e).some((a) => a.clave.startsWith('rec:')));
  convertirEnBot(e, 1);
  assert.ok(!avisosDeVecinos(e).some((a) => a.clave.startsWith('rec:')));
});

// ---------- Servidor ----------

test('calle llena de personas: tras quitar a una, otra ocupa su sitio con un local limpio', async () => {
  const { pedir, codigo, almacen, guardado, calle } = await calleDePersonas();
  const unirse = (t) => atender(almacen, 'gus', { op: 'unirse', codigo, nombreLocal: 'Casa Gus' }, t);
  await assert.rejects(unirse(ms(5)), { estadoHttp: 409, message: 'La calle está llena.' });
  // Cris (local 2) tiene una partida hecha.
  const rica = calle().estado.locales[2];
  rica.dinero = 5e6;
  rica.niveles.rotulo = 3;
  const antes = calle().version;
  const r = await pedir('ana', { op: 'expulsar', objetivo: 2, nombre: 'Bar cris' });
  assert.equal(r.ok, true);
  assert.equal(r.version, antes + 1);
  assert.equal(calle().version, antes + 1);
  assert.equal(r.estado.jugador, 0);
  assert.equal(r.estado.intervalo, intervaloDesdeMs(ms(10)), 'con la calle al día');
  assert.ok(r.estado.locales[2].bot);
  assert.equal(r.estado.locales.length, MAX_LOCALES);
  assert.deepEqual(r.miembros.map((m) => m.indice), [0, 1, 3, 4, 5, 6, 7]);
  assert.ok(r.miembros.every((m) => !('usuario' in m)));
  // Quien ya no está no puede hacer nada, ni ver la calle en su lista.
  for (const p of [{ op: 'sincronizar', acciones: [] }, { op: 'listarMensajes' }, { op: 'enviarMensaje', texto: 'eh' }, { op: 'expulsar', objetivo: 2 }]) {
    await assert.rejects(pedir('cris', p), { estadoHttp: 403, message: ERROR_NO_ES_DE_LA_CALLE }, p.op);
  }
  assert.deepEqual((await atender(almacen, 'cris', { op: 'calles' }, ms(11))).calles, []);
  assert.ok(guardado().locales[2].bot, 'intentarlo no reabre su local');
  // Llega Gus, bastante después: el vecino automático ha ido comprando.
  const g = await unirse(ms(400));
  assert.equal(g.calle.indice, 2);
  const suyo = g.estado.locales[2];
  const limpio = crearLocal('Casa Gus');
  assert.equal(suyo.nombre, 'Casa Gus');
  assert.equal(suyo.bot, undefined);
  assert.equal(suyo.dinero, limpio.dinero);
  assert.deepEqual(suyo.niveles, limpio.niveles);
  assert.deepEqual(suyo.plano, limpio.plano);
  assert.deepEqual(suyo.sabotajes.recibidos, []);
  assert.deepEqual(suyo.sabotajes.enviados, []);
  assert.equal(suyo.vecindad, undefined);
  assert.equal(suyo.prestigio.estrellas, 0);
  // Y vuelve a estar llena, también para Cris.
  await assert.rejects(atender(almacen, 'cris', { op: 'unirse', codigo, nombreLocal: 'Otra vez' }, ms(401)), { estadoHttp: 409 });
});

test('quien sale puede volver con el código, en un local nuevo', async () => {
  const { pedir, codigo, almacen } = await calleDePersonas(2);
  await pedir('ana', { op: 'expulsar', objetivo: 1 });
  const r = await atender(almacen, 'beto', { op: 'unirse', codigo, nombreLocal: 'Bar Beto II' }, ms(20));
  assert.equal(r.calle.indice, 3, 'la calle aún no estaba llena: crece');
  assert.equal(r.estado.locales[3].nombre, 'Bar Beto II');
  assert.equal(inversionBase(r.estado.locales[3]), inversionBase(crearLocal('x')));
  assert.ok(r.estado.locales[1].bot);
});

test('solo el anfitrión, solo a personas y nunca a sí mismo: si no, la calle no cambia', async () => {
  const { pedir, calle, almacen, id } = await calleDePersonas(2);
  await pedir('ana', { op: 'expulsar', objetivo: 2 });
  // Un vecino automático que nunca fue de nadie.
  const c = calle();
  c.estado.locales.push(structuredClone(c.estado.locales[2]));
  const antes = structuredClone(calle());
  const casos = [
    ['beto', 2, 403, /Solo el anfitrión/], // otro miembro
    ['beto', 0, 403, /Solo el anfitrión/],
    ['ana', 0, 409, /ceder el puesto/],
    ['ana', 3, 400, /vecino automático/],
    ['ana', 5, 400, /no existe/],
    ['ana', 6, 400, /no existe/], ['ana', -1, 400, /no existe/], ['ana', '1', 400, /no existe/], ['ana', 1.5, 400, /no existe/], ['ana', undefined, 400, /no existe/],
    ['intruso', 1, 403, /No juegas/],
  ];
  for (const [quien, objetivo, estadoHttp, message] of casos) {
    await assert.rejects(pedir(quien, { op: 'expulsar', objetivo }), { estadoHttp, message }, `${quien} → ${objetivo}`);
  }
  await assert.rejects(pedir('ana', { op: 'expulsar', objetivo: 1, nombre: 7 }), { estadoHttp: 400 });
  await assert.rejects(atender(almacen, 'ana', { op: 'expulsar', objetivo: 1 }, ms(10)), { estadoHttp: 400, message: 'Falta la calle.' });
  await assert.rejects(atender(almacen, 'ana', { op: 'expulsar', calle: `${id}-no`, objetivo: 1 }, ms(10)), { estadoHttp: 403 });
  assert.deepEqual(calle(), antes);
});

test('repetir la petición no hace nada más, y no quita a quien haya llegado después', async () => {
  const { pedir, calle, codigo, almacen } = await calleDePersonas();
  await pedir('ana', { op: 'expulsar', objetivo: 3, nombre: 'Bar dani' });
  const antes = structuredClone(calle());
  const r = await pedir('ana', { op: 'expulsar', objetivo: 3, nombre: 'Bar dani' }, ms(12));
  assert.equal(r.ok, true);
  assert.equal(r.yaEstaba, true);
  assert.equal(r.version, antes.version);
  assert.deepEqual(calle(), antes);
  await atender(almacen, 'gus', { op: 'unirse', codigo, nombreLocal: 'Casa Gus' }, ms(13));
  await assert.rejects(pedir('ana', { op: 'expulsar', objetivo: 3, nombre: 'Bar dani' }, ms(14)), { estadoHttp: 409, message: /Casa Gus/ });
  assert.equal((await almacen.miembro(calle().id, 'gus')).indice, 3);
});

test('salir de la calle: cualquiera menos el anfitrión, y sin ver ya la calle', async () => {
  const { pedir, calle, guardado } = await calleDePersonas(3);
  const r = await pedir('beto', { op: 'expulsar', objetivo: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.salida, true);
  assert.equal(r.estado, undefined);
  assert.ok(guardado().locales[1].bot);
  assert.equal(calle().miembros.has('beto'), false);
  await assert.rejects(pedir('beto', { op: 'expulsar', objetivo: 1 }), { estadoHttp: 403, message: ERROR_NO_ES_DE_LA_CALLE });
  // Lo ve el resto.
  const a = await pedir('ana', { op: 'sincronizar', acciones: [] }, ms(11));
  assert.ok(a.estado.registro.some((x) => textoNovedad(a.estado, x) === 'Bar beto ha dejado la calle.'));
  await assert.rejects(pedir('ana', { op: 'expulsar', objetivo: 0 }), { estadoHttp: 409 });
  assert.equal(calle().miembros.has('ana'), true);
});

test('si otro guarda a la vez se reintenta; si no hay manera, nadie se va', async () => {
  const { pedir, calle, almacen } = await calleDePersonas(2);
  const quitar = almacen.quitarMiembro;
  let veces = 0;
  almacen.quitarMiembro = async (...datos) => {
    veces += 1;
    if (veces === 1) await atender(almacen, 'cris', { op: 'sincronizar', calle: calle().id, acciones: [{ intervalo: intervaloDesdeMs(ms(10)), accion: { tipo: 'renombrar', nombre: 'Nuevo Cris' } }] }, ms(10));
    return quitar(...datos);
  };
  await pedir('ana', { op: 'expulsar', objetivo: 1 });
  assert.equal(veces, 2);
  assert.ok(calle().estado.locales[1].bot);
  assert.equal(calle().estado.locales[2].nombre, 'Nuevo Cris', 'no se pisa lo que hizo el otro');
  // Siempre ocupada.
  almacen.quitarMiembro = async () => false;
  const antes = structuredClone(calle());
  await assert.rejects(pedir('ana', { op: 'expulsar', objetivo: 2 }), { estadoHttp: 503 });
  assert.deepEqual(calle(), antes);
  // Un fallo de la base de datos: tampoco.
  almacen.quitarMiembro = async () => { throw new Error('sin base de datos'); };
  await assert.rejects(pedir('ana', { op: 'expulsar', objetivo: 2 }), /sin base de datos/);
  assert.deepEqual(calle(), antes);
});

test('quitarMiembro (memoria): con una versión vieja no guarda ni borra', async () => {
  const { almacen, id, guardado, calle } = await calleDePersonas(1);
  const antes = structuredClone(calle());
  assert.equal(await almacen.quitarMiembro(id, 'beto', { ...guardado(), semilla: 1 }, antes.version - 1), false);
  assert.deepEqual(calle(), antes);
  assert.equal(await almacen.quitarMiembro(id, 'beto', guardado(), antes.version), true);
  assert.equal(await almacen.miembro(id, 'beto'), null);
  assert.equal(calle().conexiones.beto, undefined);
});

test('una sincronización a medias de quien quitan no reabre su local', async () => {
  for (const [n, enganche] of [[1, 'leerEstado'], [2, 'conectar']]) {
    const { almacen, pedir, calle } = await calleDePersonas(2);
    const original = almacen[enganche];
    let hecho = false;
    almacen[enganche] = async (...datos) => {
      const r = await original(...datos);
      if (!hecho) { // justo después de esta lectura, el anfitrión lo quita
        hecho = true;
        await pedir('ana', { op: 'expulsar', objetivo: 1 });
      }
      return r;
    };
    await assert.rejects(pedir('beto', { op: 'sincronizar', acciones: [] }), { estadoHttp: 403 }, `caso ${n}`);
    assert.ok(calle().estado.locales[1].bot, enganche);
    assert.equal(calle().miembros.has('beto'), false);
  }
});

test('arreglos: un local sin miembro (borrado a mano) y un miembro que nunca abrió su local', async () => {
  const { almacen, pedir, calle, codigo } = await calleDePersonas();
  calle().miembros.delete('eva'); // como borrar su fila de `miembros` en Supabase
  await assert.rejects(atender(almacen, 'gus', { op: 'unirse', codigo, nombreLocal: 'Casa Gus' }, ms(10)), { estadoHttp: 409 }, 'con eso no basta');
  await pedir('ana', { op: 'expulsar', objetivo: 4, nombre: 'Bar eva' });
  assert.ok(calle().estado.locales[4].bot);
  await almacen.anadirMiembro(calle().id, 'gus', 4); // se unió y se quedó sin conexión antes de abrir
  const bot = structuredClone(calle().estado.locales[4]);
  await pedir('ana', { op: 'expulsar', objetivo: 4 });
  assert.equal(calle().miembros.has('gus'), false);
  assert.equal(calle().estado.locales[4].nombre, bot.nombre, 'el vecino automático sigue siendo el mismo');
  const h = await atender(almacen, 'hugo', { op: 'unirse', codigo, nombreLocal: 'Casa Hugo' }, ms(11));
  assert.equal(h.calle.indice, 4);
});

// ---------- Partida en línea del navegador ----------

function almacenNavegador() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), mapa: m };
}

/** Partida en línea de `usuario`. `fallo.siguiente` cambia la respuesta de la próxima llamada (tras hacerla o sin hacerla). */
function navegador({ almacen, id, codigo }, usuario) {
  const local = almacenNavegador();
  const llamadas = [];
  const fallo = { siguiente: null };
  const llamar = async (p) => {
    llamadas.push(p.op);
    const f = fallo.siguiente;
    fallo.siguiente = null;
    if (f && !f.trasHacerla) return f.respuesta;
    let r;
    try { r = await atender(almacen, usuario, structuredClone(p), ms(10)); } catch (e) { r = { ok: false, error: e.message, estadoHttp: e.estadoHttp }; }
    return f ? f.respuesta : r;
  };
  const partida = crearPartidaEnLinea({ calle: { id, nombre: 'Calle Mayor', codigo, indice: 1 }, llamar, almacen: local });
  return { partida, llamadas, local, fallo, clave: PREFIJO_CACHE + id };
}

test('navegador: a quien quitan sale limpio, sin cola, sin copia y sin volver a llamar', async () => {
  const calle = await calleDePersonas(2);
  const { partida, llamadas, local, clave } = navegador(calle, 'beto');
  const r1 = await partida.sincronizar();
  assert.equal(r1.ok, true);
  assert.equal(partida.guardar(r1.estado), true);
  assert.ok(local.mapa.has(clave));
  await calle.pedir('ana', { op: 'expulsar', objetivo: 1 });
  partida.anotar(r1.estado.intervalo, { tipo: 'renombrar', nombre: 'Tarde' });
  const r2 = await partida.sincronizar();
  assert.equal(r2.ok, false);
  assert.equal(r2.fuera, 'expulsado');
  assert.equal(r2.estado, null);
  assert.equal(partida.info().pendientes, 0);
  assert.equal(partida.info().fuera, 'expulsado');
  assert.equal(partida.guardar(r1.estado), false, 'ya no guarda nada');
  assert.equal(local.mapa.has(clave), false);
  const antes = llamadas.length;
  assert.equal((await partida.sincronizar()).fuera, 'expulsado');
  assert.equal((await partida.salir(1)).fuera, 'expulsado');
  assert.equal(llamadas.length, antes, 'sin reintentos');
});

test('navegador: el anfitrión quita a alguien y sigue jugando', async () => {
  const calle = await calleDePersonas(2);
  const { partida } = navegador(calle, 'ana');
  await partida.sincronizar();
  const mal = await partida.quitar(0);
  assert.equal(mal.ok, false);
  assert.match(mal.error, /ceder el puesto/);
  assert.deepEqual(await partida.quitar(1, 'Bar beto'), { ok: true });
  assert.equal(partida.info().fuera, null);
  const r = await partida.sincronizar();
  assert.equal(r.ok, true);
  assert.ok(r.estado.locales[1].bot);
  assert.deepEqual(partida.miembros().map((m) => m.indice), [0, 2]);
});

test('navegador: salir, también si la respuesta se pierde por el camino', async () => {
  const calle = await calleDePersonas(3);
  const beto = navegador(calle, 'beto');
  await beto.partida.sincronizar();
  assert.deepEqual(await beto.partida.salir(1), { ok: true, fuera: 'salida' });
  const cris = navegador(calle, 'cris');
  await cris.partida.sincronizar();
  const sinRed = { ok: false, error: 'Sin conexión con el servidor.', sinRed: true };
  // La petición no llegó: sigue dentro y no hay nada que contar.
  cris.fallo.siguiente = { respuesta: sinRed };
  assert.deepEqual(await cris.partida.salir(2), { ok: false, error: sinRed.error });
  assert.equal((await cris.partida.sincronizar()).ok, true);
  // Llegó, pero no la respuesta: al sincronizar se entera de que se fue (y de que no lo echó nadie).
  cris.fallo.siguiente = { respuesta: sinRed, trasHacerla: true };
  assert.equal((await cris.partida.salir(2)).ok, false);
  assert.equal((await cris.partida.sincronizar()).fuera, 'salida');
});

test('navegador: un servidor sin actualizar lo dice y apaga los botones; otro 403 no te saca', async () => {
  const calle = await calleDePersonas(1);
  const { partida, fallo } = navegador(calle, 'ana');
  assert.equal(motivoSinExpulsar(partida.info()), T.expulsion.motivos.sinRed, 'todavía no ha contestado nadie');
  await partida.sincronizar();
  assert.equal(motivoSinExpulsar(partida.info()), null);
  fallo.siguiente = { respuesta: { ok: false, error: 'Operación desconocida.', estadoHttp: 400 } };
  assert.deepEqual(await partida.quitar(1), { ok: false, error: AVISO_SERVIDOR_ANTIGUO });
  assert.equal(motivoSinExpulsar(partida.info()), T.expulsion.motivos.servidorAntiguo);
  fallo.siguiente = { respuesta: { ok: false, error: 'Prohibido.', estadoHttp: 403 } };
  const r = await partida.sincronizar();
  assert.equal(r.ok, false);
  assert.equal(r.fuera, undefined);
  assert.equal(partida.info().fuera, null);
});

// ---------- Interfaz sin DOM ----------

const pestanaCalle = (estado, opciones = {}) => renderPestana('calle', estado, null, null, { miembros: [], enLinea: true, ...opciones });
const botonesQuitar = (html) => [...html.matchAll(/data-quitar="(\d+)"/g)].map((m) => Number(m[1])).sort();

test('pestaña Calle: el anfitrión ve «Quitar de la calle» junto a cada persona; los demás, «Salir de la calle»', async () => {
  const { guardado } = await calleDePersonas(3);
  const e = guardado();
  convertirEnBot(e, 2);
  const anfitrion = pestanaCalle({ ...e, jugador: 0 });
  assert.deepEqual(botonesQuitar(anfitrion), [1, 3]);
  assert.ok(!anfitrion.includes('data-accion="salirCalle"'));
  assert.ok(anfitrion.includes(T.expulsion.salir.anfitrion));
  const invitado = pestanaCalle({ ...e, jugador: 1 });
  assert.deepEqual(botonesQuitar(invitado), []);
  assert.match(invitado, /data-accion="salirCalle" >/);
  // En solitario, nada.
  const solo = pestanaCalle({ ...e, jugador: 0 }, { enLinea: false });
  assert.deepEqual(botonesQuitar(solo), []);
  assert.ok(!solo.includes(T.expulsion.salir.titulo));
  assert.deepEqual([0, 1, 2, 3, 9].map((k) => puedeQuitar({ ...e, jugador: 0 }, k)), [false, true, false, true, false]);
});

test('pestañas Calle y Amigos: apagado, con el motivo a la vista', async () => {
  const { guardado } = await calleDePersonas(1);
  const e = guardado();
  const motivo = T.expulsion.motivos.sinRed;
  const anfitrion = pestanaCalle({ ...e, jugador: 0 }, { sinExpulsar: motivo });
  assert.match(anfitrion, /data-quitar="1" disabled/);
  assert.ok(anfitrion.includes(`id="motivo-quitar">${motivo}`));
  assert.match(pestanaCalle({ ...e, jugador: 1 }, { sinExpulsar: motivo }), /data-accion="salirCalle" disabled/);
  const info = {
    sesion: { nombre: 'Beto' }, calles: [], actual: { id: 'c', nombre: 'Calle Mayor', codigo: 'ABC234' },
    estadoRed: { pendientes: 0, ultimaSync: null, ultimoError: null },
  };
  assert.match(renderAmigos({ ...info, salirCalle: { sinExpulsar: null } }), /data-accion="salirCalle" >/);
  assert.match(renderAmigos({ ...info, salirCalle: { sinExpulsar: motivo } }), /data-accion="salirCalle" disabled/);
  assert.ok(!renderAmigos({ ...info, salirCalle: null }).includes('salirCalle'));
});

test('el diálogo está en la página, una sola vez cada pieza', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['expulsion', 'expulsion-titulo', 'expulsion-texto', 'expulsion-error', 'expulsion-si', 'expulsion-no']) {
    assert.equal(html.split(`id="${id}"`).length, 2, id);
  }
});

test('textos del diálogo y del aviso de vuelta', async () => {
  const { guardado } = await calleDePersonas(1);
  const quitar = textosDialogo(guardado(), 1);
  assert.equal(quitar.titulo, '¿Quitar a «Bar beto» de la calle?');
  assert.match(quitar.texto, /vecino automático.*pierde su partida.*código/);
  const salir = textosDialogo(guardado(), null);
  for (const d of [quitar, salir]) for (const campo of ['titulo', 'texto', 'confirmar', 'haciendo']) assert.equal(typeof d[campo], 'string', campo);
  assert.match(avisoFuera('expulsado', 'Calle Mayor'), /El anfitrión te ha sacado de esta calle.*Calle Mayor/);
  assert.match(avisoFuera('salida', 'Calle Mayor'), /Has salido de la calle.*Calle Mayor/);
});
