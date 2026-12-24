// Avisos con el juego cerrado (Web Push), la parte del servidor: qué acciones de un jugador se le cuentan a otro, a quién se
// le manda y la gestión de sus suscripciones. Diseño, en docs/avisos.md (sección 3). No toca la simulación ni el estado.
//
// Funciones del almacén que usa (en memoria, suscripcionesEnMemoria; en Supabase, suscripcionesEnPostgres):
//   miembros(calle)                                          la de siempre (servidor/sync.js)
//   guardarSuscripcion(usuario, datos, ahoraMs, maximo)      crea o actualiza la de ese endpoint (y pasa a ser de este usuario);
//                                                            si tiene más de `maximo`, borra las más viejas
//   borrarSuscripcion(usuario, endpoint)                     la suya
//   suscripcionesDe([usuario]) → [{ id, usuario, endpoint, p256dh, auth, apagados, silencio: { desde, hasta } | null, zona }]
//   reservarAviso(id, tipo, ahoraMs, esperaMs) → true | false   (false: ya se mandó uno de ese tipo hace menos de esperaMs; es
//                                                            una sola operación para que no haya carreras)
//   eliminarSuscripcion(id)                                  la que el servicio de push da por muerta
import { propuestaDe } from '../js/sim/vecinos.js';
import { TIPOS_AVISO, IDS_AVISO, componerAviso, etiquetaAviso, minutoEnZona, minutoValido, quiereAviso } from './textoAviso.js';

export const MAX_SUSCRIPCIONES = 10; // navegadores por persona
/** Quien sincronizó hace menos que esto tiene el juego a la vista (cada 8 s; con la pestaña oculta, cada minuto): ya lo ve ahí. */
export const RECIEN_CONECTADO_MS = 15000;
export const ESPERA_PRUEBA_MS = 10000;
// Solo los servicios de push de los navegadores: el servidor escribe en esta dirección, y la elige quien se suscribe. Lo mismo
// comprueba la tabla (supabase/migrations/20261223200000_suscripciones_push.sql).
export const ENDPOINT_VALIDO = /^https:\/\/(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;
const MAX_ENDPOINT = 1000;

// ---------- Qué se cuenta ----------

/**
 * Sucesos para otros jugadores que salen de las acciones aceptadas de `indice`: [{ para (índice del local), tipo, que }].
 * estado: el de la calle después de aplicarlas. Nunca dicen quién ha sido.
 */
export function sucesosDeAcciones(estado, indice, acciones) {
  const lista = [];
  const mio = estado.locales[indice];
  for (const a of acciones) {
    const para = a.objetivo;
    if (!Number.isInteger(para) || para === indice) continue;
    if (a.tipo === 'sabotear') {
      const envio = (mio?.sabotajes?.enviados ?? []).filter((e) => e.a === para && e.id === a.sabotaje).at(-1);
      lista.push({ para, tipo: 'broma', que: envio?.resultado === 'frustrado' ? 'alarma' : 'broma' });
    } else if (a.tipo === 'echarMano') lista.push({ para, tipo: 'libre', que: 'ayuda' });
    else if (a.tipo === 'recomendar') lista.push({ para, tipo: 'alianza', que: 'recomendado' });
    else if (a.tipo === 'alianza') {
      if (a.paso === 'proponer' && propuestaDe(mio, estado.intervalo) === para) lista.push({ para, tipo: 'alianza', que: 'propuesta' }); // si no la ha retirado ya
      else if (a.paso === 'aceptar') lista.push({ para, tipo: 'alianza', que: 'aceptada' });
      else if (a.paso === 'rechazar') lista.push({ para, tipo: 'alianza', que: 'rechazada' });
      else if (a.paso === 'romper') lista.push({ para, tipo: 'alianza', que: 'rota' });
    }
  }
  return lista;
}

/** Lo que viaja cifrado hasta el navegador (lo lee public/sw.js). */
export function contenidoPush(aviso, calle = null) {
  return JSON.stringify({ tipo: aviso.tipo, titulo: aviso.titulo, texto: aviso.texto, abrir: aviso.abrir, ...(calle ? { calle } : {}) });
}

// ---------- A quién y cuándo ----------

/**
 * Avisador del servidor.
 *   enviar(suscripcion, contenido, { vida, tema, ahoraMs }) → Promise<código HTTP>   (servidor/webPush.js; en los tests, uno falso)
 *   publica: clave VAPID pública, para que la web compruebe que es la suya
 *   segundoPlano(promesa): que la función siga viva hasta que acabe, sin esperarla (EdgeRuntime.waitUntil)
 */
export function crearAvisador({ almacen, enviar, publica, segundoPlano = () => {}, alFallar = () => {} }) {
  async function mandar(s, contenido, opciones) {
    const codigo = await enviar(s, contenido, opciones);
    if (codigo === 404 || codigo === 410) await almacen.eliminarSuscripcion(s.id); // el navegador ya no la tiene
    return codigo;
  }

  async function repartir(calle, autor, sucesos, ahoraMs) {
    const miembros = (await almacen.miembros(calle)).filter((m) => m.usuario !== autor
      && !(m.ultimaConexion !== null && m.ultimaConexion > ahoraMs - RECIEN_CONECTADO_MS));
    const suyos = new Map(); // usuario → { tipo: [suceso] }
    for (const m of miembros) {
      for (const s of sucesos) {
        if (s.para !== 'todos' && s.para !== m.indice) continue;
        if (!suyos.has(m.usuario)) suyos.set(m.usuario, {});
        (suyos.get(m.usuario)[s.tipo] ??= []).push(s);
      }
    }
    if (!suyos.size) return;
    const envios = [];
    for (const s of await almacen.suscripcionesDe([...suyos.keys()])) {
      const minuto = minutoEnZona(ahoraMs, s.zona);
      for (const [tipo, lista] of Object.entries(suyos.get(s.usuario) ?? {})) {
        if (!TIPOS_AVISO[tipo]?.push || !quiereAviso(tipo, minuto, s)) continue;
        envios.push((async () => {
          if (!(await almacen.reservarAviso(s.id, tipo, ahoraMs, TIPOS_AVISO[tipo].espera))) return;
          await mandar(s, contenidoPush(componerAviso(lista), calle), { vida: TIPOS_AVISO[tipo].vida, tema: etiquetaAviso(tipo), ahoraMs });
        })());
      }
    }
    for (const r of await Promise.allSettled(envios)) if (r.status === 'rejected') alFallar(r.reason);
  }

  return {
    publica,
    /** Reparte los sucesos por detrás. No devuelve nada, no lanza nunca y quien lo llama no espera. */
    lanzar(calle, autor, sucesos, ahoraMs) {
      if (!sucesos.length) return;
      try {
        segundoPlano(repartir(calle, autor, sucesos, ahoraMs).catch(alFallar));
      } catch (e) {
        alFallar(e);
      }
    },
    /** Aviso de prueba a uno de los navegadores del usuario: { ok } o { ok: false, error }. Este sí se espera. */
    async probar(usuario, endpoint, ahoraMs) {
      const s = (await almacen.suscripcionesDe([usuario])).find((x) => x.endpoint === endpoint);
      if (!s) return { ok: false, error: 'Este navegador no está suscrito: apaga y enciende los avisos.' };
      if (!(await almacen.reservarAviso(s.id, 'prueba', ahoraMs, ESPERA_PRUEBA_MS))) return { ok: false, error: 'Acabas de probarlo: espera unos segundos.' };
      const contenido = JSON.stringify({ tipo: 'prueba', titulo: '🔔 La Calle', texto: 'Así te llegarán los avisos, aunque tengas el juego cerrado.', abrir: 'calle' });
      try {
        const codigo = await mandar(s, contenido, { vida: 60, tema: etiquetaAviso('prueba'), ahoraMs });
        return codigo >= 200 && codigo < 300 ? { ok: true } : { ok: false, error: `El servicio de avisos del navegador ha respondido ${codigo}.` };
      } catch (e) {
        alFallar(e);
        return { ok: false, error: 'No se ha podido hablar con el servicio de avisos del navegador.' };
      }
    },
  };
}

// ---------- Operaciones de `sync` ----------

/** Comprueba lo que manda el navegador. Devuelve { datos } o { error }. */
export function validarSuscripcion({ suscripcion, apagados = [], silencio = null, zona = 'UTC' } = {}) {
  const { endpoint, p256dh, auth } = suscripcion ?? {};
  if (typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT || !ENDPOINT_VALIDO.test(endpoint)) return { error: 'Ese servicio de avisos no se conoce.' };
  if (typeof p256dh !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(p256dh) || typeof auth !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(auth)) {
    return { error: 'Las claves de la suscripción no son válidas.' };
  }
  if (!Array.isArray(apagados)) return { error: 'La lista de avisos apagados no es válida.' };
  if (silencio !== null && !(minutoValido(silencio?.desde) && minutoValido(silencio?.hasta))) return { error: 'El horario de silencio no es válido.' };
  if (typeof zona !== 'string' || zona.length > 64) return { error: 'La zona horaria no es válida.' };
  try { new Intl.DateTimeFormat('en-GB', { timeZone: zona }); } catch { return { error: 'La zona horaria no es válida.' }; }
  return {
    datos: {
      endpoint, p256dh, auth, zona, apagados: IDS_AVISO.filter((id) => apagados.includes(id)),
      silencio: silencio === null ? null : { desde: silencio.desde, hasta: silencio.hasta },
    },
  };
}

export const OPERACIONES_AVISOS = ['avisosPush', 'guardarSuscripcion', 'borrarSuscripcion', 'probarPush'];

/**
 * Atiende una de OPERACIONES_AVISOS de un usuario ya autenticado. avisador: null si el servidor no tiene claves VAPID (entonces
 * no se guarda ninguna suscripción). mala(texto) crea el error 400 de servidor/sync.js.
 */
export async function atenderAvisos(almacen, usuario, peticion, ahoraMs, avisador, mala) {
  if (peticion.op === 'avisosPush') return { ok: true, activo: Boolean(avisador), publica: avisador?.publica ?? null };
  if (peticion.op === 'borrarSuscripcion') {
    if (typeof peticion.endpoint !== 'string') throw mala('Falta la suscripción.');
    await almacen.borrarSuscripcion(usuario, peticion.endpoint);
    return { ok: true };
  }
  if (!avisador) throw mala('El servidor aún no tiene avisos activados.');
  if (peticion.op === 'probarPush') {
    if (typeof peticion.endpoint !== 'string') throw mala('Falta la suscripción.');
    return avisador.probar(usuario, peticion.endpoint, ahoraMs);
  }
  const { datos, error } = validarSuscripcion(peticion);
  if (error) throw mala(error);
  await almacen.guardarSuscripcion(usuario, datos, ahoraMs, MAX_SUSCRIPCIONES);
  return { ok: true };
}

// ---------- Almacenes ----------

/** Suscripciones en memoria (tests). Se añade a crearAlmacenMemoria. */
export function suscripcionesEnMemoria() {
  let filas = [];
  let siguiente = 1;
  return {
    async guardarSuscripcion(usuario, datos, ahoraMs, maximo) {
      const vieja = filas.find((f) => f.endpoint === datos.endpoint);
      const nueva = { ...structuredClone(datos), id: vieja?.id ?? siguiente++, usuario, ultimos: vieja?.usuario === usuario ? vieja.ultimos : {}, actualizada: ahoraMs };
      filas = [...filas.filter((f) => f !== vieja), nueva];
      const suyas = filas.filter((f) => f.usuario === usuario).sort((a, b) => b.actualizada - a.actualizada || b.id - a.id);
      const sobran = new Set(suyas.slice(maximo));
      filas = filas.filter((f) => !sobran.has(f));
    },
    async borrarSuscripcion(usuario, endpoint) {
      filas = filas.filter((f) => f.usuario !== usuario || f.endpoint !== endpoint);
    },
    async suscripcionesDe(usuarios) {
      return structuredClone(filas.filter((f) => usuarios.includes(f.usuario)).map(({ ultimos, actualizada, ...f }) => f));
    },
    async reservarAviso(id, tipo, ahoraMs, esperaMs) {
      const f = filas.find((x) => x.id === id);
      if (!f || (f.ultimos[tipo] ?? 0) > ahoraMs - esperaMs) return false;
      f.ultimos[tipo] = ahoraMs;
      return true;
    },
    async eliminarSuscripcion(id) {
      filas = filas.filter((f) => f.id !== id);
    },
  };
}

/** Suscripciones en Postgres (tabla suscripciones_push). Se añade a crearAlmacenPostgres. */
export function suscripcionesEnPostgres(sql) {
  return {
    async guardarSuscripcion(usuario, d, ahoraMs, maximo) {
      const cuando = new Date(ahoraMs);
      await sql`
        insert into public.suscripciones_push as s
          (usuario_id, endpoint, p256dh, auth, apagados, silencio_desde, silencio_hasta, zona, actualizada)
        values (${usuario}, ${d.endpoint}, ${d.p256dh}, ${d.auth}, ${sql.json(d.apagados)}, ${d.silencio?.desde ?? null}, ${d.silencio?.hasta ?? null}, ${d.zona}, ${cuando})
        on conflict (endpoint) do update set
          usuario_id = excluded.usuario_id, p256dh = excluded.p256dh, auth = excluded.auth, apagados = excluded.apagados,
          silencio_desde = excluded.silencio_desde, silencio_hasta = excluded.silencio_hasta, zona = excluded.zona, actualizada = excluded.actualizada,
          ultimos = case when s.usuario_id = excluded.usuario_id then s.ultimos else '{}'::jsonb end`;
      await sql`
        delete from public.suscripciones_push where usuario_id = ${usuario} and id not in (
          select id from public.suscripciones_push where usuario_id = ${usuario} order by actualizada desc, id desc limit ${maximo})`;
    },
    async borrarSuscripcion(usuario, endpoint) {
      await sql`delete from public.suscripciones_push where usuario_id = ${usuario} and endpoint = ${endpoint}`;
    },
    async suscripcionesDe(usuarios) {
      if (!usuarios.length) return [];
      const filas = await sql`
        select id, usuario_id, endpoint, p256dh, auth, apagados, silencio_desde, silencio_hasta, zona
        from public.suscripciones_push where usuario_id in ${sql(usuarios)}`;
      return filas.map((f) => ({
        id: f.id, usuario: f.usuario_id, endpoint: f.endpoint, p256dh: f.p256dh, auth: f.auth, zona: f.zona, apagados: f.apagados,
        silencio: f.silencio_desde === null ? null : { desde: f.silencio_desde, hasta: f.silencio_hasta },
      }));
    },
    async reservarAviso(id, tipo, ahoraMs, esperaMs) {
      const filas = await sql`
        update public.suscripciones_push set ultimos = ultimos || jsonb_build_object(${tipo}::text, ${ahoraMs}::bigint)
        where id = ${id} and coalesce((ultimos ->> ${tipo}::text)::bigint, 0) <= ${ahoraMs - esperaMs}::bigint returning id`;
      return filas.length === 1;
    },
    async eliminarSuscripcion(id) {
      await sql`delete from public.suscripciones_push where id = ${id}`;
    },
  };
}
