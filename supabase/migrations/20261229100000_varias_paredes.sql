-- Grupos de rocódromos, alta de sitios con revisión y varias paredes activas por sitio.
create table public.site_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60 and private.clean_line(name)),
  created_at timestamptz not null default now()
);
alter table public.site_groups enable row level security;
revoke all on public.site_groups from anon, authenticated;
grant select on public.site_groups to anon, authenticated;
grant insert, update, delete on public.site_groups to authenticated;
create policy site_groups_select on public.site_groups for select to anon, authenticated using (true);
create policy site_groups_admin on public.site_groups for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

alter table public.sites add column group_id uuid references public.site_groups (id) on delete set null;
grant insert, update, delete on public.sites to authenticated;
create policy sites_admin on public.sites for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- Un sitio nuevo espera la revisión del administrador principal
create function private.guard_site_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or exists (select 1 from public.profiles where id = (select auth.uid()) and is_owner) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pendiente';
  elsif new.status is distinct from old.status then
    raise exception 'Solo el administrador principal aprueba sitios' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.guard_site_status() from public;
create trigger guard_status before insert or update on public.sites
  for each row execute function private.guard_site_status();

-- ─────────────────────────────────────────── Varias paredes activas
drop index public.wall_versions_one_active;

-- keep: la pared nueva es otra pared, no sustituye a las que ya están activas en su sitio
drop function public.publish_version(uuid);
create function public.publish_version(v uuid, keep boolean default false) returns void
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
  if not keep then
    update public.wall_versions set is_active = false
      where is_active and site_id = (select site_id from public.wall_versions where id = v);
  end if;
  update public.wall_versions set is_active = true, published_at = now() where id = v;
  perform set_config('muro.publishing', '', true);
end $$;
revoke all on function public.publish_version(uuid, boolean) from public, anon;
grant execute on function public.publish_version(uuid, boolean) to authenticated;

drop function public.set_version_active(uuid, boolean);
create function public.set_version_active(v uuid, active boolean, keep boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede activar o desactivar una pared' using errcode = '42501';
  end if;
  if coalesce(private.version_state(v), 'draft') = 'draft' then
    raise exception 'Solo se puede activar o desactivar una pared publicada';
  end if;
  perform set_config('muro.publishing', 'on', true);
  if active and not keep then
    update public.wall_versions set is_active = false
      where is_active and id <> v and site_id = (select site_id from public.wall_versions where id = v);
  end if;
  update public.wall_versions set is_active = active where id = v;
  perform set_config('muro.publishing', '', true);
end $$;
revoke all on function public.set_version_active(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_version_active(uuid, boolean, boolean) to authenticated;

-- Con varias paredes activas, el bloque es de la pared de sus presas
create or replace function public.save_problem(
  p_id uuid,
  p_name text,
  p_setter_grade smallint,
  p_description text,
  p_feet_rule text,
  p_holds jsonb,
  p_draft boolean default false,
  p_no_sharing boolean default false
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
  active uuid;
  clean_name text := btrim(coalesce(p_name, ''));
  holds jsonb := coalesce(p_holds, '[]'::jsonb);
begin
  if not p_draft then
    if clean_name = '' then
      raise exception 'Ponle nombre';
    end if;
    if not exists (select 1 from jsonb_array_elements(holds) e where e->>'role' = 'start') then
      raise exception 'Marca al menos una presa de salida';
    end if;
    if not exists (select 1 from jsonb_array_elements(holds) e where e->>'role' = 'top') then
      raise exception 'Marca al menos una presa de top';
    end if;
  elsif clean_name = '' then
    clean_name := 'Borrador';
  end if;

  if pid is null then
    -- La pared es la de las presas marcadas; un borrador sin presas va a la activa más reciente del primer sitio
    select w.id into active
      from jsonb_array_elements(holds) e
      join public.holds h on h.id = (e->>'hold_id')::uuid
      join public.panels p on p.id = h.panel_id
      join public.wall_versions w on w.id = p.version_id and w.is_active
      limit 1;
    if active is null then
      select id into active from public.wall_versions where is_active
        order by site_id <> private.home_site(), published_at desc limit 1;
    end if;
    if active is null then
      raise exception 'No hay ninguna pared activa';
    end if;
    insert into public.problems (version_id, setter_id, name, setter_grade, description, feet_rule, is_draft, no_sharing)
    values (active, auth.uid(), clean_name, p_setter_grade, coalesce(p_description, ''), p_feet_rule, p_draft, p_no_sharing)
    returning id into pid;
  else
    update public.problems
    set name = clean_name, setter_grade = p_setter_grade,
        description = coalesce(p_description, ''), feet_rule = p_feet_rule, is_draft = p_draft, no_sharing = p_no_sharing
    where id = pid;
    if not found then
      raise exception 'Solo el autor o el admin pueden editar este bloque';
    end if;
    delete from public.problem_holds where problem_id = pid;
  end if;

  insert into public.problem_holds (problem_id, hold_id, role)
  select pid, (e->>'hold_id')::uuid, e->>'role'
  from jsonb_array_elements(holds) e;

  return pid;
end $$;
