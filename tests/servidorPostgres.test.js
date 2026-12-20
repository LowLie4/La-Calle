// El servidor contra un Postgres de verdad (con las migraciones aplicadas). Solo corre si hay BD_PRUEBA,
// por ejemplo con: BD_PRUEBA=postgres://postgres:prueba@localhost:54329/prueba npm test
// (herramientas/probar-bd.sh prepara la base de datos en Docker).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atender } from '../servidor/sync.js';
import { crearAlmacenPostgres } from '../servidor/almacenPostgres.js';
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
