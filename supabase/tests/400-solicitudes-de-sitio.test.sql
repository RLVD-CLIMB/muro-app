-- Pedir un rocódromo con fotos y revisarlo. A es el administrador principal; B lo pide; C mira desde fuera.
create function tests.req(n int) returns uuid language sql immutable as $$ select ('60000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function tests.req_photo(n int, r int default 1, who text default 'B') returns text language sql immutable as $$
  select tests.uid(who) || '/' || tests.req(r) || '/70000000-0000-0000-0000-00000000000' || n || '.jpg'
$$;
create function tests.req_start() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  perform tests.as_user('B');
  insert into storage.objects (bucket_id, name) select 'site-requests', tests.req_photo(n) from generate_series(1, 7) n;
end $$;
create function tests.req_send(r int default 1, photos int default 3) returns uuid language sql as $$
  select public.request_site(tests.req(r), ' Roco nuevo ', 'rocodromo', 43.3, -2.9, array(select tests.req_photo(n, r) from generate_series(1, photos) n))
$$;

create function tests.test_400_pedir() returns setof text language plpgsql as $$
declare s uuid;
begin
  perform tests.req_start();
  return next throws_ok($q$ select tests.req_send(1, 0) $q$, 'P0001', 'Hacen falta entre 1 y 6 fotos');
  return next throws_ok($q$ select tests.req_send(1, 7) $q$, 'P0001', 'Hacen falta entre 1 y 6 fotos');
  return next throws_ok($q$ select public.request_site(tests.req(1), 'X', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1), tests.req_photo(1)]) $q$, 'P0001', 'Hacen falta entre 1 y 6 fotos', 'repetir una foto no cuenta');
  return next throws_ok($q$ select public.request_site(tests.req(1), 'X', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1, 1, 'C')]) $q$, 'P0001', 'Falta subir alguna foto', 'con la foto de otro, no');
  return next throws_ok($q$ select public.request_site(tests.req(1), 'X', 'rocodromo', 43.3, -2.9, array[tests.req_photo(9)]) $q$, 'P0001', 'Falta subir alguna foto', 'sin subirla, tampoco');
  return next throws_ok($q$ select public.request_site(tests.req(1), 'X', 'rocodromo', null, null, array[tests.req_photo(1)]) $q$, 'P0001', 'Falta la ubicación');
  s := tests.req_send();
  return next results_eq($q$ select name, kind, state from public.site_requests $q$, $q$ values ('Roco nuevo', 'rocodromo', 'pendiente') $q$, 'queda en revisión');
  return next is((select count(*)::int from public.site_request_photos), 3, 'con sus tres fotos');
  return next is(tests.req_send(), s, 'repetir el envío devuelve la misma');
  return next is((select count(*)::int from public.site_requests), 1, 'y no la duplica');
  return next is((select count(*)::int from public.sites where id = s), 0, 'el sitio aún no lo ve nadie');
  perform tests.as_owner();
  return next results_eq(format($q$ select status, is_private from public.sites where id = %L $q$, s), $q$ values ('pendiente', true) $q$, 'nace pendiente y privado');
end $$;

create function tests.test_400_quien_la_ve() returns setof text language plpgsql as $$
begin
  perform tests.req_start();
  perform tests.req_send();
  return next is((select count(*)::int from storage.objects where bucket_id = 'site-requests'), 7, 'quien la pide ve sus fotos');
  return next throws_ok($q$ insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(1, 1, 'C')) $q$, '42501', null, 'no sube a la carpeta de otro');
  insert into storage.objects (bucket_id, name) select 'site-requests', tests.req_photo(n, 2) from generate_series(1, 12) n;
  return next throws_ok($q$ insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(13, 2)) $q$, '42501', null, 'doce por solicitud como mucho');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.site_requests), 0, 'otro no ve la solicitud');
  return next is((select count(*)::int from public.site_request_photos), 0, 'ni la lista de fotos');
  return next is((select count(*)::int from storage.objects where bucket_id = 'site-requests'), 0, 'ni las fotos');
  return next throws_ok($q$ select public.withdraw_site_request(tests.req(1)) $q$, 'P0001', 'Esa solicitud ya no está en marcha', 'ni la retira');
  return next throws_ok($q$ select public.replace_request_photo(tests.req(1), tests.req_photo(1), tests.req_photo(2)) $q$, 'P0001', null, 'ni cambia sus fotos');
  return next throws_ok($q$ insert into public.site_requests (id, user_id, name) values (tests.req(3), tests.uid('C'), 'X') $q$, '42501', null, 'ni la escribe a mano');
  perform tests.as_user('O');
  return next throws_ok($q$ select tests.req_send(3) $q$, '42501', null, 'sin perfil, no se pide');
  -- Un administrador que no es el principal tampoco decide ni mira
  perform tests.as_owner();
  update public.profiles set is_admin = true where id = tests.uid('C');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.site_requests), 0, 'otro administrador no la ve');
  return next throws_ok($q$ select public.approve_site_request(tests.req(1)) $q$, '42501', null, 'ni la aprueba');
  return next throws_ok($q$ select public.reject_site_request(tests.req(1), 'no') $q$, '42501', null, 'ni la rechaza');
  return next throws_ok($q$ select public.ask_request_photos(tests.req(1), '{}', null) $q$, '42501', null, 'ni pide fotos');
  perform tests.as_user('A');
  return next is((select count(*)::int from public.site_requests), 1, 'el principal sí la ve');
  return next is((select count(*)::int from storage.objects where bucket_id = 'site-requests'), 19, 'con sus fotos');
  perform tests.as_anon();
  return next throws_ok($q$ select count(*) from public.site_requests $q$, '42501', null, 'sin cuenta, nada');
end $$;

-- Una persona puede pedir los que quiera, y cada uno va por su cuenta
create function tests.test_400_varias_a_la_vez() returns setof text language plpgsql as $$
declare
  one uuid;
  two uuid;
  three uuid;
begin
  perform tests.req_start();
  insert into storage.objects (bucket_id, name) select 'site-requests', tests.req_photo(n, r) from generate_series(1, 3) n, generate_series(2, 3) r;
  one := tests.req_send(1);
  two := tests.req_send(2);
  three := tests.req_send(3);
  return next is((select count(*)::int from public.site_requests where state = 'pendiente'), 3, 'tres en marcha');
  return next is((select count(distinct x)::int from unnest(array[one, two, three]) x), 3, 'cada una con su sitio');
  perform tests.as_user('A');
  perform public.approve_site_request(tests.req(1));
  perform public.reject_site_request(tests.req(2), 'Está cerrado');
  perform tests.as_user('B');
  return next results_eq($q$ select state from public.site_requests order by id $q$, $q$ values ('aprobado'), ('rechazado'), ('pendiente') $q$, 'decidir una no toca las demás');
  return next is((select count(*)::int from public.site_request_photos where request_id = tests.req(3)), 3, 'ni sus fotos');
  perform public.withdraw_site_request(tests.req(3));
  return next results_eq($q$ select state from public.site_requests order by id $q$, $q$ values ('aprobado'), ('rechazado') $q$, 'retirar una, tampoco');
end $$;

create function tests.test_400_sin_la_basica() returns setof text language plpgsql as $$
begin
  perform tests.req_start();
  perform tests.req_send();
  perform tests.as_owner();
  delete from public.subscriptions where user_id in (tests.uid('B'), tests.uid('C'));
  perform tests.as_user('C');
  return next throws_ok($q$ select public.request_site(tests.req(4), 'X', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1, 4, 'C')]) $q$, 'P0001', 'Para pedir rocódromos hace falta la Básica');
  return next throws_ok($q$ insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(1, 4, 'C')) $q$, '42501', null, 'ni sube fotos');
  perform tests.as_user('B');
  return next lives_ok($q$ insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(8)) $q$, 'quien la pidió cuando la tenía puede cambiar una foto');
  -- El administrador no la necesita
  perform tests.as_owner();
  delete from public.subscriptions where user_id = tests.uid('A');
  perform tests.as_user('A');
  insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(1, 5, 'A'));
  return next lives_ok($q$ select public.request_site(tests.req(5), 'Del admin', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1, 5, 'A')]) $q$, 'el administrador, sí');
end $$;

create function tests.test_400_la_pregunta() returns setof text language plpgsql as $$
begin
  perform tests.req_start();
  return next ok(not public.ask_site_manager(), 'empieza apagada');
  return next throws_ok($q$ select public.set_ask_site_manager(true) $q$, '42501', null, 'solo la enciende el principal');
  perform tests.as_owner();
  update public.profiles set is_admin = true where id = tests.uid('C');
  perform tests.as_user('C');
  return next throws_ok($q$ select public.set_ask_site_manager(true) $q$, '42501', null, 'otro administrador tampoco');
  perform tests.as_user('A');
  perform public.set_ask_site_manager(true);
  perform tests.as_user('B');
  return next ok(public.ask_site_manager(), 'y la ve quien pide');
  perform tests.as_anon();
  return next throws_ok($q$ select public.ask_site_manager() $q$, '42501', null, 'sin cuenta, no');
end $$;

create function tests.test_400_aprobar() returns setof text language plpgsql as $$
declare s uuid;
begin
  perform tests.req_start();
  -- Aunque el móvil diga que lo lleva: con la pregunta apagada no cuenta
  s := public.request_site(tests.req(1), 'Roco', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1)], runs_it => true);
  perform tests.as_user('A');
  perform public.approve_site_request(tests.req(1));
  return next throws_ok($q$ select public.approve_site_request(tests.req(1)) $q$, 'P0001', 'Esa solicitud ya no está en marcha', 'solo una vez');
  perform tests.as_owner();
  return next is((select status from public.sites where id = s), 'aprobado', 'el rocódromo queda aprobado');
  return next results_eq(format($q$ select user_id from public.site_admins where site_id = %L $q$, s), $q$ values (tests.uid('A')) $q$, 'y lo lleva el administrador principal, nadie más');
  perform tests.as_user('B');
  return next ok(not private.is_site_admin(s), 'quien lo pidió no');
  return next is((select state from public.site_requests), 'aprobado', 'pero ve que está aprobado');
end $$;

-- Solo si ya tiene la suscripción de administrador (y no ha dicho que no): el resto, en 510
create function tests.test_400_aprobar_a_quien_lo_lleva() returns setof text language plpgsql as $$
declare
  mine uuid;
  found_ uuid;
begin
  perform tests.req_start();
  insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(1, 2));
  perform tests.as_user('A');
  perform public.set_ask_site_manager(true);
  perform public.set_subscription(tests.uid('B'), '{basica,sitio}');
  perform tests.as_user('B');
  mine := public.request_site(tests.req(1), 'El mío', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1)], runs_it => true);
  found_ := public.request_site(tests.req(2), 'Lo he visto', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1, 2)]);
  return next results_eq($q$ select runs_it from public.site_requests order by id $q$, $q$ values (true), (false) $q$, 'si no dice nada, no lo lleva');
  perform tests.as_user('A');
  perform public.approve_site_request(tests.req(1));
  perform public.approve_site_request(tests.req(2));
  perform tests.as_owner();
  return next results_eq(format($q$ select user_id from public.site_admins where site_id = %L $q$, mine), $q$ values (tests.uid('B')) $q$, 'el que dice que lleva es suyo');
  return next results_eq(format($q$ select user_id from public.site_admins where site_id = %L $q$, found_), $q$ values (tests.uid('A')) $q$, 'el otro, del principal');
  perform tests.as_user('A');
  perform public.set_ask_site_manager(false);
  perform tests.as_user('B');
  return next ok(private.manages_site(mine), 'lo gestiona, aunque se apague la pregunta');
  return next ok(not private.manages_site(found_), 'solo el suyo');
end $$;

-- La miniatura de la lista: una imagen pequeña dentro de la propia solicitud
create function tests.test_400_miniatura() returns setof text language plpgsql as $$
begin
  perform tests.req_start();
  return next throws_ok($q$ select public.request_site(tests.req(1), 'X', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1)], thumb => 'https://otro.sitio/espia.gif') $q$, '23514', null, 'solo una imagen incrustada');
  return next throws_ok($q$ select public.request_site(tests.req(1), 'X', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1)], thumb => 'data:image/jpeg;base64,' || repeat('A', 20000)) $q$, '23514', null, 'y pequeña');
  perform public.request_site(tests.req(1), 'X', 'rocodromo', 43.3, -2.9, array[tests.req_photo(1)], thumb => 'data:image/jpeg;base64,/9j/4AAQ');
  return next is((select thumb from public.site_requests), 'data:image/jpeg;base64,/9j/4AAQ', 'se guarda');
  perform tests.as_user('A');
  perform public.reject_site_request(tests.req(1), 'No');
  return next is((select thumb from public.site_requests), null, 'y se va con las fotos al rechazarla');
end $$;

create function tests.test_400_otras_fotos() returns setof text language plpgsql as $$
begin
  perform tests.req_start();
  perform tests.req_send();
  perform tests.as_user('A');
  return next throws_ok($q$ select public.ask_request_photos(tests.req(1), '{}', null) $q$, 'P0001', 'Marca al menos una foto');
  return next throws_ok($q$ select public.ask_request_photos(tests.req(1), jsonb_build_object(tests.req_photo(7), 'Borrosa'), null) $q$, 'P0001', 'Marca al menos una foto', 'solo fotos de la solicitud');
  perform public.ask_request_photos(tests.req(1), jsonb_build_object(tests.req_photo(2), 'Borrosa', tests.req_photo(3), 'Con flash'), ' Mejor de día ');
  perform tests.as_user('B');
  return next results_eq($q$ select state, note from public.site_requests $q$, $q$ values ('cambios', 'Mejor de día') $q$, 've qué se le pide');
  return next results_eq($q$ select issue from public.site_request_photos order by position $q$, $q$ values (null), ('Borrosa'), ('Con flash') $q$, 'y en qué fotos');
  return next throws_ok($q$ select public.replace_request_photo(tests.req(1), tests.req_photo(1), tests.req_photo(4)) $q$, 'P0001', 'Esa foto no hay que cambiarla');
  return next throws_ok($q$ select public.replace_request_photo(tests.req(1), tests.req_photo(2), tests.req_photo(1, 1, 'C')) $q$, 'P0001', 'Falta subir alguna foto');
  perform public.replace_request_photo(tests.req(1), tests.req_photo(2), tests.req_photo(4));
  return next is((select state from public.site_requests), 'cambios', 'con una de dos, sigue pendiente de fotos');
  perform public.replace_request_photo(tests.req(1), tests.req_photo(3), tests.req_photo(5));
  return next results_eq($q$ select state, note from public.site_requests $q$, $q$ values ('pendiente', null::text) $q$, 'con las dos, vuelve a revisión');
  return next results_eq($q$ select path from public.site_request_photos order by position $q$, $q$ select tests.req_photo(n) from (values (1), (4), (5)) v (n) $q$, 'en su sitio');
end $$;

create function tests.test_400_rechazar_y_retirar() returns setof text language plpgsql as $$
declare s uuid;
begin
  perform tests.req_start();
  s := tests.req_send();
  perform tests.as_user('A');
  return next throws_ok($q$ select public.reject_site_request(tests.req(1), '  ') $q$, 'P0001', 'Escribe el motivo');
  insert into public.wall_versions (name, site_id) values ('Montada', s);
  return next throws_ok($q$ select public.reject_site_request(tests.req(1), 'No es un rocódromo') $q$, 'P0001', 'Borra antes la pared que has montado');
  delete from public.wall_versions where site_id = s;
  return next is(cardinality(public.reject_site_request(tests.req(1), 'No es un rocódromo')), 3, 'devuelve las fotos que hay que borrar');
  perform tests.as_user('B');
  return next results_eq($q$ select state, note, site_id from public.site_requests $q$, $q$ values ('rechazado', 'No es un rocódromo', null::uuid) $q$, 've el motivo');
  perform tests.as_owner();
  return next is((select count(*)::int from public.sites where id = s), 0, 'el sitio desaparece');

  perform tests.as_user('B');
  insert into storage.objects (bucket_id, name) select 'site-requests', tests.req_photo(n, 2) from generate_series(1, 3) n;
  s := tests.req_send(2);
  return next is(cardinality(public.withdraw_site_request(tests.req(2))), 3, 'la puede retirar');
  return next is((select count(*)::int from public.site_requests), 1, 'y desaparece');
  perform tests.as_owner();
  return next is((select count(*)::int from public.sites where id = s), 0, 'con su sitio');
end $$;

create function tests.test_400_tope() returns setof text language plpgsql as $$
begin
  perform tests.req_start();
  perform tests.as_owner();
  insert into public.site_requests (id, user_id, name, state, created_at)
    select gen_random_uuid(), tests.uid('B'), 'Vieja', 'pendiente', now() - case when n > 19 then interval '2 days' else interval '1 hour' end from generate_series(1, 60) n;
  perform tests.as_user('B');
  return next lives_ok($q$ select tests.req_send() $q$, 'con sesenta pendientes y diecinueve de hoy, aún cabe otra');
  insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(1, 2));
  return next throws_ok($q$ select tests.req_send(2, 1) $q$, 'P0001', 'Has pedido 20 rocódromos en un día. Sigue mañana');
  -- Las fotos también tienen un tope por día: 150 archivos entre todas las solicitudes
  insert into storage.objects (bucket_id, name) select 'site-requests', tests.uid('B') || '/' || gen_random_uuid() || '/1.jpg' from generate_series(1, 142) n;
  return next throws_ok($q$ insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(1, 3)) $q$, '42501', null, 'ciento cincuenta fotos al día');
end $$;

create function tests.test_400_borrar_la_cuenta_con_la_solicitud_en_marcha() returns setof text language plpgsql as $$
declare s uuid;
begin
  perform tests.req_start();
  s := tests.req_send();
  perform public.delete_my_account();
  perform tests.as_owner();
  return next is((select count(*)::int from public.site_requests where id = tests.req(1)), 0, 'la solicitud se va con la cuenta');
  return next is((select count(*)::int from public.sites where id = s), 0, 'y no queda un sitio pendiente sin dueño');
end $$;

create function tests.test_400_borrar_la_cuenta_no_quita_un_sitio_con_pared() returns setof text language plpgsql as $$
declare
  mounted uuid;
  done uuid;
begin
  perform tests.req_start();
  done := tests.req_send();
  perform tests.as_user('A');
  perform public.approve_site_request(tests.req(1));
  perform tests.as_user('B');
  insert into storage.objects (bucket_id, name) values ('site-requests', tests.req_photo(1, 2));
  mounted := tests.req_send(2, 1);
  perform tests.as_owner();
  insert into public.wall_versions (name, site_id) values ('Ya montada', mounted);
  perform tests.as_user('B');
  perform public.delete_my_account();
  perform tests.as_owner();
  return next is((select count(*)::int from public.sites where id in (mounted, done)), 2, 'se quedan el que ya tiene pared y el aprobado');
end $$;

-- Sin esto el administrador principal solo ve una solicitud nueva al volver a abrir la app
create function tests.test_solicitudes_en_vivo() returns setof text language plpgsql as $$
begin
  return next ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'site_requests'), 'las solicitudes llegan en vivo');
end $$;
