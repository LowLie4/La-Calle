// Almacén de servidor/sync.js sobre Postgres (Supabase), con el cliente `postgres` (npm). Lo usa la función
// Edge `sync` con la conexión directa a la base de datos; los tests lo prueban contra un Postgres local.
// Las escrituras delicadas van por funciones SQL (crear_calle, guardar_estado) definidas en las migraciones.

export function crearAlmacenPostgres(sql) {
  return {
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
    async registrarAcciones(calle, usuario, lista) {
      if (!lista.length) return;
      const filas = lista.map((a) => ({
        calle_id: calle, usuario_id: usuario, intervalo: a.intervalo, accion: sql.json(a.accion),
        aceptada: a.aceptada, motivo: a.motivo,
      }));
      await sql`insert into public.acciones ${sql(filas, 'calle_id', 'usuario_id', 'intervalo', 'accion', 'aceptada', 'motivo')}`;
    },
    async callesDe(usuario) {
      const filas = await sql`
        select c.id, c.nombre, c.codigo, m.indice from public.miembros m join public.calles c on c.id = m.calle_id
        where m.usuario_id = ${usuario} order by m.unido`;
      return filas.map((f) => ({ id: f.id, nombre: f.nombre, codigo: f.codigo, indice: f.indice }));
    },
  };
}
