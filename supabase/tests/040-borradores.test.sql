-- Borradores de bloque: solo los ve su autor, pueden estar a medias y no se repiten.
-- Datos de partida en fixture.sql.

create function tests.borrador_de_c() returns uuid language plpgsql as $$
declare
  pid uuid;
begin
  perform tests.as_user('C');
  -- A medias: solo una presa de salida y sin nombre
  pid := public.save_problem(null, '', 9::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', tests.id('H1'), 'role', 'start')), true);
  return pid;
end $$;

create function tests.test_50_borrador_a_medias() returns setof text language plpgsql as $$
declare
  pid uuid := tests.borrador_de_c();
begin
  return next ok(pid is not null, 'se guarda un borrador sin top ni nombre');
  return next is((select name from public.problems where id = pid), 'Borrador', 'sin nombre se llama Borrador');
  return next is((select is_draft from public.problems where id = pid), true, 'queda marcado como borrador');
  return next is((select count(*)::int from public.problem_holds where problem_id = pid), 1, 'con sus presas');
end $$;

create function tests.test_51_solo_lo_ve_su_autor() returns setof text language plpgsql as $$
declare
  pid uuid := tests.borrador_de_c();
begin
  perform tests.as_user('B');
  return next is((select count(*)::int from public.problems where id = pid), 0, 'otro miembro no ve el borrador');
  return next is((select count(*)::int from public.problem_holds where problem_id = pid), 0, 'ni sus presas');
  perform tests.as_anon();
  return next is((select count(*)::int from public.problems where id = pid), 0, 'un visitante tampoco');
  return next is((select count(*)::int from public.problem_holds where problem_id = pid), 0, 'ni sus presas');
  return next is((select count(*)::int from public.profiles where id = tests.uid('C')), 0,
    'el autor de solo un borrador no aparece como autor público');
end $$;

create function tests.test_52_publicar_borrador() returns setof text language plpgsql as $$
declare
  pid uuid := tests.borrador_de_c();
begin
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.save_problem(%L, 'Mi bloque', 9::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'start')), false) $q$, pid, tests.id('H1')),
    'P0001', 'Marca al menos una presa de top', 'publicarlo incompleto falla');
  return next is((select is_draft from public.problems where id = pid), true, 'y sigue siendo borrador');
  perform public.save_problem(pid, 'Mi bloque', 9::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', tests.id('H1'), 'role', 'start'),
                      jsonb_build_object('hold_id', tests.id('H2'), 'role', 'top')), false);
  return next is((select is_draft from public.problems where id = pid), false, 'completo se publica');
  perform tests.as_user('B');
  return next is((select count(*)::int from public.problems where id = pid), 1, 'y ya lo ven los demás');
end $$;

create function tests.test_53_no_se_repite_un_borrador() returns setof text language plpgsql as $$
declare
  pid uuid := tests.borrador_de_c();
begin
  perform tests.as_user('C');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, auth.uid(), 4, 10) $q$, pid), 'P0001', 'Este bloque es un borrador', 'no se apuntan ascensiones');
end $$;

create function tests.test_54_nadie_marca_borrador_a_mano() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next lives_ok(format($q$ update public.problems set is_draft = true where id = %L $q$, tests.id('PR1')),
    'el autor puede volver a dejar su bloque como borrador');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.problems where id = tests.id('PR1')), 0,
    'y entonces deja de verse para los demás');
end $$;
