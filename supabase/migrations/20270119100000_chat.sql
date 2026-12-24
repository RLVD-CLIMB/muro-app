-- Chat: responder a un mensaje, comentar un segundo de un vídeo, editar, eliminar, reaccionar y ver si el otro escribe.
-- Va ANTES que la app: solo añade. Ver si el otro ha leído va aparte y después (20270119110000).

alter table public.messages
  add column reply_to uuid,
  add column at_second numeric(5, 2) check (at_second between 0 and 600),
  add column edited_at timestamptz,
  add column deleted_at timestamptz,
  add column coach_reaction text check (coach_reaction in ('👍', '💪', '🔥', '❤️', '😂', '👏')),
  add column client_reaction text check (client_reaction in ('👍', '💪', '🔥', '❤️', '😂', '👏')),
  add constraint messages_second_of_a_reply check (at_second is null or reply_to is not null),
  add constraint messages_attachments_clean check (private.clean_text(attachments::text)),
  -- Uno que no diga qué es ni dónde está rompería la conversación a los dos
  add constraint messages_attachments_shape check (not jsonb_path_exists(attachments, 'strict $[*].type() ? (@ != "object")')
    and not jsonb_path_exists(attachments, '$[*] ? (!(exists(@.path ? (@.type() == "string"))) || !(exists(@.kind ? (@ == "image" || @ == "video" || @ == "audio"))))')),
  -- Con la pareja en la clave, solo se puede responder dentro de la misma conversación
  add constraint messages_id_pair_key unique (id, coach_id, client_id),
  add constraint messages_reply_fkey foreign key (reply_to, coach_id, client_id) references public.messages (id, coach_id, client_id);
create index messages_reply_idx on public.messages (reply_to) where reply_to is not null;

-- Un mensaje eliminado se queda vacío; los demás, no
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check
  check (char_length(btrim(body)) <= 2000 and private.clean_text(body)
    and (deleted_at is not null or btrim(body) <> '' or attachments <> '[]'::jsonb));

-- El identificador lo pone el móvil: si se perdió la respuesta, reenviarlo no lo duplica
grant insert (id, reply_to, at_second) on public.messages to authenticated;

-- ─────────────────────────────────────────── Cambiar un mensaje: solo con estas funciones

/* El mensaje, si soy uno de los dos, seguimos entrenando juntos y no está eliminado */
create function private.open_message(m uuid) returns public.messages
language plpgsql security definer set search_path = '' as $$
declare r public.messages;
begin
  select msg.* into r from public.messages msg
    join public.coach_clients cc on cc.coach_id = msg.coach_id and cc.client_id = msg.client_id and cc.status = 'activo'
   where msg.id = m and (select auth.uid()) in (msg.coach_id, msg.client_id) and msg.deleted_at is null
     for update of msg;
  if r.id is null then
    raise exception 'Ese mensaje ya no se puede cambiar' using errcode = '42501';
  end if;
  return r;
end $$;

create function public.edit_message(m uuid, new_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.messages := private.open_message(m);
begin
  if r.sender_id <> auth.uid() or r.attachments <> '[]'::jsonb or r.at_second is not null or r.created_at < now() - interval '15 minutes' then
    raise exception 'Ese mensaje ya no se puede cambiar' using errcode = '42501';
  end if;
  update public.messages set body = btrim(new_body), edited_at = now() where id = m;
end $$;

create function public.delete_message(m uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.messages := private.open_message(m);
begin
  if r.sender_id <> auth.uid() then
    raise exception 'Ese mensaje ya no se puede cambiar' using errcode = '42501';
  end if;
  update public.messages set body = '', attachments = '[]', session_log_id = null, reply_to = null, at_second = null,
    edited_at = null, coach_reaction = null, client_reaction = null, deleted_at = now() where id = m;
end $$;

-- Sin emoji, quita la reacción
create function public.react_message(m uuid, emoji text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.messages := private.open_message(m);
begin
  if auth.uid() = r.coach_id then update public.messages set coach_reaction = emoji where id = m;
  else update public.messages set client_reaction = emoji where id = m;
  end if;
end $$;

-- ─────────────────────────────────────────── «escribiendo…»

-- El canal de cada conversación: solo entran los dos, y mientras entrenen juntos
create function private.is_my_talk(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coach_clients cc
    where cc.status = 'activo' and auth.uid() in (cc.coach_id, cc.client_id)
      and topic = 'escribiendo:' || cc.coach_id || ':' || cc.client_id)
$$;
create policy "oír si escribe" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and private.is_my_talk((select realtime.topic())));
create policy "decir que escribo" on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and private.is_my_talk((select realtime.topic())));

revoke all on function private.open_message(uuid), private.is_my_talk(text), public.edit_message(uuid, text),
  public.delete_message(uuid), public.react_message(uuid, text) from public, anon, authenticated;
grant execute on function private.is_my_talk(text), public.edit_message(uuid, text), public.delete_message(uuid),
  public.react_message(uuid, text) to authenticated;
