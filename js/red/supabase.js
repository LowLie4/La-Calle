// Conexión real con Supabase: cuentas (enlace mágico por correo y Google) y llamadas a la función `sync`.
// La librería se carga solo cuando hace falta, para no hacer más pesado el juego en solitario.
import { URL_SUPABASE, CLAVE_ANONIMA } from './config.js';

let cliente = null;
async function obtenerCliente() {
  if (!cliente) {
    const { createClient } = await import('@supabase/supabase-js');
    cliente = createClient(URL_SUPABASE, CLAVE_ANONIMA, {
      // implicit: el enlace del correo funciona aunque se abra en otro navegador.
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
    });
  }
  return cliente;
}

/** Dirección a la que vuelve el jugador después de entrar: esta misma página, sin restos de otros inicios. */
function urlVuelta() {
  return `${location.origin}${location.pathname}`;
}

function usuarioDe(sesion) {
  if (!sesion) return null;
  const u = sesion.user;
  const meta = u.user_metadata ?? {};
  return { id: u.id, email: u.email ?? null, nombre: meta.full_name ?? meta.name ?? meta.user_name ?? u.email ?? 'Jugador' };
}

// Avisos entre jugadores con Supabase Realtime (broadcast): cuando alguien cambia algo, avisa por el canal de
// la calle y los demás sincronizan enseguida. El aviso no lleva datos (solo «hay cambios»): el estado sigue
// llegando por la función `sync`, que comprueba quién eres. Por eso basta un canal público con el id de la calle
// (un uuid que solo conocen sus miembros): lo peor que podría hacer un extraño es provocar una sincronización
// de más. Si Realtime falla o está desactivado, no pasa nada: se sigue sincronizando cada pocos segundos.
let canalCalle = null;

export function crearConexionSupabase() {
  return {
    prueba: false,
    async sesion() {
      const c = await obtenerCliente();
      const { data } = await c.auth.getSession();
      return usuarioDe(data.session);
    },
    async entrarConEnlace(email) {
      const c = await obtenerCliente();
      const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: urlVuelta() } });
      if (error) return { ok: false, error: error.message };
      return { ok: true, mensaje: `Te hemos enviado un enlace a ${email}. Ábrelo para entrar.` };
    },
    async entrarConGoogle() {
      const c = await obtenerCliente();
      const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: urlVuelta() } });
      return error ? { ok: false, error: error.message } : { ok: true }; // si va bien, el navegador se va a Google
    },
    async salir() {
      const c = await obtenerCliente();
      await c.auth.signOut();
    },
    // alAviso: «ha cambiado algo de la partida»; alMensaje: «hay mensajes nuevos en el chat». Ninguno lleva datos
    // (los mensajes se piden a la función `sync`, que comprueba que eres de la calle), así que el canal público es seguro.
    async escucharCalle(calleId, alAviso, alMensaje = () => {}) {
      try {
        const c = await obtenerCliente();
        if (canalCalle) await c.removeChannel(canalCalle);
        canalCalle = c.channel(`calle:${calleId}`, { config: { broadcast: { self: false, ack: false } } })
          .on('broadcast', { event: 'cambios' }, () => alAviso())
          .on('broadcast', { event: 'mensajes' }, () => alMensaje())
          .subscribe();
      } catch (e) {
        console.info('Sin avisos en tiempo real: se sincroniza cada pocos segundos.', e?.message ?? e);
      }
    },
    async avisarCalle() {
      try {
        await canalCalle?.send({ type: 'broadcast', event: 'cambios', payload: {} });
      } catch { /* sin aviso: los demás lo verán en su próxima sincronización */ }
    },
    async avisarMensajes() {
      try {
        await canalCalle?.send({ type: 'broadcast', event: 'mensajes', payload: {} });
      } catch { /* sin aviso: los demás verán el mensaje en su próxima consulta */ }
    },
    async llamar(peticion) {
      const c = await obtenerCliente();
      const { data } = await c.auth.getSession();
      if (!data.session) return { ok: false, error: 'Entra con tu cuenta en la pestaña Amigos.', estadoHttp: 401 };
      let r;
      try {
        r = await fetch(`${URL_SUPABASE}/functions/v1/sync`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${data.session.access_token}`, apikey: CLAVE_ANONIMA, 'Content-Type': 'application/json' },
          body: JSON.stringify(peticion),
        });
      } catch {
        return { ok: false, error: 'Sin conexión con el servidor.', sinRed: true };
      }
      const cuerpo = await r.json().catch(() => ({ error: 'El servidor ha respondido algo raro.' }));
      return r.ok ? cuerpo : { ...cuerpo, ok: false, estadoHttp: r.status };
    },
  };
}
