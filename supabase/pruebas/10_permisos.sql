-- Comprobaciones de permisos (falla con un error si algo no es como debe).
\set ON_ERROR_STOP on
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@ejemplo.test', '{"full_name":"Ana"}'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@ejemplo.test', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'cris@ejemplo.test', '{}');

-- La función Edge (service_role) crea una calle para Ana y mete a Beto.
set role service_role;
select public.crear_calle('Calle Mayor', 'ABC234', '00000000-0000-0000-0000-00000000000a', '{"intervalo": 100, "locales": []}') as calle \gset
insert into public.miembros (calle_id, usuario_id, indice) values
  (:'calle', '00000000-0000-0000-0000-00000000000a', 0), (:'calle', '00000000-0000-0000-0000-00000000000b', 3);
do $$ begin
  if not public.guardar_estado((select id from public.calles), '{"intervalo": 101}', 1) then raise exception 'guardar v1 debía ir'; end if;
  if public.guardar_estado((select id from public.calles), '{"intervalo": 102}', 1) then raise exception 'guardar con versión vieja no debía ir'; end if;
  if (select version from public.estados) <> 2 then raise exception 'versión esperada 2'; end if;
end $$;
-- Código repetido: unique_violation.
do $$ begin
  perform public.crear_calle('Otra', 'ABC234', '00000000-0000-0000-0000-00000000000a', '{"intervalo": 1}');
  raise exception 'el código repetido debía fallar';
exception when unique_violation then null;
end $$;
-- Última conexión (fase E): la apunta la función Edge.
update public.miembros set ultima_conexion = now() where usuario_id = '00000000-0000-0000-0000-00000000000a';
-- Chat (fase F): solo la función Edge guarda mensajes, y la tabla vigila el largo del texto.
insert into public.mensajes (calle_id, usuario_id, texto) values
  ((select id from public.calles), '00000000-0000-0000-0000-00000000000a', 'Hola, vecinos'),
  ((select id from public.calles), '00000000-0000-0000-0000-00000000000b', 'Buenas');
do $$ begin
  insert into public.mensajes (calle_id, usuario_id, texto) values ((select id from public.calles), '00000000-0000-0000-0000-00000000000a', '');
  raise exception 'un mensaje vacío debía fallar';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.mensajes (calle_id, usuario_id, texto) values ((select id from public.calles), '00000000-0000-0000-0000-00000000000a', repeat('x', 281));
  raise exception 'un mensaje de 281 caracteres debía fallar';
exception when check_violation then null;
end $$;
insert into public.mensajes (calle_id, usuario_id, texto) values ((select id from public.calles), '00000000-0000-0000-0000-00000000000a', repeat('ñ', 280));
-- Avisos con el juego cerrado: la función Edge guarda la suscripción de cada navegador (aquí, una de Ana).
insert into public.suscripciones_push (usuario_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-00000000000a', 'https://fcm.googleapis.com/fcm/send/ana', repeat('A', 87), repeat('A', 22));
do $$ begin
  insert into public.suscripciones_push (usuario_id, endpoint, p256dh, auth) values
    ('00000000-0000-0000-0000-00000000000a', 'https://fcm.googleapis.com.malo.test/x', repeat('A', 87), repeat('A', 22));
  raise exception 'una dirección que no es de un servicio de push debía fallar';
exception when check_violation then null;
end $$;
reset role;

-- Perfil automático.
do $$ begin
  if (select nombre from public.perfiles where id = '00000000-0000-0000-0000-00000000000a') <> 'Ana' then raise exception 'perfil de Ana'; end if;
  if (select nombre from public.perfiles where id = '00000000-0000-0000-0000-00000000000b') <> 'beto' then raise exception 'perfil de Beto'; end if;
end $$;

-- Beto (miembro) ve la calle, a sus miembros y el perfil de Ana; no puede escribir.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  if (select count(*) from public.calles) <> 1 then raise exception 'Beto debía ver su calle'; end if;
  if (select count(*) from public.miembros) <> 2 then raise exception 'Beto debía ver a los dos miembros'; end if;
  if (select count(*) from public.perfiles) <> 2 then raise exception 'Beto debía ver su perfil y el de Ana'; end if;
end $$;
-- Ni el estado ni las acciones se leen directamente (sabotajes, S1): ahí consta quién ha saboteado a quién.
do $$ begin
  perform count(*) from public.estados;
  raise exception 'Beto no debía poder leer el estado de su calle directamente';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform count(*) from public.acciones;
  raise exception 'Beto no debía poder leer las acciones de su calle';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  if (select ultima_conexion from public.miembros where usuario_id = '00000000-0000-0000-0000-00000000000a') is null
    then raise exception 'Beto debía ver cuándo se conectó Ana'; end if;
end $$;
do $$ begin
  update public.miembros set ultima_conexion = now() + interval '1 day';
  raise exception 'Beto no debía poder cambiar la última conexión';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.estados set estado = '{"dinero": 999999}';
  raise exception 'Beto no debía poder escribir el estado';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.miembros (calle_id, usuario_id, indice) values ((select id from public.calles), '00000000-0000-0000-0000-00000000000b', 5);
  raise exception 'Beto no debía poder meterse en otro hueco';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform public.guardar_estado((select id from public.calles), '{"intervalo": 1}', 2);
  raise exception 'Beto no debía poder llamar a guardar_estado';
exception when insufficient_privilege then null;
end $$;
-- Chat: Beto lee los mensajes de su calle, pero no puede escribir, cambiar ni borrar nada (ni en su nombre ni en el de otro).
do $$ begin
  if (select count(*) from public.mensajes) <> 3 then raise exception 'Beto debía ver los 3 mensajes de su calle'; end if;
end $$;
do $$ begin
  insert into public.mensajes (calle_id, usuario_id, texto) values ((select id from public.calles), '00000000-0000-0000-0000-00000000000b', 'a mano');
  raise exception 'Beto no debía poder insertar un mensaje directamente';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.mensajes (calle_id, usuario_id, texto) values ((select id from public.calles), '00000000-0000-0000-0000-00000000000a', 'suplantando a Ana');
  raise exception 'Beto no debía poder escribir en nombre de Ana';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.mensajes set texto = 'editado';
  raise exception 'Beto no debía poder editar mensajes';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  delete from public.mensajes;
  raise exception 'Beto no debía poder borrar mensajes';
exception when insufficient_privilege then null;
end $$;
-- Avisos: Beto crea, ve y borra sus suscripciones; no ve las de Ana, ni las crea en su nombre, ni cambia ninguna.
insert into public.suscripciones_push (usuario_id, endpoint, p256dh, auth, apagados, silencio_desde, silencio_hasta, zona) values
  ('00000000-0000-0000-0000-00000000000b', 'https://fcm.googleapis.com/fcm/send/beto', repeat('B', 87), repeat('B', 22), '["chat"]', 1380, 480, 'Europe/Madrid');
do $$ begin
  if (select count(*) from public.suscripciones_push) <> 1 then raise exception 'Beto solo debía ver su suscripción'; end if;
end $$;
do $$ begin
  insert into public.suscripciones_push (usuario_id, endpoint, p256dh, auth) values
    ('00000000-0000-0000-0000-00000000000a', 'https://fcm.googleapis.com/fcm/send/falsa', repeat('B', 87), repeat('B', 22));
  raise exception 'Beto no debía poder crear una suscripción de Ana';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.suscripciones_push set zona = 'UTC';
  raise exception 'Beto no debía poder cambiar suscripciones';
exception when insufficient_privilege then null;
end $$;
delete from public.suscripciones_push; -- RLS: solo borra la suya
reset role;
do $$ begin
  if (select string_agg(endpoint, ',') from public.suscripciones_push) is distinct from 'https://fcm.googleapis.com/fcm/send/ana'
    then raise exception 'Beto debía borrar su suscripción y solo la suya'; end if;
end $$;
set role authenticated;
update public.perfiles set nombre = 'Beto el del bar' where id = '00000000-0000-0000-0000-00000000000b';
update public.perfiles set nombre = 'pirateado' where id = '00000000-0000-0000-0000-00000000000a'; -- RLS: no toca nada
do $$ begin
  if (select nombre from public.perfiles where id = '00000000-0000-0000-0000-00000000000a') <> 'Ana' then raise exception 'Beto cambió el perfil de Ana'; end if;
end $$;

-- Cris (no es miembro) no ve nada.
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  if (select count(*) from public.calles) + (select count(*) from public.miembros)
     + (select count(*) from public.mensajes) + (select count(*) from public.suscripciones_push) <> 0 then raise exception 'Cris no debía ver nada'; end if;
  if (select count(*) from public.perfiles) <> 1 then raise exception 'Cris solo debía ver su perfil'; end if;
end $$;

do $$ begin
  perform count(*) from public.estados;
  raise exception 'Cris no debía poder leer ningún estado';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform count(*) from public.acciones;
  raise exception 'Cris no debía poder leer ninguna acción';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.mensajes (calle_id, usuario_id, texto) values ((select id from public.calles), '00000000-0000-0000-0000-00000000000c', 'me cuelo');
  raise exception 'Cris no debía poder escribir en una calle ajena';
exception when insufficient_privilege then null;
end $$;

-- Anónimo: nada de nada.
reset role;
set role anon;
do $$ begin
  perform count(*) from public.mensajes;
  raise exception 'anon no debía poder leer los mensajes';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform count(*) from public.suscripciones_push;
  raise exception 'anon no debía poder leer las suscripciones';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform count(*) from public.estados;
  raise exception 'anon no debía poder leer';
exception when insufficient_privilege then null;
end $$;
-- …salvo el latido, que no enseña nada.
do $$ begin
  if not public.latido() then raise exception 'el latido debía responder'; end if;
end $$;
do $$ begin
  perform public.guardar_estado(gen_random_uuid(), '{}'::jsonb, 1);
  raise exception 'anon no debía poder guardar';
exception when insufficient_privilege then null;
end $$;
reset role;
select 'permisos: todo bien' as resultado;
