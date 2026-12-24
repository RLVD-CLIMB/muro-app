-- Cambiar el muro: quien entraba en la pared que se sustituye entra en la nueva, y el cartel sigue valiendo.
create function tests.test_450_sustituir() returns setof text language plpgsql as $$
declare
  old_code text;
begin
  perform tests.as_owner();
  update public.wall_versions set is_private = true where id in (tests.id('V1'), tests.id('V2'));
  delete from public.wall_access where version_id in (tests.id('V1'), tests.id('V2'));
  insert into public.wall_access (user_id, version_id) values (tests.uid('B'), tests.id('V1'));
  select code into old_code from public.wall_codes where version_id = tests.id('V1');

  perform tests.as_user('A');
  perform public.publish_version(tests.id('V2'));

  perform tests.as_user('B');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V2')), 1, 'quien entraba en la vieja ve la nueva');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V1')), 1, 'y sigue viendo la vieja');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V2')), 0, 'quien no entraba sigue sin verla');
  return next is(public.redeem_wall_code(old_code) ->> 'wall_id', tests.id('V2')::text, 'el cartel de siempre lleva a la pared nueva');
end $$;

create function tests.test_450_otra_pared() returns setof text language plpgsql as $$
declare
  old_code text;
begin
  perform tests.as_owner();
  update public.wall_versions set is_private = true where id in (tests.id('V1'), tests.id('V2'));
  delete from public.wall_access where version_id in (tests.id('V1'), tests.id('V2'));
  insert into public.wall_access (user_id, version_id) values (tests.uid('B'), tests.id('V1'));
  select code into old_code from public.wall_codes where version_id = tests.id('V1');

  perform tests.as_user('A');
  perform public.publish_version(tests.id('V2'), true);

  perform tests.as_user('B');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V2')), 0, 'si es otra pared más, hace falta su código');
  perform tests.as_owner();
  return next is((select code from public.wall_codes where version_id = tests.id('V1')), old_code, 'y la de antes conserva el suyo');
end $$;

-- Publicada por error: al volver a activar la de antes, todo vuelve a ella
create function tests.test_450_volver_atras() returns setof text language plpgsql as $$
declare
  old_code text;
begin
  perform tests.as_owner();
  update public.wall_versions set is_private = true where id in (tests.id('V1'), tests.id('V2'));
  delete from public.wall_access where version_id in (tests.id('V1'), tests.id('V2'));
  select code into old_code from public.wall_codes where version_id = tests.id('V1');

  perform tests.as_user('A');
  perform public.publish_version(tests.id('V2'));
  perform tests.as_user('C');
  perform public.redeem_wall_code(old_code);
  perform tests.as_user('A');
  perform public.set_version_active(tests.id('V1'), true);

  return next is((select code from public.wall_codes where version_id = tests.id('V1')), old_code, 'el cartel vuelve a la de antes');
  return next is((select count(distinct code)::int from public.wall_codes where version_id in (tests.id('V1'), tests.id('V2'))), 2, 'cada una tiene el suyo');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V1')), 1, 'quien entró en la nueva entra en la de antes');
  return next throws_ok(format($q$ select private.replace_walls(%L) $q$, tests.id('V1')), '42501', null, 'nadie la llama por su cuenta');
end $$;

-- Con la app abierta en la pared vieja mientras se cambia: el bloque no se cuela en la nueva y se dice por qué
create function tests.test_450_a_medias() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.publish_version(tests.id('V2'));
  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.save_problem(null, 'Tarde', 10::smallint, '', 'marked',
    '[{"hold_id":"%s","role":"start"},{"hold_id":"%s","role":"top"}]') $q$, tests.id('H1'), tests.id('H2')),
    'P0001', 'La versión está archivada y es de solo lectura', 'marcado en la vieja');
end $$;
