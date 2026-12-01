-- Cada uno cambia solo sus preferencias de comunidad. Datos de partida en fixture.sql.

create function tests.test_130_solo_las_propias() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  update public.profiles set hide_ranking = true, challenges = '{"month":{"metric":"bloques","target":5}}'
    where id = tests.uid('B');
  update public.profiles set hide_ranking = true where id = tests.uid('C');
  return next throws_ok(format($q$ update public.profiles set challenges = '[]' where id = %L $q$, tests.uid('B')),
    '23514', null, 'los retos son un objeto');
  perform tests.as_anon();
  return next throws_ok('select hide_ranking from public.profiles', '42501', null, 'un visitante no las lee');
  perform tests.as_owner();
  return next is((select hide_ranking from public.profiles where id = tests.uid('B')), true, 'B cambia las suyas');
  return next is((select hide_ranking from public.profiles where id = tests.uid('C')), false, 'no las de C');
end $$;
