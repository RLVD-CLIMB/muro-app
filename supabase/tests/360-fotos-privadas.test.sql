-- Las fotos se ven igual que su pared: la pública, cualquiera; la privada, con código; la que se prepara, solo el admin.
create function tests.test_360_fotos_privadas() returns setof text language plpgsql as $$
declare
  photo constant text := 'v1/p1.jpg';
begin
  perform tests.as_owner();
  delete from public.wall_access where version_id = tests.id('V1');
  insert into storage.objects (bucket_id, name) values ('wall-photos', photo);
  return next is((select public from storage.buckets where id = 'wall-photos'), false, 'la dirección fija ya no abre nada');

  perform tests.as_anon();
  return next is((select count(*)::int from storage.objects where name = photo), 1, 'pública: se ve sin cuenta');

  perform tests.as_owner();
  update public.wall_versions set is_private = true where id = tests.id('V1');
  perform tests.as_anon();
  return next is((select count(*)::int from storage.objects where name = photo), 0, 'privada: sin cuenta, no');
  perform tests.as_user('B');
  return next is((select count(*)::int from storage.objects where name = photo), 0, 'ni con cuenta y sin código');

  perform tests.as_owner();
  insert into public.wall_access (version_id, user_id) values (tests.id('V1'), tests.uid('B'));
  perform tests.as_user('B');
  return next is((select count(*)::int from storage.objects where name = photo), 1, 'con código, sí');
  return next throws_ok(format($q$ insert into storage.objects (bucket_id, name) values ('wall-photos', %L) $q$, photo || 'x'), '42501', null, 'verla no deja subir');

  -- V2 es pública pero está sin publicar
  perform tests.as_owner();
  insert into storage.objects (bucket_id, name) values ('wall-photos', 'v2/p2.jpg');
  perform tests.as_user('B');
  return next is((select count(*)::int from storage.objects where name = 'v2/p2.jpg'), 0, 'sin publicar, no');
  perform tests.as_user('A');
  return next is((select count(*)::int from storage.objects where name = 'v2/p2.jpg'), 1, 'el admin la ve siempre');
end $$;
