-- La Calle · fase E: quién está conectado en cada calle.
-- Reglas: las tablas y columnas no se renombran nunca; cualquier cambio va en una migración nueva.
-- La función Edge `sync` (service_role) apunta aquí la hora de cada sincronización. Los jugadores la leen con
-- el permiso de lectura que ya tienen sobre los miembros de sus calles (RLS «miembros: leer los de tus calles»);
-- no pueden escribirla.
alter table public.miembros add column ultima_conexion timestamptz;

comment on column public.miembros.ultima_conexion is
  'Última vez que el jugador sincronizó con esta calle (null: aún no ha sincronizado desde que existe la columna).';
