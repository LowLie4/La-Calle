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
    const s = await atender(almacen, ana, { op: 'sincronizar', calle: c.calle.id, acciones: [
      { intervalo: c.estado.intervalo + 6, accion: { tipo: 'comprarMejora', id: 'rotulo' } },
      { intervalo: c.estado.intervalo + 6, accion: { tipo: 'comprarMejora', id: 'noExiste' } },
    ] }, T0 + 10 * MS_POR_INTERVALO);
    assert.equal(s.estado.locales[0].niveles.rotulo, 1);
    assert.equal(s.rechazadas.length, 1);
    const [{ n }] = await sql`select count(*)::int as n from public.acciones where calle_id = ${c.calle.id}`;
    assert.equal(n, 2);
    // Guardar con una versión vieja no pisa nada.
    assert.equal(await almacen.guardarEstado(c.calle.id, s.estado, 1), false);
    const calles = await atender(almacen, beto, { op: 'calles' }, T0);
    assert.deepEqual(calles.calles.map((x) => x.nombre), ['Calle del Sol']);
    // El estado guardado es el que devuelve el servidor (salvo de quién es la vista).
    const [fila] = await sql`select version, estado from public.estados where calle_id = ${c.calle.id}`;
    assert.equal(fila.version, s.version);
    assert.equal(fila.estado.locales[0].niveles.rotulo, 1);
  } finally {
    await sql.end();
  }
});
