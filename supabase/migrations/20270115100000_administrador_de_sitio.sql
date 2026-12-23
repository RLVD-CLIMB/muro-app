-- Administrador de sitio: quien lleva un rocódromo, con la suscripción «sitio» y el rocódromo aprobado,
-- gestiona sus paredes. Son dos carriles: site_admins no da la suscripción, ni la suscripción da un sitio.
create table public.site_admins (
  site_id uuid not null references public.sites (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (site_id, user_id)
);
create index site_admins_user on public.site_admins (user_id);
alter table public.site_admins enable row level security;
revoke all on public.site_admins from anon, authenticated;
grant select on public.site_admins to authenticated;
create policy site_admins_read on public.site_admins for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create function private.manages_site(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
    or (exists (select 1 from public.site_admins a join public.sites t on t.id = a.site_id
                 where a.site_id = s and a.user_id = auth.uid() and t.status = 'aprobado')
        and private.has_plan('sitio'))
$$;
create function private.manages_wall(v uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or private.manages_site((select w.site_id from public.wall_versions w where w.id = v))
$$;
create function private.manages_panel(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or private.manages_wall((select x.version_id from public.panels x where x.id = p))
$$;
-- La primera carpeta de la foto es su pared; con cualquier otra ruta, solo el administrador general
create function private.manages_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.wall_versions w where w.id::text = split_part(path, '/', 1) and private.manages_site(w.site_id))
$$;
revoke all on function private.manages_site(uuid), private.manages_wall(uuid), private.manages_panel(uuid), private.manages_photo(text) from public;
grant execute on function private.manages_site(uuid), private.manages_wall(uuid), private.manages_panel(uuid), private.manages_photo(text) to anon, authenticated;

create or replace function private.can_see_wall(v uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.is_admin()
    or exists (select 1 from public.wall_versions w join public.sites s on s.id = w.site_id
                where w.id = v and not w.is_private and s.status = 'aprobado')
    or exists (select 1 from public.wall_access where version_id = v and user_id = auth.uid())
    or private.manages_wall(v)
$function$;

-- Al crear una pared y leerla en la misma orden aún no se encuentra por su id: por eso se mira su sitio
alter policy "wall_gate" on public.wall_versions
  using (private.can_see_wall(id) or private.manages_site(site_id));
alter policy "todos leen versiones publicadas" on public.wall_versions
  using (published_at is not null or (select private.is_admin()) or private.manages_site(site_id));
alter policy "admin gestiona versiones (alta)" on public.wall_versions
  with check ((select private.is_admin()) or private.manages_site(site_id));
alter policy "admin gestiona versiones (cambio)" on public.wall_versions
  using ((select private.is_admin()) or private.manages_site(site_id))
  with check ((select private.is_admin()) or private.manages_site(site_id));
alter policy "admin gestiona versiones (baja)" on public.wall_versions
  using ((select private.is_admin()) or private.manages_site(site_id));

-- La foto de un panel tiene que ser de su propia pared: si no, serviría para ver la de otra
alter policy "todos leen paneles publicados" on public.panels
  using (private.version_state(version_id) <> 'draft' or (select private.is_admin()) or private.manages_wall(version_id));
alter policy "admin gestiona paneles (alta)" on public.panels
  with check ((select private.is_admin()) or (private.manages_wall(version_id) and split_part(image_path, '/', 1) = version_id::text));
alter policy "admin gestiona paneles (cambio)" on public.panels
  using ((select private.is_admin()) or private.manages_wall(version_id))
  with check ((select private.is_admin()) or (private.manages_wall(version_id) and split_part(image_path, '/', 1) = version_id::text));
alter policy "admin gestiona paneles (baja)" on public.panels
  using ((select private.is_admin()) or private.manages_wall(version_id));

alter policy "todos leen presas publicadas" on public.holds
  using ((select private.version_state(p.version_id) from public.panels p where p.id = holds.panel_id) <> 'draft' or (select private.is_admin()) or private.manages_panel(panel_id));
alter policy "admin gestiona presas (alta)" on public.holds
  with check ((select private.is_admin()) or private.manages_panel(panel_id));
alter policy "admin gestiona presas (cambio)" on public.holds
  using ((select private.is_admin()) or private.manages_panel(panel_id))
  with check ((select private.is_admin()) or private.manages_panel(panel_id));
alter policy "admin gestiona presas (baja)" on public.holds
  using ((select private.is_admin()) or private.manages_panel(panel_id));
alter policy "panel_detections_admin" on public.panel_detections
  using ((select private.is_admin()) or private.manages_panel(panel_id))
  with check ((select private.is_admin()) or private.manages_panel(panel_id));
alter policy "wall_codes_admin" on public.wall_codes
  using ((select private.is_admin()) or private.manages_wall(version_id));

alter policy "admin sube fotos del muro" on storage.objects
  with check (bucket_id = 'wall-photos' and private.manages_photo(name));
alter policy "admin lee fotos del muro" on storage.objects
  using (bucket_id = 'wall-photos' and private.manages_photo(name));
alter policy "admin cambia fotos del muro" on storage.objects
  using (bucket_id = 'wall-photos' and private.manages_photo(name))
  with check (bucket_id = 'wall-photos' and private.manages_photo(name));
alter policy "admin borra fotos del muro" on storage.objects
  using (bucket_id = 'wall-photos' and private.manages_photo(name));

-- Las funciones de una pared, iguales que estaban salvo quién puede usarlas
create or replace function public.publish_version(v uuid, keep boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.manages_wall(v) then
    raise exception 'Solo el admin puede publicar una versión' using errcode = '42501';
  end if;
  if private.version_state(v) is distinct from 'draft' then
    raise exception 'Solo se puede publicar un borrador';
  end if;
  if exists (select 1 from public.wall_versions w join public.sites s on s.id = w.site_id where w.id = v and s.status <> 'aprobado') then
    raise exception 'Primero hay que aprobar el rocódromo';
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
end $function$;

create or replace function public.set_version_active(v uuid, active boolean, keep boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.manages_wall(v) then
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
end $function$;

create or replace function public.rotate_wall_code(v uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c text := private.new_wall_code();
begin
  if not private.manages_wall(v) then
    raise exception 'Solo el admin puede cambiar el código' using errcode = '42501';
  end if;
  update public.wall_codes set code = c where version_id = v;
  if not found then
    raise exception 'Esa pared no tiene código';
  end if;
  return c;
end $function$;

create or replace function public.wall_deletion_summary(v uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.manages_wall(v) then
    raise exception 'Solo el admin puede borrar una pared' using errcode = '42501';
  end if;
  if not exists (select 1 from public.wall_versions w where w.id = v) then
    raise exception 'La pared no existe';
  end if;
  return json_build_object(
    'problems', (select count(*) from public.problems p where p.version_id = v),
    'drafts', (select count(*) from public.problems p where p.version_id = v and p.is_draft),
    'ascents', (select count(*) from public.ascents a
                join public.problems p on p.id = a.problem_id where p.version_id = v));
end $function$;

create or replace function public.delete_wall(v uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  paths text[];
begin
  if not private.manages_wall(v) then
    raise exception 'Solo el admin puede borrar una pared' using errcode = '42501';
  end if;
  -- Bloquear la pared: que no entre un bloque ni un panel mientras se borra
  perform 1 from public.wall_versions w where w.id = v for update;
  if not found then
    raise exception 'La pared no existe';
  end if;
  select coalesce(array_agg(p.image_path order by p.position), '{}') into paths
  from public.panels p where p.version_id = v;

  perform set_config('muro.admin_delete', 'on', true);
  -- Primero los bloques: las presas usadas tienen el borrado restringido
  delete from public.problems p where p.version_id = v;
  delete from public.wall_versions w where w.id = v;
  perform set_config('muro.admin_delete', '', true);
  return paths;
end $function$;

create or replace function public.delete_problem(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  author uuid;
  wall uuid;
  found_it boolean;
begin
  select pr.setter_id, pr.version_id into author, wall from public.problems pr where pr.id = p;
  found_it := found;
  if not (private.manages_wall(wall) or (private.is_member() and author is not distinct from auth.uid())) then
    raise exception 'Solo el autor o el admin pueden borrar un bloque' using errcode = '42501';
  end if;
  if not found_it then
    raise exception 'El bloque no existe';
  end if;
  perform set_config('muro.admin_delete', 'on', true);
  delete from public.problems pr where pr.id = p;
  perform set_config('muro.admin_delete', '', true);
end $function$;

create or replace function public.guard_wall_versions()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('muro.admin_delete', true), '') = 'on' then
      if private.manages_site(old.site_id) then
        return old;
      end if;
    end if;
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
end $function$;

create or replace function public.guard_climbing()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v uuid;
  draft boolean;
  hold_version uuid;
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  -- Al eliminar una cuenta (erase_user apunta cuál): cambia el autor y se recuentan las repeticiones, nada más
  if tg_op = 'UPDATE' and tg_table_name = 'problems' and coalesce(current_setting('muro.reassign', true), '') <> '' then
    if (private.is_admin() or current_setting('muro.reassign', true) = auth.uid()::text) and to_jsonb(new) - '{setter_id,repeats,avg_stars,consensus_grade}'::text[]
                        = to_jsonb(old) - '{setter_id,repeats,avg_stars,consensus_grade}'::text[] then
      return new;
    end if;
  end if;

  -- Desligar una variante (al borrar su bloque padre) no toca nada más: vale aunque la pared sea antigua
  if tg_op = 'UPDATE' and tg_table_name = 'problems' then
    if old.parent_id is not null and new.parent_id is null and to_jsonb(new) - 'parent_id' = to_jsonb(old) - 'parent_id' then
      return new;
    end if;
  end if;

  if tg_op = 'DELETE' and coalesce(current_setting('muro.admin_delete', true), '') = 'on' then
    if private.is_admin() then
      return old;
    end if;
    -- El autor o quien lleva la pared; en un if aparte porque las otras tablas no tienen esas columnas
    if tg_table_name = 'problems' then
      if old.setter_id = auth.uid() or private.manages_wall(old.version_id) then
        return old;
      end if;
    end if;
    -- Quien borra su cuenta se lleva sus ascensiones, también las de paredes archivadas
    if tg_table_name = 'ascents' then
      if old.user_id = auth.uid() and current_setting('muro.reassign', true) = auth.uid()::text then
        return old;
      end if;
    end if;
  end if;

  if tg_table_name = 'problems' then
    v := r.version_id;
    if tg_op = 'UPDATE' then
      if new.version_id is distinct from old.version_id or new.setter_id is distinct from old.setter_id then
        raise exception 'No se puede cambiar la versión ni el autor de un bloque';
      end if;
      if (new.name, new.setter_grade, new.description, new.feet_rule, new.is_draft)
         is distinct from (old.name, old.setter_grade, old.description, old.feet_rule, old.is_draft) then
        new.updated_at := now();
      end if;
    end if;
    -- Con ascensiones no vuelve a borrador ni se borra: se perdería lo apuntado por otros
    if (tg_op = 'UPDATE' and new.is_draft and not old.is_draft) or tg_op = 'DELETE' then
      if exists (select 1 from public.ascents a where a.problem_id = r.id) then
        raise exception 'Este bloque ya tiene ascensiones';
      end if;
    end if;
  else
    select s.version_id, s.is_draft into v, draft from private.problem_state(r.problem_id) s;
  end if;

  -- Al borrar en cascada, el bloque ya no existe: nada que vigilar
  if v is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if private.version_state(v) is distinct from 'active' then
    raise exception 'La versión está archivada y es de solo lectura';
  end if;

  if tg_table_name = 'ascents' and tg_op <> 'DELETE' and draft then
    raise exception 'Este bloque es un borrador';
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
end $function$;

create function public.rename_site(s uuid, name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.manages_site(s) then
    raise exception 'Solo quien lleva el rocódromo puede cambiar su nombre' using errcode = '42501';
  end if;
  update public.sites t set name = btrim(rename_site.name) where t.id = s;
end $$;

-- Quién ha entrado en las paredes de un rocódromo: nombre, paredes y desde cuándo. Nada de grados ni correos.
create function public.site_people(s uuid) returns table (user_id uuid, name text, walls text[], since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages_site(s) then
    raise exception 'Solo quien lleva el rocódromo puede ver su gente' using errcode = '42501';
  end if;
  return query
    select a.user_id, p.display_name, coalesce(array_agg(w.name order by w.name) filter (where w.is_active), '{}'), min(a.created_at)
      from public.wall_access a
      join public.wall_versions w on w.id = a.version_id
      join public.profiles p on p.id = a.user_id
     where w.site_id = s and a.user_id <> auth.uid()
     group by a.user_id, p.display_name
     order by lower(p.display_name);
end $$;

create function public.remove_from_site(s uuid, u uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.manages_site(s) then
    raise exception 'Solo quien lleva el rocódromo puede quitar a alguien' using errcode = '42501';
  end if;
  delete from public.wall_access a using public.wall_versions w
   where w.id = a.version_id and w.site_id = s and a.user_id = u;
end $$;
revoke all on function public.rename_site(uuid, text), public.site_people(uuid), public.remove_from_site(uuid, uuid) from public, anon;
grant execute on function public.rename_site(uuid, text), public.site_people(uuid), public.remove_from_site(uuid, uuid) to authenticated;
