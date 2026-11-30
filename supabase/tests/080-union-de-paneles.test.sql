-- Unión de caras: solo la cambia el admin y debe ser un objeto. Datos de partida en fixture.sql.
create function tests.test_90_solo_admin_une() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  update public.panels set joint = '{"prev":[],"next":[]}' where id = tests.id('P1');
  perform tests.as_owner();
  return next is((select joint from public.panels where id = tests.id('P1')), null, 'un miembro no cambia la unión');
  perform tests.as_user('A');
  update public.panels set joint = '{"prev":[],"next":[]}' where id = tests.id('P1');
  return next ok((select joint is not null from public.panels where id = tests.id('P1')), 'el admin sí');
  return next throws_ok(format($q$ update public.panels set joint = '[1]' where id = %L $q$, tests.id('P1')), '23514', null, 'debe ser un objeto');
end $$;
