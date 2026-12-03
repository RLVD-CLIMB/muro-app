-- Los miembros leen los puntos de cada grado; solo el administrador los cambia.

create function tests.test_190_puntos_liga() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  return next ok((select count(*) from public.grade_points) = 22, 'hay un valor para cada grado');
  return next ok((select points from public.grade_points where grade = 4) = 10 and (select points from public.grade_points where grade = 10) = 22,
    'de partida: 10 en 6A y 2 más por grado');
  return next lives_ok($q$ update public.grade_points set points = 30 where grade = 10 $q$, 'el administrador cambia un valor');
  return next ok((select points from public.grade_points where grade = 10) = 30, 'y se guarda');
  return next throws_ok($q$ update public.grade_points set points = -1 where grade = 3 $q$, '23514', null, 'sin puntos negativos');
  return next throws_ok($q$ insert into public.grade_points (grade, points) values (22, 5) $q$, '23514', null, 'ni grados que no existen');
  perform tests.as_user('C');
  return next ok((select points from public.grade_points where grade = 10) = 30, 'un miembro los lee');
  update public.grade_points set points = 999 where grade = 10;
  return next ok((select points from public.grade_points where grade = 10) = 30, 'un miembro no los cambia');
  return next throws_ok($q$ insert into public.grade_points (grade, points) values (5, 5) $q$, '42501', null, 'ni añade filas');
  perform tests.as_anon();
  return next throws_ok('select * from public.grade_points', '42501', null, 'un visitante no los lee');
end $$;
