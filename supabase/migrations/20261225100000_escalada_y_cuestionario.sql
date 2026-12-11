-- Días de escalada apuntados (bloque, deportiva o largos) y las respuestas del cuestionario de quien se entrena solo.
create table public.climb_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date date not null check (date between '2020-01-01' and '2100-01-01'),
  kind text not null check (kind in ('bloque', 'deportiva', 'largos')),
  place text not null default '' check (char_length(place) <= 80 and private.clean_line(place)),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 100 and pg_column_size(items) <= 8000),
  created_at timestamptz not null default now()
);
create index climb_logs_client_idx on public.climb_logs (client_id, date);
create trigger climb_logs_limit before insert on public.climb_logs
for each row execute function private.limit_rows('client_id', '5000');
alter table public.climb_logs enable row level security;
revoke all on public.climb_logs from anon, authenticated;
grant select, insert, delete on public.climb_logs to authenticated;
create policy "ver mi escalada o la de mis clientes" on public.climb_logs for select to authenticated
  using (client_id = (select auth.uid()) or private.coaches(client_id));
create policy "apuntar mi escalada" on public.climb_logs for insert to authenticated with check (client_id = (select auth.uid()));
create policy "borrar mi escalada" on public.climb_logs for delete to authenticated using (client_id = (select auth.uid()));

-- Incluye edad y dolores: solo lo ve su dueño.
create table public.athlete_profiles (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 4000),
  updated_at timestamptz not null default now()
);
alter table public.athlete_profiles enable row level security;
revoke all on public.athlete_profiles from anon, authenticated;
grant select, insert, update, delete on public.athlete_profiles to authenticated;
create policy "solo mi cuestionario" on public.athlete_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
