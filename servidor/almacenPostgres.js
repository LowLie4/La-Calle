// Almacén de servidor/sync.js sobre Postgres (Supabase), con el cliente `postgres` (npm). Lo usa la función
// Edge `sync` con la conexión directa a la base de datos; los tests lo prueban contra un Postgres local.
// Las escrituras delicadas van por funciones SQL (crear_calle, guardar_estado) definidas en las migraciones.
import { suscripcionesEnPostgres } from './avisos.js';

export function crearAlmacenPostgres(sql) {
  return {
    ...suscripcionesEnPostgres(sql),
    async crearCalle({ nombre, codigo, creadaPor, estado }) {
      try {
        const [f] = await sql`select public.crear_calle(${nombre}, ${codigo}, ${creadaPor}, ${sql.json(estado)}) as id`;
        return f.id;
      } catch (e) {
        if (e?.code === '23505') throw { duplicado: true }; // código de invitación repetido
        throw e;
      }
    },
    async calleDeCodigo(codigo) {
      const [f] = await sql`select id, nombre from public.calles where codigo = ${codigo}`;
      return f ?? null;
    },
    async miembro(calle, usuario) {
      const [f] = await sql`select indice from public.miembros where calle_id = ${calle} and usuario_id = ${usuario}`;
      return f ?? null;
    },
    async miembros(calle) {
      const filas = await sql`
        select m.usuario_id, m.indice, m.ultima_conexion, p.nombre
        from public.miembros m left join public.perfiles p on p.id = m.usuario_id
        where m.calle_id = ${calle}`;
      return filas.map((f) => ({
        usuario: f.usuario_id, indice: f.indice, nombre: f.nombre || null,
        ultimaConexion: f.ultima_conexion ? new Date(f.ultima_conexion).getTime() : null,
      }));
    },
    async conectar(calle, usuario, ahoraMs) {
      const [f] = await sql`
        update public.miembros set ultima_conexion = ${new Date(ahoraMs)}
        where calle_id = ${calle} and usuario_id = ${usuario} returning indice`;
      return f ?? null;
    },
    async anadirMiembro(calle, usuario, indice) {
      const filas = await sql`
        insert into public.miembros (calle_id, usuario_id, indice) values (${calle}, ${usuario}, ${indice})
        on conflict do nothing returning indice`;
      return filas.length === 1;
    },
    async leerEstado(calle) {
      const [f] = await sql`select version, estado from public.estados where calle_id = ${calle}`;
      return f ? { version: f.version, estado: f.estado } : null;
    },
    async guardarEstado(calle, estado, versionAnterior) {
      const [f] = await sql`select public.guardar_estado(${calle}, ${sql.json(estado)}, ${versionAnterior}) as hecho`;
      return f.hecho === true;
    },
    async quitarMiembro(calle, usuario, estado, versionAnterior) {
      // Una sola sentencia (y por tanto una transacción): al miembro solo se le borra si el estado se ha guardado.
      const [f] = await sql`
        with guardado as materialized (select public.guardar_estado(${calle}, ${sql.json(estado)}, ${versionAnterior}) as hecho),
          quitado as (
            delete from public.miembros m using guardado g
            where g.hecho and m.calle_id = ${calle} and m.usuario_id = ${usuario} returning m.indice)
        select hecho from guardado`;
      return f.hecho === true;
    },
    async registrarAcciones(calle, usuario, lista) {
      if (!lista.length) return;
      const filas = lista.map((a) => ({
        calle_id: calle, usuario_id: usuario, intervalo: a.intervalo, accion: sql.json(a.accion),
        aceptada: a.aceptada, motivo: a.motivo,
      }));
      await sql`insert into public.acciones ${sql(filas, 'calle_id', 'usuario_id', 'intervalo', 'accion', 'aceptada', 'motivo')}`;
    },
    async guardarMensaje(calle, usuario, texto, ahoraMs, esperaMs) {
      // Una sola sentencia: se inserta solo si ese usuario no escribió en esta calle hace menos de esperaMs.
      const [f] = await sql`
        with nuevo as (
          insert into public.mensajes (calle_id, usuario_id, texto, creado)
          select ${calle}::uuid, ${usuario}::uuid, ${texto}::text, ${new Date(ahoraMs)}::timestamptz
          where not exists (
            select 1 from public.mensajes
            where calle_id = ${calle}::uuid and usuario_id = ${usuario}::uuid and creado > ${new Date(ahoraMs - esperaMs)}::timestamptz)
          returning id, creado)
        select n.id, n.creado, p.nombre from nuevo n left join public.perfiles p on p.id = ${usuario}::uuid`;
      return f ? { id: Number(f.id), creado: new Date(f.creado).getTime(), nombre: f.nombre || null } : null;
    },
    async listarMensajes(calle, { desde = 0, limite = 100 }) {
      const filas = await sql`
        select * from (
          select m.id, m.usuario_id, mi.indice, p.nombre, m.texto, m.creado
          from public.mensajes m
            left join public.miembros mi on mi.calle_id = m.calle_id and mi.usuario_id = m.usuario_id
            left join public.perfiles p on p.id = m.usuario_id
          where m.calle_id = ${calle} and m.id > ${desde}
          order by m.creado desc, m.id desc limit ${limite}) t
        order by t.creado, t.id`;
      return filas.map((f) => ({
        id: Number(f.id), usuario: f.usuario_id, indice: f.indice ?? null, nombre: f.nombre || null,
        texto: f.texto, creado: new Date(f.creado).getTime(),
      }));
    },
    async callesDe(usuario) {
      const filas = await sql`
        select c.id, c.nombre, c.codigo, m.indice from public.miembros m join public.calles c on c.id = m.calle_id
        where m.usuario_id = ${usuario} order by m.unido`;
      return filas.map((f) => ({ id: f.id, nombre: f.nombre, codigo: f.codigo, indice: f.indice }));
    },
  };
}
