// Comprueba que el proyecto de Supabase desplegado responde como espera el juego (fase D de docs/supabase.md).
// Uso:
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=<clave anon> node herramientas/comprobar-supabase.mjs
// (también vale con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY, las de .env.local, si se exportan).
// Solo usa la clave anónima, que es pública: no lee ni escribe partidas de nadie.
// Sale con código 1 si algo importante falla.
import { pathToFileURL } from 'node:url';

/**
 * Hace las comprobaciones y devuelve [{ nombre, ok, detalle, aviso? }]. `pedir` es fetch (se cambia en los tests).
 * aviso: true marca lo que conviene mirar pero no impide jugar (p. ej. Discord sin activar).
 */
export async function comprobar(url, clave, pedir = fetch) {
  const base = url.replace(/\/+$/, '');
  const resultados = [];
  const apunta = (nombre, ok, detalle, aviso = false) => resultados.push({ nombre, ok, detalle, aviso });
  const llamar = async (ruta, opciones = {}) => {
    try {
      const r = await pedir(`${base}${ruta}`, opciones);
      const texto = await r.text();
      let cuerpo = null;
      try { cuerpo = JSON.parse(texto); } catch { cuerpo = texto; }
      return { estado: r.status, cuerpo };
    } catch (e) {
      return { estado: 0, cuerpo: String(e?.cause?.message ?? e?.message ?? e) };
    }
  };
  const conClave = { apikey: clave, Authorization: `Bearer ${clave}` };

  // 1. La base de datos responde: la función latido() (la misma que llama el workflow semanal).
  const latido = await llamar('/rest/v1/rpc/latido', {
    method: 'POST', headers: { ...conClave, 'Content-Type': 'application/json' }, body: '{}',
  });
  if (latido.estado === 0) apunta('Latido de la base de datos', false, `no se pudo conectar: ${latido.cuerpo}`);
  else if (latido.estado === 200 && latido.cuerpo === true) apunta('Latido de la base de datos', true, 'latido() responde true');
  else if (latido.estado === 404) apunta('Latido de la base de datos', false, 'latido() no existe: ¿se aplicaron las migraciones (Actions → Desplegar Supabase)?');
  else if (latido.estado === 401) apunta('Latido de la base de datos', false, 'la clave no vale: copia la anon / publishable de Project Settings → API');
  else apunta('Latido de la base de datos', false, `respuesta inesperada ${latido.estado}: ${JSON.stringify(latido.cuerpo).slice(0, 200)}`);

  // 2. Las partidas no se leen con la clave anónima (RLS y permisos).
  const estados = await llamar('/rest/v1/estados?select=calle_id&limit=1', { headers: conClave });
  if (estados.estado === 401 || estados.estado === 403) apunta('Partidas protegidas', true, `leer estados sin cuenta da ${estados.estado}`);
  else if (estados.estado === 404) apunta('Partidas protegidas', false, 'la tabla estados no existe: ¿se aplicaron las migraciones?');
  else if (estados.estado === 200) apunta('Partidas protegidas', false, '¡se pueden leer las partidas sin cuenta! Revisa los permisos (migraciones)');
  else apunta('Partidas protegidas', false, `respuesta inesperada ${estados.estado}`);

  // 3. La función Edge `sync` existe: sin sesión tiene que contestar 401 (404 si no está desplegada).
  const sync = await llamar('/functions/v1/sync', {
    method: 'POST', headers: { apikey: clave, 'Content-Type': 'application/json' }, body: '{"op":"calles"}',
  });
  if (sync.estado === 401) apunta('Función Edge sync', true, 'existe y pide sesión (401 sin cuenta)');
  else if (sync.estado === 404) apunta('Función Edge sync', false, 'no está desplegada: Actions → Desplegar Supabase');
  else if (sync.estado === 0) apunta('Función Edge sync', false, `no se pudo conectar: ${sync.cuerpo}`);
  else apunta('Función Edge sync', false, `respuesta inesperada ${sync.estado} (se esperaba 401): ${JSON.stringify(sync.cuerpo).slice(0, 200)}`);

  // 4. Cuentas: qué formas de entrar están activadas (informativo).
  const ajustes = await llamar('/auth/v1/settings', { headers: { apikey: clave } });
  if (ajustes.estado === 200 && ajustes.cuerpo && typeof ajustes.cuerpo === 'object') {
    const ext = ajustes.cuerpo.external ?? {};
    apunta('Entrar con enlace al correo', Boolean(ext.email), ext.email ? 'activado' : 'desactivado: actívalo en Authentication → Providers → Email');
    apunta('Entrar con Discord', Boolean(ext.discord), ext.discord ? 'activado' : 'desactivado (es opcional)', !ext.discord);
  } else {
    apunta('Cuentas', false, `no se pudieron leer los ajustes de Auth (${ajustes.estado})`, true);
  }
  return resultados;
}

async function principal() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const clave = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  if (!url || !clave) {
    console.error('Faltan SUPABASE_URL y SUPABASE_ANON_KEY en el entorno. Mira docs/supabase.md («Comprobar el despliegue»).');
    process.exit(2);
  }
  console.log(`Comprobando ${url} …`);
  const resultados = await comprobar(url, clave);
  for (const r of resultados) console.log(`${r.ok ? '✔' : r.aviso ? '·' : '✘'} ${r.nombre}: ${r.detalle}`);
  const fallos = resultados.filter((r) => !r.ok && !r.aviso);
  console.log(fallos.length ? `\n${fallos.length} cosa(s) por arreglar.` : '\nTodo listo: el juego en línea puede funcionar.');
  process.exitCode = fallos.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
