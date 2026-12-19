// herramientas/comprobar-supabase.mjs con un Supabase de mentira (sin red).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comprobar } from '../herramientas/comprobar-supabase.mjs';

/** fetch falso: respuestas por ruta. */
function supabaseFalso(respuestas) {
  const pedidas = [];
  const pedir = async (url, opciones = {}) => {
    const ruta = new URL(url).pathname + new URL(url).search;
    pedidas.push({ ruta, opciones });
    const [estado, cuerpo] = respuestas[ruta.split('?')[0]] ?? [404, { message: 'no existe' }];
    return { status: estado, text: async () => JSON.stringify(cuerpo) };
  };
  return { pedir, pedidas };
}

const BIEN = {
  '/rest/v1/rpc/latido': [200, true],
  '/rest/v1/estados': [401, { code: '42501', message: 'permission denied for table estados' }],
  '/functions/v1/sync': [401, { msg: 'Missing authorization header' }],
  '/auth/v1/settings': [200, { external: { email: true, discord: false } }],
};

test('un proyecto bien desplegado pasa todas las comprobaciones (Discord es opcional)', async () => {
  const { pedir, pedidas } = supabaseFalso(BIEN);
  const r = await comprobar('https://abc.supabase.co/', 'clave-anon', pedir);
  assert.deepEqual(r.filter((x) => !x.ok && !x.aviso), []);
  assert.ok(r.find((x) => x.nombre === 'Entrar con Discord').aviso);
  const sync = pedidas.find((p) => p.ruta === '/functions/v1/sync');
  assert.equal(sync.opciones.headers.Authorization, undefined, 'sync se llama sin sesión');
  assert.equal(pedidas.find((p) => p.ruta === '/rest/v1/rpc/latido').opciones.headers.apikey, 'clave-anon');
});

test('detecta lo que falta: migraciones sin aplicar, función sin desplegar, partidas a la vista', async () => {
  let r = await comprobar('https://abc.supabase.co', 'k', supabaseFalso({ '/auth/v1/settings': BIEN['/auth/v1/settings'] }).pedir);
  const fallos = r.filter((x) => !x.ok && !x.aviso).map((x) => x.nombre);
  assert.deepEqual(fallos, ['Latido de la base de datos', 'Partidas protegidas', 'Función Edge sync']);
  assert.match(r[2].detalle, /Desplegar Supabase/);
  r = await comprobar('https://abc.supabase.co', 'k', supabaseFalso({ ...BIEN, '/rest/v1/estados': [200, []] }).pedir);
  assert.equal(r.find((x) => x.nombre === 'Partidas protegidas').ok, false);
  r = await comprobar('https://abc.supabase.co', 'k', async () => { throw new Error('getaddrinfo ENOTFOUND'); });
  assert.match(r[0].detalle, /no se pudo conectar/);
});
