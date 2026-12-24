-- La Calle · avisos con el juego cerrado (Web Push; docs/avisos.md, sección 3.3).
-- Reglas: las tablas y columnas no se renombran nunca; cualquier cambio va en una migración nueva.
-- Una fila por navegador suscrito. Las guarda, actualiza y borra la función Edge `sync`, que es quien manda los avisos.
create table public.suscripciones_push (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  -- Dirección del servicio de push de ese navegador. Nuestro servidor le escribe, así que solo valen los servicios conocidos
  -- (lo mismo que ENDPOINT_VALIDO, en servidor/avisos.js): si no, se podría usar para llamar a cualquier sitio.
  endpoint text not null unique check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'),
  -- Claves públicas del navegador para cifrar lo que se le manda.
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  -- Preferencias: tipos de aviso apagados y horario de silencio (minutos del día en su zona; null: sin silencio).
  apagados jsonb not null default '[]' check (jsonb_typeof(apagados) = 'array'),
  silencio_desde smallint check (silencio_desde between 0 and 1439),
  silencio_hasta smallint check (silencio_hasta between 0 and 1439),
  zona text not null default 'UTC' check (char_length(zona) <= 64),
  -- Cuándo se mandó el último de cada tipo ({ tipo: ms }), para no molestar.
  ultimos jsonb not null default '{}' check (jsonb_typeof(ultimos) = 'object'),
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now(),
  check ((silencio_desde is null) = (silencio_hasta is null))
);
create index suscripciones_push_usuario on public.suscripciones_push (usuario_id);

alter table public.suscripciones_push enable row level security;

create policy "suscripciones_push: ver las tuyas" on public.suscripciones_push
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "suscripciones_push: crear las tuyas" on public.suscripciones_push
  for insert to authenticated with check (usuario_id = (select auth.uid()));
create policy "suscripciones_push: borrar las tuyas" on public.suscripciones_push
  for delete to authenticated using (usuario_id = (select auth.uid()));

-- Además de la RLS, los privilegios: nada para anónimos; nadie cambia una fila ni escribe `ultimos` a mano.
revoke all on public.suscripciones_push from anon, authenticated;
grant select, delete on public.suscripciones_push to authenticated;
grant insert (usuario_id, endpoint, p256dh, auth, apagados, silencio_desde, silencio_hasta, zona) on public.suscripciones_push to authenticated;
grant all on public.suscripciones_push to service_role;
