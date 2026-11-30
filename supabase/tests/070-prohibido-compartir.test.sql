-- Regla "prohibido compartir". Datos de partida en fixture.sql.
create function tests.test_80_guarda_y_cambia() returns setof text language plpgsql as $$
declare
  pid uuid;
  holds jsonb := jsonb_build_array(
    jsonb_build_object('hold_id', tests.id('H1'), 'role', 'start'),
    jsonb_build_object('hold_id', tests.id('H2'), 'role', 'top'));
begin
  perform tests.as_user('C');
  pid := public.save_problem(null, 'Sin compartir', 9::smallint, '', 'free', holds, false, true);
  return next is((select no_sharing from public.problems where id = pid), true, 'se guarda prohibido compartir');
  perform public.save_problem(pid, 'Sin compartir', 9::smallint, '', 'free', holds);
  return next is((select no_sharing from public.problems where id = pid), false, 'sin indicarlo, se puede compartir');
end $$;
