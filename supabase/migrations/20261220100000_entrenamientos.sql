-- Entrenamientos: entrenadores y autoentrenamiento, clientes y grupos, biblioteca de ejercicios,
-- planes (bloques de entrenamiento → semanas → sesiones → ejercicios), registro y chat.
-- Todo cuelga de personas, no de paredes, para que sirva igual con varios rocódromos.

-- ─────────────────────────────────────────── Roles y permiso de datos

alter table public.profiles
  add column is_coach boolean not null default false,
  add column is_self_coached boolean not null default false,
  add column training_consent_at timestamptz,
  add constraint profiles_generic_sin_entreno check (not (is_generic and (is_coach or is_self_coached)));
grant update (training_consent_at) on public.profiles to authenticated;

create function public.set_training_roles(u uuid, coach boolean, self_coached boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo el administrador da roles de entrenamiento' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = u and not p.is_generic) then
    raise exception 'Ese usuario no existe';
  end if;
  update public.profiles set is_coach = coach, is_self_coached = self_coached where id = u;
  if not coach then
    -- Sin el rol deja de ver a sus clientes: sus vínculos terminan y sus grupos se vacían
    update public.coach_clients set status = 'terminado' where coach_id = u and status <> 'terminado';
    delete from public.training_group_members m using public.training_groups g where g.id = m.group_id and g.coach_id = u;
  end if;
end $$;

-- ─────────────────────────────────────────── Ayudas

create function private.clean_line(t text) returns boolean language sql immutable as $$
  select t !~ '[\u0000-\u001f\u007f-\u009f​‌‎‏‪-‮⁠-⁩﻿]'
$$;
create function private.clean_text(t text) returns boolean language sql immutable as $$
  select t !~ '[\u0000-\u0008\u000b-\u001f\u007f-\u009f​‌‎‏‪-‮⁠-⁩﻿]'
$$;

create function private.is_coach() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_coach)
$$;
create function private.can_plan() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and (is_coach or is_self_coached))
$$;

-- Tope de filas por persona: TG_ARGV[0] = columna de la persona, TG_ARGV[1] = máximo
create function private.limit_rows() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
  n bigint;
begin
  perform pg_advisory_xact_lock(hashtext(tg_table_name || who::text));
  execute format('select count(*) from %I.%I where %I = $1', tg_table_schema, tg_table_name, tg_argv[0]) into n using who;
  if n >= tg_argv[1]::int then
    raise exception 'Has llegado al máximo de % filas', tg_argv[1];
  end if;
  return new;
end $$;

-- ─────────────────────────────────────────── Clientes y grupos

create table public.coach_clients (
  coach_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'invitado' check (status in ('invitado', 'activo', 'terminado')),
  created_at timestamptz not null default now(),
  primary key (coach_id, client_id),
  check (coach_id <> client_id)
);
create index coach_clients_client_idx on public.coach_clients (client_id);

create function private.coaches(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coach_clients
    where coach_id = auth.uid() and client_id = c and status = 'activo')
    and exists (select 1 from public.profiles where id = auth.uid() and is_coach)
$$;

create table public.training_groups (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40 and private.clean_line(name)),
  created_at timestamptz not null default now()
);
create index training_groups_coach_idx on public.training_groups (coach_id);
create trigger training_groups_limit before insert on public.training_groups
for each row execute function private.limit_rows('coach_id', '100');

create table public.training_group_members (
  group_id uuid not null references public.training_groups (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  primary key (group_id, client_id)
);
create index training_group_members_client_idx on public.training_group_members (client_id);
create trigger training_group_members_limit before insert on public.training_group_members
for each row execute function private.limit_rows('group_id', '300');

create function private.my_groups() returns setof uuid language sql stable security definer set search_path = '' as $$
  select group_id from public.training_group_members where client_id = auth.uid()
$$;
create function private.owns_group(g uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.training_groups where id = g and coach_id = auth.uid())
$$;

create function public.invite_client(client uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_coach() then
    raise exception 'Solo un entrenador invita clientes' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = client and not p.is_generic) then
    raise exception 'Ese miembro no existe';
  end if;
  if (select count(*) from public.coach_clients where coach_id = auth.uid() and status <> 'terminado') >= 300 then
    raise exception 'Has llegado al máximo de 300 clientes';
  end if;
  insert into public.coach_clients (coach_id, client_id) values (auth.uid(), client)
  on conflict (coach_id, client_id) do update set status = 'invitado', created_at = now()
    where public.coach_clients.status = 'terminado';
end $$;

create function public.respond_invite(coach uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.coach_clients set status = case when accept then 'activo' else 'terminado' end
  where coach_id = coach and client_id = auth.uid() and status = 'invitado';
  if not found then
    raise exception 'No tienes ninguna invitación de ese entrenador';
  end if;
end $$;

-- Cualquiera de los dos termina la relación; el cliente sale de los grupos de ese entrenador
create function public.end_coaching(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  -- Puede haber vínculo en los dos sentidos (dos entrenadores que se entrenan): se terminan los dos
  update public.coach_clients set status = 'terminado'
  where ((coach_id = auth.uid() and client_id = other) or (coach_id = other and client_id = auth.uid())) and status <> 'terminado';
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'No hay relación de entrenamiento entre vosotros';
  end if;
  delete from public.training_group_members m using public.training_groups g
  where g.id = m.group_id and ((g.coach_id = auth.uid() and m.client_id = other) or (g.coach_id = other and m.client_id = auth.uid()));
end $$;

-- ─────────────────────────────────────────── Biblioteca de ejercicios

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references public.profiles (id) on delete cascade, -- null = biblioteca base
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60 and private.clean_line(name)),
  category text not null check (category in ('dedos', 'tiron', 'empuje', 'core', 'piernas', 'escalada', 'movilidad', 'calentamiento')),
  description text not null default '' check (char_length(description) <= 2000 and private.clean_text(description)),
  photo_path text check (char_length(photo_path) <= 200 and private.clean_line(photo_path)),
  video_url text check (video_url ~ '^https://[^\s]{1,490}$'),
  measure text not null check (measure in ('kg', 'segundos', 'reps', 'grado', 'libre')),
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);
create index exercises_owner_idx on public.exercises (owner_id);
create trigger exercises_limit before insert on public.exercises
for each row when (new.owner_id is not null) execute function private.limit_rows('owner_id', '1000');

-- ─────────────────────────────────────────── Planes

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60 and private.clean_line(name)),
  start_date date not null check (start_date between '2020-01-01' and '2100-01-01'),
  client_id uuid references public.profiles (id) on delete cascade,
  group_id uuid references public.training_groups (id) on delete cascade,
  parent_plan_id uuid references public.plans (id) on delete set null, -- personalización de otro plan
  notes text not null default '' check (char_length(notes) <= 2000 and private.clean_text(notes)),
  created_at timestamptz not null default now(),
  check (client_id is null or group_id is null)
);
create index plans_owner_idx on public.plans (owner_id);
create index plans_client_idx on public.plans (client_id);
create index plans_group_idx on public.plans (group_id);
create trigger plans_limit before insert on public.plans
for each row execute function private.limit_rows('owner_id', '500');

create function private.plan_visible(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plans
    where id = p and (owner_id = auth.uid() or client_id = auth.uid()
      or group_id in (select group_id from public.training_group_members where client_id = auth.uid())))
$$;
create function private.plan_editable(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_plan() and exists (select 1 from public.plans where id = p and owner_id = auth.uid()
    and (client_id is null or client_id = auth.uid() or private.coaches(client_id)))
$$;

create table public.plan_blocks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  position integer not null check (position between 0 and 100),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40 and private.clean_line(name)),
  goal text not null check (goal in ('base', 'fuerza', 'potencia', 'resistencia', 'resistencia_potencia', 'descarga', 'mantenimiento', 'otro')),
  weeks integer not null check (weeks between 1 and 52),
  custom_weeks integer[] not null default '{}' check (cardinality(custom_weeks) <= 52) -- semanas retocadas
);
create index plan_blocks_plan_idx on public.plan_blocks (plan_id);
create trigger plan_blocks_limit before insert on public.plan_blocks
for each row execute function private.limit_rows('plan_id', '100');

create table public.plan_sessions (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.plan_blocks (id) on delete cascade,
  week integer check (week between 1 and 52), -- null = semana tipo
  weekday integer not null check (weekday between 0 and 6), -- 0 = lunes
  position integer not null default 0 check (position between 0 and 20),
  kind text not null check (kind in ('dedos', 'gimnasio', 'resistencia', 'maximos', 'movilidad', 'escalada', 'test', 'otro')),
  title text not null check (title = btrim(title) and char_length(title) between 1 and 60 and private.clean_line(title)),
  notes text not null default '' check (char_length(notes) <= 2000 and private.clean_text(notes))
);
create index plan_sessions_block_idx on public.plan_sessions (block_id);
create trigger plan_sessions_limit before insert on public.plan_sessions
for each row execute function private.limit_rows('block_id', '400');

create function private.block_plan(b uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select plan_id from public.plan_blocks where id = b
$$;
create function private.session_plan(s uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select b.plan_id from public.plan_sessions s2 join public.plan_blocks b on b.id = s2.block_id where s2.id = s
$$;

create table public.session_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.plan_sessions (id) on delete cascade,
  position integer not null check (position between 0 and 50),
  exercise_id uuid not null references public.exercises (id) on delete no action,
  sets integer check (sets between 1 and 50),
  reps integer check (reps between 1 and 500),
  load_kg numeric(5, 1) check (load_kg between -200 and 500), -- negativo = asistencia
  load_pct numeric(4, 1) check (load_pct between 0 and 200),
  test_exercise_id uuid references public.exercises (id) on delete no action,
  work_s integer check (work_s between 0 and 3600),
  rest_s integer check (rest_s between 0 and 3600),
  set_rest_s integer check (set_rest_s between 0 and 3600),
  rpe_target integer check (rpe_target between 1 and 10),
  grade_min integer check (grade_min between 0 and 21),
  grade_max integer check (grade_max between 0 and 21),
  problem_ids uuid[] not null default '{}' check (cardinality(problem_ids) <= 20),
  notes text not null default '' check (char_length(notes) <= 1000 and private.clean_text(notes)),
  check (load_pct is null or test_exercise_id is not null)
);
create index session_exercises_session_idx on public.session_exercises (session_id);
create index session_exercises_exercise_idx on public.session_exercises (exercise_id);
create trigger session_exercises_limit before insert on public.session_exercises
for each row execute function private.limit_rows('session_id', '50');

-- ─────────────────────────────────────────── Registro del entrenado

create table public.session_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  plan_id uuid references public.plans (id) on delete set null,
  plan_session_id uuid references public.plan_sessions (id) on delete set null,
  week integer check (week between 1 and 600), -- semana dentro del plan
  scheduled_date date,
  date date not null check (date between '2020-01-01' and '2100-01-01'), -- distinta de la prevista = sesión movida
  done boolean not null default false,
  rpe integer check (rpe between 1 and 10),
  comment text not null default '' check (char_length(comment) <= 1000 and private.clean_text(comment)),
  created_at timestamptz not null default now(),
  unique (client_id, plan_session_id, week)
);
create index session_logs_client_idx on public.session_logs (client_id, date);
create trigger session_logs_limit before insert on public.session_logs
for each row execute function private.limit_rows('client_id', '20000');

create table public.exercise_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  session_log_id uuid references public.session_logs (id) on delete cascade,
  session_exercise_id uuid references public.session_exercises (id) on delete set null,
  exercise_id uuid not null references public.exercises (id) on delete no action,
  date date not null check (date between '2020-01-01' and '2100-01-01'),
  value numeric(6, 1) check (value between -1000 and 10000), -- kg, segundos, reps o índice de grado
  rpe integer check (rpe between 1 and 10),
  note text not null default '' check (char_length(note) <= 500 and private.clean_text(note)),
  created_at timestamptz not null default now()
);
create index exercise_logs_client_idx on public.exercise_logs (client_id, exercise_id, date);
create trigger exercise_logs_limit before insert on public.exercise_logs
for each row execute function private.limit_rows('client_id', '50000');

-- Un ejercicio se ve si es de la biblioteca base, propio, de un plan que veo o de mis marcas
create function private.exercise_visible(e uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exercises x where x.id = e and (x.owner_id = auth.uid()
      or (x.owner_id is null and exists (select 1 from public.profiles where id = auth.uid()))))
    or exists (select 1 from public.session_exercises se
      join public.plan_sessions s on s.id = se.session_id
      join public.plan_blocks b on b.id = s.block_id
      where (se.exercise_id = e or se.test_exercise_id = e) and private.plan_visible(b.plan_id))
    or exists (select 1 from public.exercise_logs l where l.exercise_id = e
      and (l.client_id = auth.uid() or private.coaches(l.client_id)))
$$;

-- Al borrar a una persona, sus ejercicios que siguen en planes o marcas de otros pasan a la biblioteca base;
-- los demás se borran con ella. Así borrar a un entrenador no falla ni deja huecos en lo de sus clientes.
create function private.keep_shared_exercises() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.exercises x set owner_id = null
  where x.owner_id = old.id and (
    exists (select 1 from public.exercise_logs l where l.exercise_id = x.id and l.client_id <> old.id)
    or exists (select 1 from public.session_exercises se
      join public.plan_sessions s on s.id = se.session_id
      join public.plan_blocks b on b.id = s.block_id
      join public.plans p on p.id = b.plan_id
      where (se.exercise_id = x.id or se.test_exercise_id = x.id) and p.owner_id <> old.id));
  return old;
end $$;
create trigger profiles_keep_shared_exercises before delete on public.profiles
for each row execute function private.keep_shared_exercises();

-- ─────────────────────────────────────────── Chat

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  session_log_id uuid references public.session_logs (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000 and private.clean_text(body)),
  attachments jsonb not null default '[]' check (jsonb_typeof(attachments) = 'array'), -- fotos y vídeos, más adelante
  created_at timestamptz not null default now(),
  check (sender_id in (coach_id, client_id))
);
create index messages_pair_idx on public.messages (coach_id, client_id, created_at);
create trigger messages_limit before insert on public.messages
for each row execute function private.limit_rows('sender_id', '20000');

-- ─────────────────────────────────────────── Copiar un plan (asignar plantilla o personalizar)

create function public.copy_plan(p uuid, to_client uuid, to_group uuid, start date) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  src public.plans;
  new_plan uuid;
  b record;
  new_block uuid;
  s record;
  new_session uuid;
begin
  select * into src from public.plans where id = p and owner_id = auth.uid();
  if not found then
    raise exception 'Ese plan no es tuyo' using errcode = '42501';
  end if;
  insert into public.plans (name, start_date, client_id, group_id, parent_plan_id, notes)
  values (src.name, coalesce(start, src.start_date), to_client, to_group, p, src.notes)
  returning id into new_plan;
  for b in select * from public.plan_blocks where plan_id = p loop
    insert into public.plan_blocks (plan_id, position, name, goal, weeks, custom_weeks)
    values (new_plan, b.position, b.name, b.goal, b.weeks, b.custom_weeks) returning id into new_block;
    for s in select * from public.plan_sessions where block_id = b.id loop
      insert into public.plan_sessions (block_id, week, weekday, position, kind, title, notes)
      values (new_block, s.week, s.weekday, s.position, s.kind, s.title, s.notes) returning id into new_session;
      insert into public.session_exercises (session_id, position, exercise_id, sets, reps, load_kg, load_pct, test_exercise_id,
        work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes)
      select new_session, position, exercise_id, sets, reps, load_kg, load_pct, test_exercise_id,
        work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes
      from public.session_exercises where session_id = s.id;
    end loop;
  end loop;
  return new_plan;
end $$;

-- ─────────────────────────────────────────── Permisos

revoke all on function public.set_training_roles(uuid, boolean, boolean), public.invite_client(uuid),
  public.respond_invite(uuid, boolean), public.end_coaching(uuid), public.copy_plan(uuid, uuid, uuid, date),
  private.clean_line(text), private.clean_text(text), private.is_coach(), private.can_plan(), private.limit_rows(),
  private.coaches(uuid), private.my_groups(), private.owns_group(uuid), private.plan_visible(uuid),
  private.plan_editable(uuid), private.block_plan(uuid), private.session_plan(uuid), private.exercise_visible(uuid)
  from public, anon;
grant execute on function public.set_training_roles(uuid, boolean, boolean), public.invite_client(uuid),
  public.respond_invite(uuid, boolean), public.end_coaching(uuid), public.copy_plan(uuid, uuid, uuid, date),
  private.clean_line(text), private.clean_text(text), private.is_coach(), private.can_plan(),
  private.coaches(uuid), private.my_groups(), private.owns_group(uuid), private.plan_visible(uuid),
  private.plan_editable(uuid), private.block_plan(uuid), private.session_plan(uuid), private.exercise_visible(uuid)
  to authenticated;
revoke all on function private.limit_rows() from authenticated;

revoke all on public.coach_clients, public.training_groups, public.training_group_members, public.exercises, public.plans,
  public.plan_blocks, public.plan_sessions, public.session_exercises, public.session_logs, public.exercise_logs,
  public.messages from anon, authenticated;
grant select on public.coach_clients to authenticated;
grant select, insert, update, delete on public.training_groups, public.exercises, public.plans, public.plan_blocks,
  public.plan_sessions, public.session_exercises, public.session_logs, public.exercise_logs to authenticated;
grant select, insert, delete on public.training_group_members to authenticated;
grant select on public.messages to authenticated;
grant insert (coach_id, client_id, session_log_id, body) on public.messages to authenticated;

alter table public.coach_clients enable row level security;
alter table public.training_groups enable row level security;
alter table public.training_group_members enable row level security;
alter table public.exercises enable row level security;
alter table public.plans enable row level security;
alter table public.plan_blocks enable row level security;
alter table public.plan_sessions enable row level security;
alter table public.session_exercises enable row level security;
alter table public.session_logs enable row level security;
alter table public.exercise_logs enable row level security;
alter table public.messages enable row level security;

create policy "cada uno ve sus vínculos" on public.coach_clients for select to authenticated
  using (coach_id = (select auth.uid()) or client_id = (select auth.uid()));

create policy "grupos propios o en los que estoy" on public.training_groups for select to authenticated
  using (coach_id = (select auth.uid()) or id in (select private.my_groups()));
create policy "el entrenador crea grupos" on public.training_groups for insert to authenticated
  with check (coach_id = (select auth.uid()) and (select private.is_coach()));
create policy "el entrenador cambia sus grupos" on public.training_groups for update to authenticated
  using (coach_id = (select auth.uid())) with check (coach_id = (select auth.uid()));
create policy "el entrenador borra sus grupos" on public.training_groups for delete to authenticated
  using (coach_id = (select auth.uid()));

create policy "miembros de mis grupos o yo" on public.training_group_members for select to authenticated
  using (client_id = (select auth.uid()) or private.owns_group(group_id));
create policy "el entrenador mete a sus clientes" on public.training_group_members for insert to authenticated
  with check (private.owns_group(group_id) and private.coaches(client_id));
create policy "el entrenador saca o uno sale" on public.training_group_members for delete to authenticated
  using (client_id = (select auth.uid()) or private.owns_group(group_id));

create policy "ejercicios visibles" on public.exercises for select to authenticated using (private.exercise_visible(id));
create policy "crear ejercicios propios" on public.exercises for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select private.can_plan()));
create policy "cambiar ejercicios propios" on public.exercises for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "borrar ejercicios propios" on public.exercises for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "planes visibles" on public.plans for select to authenticated
  using (owner_id = (select auth.uid()) or client_id = (select auth.uid()) or group_id in (select private.my_groups()));
create policy "crear planes" on public.plans for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select private.can_plan()) and (
    (client_id is null and group_id is null) or client_id = (select auth.uid())
    or (client_id is not null and private.coaches(client_id)) or (group_id is not null and private.owns_group(group_id))));
create policy "cambiar planes propios" on public.plans for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (select private.can_plan()) and (
    (client_id is null and group_id is null) or client_id = (select auth.uid())
    or (client_id is not null and private.coaches(client_id)) or (group_id is not null and private.owns_group(group_id))));
create policy "borrar planes propios" on public.plans for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "ver bloques de entrenamiento" on public.plan_blocks for select to authenticated using (private.plan_visible(plan_id));
create policy "crear bloques de entrenamiento" on public.plan_blocks for insert to authenticated with check (private.plan_editable(plan_id));
create policy "cambiar bloques de entrenamiento" on public.plan_blocks for update to authenticated
  using (private.plan_editable(plan_id)) with check (private.plan_editable(plan_id));
create policy "borrar bloques de entrenamiento" on public.plan_blocks for delete to authenticated using (private.plan_editable(plan_id));

create policy "ver sesiones" on public.plan_sessions for select to authenticated using (private.plan_visible(private.block_plan(block_id)));
create policy "crear sesiones" on public.plan_sessions for insert to authenticated with check (private.plan_editable(private.block_plan(block_id)));
create policy "cambiar sesiones" on public.plan_sessions for update to authenticated
  using (private.plan_editable(private.block_plan(block_id))) with check (private.plan_editable(private.block_plan(block_id)));
create policy "borrar sesiones" on public.plan_sessions for delete to authenticated using (private.plan_editable(private.block_plan(block_id)));

create policy "ver ejercicios de sesión" on public.session_exercises for select to authenticated
  using (private.plan_visible(private.session_plan(session_id)));
create policy "crear ejercicios de sesión" on public.session_exercises for insert to authenticated
  with check (private.plan_editable(private.session_plan(session_id)) and private.exercise_visible(exercise_id)
    and (test_exercise_id is null or private.exercise_visible(test_exercise_id)));
create policy "cambiar ejercicios de sesión" on public.session_exercises for update to authenticated
  using (private.plan_editable(private.session_plan(session_id)))
  with check (private.plan_editable(private.session_plan(session_id)) and private.exercise_visible(exercise_id)
    and (test_exercise_id is null or private.exercise_visible(test_exercise_id)));
create policy "borrar ejercicios de sesión" on public.session_exercises for delete to authenticated
  using (private.plan_editable(private.session_plan(session_id)));

create policy "ver registro propio o de mis clientes" on public.session_logs for select to authenticated
  using (client_id = (select auth.uid()) or private.coaches(client_id));
create policy "apuntar mis sesiones" on public.session_logs for insert to authenticated
  with check (client_id = (select auth.uid()) and (plan_id is null or private.plan_visible(plan_id))
    and (plan_session_id is null or private.session_plan(plan_session_id) = plan_id));
create policy "cambiar mis sesiones" on public.session_logs for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()) and (plan_id is null or private.plan_visible(plan_id))
    and (plan_session_id is null or private.session_plan(plan_session_id) = plan_id));
create policy "borrar mis sesiones" on public.session_logs for delete to authenticated using (client_id = (select auth.uid()));

create policy "ver marcas propias o de mis clientes" on public.exercise_logs for select to authenticated
  using (client_id = (select auth.uid()) or private.coaches(client_id));
create policy "apuntar mis marcas" on public.exercise_logs for insert to authenticated
  with check (client_id = (select auth.uid()) and private.exercise_visible(exercise_id)
    and (session_log_id is null or exists (select 1 from public.session_logs l where l.id = session_log_id and l.client_id = (select auth.uid()))));
create policy "cambiar mis marcas" on public.exercise_logs for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()) and private.exercise_visible(exercise_id)
    and (session_log_id is null or exists (select 1 from public.session_logs l where l.id = session_log_id and l.client_id = (select auth.uid()))));
create policy "borrar mis marcas" on public.exercise_logs for delete to authenticated using (client_id = (select auth.uid()));

create policy "ver mis conversaciones" on public.messages for select to authenticated
  using ((select auth.uid()) in (coach_id, client_id));
create policy "escribir con vínculo activo" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and (select auth.uid()) in (coach_id, client_id)
    and exists (select 1 from public.coach_clients cc
      where cc.coach_id = messages.coach_id and cc.client_id = messages.client_id and cc.status = 'activo')
    and (session_log_id is null or exists (select 1 from public.session_logs l
      where l.id = messages.session_log_id and l.client_id = messages.client_id)));

-- El chat se actualiza en vivo
alter publication supabase_realtime add table public.messages;

-- ─────────────────────────────────────────── Fotos de ejercicios
-- Públicas: muestran ejercicios, no personas, y se sirven por URL sin firmar. Cada uno sube solo a su carpeta

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-photos', 'exercise-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "subir fotos a mi carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.can_plan()));
create policy "borrar fotos de mi carpeta" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ─────────────────────────────────────────── Biblioteca base

insert into public.exercises (owner_id, name, category, measure, is_test, description) values
  (null, 'Calentamiento general', 'calentamiento', 'libre', false, 'Movilidad articular, pulsaciones arriba y bloques muy fáciles. 10–15 minutos.'),
  (null, 'Calentamiento de dedos', 'calentamiento', 'libre', false, 'Suspensiones cortas y progresivas en regleta grande, con pies apoyados al principio.'),
  (null, 'Suspensión máxima 10"', 'dedos', 'kg', false, 'Cuelgues de 10 s con mucha carga (MaxHangs). Descanso largo entre series.'),
  (null, 'Repeticiones 7"/3"', 'dedos', 'kg', false, 'Series de 7 s colgado y 3 s de descanso (IntHangs).'),
  (null, 'Suspensión a una mano', 'dedos', 'kg', false, 'Cuelgue a una mano; carga negativa = asistencia con polea.'),
  (null, 'Levantamiento de bloque', 'dedos', 'kg', false, 'Levantar peso con un bloque de agarre desde el suelo, sin tirar con el brazo.'),
  (null, 'Test máximo de dedos 20 mm', 'dedos', 'kg', true, 'Mayor lastre que aguantas 10 s en regleta de 20 mm, medio cerrado. Apunta el lastre.'),
  (null, 'Dominadas con lastre', 'tiron', 'kg', false, 'Dominadas lentas y completas con lastre.'),
  (null, 'Test máximo de dominada', 'tiron', 'kg', true, 'Mayor lastre para una dominada completa.'),
  (null, 'Test de dominadas seguidas', 'tiron', 'reps', true, 'Máximo de dominadas completas sin soltarse.'),
  (null, 'Bloqueos', 'tiron', 'segundos', false, 'Aguantar con el brazo bloqueado a 90° o arriba.'),
  (null, 'Remo con barra', 'tiron', 'kg', false, 'Remo inclinado con la espalda neutra.'),
  (null, 'Front lever (progresión)', 'tiron', 'segundos', false, 'La progresión que toque: recogido, una pierna, completo.'),
  (null, 'Press banca', 'empuje', 'kg', false, 'Compensatorio de empuje.'),
  (null, 'Press militar', 'empuje', 'kg', false, 'Press de hombros de pie.'),
  (null, 'Flexiones', 'empuje', 'reps', false, 'Cuerpo recto, pecho al suelo.'),
  (null, 'Fondos', 'empuje', 'reps', false, 'En paralelas o banco.'),
  (null, 'Rotación externa con goma', 'empuje', 'reps', false, 'Hombro sano: codo pegado al cuerpo.'),
  (null, 'Plancha', 'core', 'segundos', false, 'Cuerpo recto apoyado en antebrazos.'),
  (null, 'Elevaciones de piernas colgado', 'core', 'reps', false, 'Colgado de la barra, piernas arriba sin balanceo.'),
  (null, 'Hollow body', 'core', 'segundos', false, 'Tumbado, lumbares pegadas al suelo, brazos y piernas estirados.'),
  (null, 'Rueda abdominal', 'core', 'reps', false, 'Rodillas en el suelo, sin hundir la cadera.'),
  (null, 'Sentadilla', 'piernas', 'kg', false, 'Sentadilla con barra.'),
  (null, 'Peso muerto', 'piernas', 'kg', false, 'Espalda neutra, barra pegada a las piernas.'),
  (null, 'Sentadilla a una pierna', 'piernas', 'reps', false, 'Pistol squat, con apoyo si hace falta.'),
  (null, '4×4 en bloques', 'escalada', 'grado', false, 'Cuatro bloques seguidos, cuatro veces, con descanso entre rondas.'),
  (null, 'Bloques al límite', 'escalada', 'grado', false, 'Pegues de calidad a bloques de tu máximo, con descansos largos.'),
  (null, 'Circuito de resistencia', 'escalada', 'segundos', false, 'Escalar sin parar en fácil (ARC) el tiempo indicado.'),
  (null, 'Campus board', 'escalada', 'reps', false, 'Escaleras y dobles. Solo con buena base de dedos.'),
  (null, 'Test de bloque máximo', 'escalada', 'grado', true, 'Grado más alto encadenado en la sesión.'),
  (null, 'Estiramiento de cadera (rana)', 'movilidad', 'segundos', false, 'Rodillas abiertas, cadera hacia el suelo.'),
  (null, 'Estiramiento de antebrazos', 'movilidad', 'segundos', false, 'Flexores y extensores, suave.'),
  (null, 'Movilidad de hombros', 'movilidad', 'reps', false, 'Dislocaciones con palo o goma.');
