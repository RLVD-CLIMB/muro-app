-- El chat: responder, comentar un segundo, editar, eliminar y reaccionar. B entrena a C y a A; E no es de nadie.
create function tests.chat_base() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_coach = true where id = tests.uid('B');
  insert into public.coach_clients (coach_id, client_id, status) values
    (tests.uid('B'), tests.uid('C'), 'activo'), (tests.uid('B'), tests.uid('A'), 'activo');
  insert into public.messages (id, coach_id, client_id, sender_id, body, attachments, created_at) values
    ('61000000-0000-0000-0000-000000000001', tests.uid('B'), tests.uid('C'), tests.uid('C'), '', '[{"path":"x","kind":"video"}]', now() - interval '1 minute'),
    ('61000000-0000-0000-0000-000000000002', tests.uid('B'), tests.uid('C'), tests.uid('C'), 'De hace un rato', '[]', now() - interval '16 minutes'),
    ('61000000-0000-0000-0000-000000000003', tests.uid('B'), tests.uid('C'), tests.uid('C'), 'Reciente', '[]', now() - interval '14 minutes'),
    ('61000000-0000-0000-0000-000000000004', tests.uid('B'), tests.uid('A'), tests.uid('A'), 'Otra conversación', '[]', now());
end $$;

create function tests.test_490_responder() returns setof text language plpgsql as $$
begin
  perform tests.chat_base();
  perform tests.as_user('B');
  return next lives_ok($q$ insert into public.messages (id, coach_id, client_id, body, reply_to, at_second)
    values ('61000000-0000-0000-0000-000000000005', tests.uid('B'), tests.uid('C'), 'La cadera', '61000000-0000-0000-0000-000000000001', 2.4) $q$, 'el entrenador comenta un segundo del vídeo');
  return next throws_ok($q$ insert into public.messages (id, coach_id, client_id, body)
    values ('61000000-0000-0000-0000-000000000005', tests.uid('B'), tests.uid('C'), 'La cadera') $q$, '23505', null, 'reenviarlo no lo duplica');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, reply_to)
    values (tests.uid('B'), tests.uid('C'), 'x', '61000000-0000-0000-0000-000000000004') $q$, '23503', null, 'no se cita un mensaje de otra conversación');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, at_second)
    values (tests.uid('B'), tests.uid('C'), 'x', 2) $q$, '23514', null, 'un segundo necesita un vídeo');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, reply_to, at_second)
    values (tests.uid('B'), tests.uid('C'), 'x', '61000000-0000-0000-0000-000000000001', 601) $q$, '23514', null, 'y dentro de lo que dura un vídeo');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, attachments)
    values (tests.uid('B'), tests.uid('C'), '', jsonb_build_array(jsonb_build_object('path', 'x', 'kind', 'video', 'about', jsonb_build_object('name', 'mal' || chr(8238))))) $q$, '23514', null, 'la etiqueta tampoco admite letras invisibles');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, attachments)
    values (tests.uid('B'), tests.uid('C'), 'x', '[null]') $q$, '23514', null, 'un adjunto vacío rompería el chat a los dos');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, attachments)
    values (tests.uid('B'), tests.uid('C'), 'x', '[{"kind":"image"}]') $q$, '23514', null, 'un adjunto dice dónde está');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, attachments)
    values (tests.uid('B'), tests.uid('C'), 'x', '[[{"path":"x","kind":"image"}]]') $q$, '23514', null, 'y va suelto');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, edited_at)
    values (tests.uid('B'), tests.uid('C'), 'x', now()) $q$, '42501', null, 'lo que pone la base no se manda');
end $$;

create function tests.test_490_cambiar() returns setof text language plpgsql as $$
begin
  perform tests.chat_base();
  perform tests.as_user('C');
  return next lives_ok($q$ select public.edit_message('61000000-0000-0000-0000-000000000003', ' Corregido ') $q$, 'se edita lo reciente');
  return next ok((select body = 'Corregido' and edited_at is not null from public.messages where id = '61000000-0000-0000-0000-000000000003'), 'y queda dicho que se editó');
  return next throws_ok($q$ select public.edit_message('61000000-0000-0000-0000-000000000002', 'x') $q$, '42501', null, 'a los 16 minutos ya no');
  return next throws_ok($q$ select public.edit_message('61000000-0000-0000-0000-000000000001', 'x') $q$, '42501', null, 'un vídeo no se edita');
  return next throws_ok($q$ select public.edit_message('61000000-0000-0000-0000-000000000003', '  ') $q$, '23514', null, 'ni se deja vacío');
  return next throws_ok($q$ update public.messages set body = 'x' where id = '61000000-0000-0000-0000-000000000003' $q$, '42501', null, 'solo con su función');

  return next lives_ok($q$ select public.react_message('61000000-0000-0000-0000-000000000003', '💪') $q$, 'el cliente reacciona');
  return next throws_ok($q$ select public.react_message('61000000-0000-0000-0000-000000000003', '🙃') $q$, '23514', null, 'solo con las seis');
  perform tests.as_user('B');
  return next lives_ok($q$ select public.react_message('61000000-0000-0000-0000-000000000003', '👍') $q$, 'y el entrenador');
  return next ok((select client_reaction = '💪' and coach_reaction = '👍' from public.messages where id = '61000000-0000-0000-0000-000000000003'), 'cada uno la suya');
  return next lives_ok($q$ select public.react_message('61000000-0000-0000-0000-000000000003', null) $q$, 'se puede quitar');
  return next ok((select client_reaction = '💪' and coach_reaction is null from public.messages where id = '61000000-0000-0000-0000-000000000003'), 'sin tocar la del otro');
  return next throws_ok($q$ select public.edit_message('61000000-0000-0000-0000-000000000003', 'x') $q$, '42501', null, 'lo del otro no se edita');
  return next throws_ok($q$ select public.delete_message('61000000-0000-0000-0000-000000000003') $q$, '42501', null, 'ni se elimina');

  perform tests.as_user('C');
  return next lives_ok($q$ select public.delete_message('61000000-0000-0000-0000-000000000001') $q$, 'elimina su vídeo');
  return next ok((select body = '' and attachments = '[]' and deleted_at is not null from public.messages where id = '61000000-0000-0000-0000-000000000001'), 'no queda nada dentro');
  return next throws_ok($q$ select public.react_message('61000000-0000-0000-0000-000000000001', '👍') $q$, '42501', null, 'a lo eliminado no se reacciona');
end $$;

create function tests.test_490_nadie_mas() returns setof text language plpgsql as $$
begin
  perform tests.chat_base();
  perform tests.as_user('C');
  insert into public.message_reads (coach_id, client_id, read_at) values (tests.uid('B'), tests.uid('C'), now());
  perform tests.as_user('B');
  return next is((select count(*) from public.message_reads where user_id = tests.uid('C')), 1::bigint, 'el entrenador ve hasta dónde ha leído');
  update public.message_reads set read_at = now() - interval '1 year' where user_id = tests.uid('C');
  perform tests.as_user('A');
  return next is((select count(*) from public.message_reads where user_id = tests.uid('C')), 0::bigint, 'otro cliente no lo ve');
  return next is((select count(*) from public.messages where client_id = tests.uid('C')), 0::bigint, 'ni los mensajes');
  return next throws_ok($q$ select public.react_message('61000000-0000-0000-0000-000000000003', '👍') $q$, '42501', null, 'ni reacciona');
  return next ok(not private.is_my_talk('escribiendo:' || tests.uid('B') || ':' || tests.uid('C')), 'ni entra en su canal');
  return next ok(private.is_my_talk('escribiendo:' || tests.uid('B') || ':' || tests.uid('A')), 'en el suyo sí');
  return next ok(not private.is_my_talk('otra cosa'), 'y solo en ese');
  perform tests.as_owner();
  return next ok((select read_at > now() - interval '1 day' from public.message_reads where user_id = tests.uid('C')), 'nadie cambia la lectura de otro');
  perform tests.as_anon();
  return next throws_ok($q$ select public.delete_message('61000000-0000-0000-0000-000000000003') $q$, '42501', null, 'sin cuenta, nada');
end $$;

create function tests.test_490_terminado() returns setof text language plpgsql as $$
begin
  perform tests.chat_base();
  update public.coach_clients set status = 'terminado' where client_id = tests.uid('C');
  perform tests.as_user('C');
  return next is((select count(*) from public.messages where client_id = tests.uid('C')), 3::bigint, 'lo hablado se sigue leyendo');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body) values (tests.uid('B'), tests.uid('C'), 'x') $q$, '42501', null, 'no se escribe');
  return next throws_ok($q$ select public.edit_message('61000000-0000-0000-0000-000000000003', 'x') $q$, '42501', null, 'ni se edita');
  return next throws_ok($q$ select public.delete_message('61000000-0000-0000-0000-000000000003') $q$, '42501', null, 'ni se elimina');
  return next throws_ok($q$ select public.react_message('61000000-0000-0000-0000-000000000003', '👍') $q$, '42501', null, 'ni se reacciona');
  return next ok(not private.is_my_talk('escribiendo:' || tests.uid('B') || ':' || tests.uid('C')), 'ni se ve si escribe');

  -- Borrar una cuenta se lleva la conversación entera, con sus respuestas cruzadas
  perform tests.as_owner();
  insert into public.messages (coach_id, client_id, sender_id, body, reply_to) values (tests.uid('B'), tests.uid('C'), tests.uid('B'), 'Sobre lo tuyo', '61000000-0000-0000-0000-000000000002');
  return next lives_ok($q$ delete from public.profiles where id = tests.uid('C') $q$, 'borrar una cuenta no choca con las respuestas');
  return next is((select count(*) from public.messages where client_id = tests.uid('C')), 0::bigint, 'y no queda ninguno');
end $$;
