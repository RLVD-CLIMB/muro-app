-- El trigger de las ascensiones no depende de lo que quien escribe pueda leer: un borrador
-- ajeno no se ve (RLS), pero sigue sin admitir ascensiones.
-- Datos de partida en fixture.sql.

create function tests.borrador_ajeno() returns uuid language sql immutable as
  $$ select '40000000-0000-0000-0000-0000000000d8'::uuid $$;

-- Un borrador de C en la pared activa
create function tests.con_borrador() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft)
    values (tests.borrador_ajeno(), tests.id('V1'), tests.uid('C'), 'A medias', 9, true);
  insert into public.problem_holds (problem_id, hold_id, role)
    values (tests.borrador_ajeno(), tests.id('H1'), 'start');
end $$;

create function tests.apagar() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where id = tests.id('V1');
  perform set_config('muro.publishing', '', true);
end $$;

create function tests.apuntar(pid uuid) returns text language sql as $$
  select format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, auth.uid(), 4, 10) $q$, pid)
$$;

create function tests.test_80_no_se_apunta_en_el_borrador_de_otro() returns setof text language plpgsql as $$
begin
  perform tests.con_borrador();
  perform tests.as_user('B');
  return next is((select count(*)::int from public.problems where id = tests.borrador_ajeno()), 0,
    'B no ve el borrador de C');
  return next throws_ok(tests.apuntar(tests.borrador_ajeno()), 'P0001', 'Este bloque es un borrador',
    'y aun así no puede apuntarle una ascensión');
  perform tests.as_user('A');
  return next throws_ok(tests.apuntar(tests.borrador_ajeno()), 'P0001', 'Este bloque es un borrador',
    'el admin tampoco');
  perform tests.as_owner();
  return next is((select count(*)::int from public.ascents where problem_id = tests.borrador_ajeno()), 0,
    'no queda ninguna');
end $$;

create function tests.test_81_ni_moviendo_una_ascension() returns setof text language plpgsql as $$
begin
  perform tests.con_borrador();
  perform tests.as_user('B');
  return next lives_ok(tests.apuntar(tests.id('PR1')), 'en un bloque publicado sí se apunta');
  return next throws_ok(format($q$ update public.ascents set problem_id = %L where user_id = auth.uid() $q$,
    tests.borrador_ajeno()), 'P0001', 'Este bloque es un borrador', 'pero no se pasa al borrador de otro');
end $$;

create function tests.test_82_borrador_de_otro_en_pared_apagada() returns setof text language plpgsql as $$
begin
  perform tests.con_borrador();
  perform tests.apagar();
  perform tests.as_user('B');
  return next throws_ok(tests.apuntar(tests.borrador_ajeno()), 'P0001',
    'La versión está archivada y es de solo lectura', 'tampoco en una pared apagada');
end $$;

-- El caso real: B tiene el detalle abierto, C retira el bloque y B pulsa «¡Hecho!»
create function tests.test_83_el_autor_conserva_su_borrador() returns setof text language plpgsql as $$
begin
  perform tests.con_borrador();
  perform tests.as_user('B');
  return next throws_ok(tests.apuntar(tests.borrador_ajeno()), 'P0001', 'Este bloque es un borrador',
    'la ascensión tardía se rechaza');
  perform tests.as_user('C');
  delete from public.problems where id = tests.borrador_ajeno();
  perform tests.as_owner();
  return next ok(not exists (select 1 from public.problems where id = tests.borrador_ajeno()),
    'y C puede borrar su borrador');
end $$;

create function tests.test_84_cascadas_y_borrados_siguen() returns setof text language plpgsql as $$
begin
  perform tests.con_borrador();
  perform tests.as_user('C');
  return next lives_ok(format($q$ delete from public.problems where id = %L $q$, tests.borrador_ajeno()),
    'el autor borra su borrador, con sus presas en cascada');
  perform tests.as_owner();
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.borrador_ajeno()), 0,
    'sin restos');

  perform tests.con_borrador();
  perform tests.as_user('B');
  return next lives_ok(tests.apuntar(tests.id('PR1')), 'B apunta');
  return next lives_ok(format($q$ delete from public.ascents where problem_id = %L and user_id = auth.uid() $q$,
    tests.id('PR1')), 'y borra su ascensión');
  return next lives_ok(tests.apuntar(tests.id('PR1')), 'apunta otra vez');
  perform tests.apagar();
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    'el admin borra un bloque con ascensiones de una pared apagada');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.borrador_ajeno()),
    'y un borrador ajeno');
  perform tests.as_owner();
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 0,
    'con sus ascensiones');
end $$;

create function tests.test_85_la_consulta_no_es_para_visitantes() returns setof text language plpgsql as $$
begin
  perform tests.as_anon();
  return next throws_ok(format($q$ select * from private.problem_state(%L) $q$, tests.id('PR1')),
    '42501', null, 'un visitante no puede preguntar por el estado de un bloque');
end $$;

create function tests.apuntar_con(n int) returns text language sql as $$
  select format($q$ insert into public.ascents (problem_id, user_id, stars, grade, attempts)
    values (%L, auth.uid(), 4, 10, %s) $q$, tests.id('PR1'), n)
$$;

create function tests.test_85_intentos_de_1_a_10() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next lives_ok(tests.apuntar_con(1), 'flash (1 intento) vale');
  return next lives_ok(tests.apuntar_con(10), '10 («10+») vale');
  return next throws_ok(tests.apuntar_con(11), '23514', null, 'más de 10 no vale');
  return next throws_ok(tests.apuntar_con(0), '23514', null, 'cero no vale');
end $$;
