-- Favoritos y carpetas: privadas, 20 propias como mucho. Datos de partida en fixture.sql.

create function tests.carpeta(who text, nombre text, fav boolean default false) returns uuid language plpgsql as $$
declare
  fid uuid;
begin
  perform tests.as_user(who);
  insert into public.folders (name, is_favorites) values (nombre, fav) returning id into fid;
  return fid;
end $$;

create function tests.meter(fid uuid, pid uuid) returns text language sql as $$
  select format('insert into public.folder_problems (folder_id, problem_id) values (%L, %L)', fid, pid)
$$;

create function tests.test_100_privadas() returns setof text language plpgsql as $$
declare
  fid uuid := tests.carpeta('B', 'Proyectos 7A+ 💪');
begin
  return next is((select count(*)::int from public.folders where id = fid), 1, 'su dueño la ve');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.folders where id = fid), 0, 'otro miembro no');
  perform tests.as_user('A');
  return next is((select count(*)::int from public.folders where id = fid), 0, 'el admin tampoco');
  perform tests.as_anon();
  return next throws_ok('select count(*) from public.folders', '42501', null, 'un visitante no lee');
  return next throws_ok($q$ insert into public.folders (name) values ('x') $q$, '42501', null, 'ni crea');
  perform tests.as_user('O');
  return next throws_ok($q$ insert into public.folders (name) values ('x') $q$, '42501', null, 'sin unirse no se crea');
end $$;

create function tests.test_101_nombres() returns setof text language plpgsql as $$
begin
  perform tests.carpeta('B', 'Proyectos');
  return next throws_ok($q$ insert into public.folders (name) values ('') $q$, '23514', null, 'vacío no');
  return next throws_ok(format('insert into public.folders (name) values (%L)', repeat('a', 41)), '23514', null, '41 no');
  return next lives_ok(format('insert into public.folders (name) values (%L)', repeat('a', 40)), '40 sí');
  return next throws_ok($q$ insert into public.folders (name) values (' hola') $q$, '23514', null, 'sin espacios fuera');
  return next throws_ok($q$ insert into public.folders (name) values ('proyectos') $q$, '23505', null, 'repetido en otra mayúscula');
  return next throws_ok($q$ insert into public.folders (name) values ('Borradores') $q$, '23514', null, 'Borradores reservado');
  return next throws_ok($q$ insert into public.folders (name) values ('Favoritos') $q$, '23514', null, 'Favoritos reservado');
  perform tests.as_user('C');
  return next lives_ok($q$ insert into public.folders (name) values ('Proyectos') $q$, 'otro usuario sí puede usarlo');
end $$;

create function tests.test_102_favoritos_y_limite() returns setof text language plpgsql as $$
declare
  fav uuid := tests.carpeta('B', 'Favoritos', true);
  n int;
begin
  return next throws_ok($q$ insert into public.folders (name, is_favorites) values ('favoritos', true) $q$,
    '23505', null, 'solo una de favoritos');
  update public.folders set name = 'Otra' where id = fav;
  delete from public.folders where id = fav;
  return next is((select name from public.folders where id = fav), 'Favoritos', 'no se renombra ni se borra');
  for n in 1..20 loop
    insert into public.folders (name) values ('Carpeta ' || n);
  end loop;
  return next is((select count(*)::int from public.folders where not is_favorites), 20, '20 propias además de Favoritos');
  return next throws_ok($q$ insert into public.folders (name) values ('La 21') $q$,
    'P0001', 'Has llegado al máximo de 20 carpetas', 'la 21 no');
end $$;

create function tests.test_103_bloques_en_carpetas() returns setof text language plpgsql as $$
declare
  fid uuid := tests.carpeta('B', 'Mis bloques');
  draft uuid;
begin
  return next lives_ok(tests.meter(fid, tests.id('PR1')), 'el dueño mete un bloque');
  draft := public.save_problem(null, '', 9::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', tests.id('H1'), 'role', 'start')), true);
  return next throws_ok(tests.meter(fid, draft), '42501', null, 'un borrador no se mete');
  perform tests.as_user('C');
  return next throws_ok(tests.meter(fid, tests.id('PR1')), '42501', null, 'otro no mete en la suya');
  delete from public.folder_problems where folder_id = fid;
  perform tests.as_owner();
  return next is((select count(*)::int from public.folder_problems where folder_id = fid), 1, 'ni quita');
  perform tests.as_user('A');
  perform public.delete_problem(tests.id('PR1'));
  perform tests.as_owner();
  return next is((select count(*)::int from public.folder_problems where folder_id = fid), 0, 'al borrar el bloque sale de las carpetas');
end $$;
