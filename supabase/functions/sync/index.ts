// Función Edge `sync`: la única puerta al servidor de las calles con amigos.
// Comprueba quién llama (con su token de Supabase Auth), abre la base de datos y deja el trabajo a
// servidor/sync.js, el mismo núcleo que prueban los tests. Antes de desplegar hay que copiar el núcleo con
// `npm run preparar-funcion` (lo hace también el workflow de despliegue).
import postgres from 'npm:postgres@3';
import { atender, ErrorServidor } from '../_shared/servidor/sync.js';
import { crearAlmacenPostgres } from '../_shared/servidor/almacenPostgres.js';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL') ?? '';
const CLAVE_ANONIMA = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const URL_BD = Deno.env.get('SUPABASE_DB_URL') ?? '';
const MAX_CUERPO = 64 * 1024;

const CABECERAS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Una conexión por instancia: se reutiliza entre peticiones mientras la instancia siga viva.
const sql = postgres(URL_BD, { max: 3, prepare: false, idle_timeout: 20, onnotice: () => {} });
const almacen = crearAlmacenPostgres(sql);

function responder(cuerpo: unknown, estado = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...CABECERAS, 'Content-Type': 'application/json' },
  });
}

async function usuarioDe(peticion: Request): Promise<string | null> {
  const autorizacion = peticion.headers.get('Authorization') ?? '';
  if (!autorizacion.startsWith('Bearer ')) return null;
  const r = await fetch(`${URL_SUPABASE}/auth/v1/user`, {
    headers: { Authorization: autorizacion, apikey: CLAVE_ANONIMA },
  });
  if (!r.ok) return null;
  const usuario = await r.json();
  return typeof usuario?.id === 'string' ? usuario.id : null;
}

Deno.serve(async (peticion) => {
  if (peticion.method === 'OPTIONS') return new Response('ok', { headers: CABECERAS });
  if (peticion.method !== 'POST') return responder({ ok: false, error: 'Solo POST.' }, 405);
  try {
    const texto = await peticion.text();
    if (texto.length > MAX_CUERPO) return responder({ ok: false, error: 'Petición demasiado grande.' }, 413);
    const usuario = await usuarioDe(peticion);
    if (!usuario) return responder({ ok: false, error: 'Inicia sesión otra vez.' }, 401);
    let cuerpo: unknown;
    try {
      cuerpo = JSON.parse(texto);
    } catch {
      return responder({ ok: false, error: 'JSON no válido.' }, 400);
    }
    return responder(await atender(almacen, usuario, cuerpo));
  } catch (e) {
    if (e instanceof ErrorServidor) return responder({ ok: false, error: e.message }, e.estadoHttp);
    console.error(e);
    return responder({ ok: false, error: 'Error del servidor.' }, 500);
  }
});
