-- Cuestionarios del entrenador y adjuntos del chat. B entrena a C.
create function tests.test_cuestionarios() returns setof text language plpgsql as $$
declare q uuid;
begin
  perform tests.as_owner();
  update public.profiles set is_coach = true where id = tests.uid('B');
  insert into public.coach_clients (coach_id, client_id, status) values (tests.uid('B'), tests.uid('C'), 'activo');

  perform tests.as_user('B');
  return next lives_ok($q$ insert into public.questionnaires (name, blocks) values ('Nivel alto', '[]') $q$, 'el entrenador crea un cuestionario');
  return next lives_ok($q$ insert into public.questionnaire_requests (client_id, name, blocks) values (tests.uid('C'), 'Nivel alto', '[]') $q$, 'y se lo pide a su cliente');
  return next throws_ok($q$ insert into public.questionnaire_requests (client_id, name, blocks) values (tests.uid('O'), 'x', '[]') $q$, '42501', null, 'no a quien no entrena');

  perform tests.as_owner();
  insert into public.coach_clients (coach_id, client_id, status) values (tests.uid('B'), tests.uid('A'), 'invitado');
  perform tests.as_user('B');
  return next lives_ok($q$ insert into public.questionnaires (name, folder, blocks) values ('Entrada', 'Iniciación', '[]') $q$, 'con su bloque');
  return next lives_ok($q$ insert into public.questionnaire_requests (client_id, name, blocks) values (tests.uid('A'), 'x', '[]') $q$, 'se puede dejar pedido a un invitado');
  return next ok((select count(*) from public.questionnaire_requests where client_id = tests.uid('A')) = 1, 'y lo ve como pendiente');
  return next lives_ok($q$ insert into public.questionnaire_folders (name) values ('Competición') $q$, 'guarda un bloque vacío');
  perform tests.as_user('C');
  return next ok((select count(*) from public.questionnaire_folders where name = 'Competición') = 0, 'nadie más ve sus bloques');
  perform tests.as_user('B');
  perform tests.as_owner();
  update public.questionnaire_requests set answers = '{"a":1}', answered_at = now() where client_id = tests.uid('A');
  perform tests.as_user('B');
  return next ok((select count(*) from public.questionnaire_requests where client_id = tests.uid('A')) = 0, 'sin aceptar no ve respuestas');

  perform tests.as_user('C');
  return next ok((select count(*) from public.questionnaires where coach_id = tests.uid('B')) = 0, 'el cliente no ve las plantillas');
  return next throws_ok($q$ insert into public.questionnaires (name, blocks) values ('x', '[]') $q$, '42501', null, 'quien no es entrenador no crea');
  update public.questionnaire_requests set answers = '{"a":1}', answered_at = now() where client_id = tests.uid('C');
  return next ok((select answers ->> 'a' from public.questionnaire_requests where client_id = tests.uid('C')) = '1', 'el cliente contesta');
  update public.questionnaire_requests set answers = '{"a":2}' where client_id = tests.uid('C');
  return next ok((select answers ->> 'a' from public.questionnaire_requests where client_id = tests.uid('C')) = '1', 'solo una vez');

  return next lives_ok($q$ insert into public.messages (coach_id, client_id, body, attachments) values (tests.uid('B'), tests.uid('C'), '', '[{"path":"x","kind":"image"}]') $q$, 'mensaje solo con foto');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body) values (tests.uid('B'), tests.uid('C'), ' ') $q$, '23514', null, 'ni texto ni foto, no');
  return next lives_ok($q$ insert into storage.objects (bucket_id, name, owner_id) values ('chat-media', tests.uid('B') || '/' || tests.uid('C') || '/a.jpg', tests.uid('C')::text) $q$, 'sube a su conversación');

  perform tests.as_user('A');
  return next ok((select count(*) from public.questionnaire_requests where client_id = tests.uid('C')) = 0, 'el admin no ve las respuestas');
  return next ok((select count(*) from storage.objects where bucket_id = 'chat-media' and name like tests.uid('B') || '/%') = 0, 'ni las fotos');
  return next throws_ok($q$ insert into storage.objects (bucket_id, name, owner_id) values ('chat-media', tests.uid('B') || '/' || tests.uid('C') || '/b.jpg', tests.uid('A')::text) $q$, '42501', null, 'ni sube');

  perform tests.as_owner();
  perform tests.as_user('B');
  perform public.end_coaching(tests.uid('C'));
  return next ok((select count(*) from public.questionnaire_requests where coach_id = tests.uid('B')) = 0, 'al terminar, el entrenador deja de ver las respuestas');
end $$;
