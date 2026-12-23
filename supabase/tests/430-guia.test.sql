-- La guía por pantallas: cada uno guarda qué avisos ha visto, y nadie más lo lee.
create function tests.test_430_guia() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next is((select guides_seen from public.my_profile()), '{}'::text[], 'una cuenta que ya existía no ha visto nada');
  update public.profiles set guides_seen = '{muro-bloque,muro-pasar}' where id = tests.uid('B');
  return next is((select guides_seen from public.my_profile()), '{muro-bloque,muro-pasar}'::text[], 'lo visto se guarda y lo lee su dueño');
  update public.profiles set guides_seen = '{muro-bloque}' where id = tests.uid('C');
  return next throws_ok(format('select guides_seen from public.profiles where id = %L', tests.uid('C')), '42501', null, 'lo de otros no se lee');
  return next throws_ok(format('update public.profiles set guides_seen = %L where id = %L', '{Hola a todos}', tests.uid('B')), '23514', null, 'solo identificadores');
  return next throws_ok(format('update public.profiles set guides_seen = array_fill(%L::text, array[101]) where id = %L', 'muro-pasar', tests.uid('B')), '23514', null, 'con un tope de tamaño');
  update public.profiles set guides_seen = '{}' where id = tests.uid('B');
  return next is((select guides_seen from public.my_profile()), '{}'::text[], 'y se puede empezar de nuevo');
  perform tests.as_owner();
  return next is((select guides_seen from public.profiles where id = tests.uid('C')), '{}'::text[], 'ni se cambia lo de otros');
end $$;
