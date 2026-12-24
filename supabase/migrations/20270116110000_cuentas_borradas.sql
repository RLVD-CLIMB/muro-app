-- Al borrar una cuenta no queda nada suyo por medio: ni un sitio en revisión sin nadie detrás, ni archivos que nadie puede quitar.

-- Única diferencia con la de 20270111110000: el primer «delete»
create or replace function private.erase_user(u uuid, heir uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- El sitio que pidió y aún no se ha aprobado, salvo que ya tenga una pared montada
  delete from public.sites s
   where s.status = 'pendiente'
     and exists (select 1 from public.site_requests r where r.site_id = s.id and r.user_id = u)
     and not exists (select 1 from public.wall_versions w where w.site_id = s.id);
  perform set_config('muro.admin_delete', 'on', true);
  delete from public.problems p where p.setter_id = u and p.is_draft;
  perform set_config('muro.reassign', u::text, true);
  update public.problems p set setter_id = heir where p.setter_id = u;
  -- La cuenta (si la tiene) y el perfil; las repeticiones y las carpetas caen en cascada
  delete from auth.users a where a.id = u;
  delete from public.profiles p where p.id = u;
  perform set_config('muro.reassign', '', true);
  perform set_config('muro.admin_delete', '', true);
end $$;

-- Archivos de una cuenta que ya no existe. La carpeta dice de quién son; en el chat, entrenador/cliente.
create function private.left_behind(bucket text, path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when bucket = 'chat-media' then not (exists (select 1 from public.profiles where id::text = split_part(path, '/', 1))
                                     and exists (select 1 from public.profiles where id::text = split_part(path, '/', 2)))
    when bucket = 'exercise-photos' then not exists (select 1 from public.profiles where id::text = split_part(path, '/', 1))
                                     and not exists (select 1 from public.exercises where photo_path = path)
    when bucket = 'site-requests' then not exists (select 1 from public.profiles where id::text = split_part(path, '/', 1))
    else false end
$$;
revoke all on function private.left_behind(text, text) from public;
grant execute on function private.left_behind(text, text) to authenticated;

-- La lista, para «Borrar fotos sin usar». De mil en mil: repetirlo saca los siguientes
create function public.left_behind_files() returns table (bucket text, path text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'Solo el administrador principal puede verlos' using errcode = '42501';
  end if;
  return query select o.bucket_id, o.name from storage.objects o
    where o.bucket_id in ('chat-media', 'exercise-photos', 'site-requests') and private.left_behind(o.bucket_id, o.name)
    order by o.created_at limit 1000;
end $$;
revoke all on function public.left_behind_files() from public, anon;
grant execute on function public.left_behind_files() to authenticated;

-- El almacén solo borra lo que se puede ver. Los de las conversaciones vivas siguen siendo solo de sus dos personas
create policy "ver lo que dejó una cuenta borrada" on storage.objects for select to authenticated
  using (bucket_id in ('chat-media', 'exercise-photos') and (select private.is_owner()) and private.left_behind(bucket_id, name));
create policy "borrar lo que dejó una cuenta borrada" on storage.objects for delete to authenticated
  using (bucket_id in ('chat-media', 'exercise-photos') and (select private.is_owner()) and private.left_behind(bucket_id, name));
-- Sin poder verlas, cada uno no podía borrar sus propias fotos de ejercicios
create policy "ver fotos de mi carpeta" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
