-- La Calle · fase F: chat de texto de calle (solo entre los miembros de la calle; sin mensajes privados).
-- Reglas: las tablas y columnas no se renombran nunca; cualquier cambio va en una migración nueva.
-- Como el resto de tablas: los jugadores solo leen los mensajes de sus calles (RLS con es_miembro) y NO pueden
-- insertar, cambiar ni borrar nada. Solo la función Edge `sync` (service_role, que se salta RLS) guarda mensajes,
-- después de comprobar que quien escribe es miembro, el largo del texto y que no va demasiado rápido.
-- Los avisos en tiempo real no leen esta tabla: usan el canal broadcast `calle:<id>` que ya existe (js/red/supabase.js),
-- así que no hace falta añadirla a la publicación supabase_realtime.
create table public.mensajes (
  id bigint generated always as identity primary key,
  calle_id uuid not null references public.calles (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 280),
  creado timestamptz not null default now()
);
create index mensajes_calle_creado on public.mensajes (calle_id, creado desc);

alter table public.mensajes enable row level security;

create policy "mensajes: leer los de tus calles" on public.mensajes
  for select to authenticated using (public.es_miembro(calle_id));

-- Además de la RLS, los privilegios: nada para anónimos; los jugadores solo leen.
revoke all on public.mensajes from anon, authenticated;
grant select on public.mensajes to authenticated;
grant all on public.mensajes to service_role;
