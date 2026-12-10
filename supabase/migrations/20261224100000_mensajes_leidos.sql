-- Hasta dónde ha leído cada uno cada conversación, para el aviso de mensajes sin leer.
create table public.message_reads (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  coach_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null,
  primary key (user_id, coach_id, client_id),
  check (user_id = coach_id or user_id = client_id)
);
alter table public.message_reads enable row level security;
revoke all on public.message_reads from anon, authenticated;
grant select, insert, update on public.message_reads to authenticated;
create policy "solo mis lecturas" on public.message_reads for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
