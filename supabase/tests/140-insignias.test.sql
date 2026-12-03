-- Solo el administrador crea insignias; los miembros las leen. Datos de partida en fixture.sql.

create function tests.test_140_insignias() returns setof text language plpgsql as $$
declare mine uuid;
begin
  perform tests.as_user('A');
  insert into public.badge_defs (name, icon, kind, target) values ('Constante', '💪', 'bloques', 50) returning id into mine;
  insert into public.badge_defs (name, icon, kind, target, grade) values ('Primer 7C', '🧗', 'grado', 1, 14);
  return next throws_ok($q$ insert into public.badge_defs (name, icon, kind, target) values ('Mal', 'x', 'grado', 1) $q$,
    '23514', null, 'el tipo «grado» necesita un grado');
  return next throws_ok($q$ insert into public.badge_defs (name, icon, kind, target, grade) values ('Mal', 'x', 'mes', 1, 3) $q$,
    '23514', null, 'y los demás no lo llevan');
  return next lives_ok($q$ insert into public.badge_defs (name, icon, kind, target) values ('Racha', '🔥', 'racha', 7) $q$, 'los tipos nuevos valen');
  return next lives_ok($q$ insert into public.badge_defs (name, icon, kind, target, grade) values ('Duras', '🧗', 'dificiles', 10, 8) $q$, '«dificiles» lleva grado');
  return next throws_ok($q$ insert into public.badge_defs (name, icon, kind, target) values ('Mal', 'x', 'dificiles', 10) $q$,
    '23514', null, 'y sin él no vale');
  return next throws_ok($q$ insert into public.badge_defs (name, icon, kind, target) values ('Mal', 'x', 'inventado', 1) $q$,
    '23514', null, 'un tipo que no existe no vale');
  return next ok((select count(*) from public.badge_defs where name in ('10 en un mes', 'Rey de 2', '4 semanas', 'Primer 7B')) = 4, 'las cuatro de la app son filas editables');
  perform tests.as_user('C');
  return next ok(exists (select 1 from public.badge_defs where id = mine), 'un miembro las lee');
  return next throws_ok($q$ insert into public.badge_defs (name, icon, kind, target) values ('Mía', 'x', 'bloques', 5) $q$,
    '42501', null, 'un miembro no crea insignias');
  perform tests.as_anon();
  return next throws_ok('select * from public.badge_defs', '42501', null, 'un visitante no las lee');
end $$;
