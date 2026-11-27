-- Esquema inicial: grupo, pared por versiones, presas, bloques y ascensiones.
-- Los permisos viven aquí (RLS, triggers y funciones), no solo en la interfaz.

-- ─────────────────────────────────────────── Tablas

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.group_settings (
  id int primary key default 1 check (id = 1),
  invite_code text not null
);
insert into public.group_settings (id, invite_code)
values (1, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)));

create table public.wall_versions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  is_active boolean not null default false,
  check (not is_active or published_at is not null)
);
create unique index wall_versions_one_active on public.wall_versions ((true)) where is_active;

create table public.panels (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.wall_versions (id) on delete cascade,
  position int not null,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  angle_deg numeric not null default 0,
  image_path text not null,
  width_px int not null check (width_px > 0),
  height_px int not null check (height_px > 0),
  grid_cols int not null check (grid_cols >= 1),
  grid_rows int not null check (grid_rows >= 1),
  px_per_step numeric not null check (px_per_step > 0),
  outline jsonb not null check (jsonb_typeof(outline) = 'array'),
  offset_x numeric not null default 0,
  offset_y numeric not null default 0,
  unique (version_id, position)
);
create index panels_version_idx on public.panels (version_id);

create table public.holds (
  id uuid primary key default gen_random_uuid(),
  panel_id uuid not null references public.panels (id) on delete cascade,
  kind text not null default 'hold' check (kind in ('hold', 'volume')),
  shape jsonb not null check (jsonb_typeof(shape) = 'object')
);
create index holds_panel_idx on public.holds (panel_id);

create table public.problems (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.wall_versions (id) on delete cascade,
  setter_id uuid not null default auth.uid() references public.profiles (id),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  setter_grade smallint not null check (setter_grade between 0 and 21),
  description text not null default '' check (char_length(description) <= 500),
  feet_rule text not null default 'marked' check (feet_rule in ('marked', 'free')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index problems_version_idx on public.problems (version_id);

create table public.problem_holds (
  problem_id uuid not null references public.problems (id) on delete cascade,
  hold_id uuid not null references public.holds (id) on delete restrict,
  role text not null check (role in ('start', 'hand', 'foot', 'top')),
  primary key (problem_id, hold_id)
);
create index problem_holds_hold_idx on public.problem_holds (hold_id);

create table public.ascents (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  climbed_on date not null default current_date,
  stars smallint not null check (stars between 1 and 5),
  grade smallint not null check (grade between 0 and 21),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index ascents_problem_idx on public.ascents (problem_id);
create index ascents_user_idx on public.ascents (user_id);

-- ─────────────────────────────────────────── Funciones de ayuda
-- En un esquema propio que la API no expone: las usan las reglas, no la app.
create schema private;

create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid())
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin)
$$;

-- 'draft' (nunca publicada), 'active' o 'archived'
create function private.version_state(v uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when is_active then 'active'
    when published_at is null then 'draft'
    else 'archived'
  end
  from public.wall_versions where id = v
$$;

-- ─────────────────────────────────────────── Reglas de versiones (triggers)

-- Activar o desactivar una versión solo se hace con publish_version().
-- Solo se pueden borrar borradores: nunca se pierden bloques antiguos.
create function public.guard_wall_versions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.published_at is not null then
      raise exception 'Una versión publicada no se puede borrar';
    end if;
    return old;
  end if;
  if coalesce(current_setting('muro.publishing', true), '') <> 'on' then
    if tg_op = 'INSERT' and (new.is_active or new.published_at is not null) then
      raise exception 'Una versión nueva empieza como borrador; publícala con publish_version()';
    end if;
    if tg_op = 'UPDATE' and (new.is_active is distinct from old.is_active
                             or new.published_at is distinct from old.published_at) then
      raise exception 'Activar una versión solo se hace publicándola';
    end if;
  end if;
  return new;
end $$;
create trigger wall_versions_guard before insert or update or delete on public.wall_versions
for each row execute function public.guard_wall_versions();

-- Paneles y presas: editables en borrador y en la activa; la archivada es de solo lectura.
create function public.guard_wall_content() returns trigger
language plpgsql set search_path = '' as $$
declare
  v uuid;
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_table_name = 'panels' then
    v := r.version_id;
  else
    select p.version_id into v from public.panels p where p.id = r.panel_id;
  end if;
  if private.version_state(v) = 'archived' then
    raise exception 'La versión está archivada y es de solo lectura';
  end if;
  return r;
end $$;
create trigger panels_guard before insert or update or delete on public.panels
for each row execute function public.guard_wall_content();
create trigger holds_guard before insert or update or delete on public.holds
for each row execute function public.guard_wall_content();

-- Bloques, sus presas y ascensiones: solo en la versión activa.
create function public.guard_climbing() returns trigger
language plpgsql set search_path = '' as $$
declare
  v uuid;
  hold_version uuid;
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_table_name = 'problems' then
    v := r.version_id;
    if tg_op = 'UPDATE' then
      if new.version_id is distinct from old.version_id or new.setter_id is distinct from old.setter_id then
        raise exception 'No se puede cambiar la versión ni el autor de un bloque';
      end if;
      new.updated_at := now();
    end if;
  else
    select p.version_id into v from public.problems p where p.id = r.problem_id;
  end if;

  -- Al borrar un borrador en cascada, el bloque ya no existe: nada que vigilar
  if v is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if private.version_state(v) is distinct from 'active' then
    raise exception 'La versión está archivada y es de solo lectura';
  end if;

  if tg_table_name = 'problem_holds' and tg_op <> 'DELETE' then
    select pa.version_id into hold_version
    from public.holds h join public.panels pa on pa.id = h.panel_id
    where h.id = new.hold_id;
    if hold_version is distinct from v then
      raise exception 'La presa no pertenece a la versión del bloque';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new; -- `new`, no `r`: puede llevar updated_at cambiado
end $$;
create trigger problems_guard before insert or update or delete on public.problems
for each row execute function public.guard_climbing();
create trigger problem_holds_guard before insert or update or delete on public.problem_holds
for each row execute function public.guard_climbing();
create trigger ascents_guard before insert or update or delete on public.ascents
for each row execute function public.guard_climbing();

-- ─────────────────────────────────────────── Funciones para la app (RPC)

create function public.join_group(code text, name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result public.profiles;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  select * into result from public.profiles where id = me;
  if found then
    return result;
  end if;
  if upper(btrim(coalesce(code, ''))) <> (select invite_code from public.group_settings where id = 1) then
    raise exception 'Código de invitación no válido';
  end if;
  -- Evitar que dos personas a la vez sean "la primera" (y las dos admin)
  lock table public.profiles in share row exclusive mode;
  insert into public.profiles (id, display_name, is_admin)
  values (me, btrim(name), not exists (select 1 from public.profiles))
  returning * into result;
  return result;
end $$;

create function public.publish_version(v uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede publicar una versión' using errcode = '42501';
  end if;
  if private.version_state(v) is distinct from 'draft' then
    raise exception 'Solo se puede publicar un borrador';
  end if;
  if not exists (select 1 from public.panels where version_id = v) then
    raise exception 'La versión no tiene paneles';
  end if;
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where is_active;
  update public.wall_versions set is_active = true, published_at = now() where id = v;
  perform set_config('muro.publishing', '', true);
end $$;

create function public.rotate_invite_code() returns text
language plpgsql security definer set search_path = '' as $$
declare
  code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede cambiar el código' using errcode = '42501';
  end if;
  update public.group_settings set invite_code = code where id = 1;
  return code;
end $$;

-- ─────────────────────────────────────────── Estadísticas

create view public.problem_stats with (security_invoker = true) as
select
  p.id as problem_id,
  count(a.id)::int as repeats,
  round(avg(a.stars), 2) as avg_stars,
  -- mediana inferior, igual que medianGrade() en la app
  (percentile_disc(0.5) within group (order by a.grade))::smallint as consensus_grade
from public.problems p
left join public.ascents a on a.problem_id = p.id
group by p.id;

-- ─────────────────────────────────────────── Permisos

revoke all on all tables in schema public from anon;
revoke all on function public.join_group(text, text), public.publish_version(uuid),
  public.rotate_invite_code(), private.is_member(), private.is_admin(), private.version_state(uuid)
  from public, anon;
grant usage on schema private to authenticated;
grant execute on function public.join_group(text, text), public.publish_version(uuid),
  public.rotate_invite_code(), private.is_member(), private.is_admin(), private.version_state(uuid)
  to authenticated;

-- Acceso explícito para usuarios con sesión (el proyecto no lo concede por defecto).
-- Las filas que ve o cambia cada uno las limitan las políticas RLS de abajo.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.wall_versions, public.panels, public.holds,
  public.problems, public.problem_holds, public.ascents to authenticated;
grant select on public.problem_stats to authenticated;
-- De su perfil, cada uno solo puede cambiar el nombre; el código solo se lee
grant select on public.profiles, public.group_settings to authenticated;
revoke insert, update, delete on public.profiles, public.group_settings from authenticated;
grant update (display_name) on public.profiles to authenticated;

alter table public.profiles enable row level security;
alter table public.group_settings enable row level security;
alter table public.wall_versions enable row level security;
alter table public.panels enable row level security;
alter table public.holds enable row level security;
alter table public.problems enable row level security;
alter table public.problem_holds enable row level security;
alter table public.ascents enable row level security;

create policy "miembros leen perfiles" on public.profiles
  for select to authenticated using ((select private.is_member()));
create policy "cada uno edita su perfil" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "admin lee el código" on public.group_settings
  for select to authenticated using ((select private.is_admin()));

create policy "miembros leen versiones" on public.wall_versions
  for select to authenticated using ((select private.is_member()));
create policy "admin gestiona versiones (alta)" on public.wall_versions
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin gestiona versiones (cambio)" on public.wall_versions
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin gestiona versiones (baja)" on public.wall_versions
  for delete to authenticated using ((select private.is_admin()));

create policy "miembros leen paneles" on public.panels
  for select to authenticated using ((select private.is_member()));
create policy "admin gestiona paneles (alta)" on public.panels
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin gestiona paneles (cambio)" on public.panels
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin gestiona paneles (baja)" on public.panels
  for delete to authenticated using ((select private.is_admin()));

create policy "miembros leen presas" on public.holds
  for select to authenticated using ((select private.is_member()));
create policy "admin gestiona presas (alta)" on public.holds
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin gestiona presas (cambio)" on public.holds
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin gestiona presas (baja)" on public.holds
  for delete to authenticated using ((select private.is_admin()));

create policy "miembros leen bloques" on public.problems
  for select to authenticated using ((select private.is_member()));
create policy "miembros crean sus bloques" on public.problems
  for insert to authenticated with check ((select private.is_member()) and setter_id = (select auth.uid()));
create policy "autor o admin editan" on public.problems
  for update to authenticated
  using (setter_id = (select auth.uid()) or (select private.is_admin()))
  with check (setter_id = (select auth.uid()) or (select private.is_admin()));
create policy "autor o admin borran" on public.problems
  for delete to authenticated using (setter_id = (select auth.uid()) or (select private.is_admin()));

create policy "miembros leen presas de bloques" on public.problem_holds
  for select to authenticated using ((select private.is_member()));
create policy "autor o admin gestionan presas del bloque (alta)" on public.problem_holds
  for insert to authenticated with check (exists (select 1 from public.problems p
                 where p.id = problem_id and (p.setter_id = (select auth.uid()) or (select private.is_admin()))));
create policy "autor o admin gestionan presas del bloque (cambio)" on public.problem_holds
  for update to authenticated using (exists (select 1 from public.problems p
                 where p.id = problem_id and (p.setter_id = (select auth.uid()) or (select private.is_admin())))) with check (exists (select 1 from public.problems p
                 where p.id = problem_id and (p.setter_id = (select auth.uid()) or (select private.is_admin()))));
create policy "autor o admin gestionan presas del bloque (baja)" on public.problem_holds
  for delete to authenticated using (exists (select 1 from public.problems p
                 where p.id = problem_id and (p.setter_id = (select auth.uid()) or (select private.is_admin()))));

create policy "miembros leen ascensiones" on public.ascents
  for select to authenticated using ((select private.is_member()));
create policy "cada uno gestiona sus ascensiones (alta)" on public.ascents
  for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "cada uno gestiona sus ascensiones (cambio)" on public.ascents
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "cada uno gestiona sus ascensiones (baja)" on public.ascents
  for delete to authenticated using (user_id = (select auth.uid()));

-- ─────────────────────────────────────────── Fotos

insert into storage.buckets (id, name, public)
values ('wall-photos', 'wall-photos', true)
on conflict (id) do nothing;

create policy "admin sube fotos del muro" on storage.objects
  for insert to authenticated with check (bucket_id = 'wall-photos' and (select private.is_admin()));
create policy "admin cambia fotos del muro" on storage.objects
  for update to authenticated using (bucket_id = 'wall-photos' and (select private.is_admin()));
create policy "admin borra fotos del muro" on storage.objects
  for delete to authenticated using (bucket_id = 'wall-photos' and (select private.is_admin()));
