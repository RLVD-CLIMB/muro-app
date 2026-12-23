-- Las fotos de las paredes ya no se abren con solo tener su dirección: la app pide una temporal y la base
-- la da si quien mira puede ver esa pared (pública, con su código o siendo admin). Sin cuenta, solo las públicas.
-- Al pasarla a producción: primero la app (entiende los dos modos) y después esto.
create function private.can_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.panels p join public.wall_versions w on w.id = p.version_id
                  where p.image_path = path and w.published_at is not null and private.can_see_wall(w.id))
$$;
revoke all on function private.can_see_photo(text) from public;
grant execute on function private.can_see_photo(text) to anon, authenticated;

create policy "se ven las fotos de las paredes que se pueden ver" on storage.objects
  for select to anon, authenticated using (bucket_id = 'wall-photos' and private.can_see_photo(name));

update storage.buckets set public = false where id = 'wall-photos';
