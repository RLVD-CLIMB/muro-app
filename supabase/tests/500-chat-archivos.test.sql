-- Fotos y vídeos del chat en R2: la base decide quién sube, qué y cuánto. B entrena a C; A es admin y no pinta nada aquí.
create function tests.archivos_base() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_coach = true where id = tests.uid('B');
  insert into public.coach_clients (coach_id, client_id, status) values (tests.uid('B'), tests.uid('C'), 'activo');
  delete from public.chat_files; -- se deshace al acabar
end $$;
create function tests.reserva(m int, files jsonb) returns setof text language sql as $$
  select path from public.reserve_chat_files(('62000000-0000-0000-0000-00000000000' || m)::uuid, tests.uid('B'), tests.uid('C'), files)
$$;

create function tests.test_500_subir() returns setof text language plpgsql as $$
declare pareja text := tests.uid('B') || '/' || tests.uid('C') || '/62000000-0000-0000-0000-000000000001/';
begin
  perform tests.archivos_base();
  perform tests.as_user('C');
  return next set_eq($q$ select tests.reserva(1, '[{"n":0,"kind":"video","type":"video/mp4","bytes":9000000},{"n":0,"kind":"poster","type":"image/jpeg","bytes":40000}]') $q$,
    array['v60/' || pareja || '0.mp4', 'fijo/' || pareja || '0-p.jpg'], 'el vídeo va a la carpeta que se borra y su portada a la que no');
  return next lives_ok($q$ select tests.reserva(1, '[{"n":0,"kind":"video","type":"video/mp4","bytes":9000000}]') $q$, 'si se cortó, se puede volver a subir');
  perform tests.as_user('B');
  return next throws_ok($q$ select tests.reserva(1, '[{"n":0,"kind":"video","type":"video/mp4","bytes":9000000}]') $q$, '42501', null, 'el otro no pisa lo que estoy subiendo');
  perform tests.as_user('A');
  return next throws_ok($q$ select tests.reserva(2, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":9}]') $q$, '42501', null, 'quien no es de la pareja no sube, ni siendo admin');
  perform tests.as_owner();
  insert into public.messages (id, coach_id, client_id, sender_id, body) values ('62000000-0000-0000-0000-000000000003', tests.uid('B'), tests.uid('C'), tests.uid('C'), 'ya');
  perform tests.as_user('C');
  return next throws_ok($q$ select tests.reserva(3, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":9}]') $q$, '23505', null, 'lo ya enviado no se cambia');
  perform tests.as_owner();
  update public.coach_clients set status = 'terminado' where coach_id = tests.uid('B') and client_id = tests.uid('C');
  perform tests.as_user('C');
  return next throws_ok($q$ select tests.reserva(2, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":9}]') $q$, '42501', null, 'sin entrenar juntos no se sube');
end $$;

create function tests.test_500_que_se_admite() returns setof text language plpgsql as $$
declare c record;
begin
  perform tests.archivos_base();
  perform tests.as_user('C');
  for c in select * from (values
    ('[]', 'nada'), ('{}', 'algo que no es una lista'), ('[null]', 'un hueco'), ('[{"n":0,"kind":"image","type":"image/jpeg"}]', 'sin decir cuánto pesa'),
    ('[{"n":0,"kind":"video","type":"text/html","bytes":9}]', 'una página web'), ('[{"n":0,"kind":"image","type":"image/svg+xml","bytes":9}]', 'un dibujo con código'),
    ('[{"n":0,"kind":"video","type":"video/mp4","bytes":62914561}]', 'un vídeo de más de 60 MB'), ('[{"n":0,"kind":"image","type":"image/jpeg","bytes":5242881}]', 'una foto de más de 5 MB'),
    ('[{"n":0,"kind":"image","type":"image/jpeg","bytes":0}]', 'un archivo vacío'), ('[{"n":4,"kind":"image","type":"image/jpeg","bytes":9}]', 'un quinto archivo'),
    ('[{"n":0,"kind":"image","type":"image/jpeg","bytes":9},{"n":0,"kind":"image","type":"image/jpeg","bytes":9}]', 'dos en el mismo sitio')) v(files, que)
  loop
    return next throws_ok(format('select tests.reserva(1, %L)', c.files), '22023', null, 'no se admite ' || c.que);
  end loop;
end $$;

create function tests.test_500_topes() returns setof text language plpgsql as $$
declare gb bigint := 1024 * 1024 * 1024;
begin
  perform tests.archivos_base();
  insert into public.chat_files (path, message_id, coach_id, client_id, owner_id, kind, bytes, created_at) values
    ('fijo/lleno', gen_random_uuid(), tests.uid('B'), tests.uid('C'), tests.uid('C'), 'video', gb - 100, now()),
    ('v60/viejo', gen_random_uuid(), tests.uid('B'), tests.uid('C'), tests.uid('C'), 'video', gb, now() - interval '62 days');
  perform tests.as_user('C');
  return next lives_ok($q$ select tests.reserva(1, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":100}]') $q$, 'cabe justo: lo de hace más de 61 días ya no cuenta');
  return next throws_ok($q$ select tests.reserva(2, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":1}]') $q$, 'P0001', 'Has llegado a tu tope de 1 GB. Elimina algún mensaje con vídeo.', 'con 1 GB suyo, no');
  perform tests.as_owner();
  insert into public.chat_files (path, message_id, coach_id, client_id, owner_id, kind, bytes) values ('fijo/resto', gen_random_uuid(), tests.uid('B'), tests.uid('C'), tests.uid('A'), 'video', 7 * gb);
  perform tests.as_user('B');
  return next throws_ok($q$ select tests.reserva(2, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":1}]') $q$, 'P0001', 'No queda sitio para más fotos ni vídeos. Elimina algún mensaje con vídeo.', 'con 8 GB entre todos, nadie');
end $$;

create function tests.test_500_los_topes_no_se_saltan() returns setof text language plpgsql as $$
begin
  perform tests.archivos_base();
  insert into public.chat_files (path, message_id, coach_id, client_id, owner_id, kind, bytes)
    values ('fijo/lleno', gen_random_uuid(), tests.uid('B'), tests.uid('C'), tests.uid('C'), 'video', 1024 * 1024 * 1024 - 100);
  perform tests.as_user('C');
  perform tests.reserva(1, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":60}]');
  return next lives_ok($q$ select tests.reserva(1, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":60}]') $q$, 'volver a subir lo mismo no cuenta dos veces');
  return next throws_ok($q$ select tests.reserva(1, '[{"n":1,"kind":"image","type":"image/jpeg","bytes":60}]') $q$, 'P0001', null, 'pedir otro archivo no olvida el que ya se subió');
  perform tests.reserva(1, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":1}]');
  return next throws_ok($q$ select tests.reserva(2, '[{"n":0,"kind":"image","type":"image/jpeg","bytes":60}]') $q$, 'P0001', null, 'ni pedirlo más pequeño lo rebaja: el primer permiso aún vale');
end $$;

create function tests.test_500_ver_y_limpiar() returns setof text language plpgsql as $$
begin
  perform tests.archivos_base();
  insert into public.messages (id, coach_id, client_id, sender_id, body, deleted_at) values
    ('62000000-0000-0000-0000-000000000001', tests.uid('B'), tests.uid('C'), tests.uid('C'), 'sigue', null),
    ('62000000-0000-0000-0000-000000000002', tests.uid('B'), tests.uid('C'), tests.uid('C'), '', now());
  insert into public.chat_files (path, message_id, coach_id, client_id, owner_id, kind, bytes, created_at)
  select p, ('62000000-0000-0000-0000-00000000000' || m)::uuid, tests.uid('B'), tests.uid('C'), tests.uid('C'), 'image', 9, now() - hace from (values
    ('fijo/sigue', 1, interval '90 days'), ('v60/pasado', 1, interval '62 days'), ('fijo/eliminado', 2, interval '1 hour'),
    ('fijo/subiendo', 3, interval '1 hour'), ('fijo/de-nadie', 4, interval '2 days'), ('fijo/recien-eliminado', 2, interval '1 minute')) v(p, m, hace);
  insert into public.chat_files (path, message_id, coach_id, client_id, owner_id, kind, bytes, created_at)
    values ('fijo/cuenta-borrada', gen_random_uuid(), tests.uid('B'), gen_random_uuid(), tests.uid('B'), 'image', 9, now() - interval '1 hour');
  perform tests.as_user('B');
  return next set_eq($q$ select public.chat_files_to_see(array['fijo/sigue', 'fijo/inventado']) $q$, array['fijo/sigue'], 'el otro de la pareja lo ve, y solo lo que existe');
  return next throws_ok($q$ select * from public.chat_files $q$, '42501', null, 'la lista no se lee');
  return next throws_ok($q$ insert into public.chat_files (path) values ('x') $q$, '42501', null, 'ni se escribe');
  return next throws_ok($q$ select public.chat_files_to_clean() $q$, '42501', null, 'ni se pregunta qué sobra');
  return next throws_ok($q$ select public.forget_chat_files(array['fijo/sigue']) $q$, '42501', null, 'ni se olvida');
  perform tests.as_user('A');
  return next is_empty($q$ select public.chat_files_to_see(array['fijo/sigue']) $q$, 'los demás no, ni el admin');
  perform tests.as_anon();
  return next throws_ok($q$ select public.chat_files_to_see(array['fijo/sigue']) $q$, '42501', null, 'ni sin cuenta');
  perform tests.as_owner(); set local role service_role;
  return next set_eq($q$ select public.chat_files_to_clean() $q$, array['v60/pasado', 'fijo/eliminado', 'fijo/de-nadie', 'fijo/recien-eliminado', 'fijo/cuenta-borrada'],
    'sobra lo eliminado, lo caducado, lo que se quedó a medias y, sin esperar a mañana, lo de una cuenta borrada');
  perform public.forget_chat_files(array['fijo/eliminado', 'fijo/recien-eliminado']);
  reset role;
  return next set_eq($q$ select path from public.chat_files where path like '%eliminado' $q$, array['fijo/recien-eliminado'], 'lo recién subido se vuelve a borrar luego: su permiso de subida aún vale');
end $$;
