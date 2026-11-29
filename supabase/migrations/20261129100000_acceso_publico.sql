-- Ver sin registrarse, estadísticas sin exponer quién repite y código de invitación
-- numérico de un solo uso con límite de intentos.

-- ─────────────────────────────────────────── Código de invitación

-- 6 cifras con aleatoriedad criptográfica (no random())
create function private.new_invite_code() returns text
language sql volatile set search_path = '' as $$
  select lpad(
    (((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::int) & 2147483647) % 1000000)::text,
    6, '0')
$$;

alter table public.group_settings
  add column failed_attempts int not null default 0,
  add column attempts_window_start timestamptz;

update public.group_settings set invite_code = private.new_invite_code() where id = 1;

-- Máximo 20 fallos por hora entre todos: adivinar 6 cifras así es inviable
create function private.invite_rate_limited() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select failed_attempts >= 20 and attempts_window_start > now() - interval '1 hour'
     from public.group_settings where id = 1),
    false)
$$;

create function private.register_failed_attempt() returns void
language sql volatile security definer set search_path = '' as $$
  update public.group_settings
  set failed_attempts = case
        when attempts_window_start is null or attempts_window_start <= now() - interval '1 hour' then 1
        else failed_attempts + 1 end,
      attempts_window_start = case
        when attempts_window_start is null or attempts_window_start <= now() - interval '1 hour' then now()
        else attempts_window_start end
  where id = 1
$$;

-- Comprobar un código antes de crear la cuenta (lo puede usar cualquiera)
create function public.check_invite_code(code text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if private.invite_rate_limited() then
    raise exception 'Demasiados intentos, prueba más tarde';
  end if;
  if regexp_replace(coalesce(code, ''), '\D', '', 'g')
     = (select invite_code from public.group_settings where id = 1) then
    return true;
  end if;
  perform private.register_failed_attempt();
  return false;
end $$;

-- Unirse: si el código vale, crea el perfil y genera otro código (un solo uso).
-- Con un código erróneo devuelve null (no lanza error, para que el fallo quede contado).
create or replace function public.join_group(code text, name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  current_code text;
  result public.profiles;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  select * into result from public.profiles where id = me;
  if found then
    return result;
  end if;
  if private.invite_rate_limited() then
    raise exception 'Demasiados intentos, prueba más tarde';
  end if;
  -- Bloquear la fila: dos personas no pueden gastar el mismo código a la vez
  select invite_code into current_code from public.group_settings where id = 1 for update;
  if regexp_replace(coalesce(code, ''), '\D', '', 'g') <> current_code then
    perform private.register_failed_attempt();
    return null;
  end if;
  lock table public.profiles in share row exclusive mode;
  insert into public.profiles (id, display_name, is_admin)
  values (me, btrim(name), not exists (select 1 from public.profiles))
  returning * into result;
  update public.group_settings set invite_code = private.new_invite_code() where id = 1;
  return result;
end $$;

create or replace function public.rotate_invite_code() returns text
language plpgsql security definer set search_path = '' as $$
declare
  code text := private.new_invite_code();
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede cambiar el código' using errcode = '42501';
  end if;
  update public.group_settings set invite_code = code where id = 1;
  return code;
end $$;

-- ─────────────────────────────────────────── Estadísticas en el propio bloque

-- Así se pueden mostrar sin dar acceso a las ascensiones (que dicen quién repitió)
drop view public.problem_stats;

alter table public.problems
  add column repeats int not null default 0,
  add column avg_stars numeric(3, 2),
  add column consensus_grade smallint;

create function private.refresh_problem_stats(pid uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.problems p
  set repeats = s.repeats, avg_stars = s.avg_stars, consensus_grade = s.consensus_grade
  from (
    select
      count(*)::int as repeats,
      round(avg(a.stars), 2) as avg_stars,
      -- mediana inferior, igual que medianGrade() en la app
      (percentile_disc(0.5) within group (order by a.grade))::smallint as consensus_grade
    from public.ascents a where a.problem_id = pid
  ) s
  where p.id = pid
$$;

create function private.ascents_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.refresh_problem_stats(old.problem_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.problem_id is distinct from old.problem_id) then
    perform private.refresh_problem_stats(new.problem_id);
  end if;
  return null;
end $$;
create trigger ascents_stats after insert or update or delete on public.ascents
for each row execute function private.ascents_changed();

-- updated_at solo cambia si cambia lo que escribe el autor, no las estadísticas
create or replace function public.guard_climbing() returns trigger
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
      if (new.name, new.setter_grade, new.description, new.feet_rule)
         is distinct from (old.name, old.setter_grade, old.description, old.feet_rule) then
        new.updated_at := now();
      end if;
    end if;
  else
    select p.version_id into v from public.problems p where p.id = r.problem_id;
  end if;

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
  return new;
end $$;

-- Nadie escribe las estadísticas a mano: solo las columnas del autor
revoke insert, update on public.problems from authenticated;
grant insert (id, version_id, setter_id, name, setter_grade, description, feet_rule) on public.problems to authenticated;
grant update (name, setter_grade, description, feet_rule) on public.problems to authenticated;

-- ─────────────────────────────────────────── Lectura pública

drop policy "miembros leen versiones" on public.wall_versions;
drop policy "miembros leen paneles" on public.panels;
drop policy "miembros leen presas" on public.holds;
drop policy "miembros leen bloques" on public.problems;
drop policy "miembros leen presas de bloques" on public.problem_holds;
drop policy "miembros leen perfiles" on public.profiles;

-- Los borradores de pared solo los ve el admin
create policy "todos leen versiones publicadas" on public.wall_versions
  for select to anon, authenticated
  using (published_at is not null or (select private.is_admin()));
create policy "todos leen paneles publicados" on public.panels
  for select to anon, authenticated
  using (private.version_state(version_id) <> 'draft' or (select private.is_admin()));
create policy "todos leen presas publicadas" on public.holds
  for select to anon, authenticated
  using (
    (select private.version_state(p.version_id) from public.panels p where p.id = panel_id) <> 'draft'
    or (select private.is_admin())
  );
-- Los bloques solo existen en versiones publicadas (lo impone guard_climbing)
create policy "todos leen bloques" on public.problems
  for select to anon, authenticated using (true);
create policy "todos leen presas de bloques" on public.problem_holds
  for select to anon, authenticated using (true);
-- Perfiles: los miembros ven todos; el resto, solo el nombre de quien ha creado bloques
create policy "leer perfiles" on public.profiles
  for select to anon, authenticated
  using (
    (select private.is_member())
    or exists (select 1 from public.problems p where p.setter_id = profiles.id)
  );

grant usage on schema public, private to anon;
grant select on public.wall_versions, public.panels, public.holds, public.problems, public.problem_holds to anon;
grant select (id, display_name) on public.profiles to anon;
-- Las ascensiones (quién ha repetido) siguen siendo solo para miembros: anon no tiene acceso

revoke all on function private.new_invite_code(), private.invite_rate_limited(),
  private.register_failed_attempt(), private.refresh_problem_stats(uuid), private.ascents_changed(),
  public.check_invite_code(text)
  from public, anon, authenticated;
grant execute on function public.check_invite_code(text) to anon, authenticated;
-- Las reglas de lectura las evalúan también los visitantes
grant execute on function private.is_admin(), private.is_member(), private.version_state(uuid) to anon;
