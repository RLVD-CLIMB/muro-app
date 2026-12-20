-- Intentos que quedan con un código, y la hora de bloqueo desde el quinto fallo.
create function tests.test_32_intentos_que_quedan() returns setof text language plpgsql as $$
declare i int;
begin
  perform tests.as_user('O');
  return next is(public.code_tries_left(), 5, 'sin fallos quedan 5');
  for i in 1..3 loop perform public.join_group('000000', 'Olga'); end loop;
  return next is(public.code_tries_left(), 2, 'con 3 fallos quedan 2');
  perform tests.as_owner();
  update private.invite_failures set window_start = now() - interval '50 minutes' where user_id = tests.uid('O');
  perform tests.as_user('O');
  for i in 1..2 loop perform public.join_group('000000', 'Olga'); end loop;
  return next is(public.code_tries_left(), 0, 'con 5 no queda ninguno');
  perform tests.as_owner();
  return next is((select window_start from private.invite_failures where user_id = tests.uid('O')), now(), 'la hora cuenta desde el quinto');
end $$;
