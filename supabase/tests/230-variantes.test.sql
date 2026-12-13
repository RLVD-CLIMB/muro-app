-- Variantes: un bloque cuelga de otro de su pared; borrar el padre deja las variantes sueltas.

create function tests.test_230_variantes() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.problems (id, version_id, setter_id, name, setter_grade)
    values ('30000000-0000-0000-0000-0000000000f2'::uuid, tests.id('V1'), tests.uid('B'), 'Variante', 11);
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.set_problem_parent(%L, %L) $q$, '30000000-0000-0000-0000-0000000000f2'::uuid, tests.id('PR1')), '42501', null, 'quien no es autor no la crea');
  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.set_problem_parent(%L, %L) $q$, '30000000-0000-0000-0000-0000000000f2'::uuid, '30000000-0000-0000-0000-0000000000f2'::uuid), 'P0001', null, 'no cuelga de sí mismo');
  return next lives_ok(format($q$ select public.set_problem_parent(%L, %L) $q$, '30000000-0000-0000-0000-0000000000f2'::uuid, tests.id('PR1')), 'el autor la cuelga de su bloque');
  return next ok((select parent_id from public.problems where id = '30000000-0000-0000-0000-0000000000f2'::uuid) = tests.id('PR1'), 'queda guardado');
  return next throws_ok(format($q$ select public.set_problem_parent(%L, %L) $q$, tests.id('PR1'), '30000000-0000-0000-0000-0000000000f2'::uuid), 'P0001', null, 'el padre no puede colgar de su variante');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')), 'se borra el padre');
  return next ok((select count(*) from public.problems where id = '30000000-0000-0000-0000-0000000000f2'::uuid) = 1, 'la variante sigue existiendo');
  return next ok((select parent_id from public.problems where id = '30000000-0000-0000-0000-0000000000f2'::uuid) is null, 'y queda como bloque suelto');
end $$;
