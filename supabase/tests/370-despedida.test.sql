-- La fecha fin de una pared es opcional, la ve quien ve la pared y solo la cambia el administrador.
create function tests.test_370_despedida() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next is((select ends_on from public.wall_versions where id = tests.id('V1')), null, 'de serie, sin fecha');
  update public.wall_versions set ends_on = '2027-01-31' where id = tests.id('V1');
  return next is((select ends_on from public.wall_versions where id = tests.id('V1')), null, 'un miembro no la pone');
  perform tests.as_user('A');
  update public.wall_versions set ends_on = '2027-01-31' where id = tests.id('V1');
  return next ok((select is_active from public.wall_versions where id = tests.id('V1')), 'ponerla no desactiva la pared');
  perform tests.as_user('B');
  return next is((select ends_on from public.wall_versions where id = tests.id('V1')), date '2027-01-31', 'la ven los miembros');
  perform tests.as_user('A');
  update public.wall_versions set ends_on = null where id = tests.id('V1');
  return next is((select ends_on from public.wall_versions where id = tests.id('V1')), null, 'y se puede quitar');
end $$;
