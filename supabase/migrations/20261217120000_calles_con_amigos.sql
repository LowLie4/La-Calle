-- La Calle · fase 4: cuentas y calles con amigos.
-- Reglas: las tablas y columnas no se renombran nunca; cualquier cambio va en una migración nueva.
-- Solo la función Edge `sync` (con la clave service_role, que se salta RLS) escribe partidas: los jugadores
-- solo pueden leer las calles en las que juegan y cambiar el nombre de su perfil.

-- ---------- Tablas ----------
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '' check (char_length(nombre) <= 40),
  creado timestamptz not null default now()
);

create table public.calles (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 40),
  codigo text not null unique check (codigo ~ '^[A-Z2-9]{6}$'),
  creada_por uuid not null references auth.users (id) on delete cascade,
  creada timestamptz not null default now()
);

create table public.miembros (
  calle_id uuid not null references public.calles (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  indice smallint not null check (indice between 0 and 7),
  unido timestamptz not null default now(),
  primary key (calle_id, usuario_id),
  unique (calle_id, indice)
);
create index miembros_usuario on public.miembros (usuario_id);

-- Estado de la calle (la simulación entera en JSON). version sirve para no pisar a otro jugador:
-- se guarda solo si nadie lo ha cambiado desde que se leyó.
create table public.estados (
  calle_id uuid primary key references public.calles (id) on delete cascade,
  version integer not null default 1 check (version >= 1),
  intervalo integer not null,
  estado jsonb not null,
  actualizado timestamptz not null default now()
);

-- Acciones recibidas (aceptadas o no): sirven para revisar partidas y, más adelante, para el registro.
create table public.acciones (
  id bigint generated always as identity primary key,
  calle_id uuid not null references public.calles (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  intervalo integer not null,
  accion jsonb not null,
  aceptada boolean not null,
  motivo text,
  creada timestamptz not null default now()
);
create index acciones_calle on public.acciones (calle_id, creada desc);

-- ---------- Permisos (RLS) ----------
alter table public.perfiles enable row level security;
alter table public.calles enable row level security;
alter table public.miembros enable row level security;
alter table public.estados enable row level security;
alter table public.acciones enable row level security;

-- ¿Juega el usuario actual en esa calle? (security definer para no entrar en bucle con la RLS de miembros)
create function public.es_miembro(p_calle uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.calle_id = p_calle and m.usuario_id = (select auth.uid()));
$$;

-- ¿Comparte calle el usuario actual con este otro?
create function public.es_vecino(p_usuario uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros a join public.miembros b on a.calle_id = b.calle_id
    where a.usuario_id = (select auth.uid()) and b.usuario_id = p_usuario
  );
$$;

create policy "perfiles: leer el tuyo y los de tus vecinos" on public.perfiles
  for select to authenticated using (id = (select auth.uid()) or public.es_vecino(id));
create policy "perfiles: cambiar el tuyo" on public.perfiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "calles: leer en las que juegas" on public.calles
  for select to authenticated using (public.es_miembro(id));
create policy "miembros: leer los de tus calles" on public.miembros
  for select to authenticated using (public.es_miembro(calle_id));
create policy "estados: leer los de tus calles" on public.estados
  for select to authenticated using (public.es_miembro(calle_id));
create policy "acciones: leer las de tus calles" on public.acciones
  for select to authenticated using (public.es_miembro(calle_id));

-- Además de la RLS, los privilegios: nada para anónimos; los jugadores solo leen (y renombran su perfil).
revoke all on public.perfiles, public.calles, public.miembros, public.estados, public.acciones from anon, authenticated;
grant select on public.perfiles, public.calles, public.miembros, public.estados, public.acciones to authenticated;
grant update (nombre) on public.perfiles to authenticated;
grant all on public.perfiles, public.calles, public.miembros, public.estados, public.acciones to service_role;
revoke execute on function public.es_miembro(uuid), public.es_vecino(uuid) from public, anon;
grant execute on function public.es_miembro(uuid), public.es_vecino(uuid) to authenticated, service_role;

-- ---------- Funciones para la función Edge (solo service_role) ----------
-- Crea la calle y su estado en la misma transacción. Si el código ya existe, falla con unique_violation (23505).
create function public.crear_calle(p_nombre text, p_codigo text, p_creada_por uuid, p_estado jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.calles (nombre, codigo, creada_por) values (p_nombre, p_codigo, p_creada_por) returning id into v_id;
  insert into public.estados (calle_id, version, intervalo, estado) values (v_id, 1, (p_estado ->> 'intervalo')::integer, p_estado);
  return v_id;
end;
$$;

-- Guarda el estado solo si sigue en la versión leída. Devuelve si se ha guardado.
create function public.guardar_estado(p_calle uuid, p_estado jsonb, p_version integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.estados
    set estado = p_estado, intervalo = (p_estado ->> 'intervalo')::integer, version = version + 1, actualizado = now()
    where calle_id = p_calle and version = p_version;
  return found;
end;
$$;

revoke execute on function public.crear_calle(text, text, uuid, jsonb), public.guardar_estado(uuid, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.crear_calle(text, text, uuid, jsonb), public.guardar_estado(uuid, jsonb, integer) to service_role;

-- ---------- Perfil automático al registrarse ----------
create function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name',
                                split_part(coalesce(new.email, ''), '@', 1)), 40));
  return new;
end;
$$;
revoke execute on function public.crear_perfil() from public, anon, authenticated;

create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- ---------- Latido ----------
-- Un workflow semanal la llama (POST /rest/v1/rpc/latido con la clave anónima) para que Supabase no pause
-- el proyecto gratuito por falta de actividad. No devuelve nada de nadie.
create function public.latido() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.estados limit 1;
  return true;
end;
$$;
revoke execute on function public.latido() from public;
grant execute on function public.latido() to anon, authenticated, service_role;
