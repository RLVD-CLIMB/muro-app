-- Lo que deja en el almacén una cuenta borrada: lo encuentra y lo borra el administrador principal, y nada más que eso.
create function tests.files_start() returns void language plpgsql as $$
declare gone uuid := '99999999-0000-0000-0000-000000000001';
begin
  perform tests.as_owner();
  -- El almacén solo deja borrar desde su servicio; aquí se imita
  perform set_config('storage.allow_delete_query', 'true', true);
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  insert into storage.objects (bucket_id, name) values
    ('chat-media', gone || '/' || tests.uid('C') || '/sin-entrenador.jpg'),
    ('chat-media', tests.uid('B') || '/' || gone || '/sin-cliente.jpg'),
    ('chat-media', tests.uid('B') || '/' || tests.uid('C') || '/viva.jpg'),
    ('exercise-photos', gone || '/suelta.jpg'),
    ('exercise-photos', gone || '/en-uso.jpg'),
    ('exercise-photos', tests.uid('B') || '/viva.jpg'),
    ('site-requests', gone || '/r/1.jpg'),
    ('wall-photos', gone || '/pared.jpg');
  insert into public.exercises (owner_id, name, category, measure, photo_path) values (tests.uid('B'), 'Copiado', 'dedos', 'libre', gone || '/en-uso.jpg');
end $$;
create function tests.files_seen() returns text[] language sql as $$
  select coalesce(array_agg(split_part(name, '/', -1) order by name collate "C"), '{}') from storage.objects
   where bucket_id in ('chat-media', 'exercise-photos') and name like any (array['99999999-%', '%/99999999-%', '%/viva.jpg'])
$$;

create function tests.test_450_el_principal() returns setof text language plpgsql as $$
begin
  perform tests.files_start();
  perform tests.as_user('A');
  return next is((select array_agg(bucket || ':' || split_part(path, '/', -1) order by bucket, split_part(path, '/', -1)) from public.left_behind_files() where path like '%99999999-0000-0000-0000-000000000001%'),
    array['chat-media:sin-cliente.jpg', 'chat-media:sin-entrenador.jpg', 'exercise-photos:suelta.jpg', 'site-requests:1.jpg'],
    'salen los de cuentas borradas; ni los de conversaciones vivas, ni la foto que otro ejercicio usa, ni los de paredes');
  return next ok(not (tests.files_seen() && array['viva.jpg', 'en-uso.jpg']), 'sigue sin poder ver lo de las conversaciones vivas');
  delete from storage.objects where bucket_id in ('chat-media', 'exercise-photos', 'site-requests') and (name like '%99999999-0000-0000-0000-000000000001%' or name like '%/viva.jpg');
  perform tests.as_owner();
  return next is((select count(*)::int from storage.objects where name like '%99999999-0000-0000-0000-000000000001%'), 2, 'borra lo suelto y deja la foto en uso y la de pared');
  return next is((select count(*)::int from storage.objects where bucket_id in ('chat-media', 'exercise-photos') and name like tests.uid('B') || '/%/viva.jpg' or name = tests.uid('B') || '/viva.jpg'), 2, 'lo de cuentas vivas sigue');
end $$;

create function tests.test_450_los_demas() returns setof text language plpgsql as $$
begin
  perform tests.files_start();
  update public.profiles set is_admin = true where id = tests.uid('C');
  perform tests.as_user('C');
  return next throws_ok('select * from public.left_behind_files()', '42501', null, 'otro administrador no pide la lista');
  return next is(tests.files_seen(), array['viva.jpg', 'sin-entrenador.jpg'], 'y solo ve los de sus conversaciones');
  perform tests.as_anon();
  return next throws_ok('select * from public.left_behind_files()', '42501', null, 'sin cuenta, tampoco');
end $$;

-- Al borrar su cuenta, la app quita antes sus fotos de ejercicios: para borrarlas hay que poder verlas
create function tests.test_450_quitar_las_mias() returns setof text language plpgsql as $$
begin
  perform tests.files_start();
  perform tests.as_user('B');
  delete from storage.objects where bucket_id = 'exercise-photos' and name = tests.uid('B') || '/viva.jpg';
  perform tests.as_owner();
  return next is((select count(*)::int from storage.objects where bucket_id = 'exercise-photos' and name = tests.uid('B') || '/viva.jpg'), 0, 'cada uno borra las suyas');
end $$;
