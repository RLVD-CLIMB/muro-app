-- Al sustituir una pared, quien entraba en la de antes entra en la nueva, y el cartel que ya está colgado lleva a ella.
create function private.replace_walls(v uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  olds uuid[];
  poster text;
begin
  select array_agg(w.id) into olds from public.wall_versions w
    where w.is_active and w.id <> v and w.site_id = (select site_id from public.wall_versions where id = v);
  if olds is null then
    return;
  end if;
  update public.wall_versions set is_active = false where id = any (olds);
  insert into public.wall_access (user_id, version_id)
    select distinct a.user_id, v from public.wall_access a where a.version_id = any (olds)
    on conflict do nothing;
  -- Con varias a la vez no se sabe qué cartel es el suyo: la nueva estrena código
  if cardinality(olds) = 1 then
    select c.code into poster from public.wall_codes c where c.version_id = olds[1];
    update public.wall_codes set code = private.new_wall_code() where version_id = olds[1];
    insert into public.wall_codes (version_id, code) values (v, poster)
      on conflict (version_id) do update set code = excluded.code;
  end if;
end $$;
revoke all on function private.replace_walls(uuid) from public;

create or replace function public.publish_version(v uuid, keep boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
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
    perform private.replace_walls(v);
  end if;
  update public.wall_versions set is_active = true, published_at = now() where id = v;
  perform set_config('muro.publishing', '', true);
end $$;

create or replace function public.set_version_active(v uuid, active boolean, keep boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.manages_wall(v) then
    raise exception 'Solo el admin puede activar o desactivar una pared' using errcode = '42501';
  end if;
  if coalesce(private.version_state(v), 'draft') = 'draft' then
    raise exception 'Solo se puede activar o desactivar una pared publicada';
  end if;
  perform set_config('muro.publishing', 'on', true);
  if active and not keep then
    perform private.replace_walls(v);
  end if;
  update public.wall_versions set is_active = active where id = v;
  perform set_config('muro.publishing', '', true);
end $$;
