-- El autor borra sus bloques y el admin cualquiera. Datos de partida en fixture.sql.

create function tests.con_ascension() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.ascents (problem_id, user_id, stars, grade)
    values (tests.id('PR1'), tests.uid('C'), 4, 10);
end $$;

create function tests.apagar_v1() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where id = tests.id('V1');
  perform set_config('muro.publishing', '', true);
end $$;

create function tests.restos_pr1() returns text language sql as $$
  select concat_ws(' ',
    'bloques=' || (select count(*) from public.problems where id = tests.id('PR1')),
    'presas=' || (select count(*) from public.problem_holds where problem_id = tests.id('PR1')),
    'ascensiones=' || (select count(*) from public.ascents where problem_id = tests.id('PR1')))
$$;

create function tests.test_90_nadie_mas_borra() returns setof text language plpgsql as $$
declare
  who text;
begin
  perform tests.con_ascension();
  foreach who in array array['C', 'O'] loop
    perform tests.as_user(who);
    return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
      '42501', 'Solo el autor o el admin pueden borrar un bloque', who || ' no borra el bloque de otro');
    delete from public.problems where id = tests.id('PR1');
  end loop;
  perform tests.as_anon();
  return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    '42501', null, 'un visitante no borra');
  perform tests.as_user('B');
  delete from public.problems where id = tests.id('PR1');
  perform tests.as_owner();
  return next is(tests.restos_pr1(), 'bloques=1 presas=2 ascensiones=1',
    'ni a mano: ni otros ni el autor de uno publicado');
end $$;

create function tests.test_91_el_autor_borra_con_repeticiones() returns setof text language plpgsql as $$
begin
  perform tests.con_ascension();
  perform tests.as_user('B');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    'el autor borra aunque otro lo haya repetido');
  perform tests.as_owner();
  return next is(tests.restos_pr1(), 'bloques=0 presas=0 ascensiones=0', 'no queda nada suelto');
end $$;

create function tests.test_92_en_pared_apagada() returns setof text language plpgsql as $$
begin
  perform tests.con_ascension();
  perform tests.apagar_v1();
  perform tests.as_user('B');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    'también en una pared anterior');
  perform tests.as_owner();
  return next is(tests.restos_pr1(), 'bloques=0 presas=0 ascensiones=0', 'entero');
end $$;

create function tests.test_93_borrador_antiguo() returns setof text language plpgsql as $$
declare
  pid uuid;
begin
  perform tests.as_user('C');
  pid := public.save_problem(null, '', 9::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', tests.id('H1'), 'role', 'start')), true);
  perform tests.apagar_v1();
  perform tests.as_user('C');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, pid),
    'el autor borra su borrador de una pared anterior');
  perform tests.as_owner();
  return next is((select count(*)::int from public.problems where id = pid), 0, 'borrado');
end $$;

create function tests.test_94_admin_y_marca_apagada() returns setof text language plpgsql as $$
begin
  perform tests.con_ascension();
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    'el admin borra el de otro');
  return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    'P0001', 'El bloque no existe', 'dos veces, avisa');
  perform tests.as_owner();
  return next is(coalesce(current_setting('muro.admin_delete', true), ''), '', 'la marca queda apagada');
end $$;
