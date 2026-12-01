-- Favoritos y carpetas de cada miembro. Privadas: ni el admin ve las de otros.

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  is_favorites boolean not null default false,
  created_at timestamptz not null default now(),
  -- «Favoritos» es solo la de favoritos; «Borradores» la pone la app sola
  check (is_favorites = (lower(name) = 'favoritos')),
  check (lower(name) <> 'borradores')
);
-- Sin repetir nombre (da igual la mayúscula); de paso, solo una de favoritos por usuario
create unique index folders_user_name_idx on public.folders (user_id, lower(name));

create table public.folder_problems (
  folder_id uuid not null references public.folders (id) on delete cascade,
  problem_id uuid not null references public.problems (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (folder_id, problem_id)
);
create index folder_problems_problem_idx on public.folder_problems (problem_id);

create function private.limit_folders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_favorites then
    -- Que dos altas a la vez no se cuelen por encima del límite
    perform pg_advisory_xact_lock(hashtext(new.user_id::text));
    if (select count(*) from public.folders f where f.user_id = new.user_id and not f.is_favorites) >= 20 then
      raise exception 'Has llegado al máximo de 20 carpetas';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.limit_folders() from public, anon, authenticated;
create trigger folders_limit before insert on public.folders
for each row execute function private.limit_folders();

revoke all on public.folders, public.folder_problems from anon, authenticated;
grant select, delete on public.folders to authenticated;
grant insert (name, is_favorites) on public.folders to authenticated;
grant update (name) on public.folders to authenticated;
grant select, delete on public.folder_problems to authenticated;
grant insert (folder_id, problem_id) on public.folder_problems to authenticated;

alter table public.folders enable row level security;
alter table public.folder_problems enable row level security;

create policy "cada uno ve sus carpetas" on public.folders
  for select to authenticated using (user_id = (select auth.uid()));
create policy "miembros crean sus carpetas" on public.folders
  for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "cada uno renombra sus carpetas" on public.folders
  for update to authenticated
  using (user_id = (select auth.uid()) and not is_favorites)
  with check (user_id = (select auth.uid()) and not is_favorites);
create policy "cada uno borra sus carpetas" on public.folders
  for delete to authenticated using (user_id = (select auth.uid()) and not is_favorites);

create policy "bloques de mis carpetas" on public.folder_problems
  for select to authenticated
  using (exists (select 1 from public.folders f where f.id = folder_id and f.user_id = (select auth.uid())));
create policy "meter en mis carpetas" on public.folder_problems
  for insert to authenticated
  with check ((select private.is_member())
    and exists (select 1 from public.folders f where f.id = folder_id and f.user_id = (select auth.uid()))
    and exists (select 1 from public.problems p where p.id = problem_id and not p.is_draft));
create policy "quitar de mis carpetas" on public.folder_problems
  for delete to authenticated
  using (exists (select 1 from public.folders f where f.id = folder_id and f.user_id = (select auth.uid())));
