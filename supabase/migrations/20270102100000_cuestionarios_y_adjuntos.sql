-- Cuestionarios del entrenador (varios, por bloques) y fotos o vídeos en el chat.

create table public.questionnaires (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60 and private.clean_line(name)),
  blocks jsonb not null check (jsonb_typeof(blocks) = 'array' and pg_column_size(blocks) <= 60000),
  updated_at timestamptz not null default now()
);
create index questionnaires_coach_idx on public.questionnaires (coach_id);
create trigger questionnaires_limit before insert on public.questionnaires
for each row execute function private.limit_rows('coach_id', '50');
alter table public.questionnaires enable row level security;
revoke all on public.questionnaires from anon, authenticated;
grant select, delete on public.questionnaires to authenticated;
grant insert (name, blocks), update (name, blocks, updated_at) on public.questionnaires to authenticated;
create policy "solo mis cuestionarios" on public.questionnaires for all to authenticated
  using (coach_id = (select auth.uid()) and (select private.is_coach()))
  with check (coach_id = (select auth.uid()) and (select private.is_coach()));

-- Lo que se le pide a un cliente: copia de las preguntas tal como estaban y sus respuestas.
-- Puede haber datos de salud: el entrenador solo las ve mientras le entrena, y el cliente puede borrarlas.
create table public.questionnaire_requests (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60 and private.clean_line(name)),
  blocks jsonb not null check (jsonb_typeof(blocks) = 'array' and pg_column_size(blocks) <= 60000),
  answers jsonb check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 30000),
  sent_at timestamptz not null default now(),
  answered_at timestamptz
);
create index questionnaire_requests_client_idx on public.questionnaire_requests (client_id);
create index questionnaire_requests_coach_idx on public.questionnaire_requests (coach_id);
create trigger questionnaire_requests_limit before insert on public.questionnaire_requests
for each row execute function private.limit_rows('coach_id', '2000');
alter table public.questionnaire_requests enable row level security;
revoke all on public.questionnaire_requests from anon, authenticated;
grant select, delete on public.questionnaire_requests to authenticated;
grant insert (client_id, name, blocks), update (answers, answered_at) on public.questionnaire_requests to authenticated;
create policy "ver lo mío" on public.questionnaire_requests for select to authenticated
  using (client_id = (select auth.uid()) or (coach_id = (select auth.uid()) and private.coaches(client_id)));
create policy "pedir a mis clientes" on public.questionnaire_requests for insert to authenticated
  with check (coach_id = (select auth.uid()) and private.coaches(client_id));
create policy "contestar una vez" on public.questionnaire_requests for update to authenticated
  using (client_id = (select auth.uid()) and answered_at is null)
  with check (client_id = (select auth.uid()));
create policy "borrar lo mío" on public.questionnaire_requests for delete to authenticated
  using ((select auth.uid()) in (coach_id, client_id));

-- Chat: un mensaje puede ser solo un adjunto
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check
  check (char_length(btrim(body)) <= 2000 and private.clean_text(body) and (btrim(body) <> '' or attachments <> '[]'::jsonb));
alter table public.messages add constraint messages_attachments_small
  check (jsonb_array_length(attachments) <= 4 and pg_column_size(attachments) <= 2000);
grant insert (attachments) on public.messages to authenticated;

-- Privado: carpeta entrenador/cliente; solo entran y ven los dos de la conversación
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']);

create policy "ver adjuntos de mis conversaciones" on storage.objects for select to authenticated
  using (bucket_id = 'chat-media' and (select auth.uid())::text in ((storage.foldername(name))[1], (storage.foldername(name))[2]));
create policy "adjuntar con vínculo activo" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and (select auth.uid())::text in ((storage.foldername(name))[1], (storage.foldername(name))[2])
    and exists (select 1 from public.coach_clients cc where cc.status = 'activo'
      and cc.coach_id::text = (storage.foldername(name))[1] and cc.client_id::text = (storage.foldername(name))[2]));
create policy "borrar mis adjuntos" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and owner_id = (select auth.uid())::text);
