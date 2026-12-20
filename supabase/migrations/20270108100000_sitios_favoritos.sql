-- Los sitios que cada persona marca con el corazón; solo ella los ve y los cambia.
create table public.favorite_sites (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  primary key (user_id, site_id)
);
alter table public.favorite_sites enable row level security;
revoke all on public.favorite_sites from anon, authenticated;
grant select, delete on public.favorite_sites to authenticated;
grant insert (site_id) on public.favorite_sites to authenticated;
create policy "cada uno ve sus sitios favoritos" on public.favorite_sites for select to authenticated using (user_id = (select auth.uid()));
create policy "cada uno marca sus sitios favoritos" on public.favorite_sites for insert to authenticated with check (user_id = (select auth.uid()));
create policy "cada uno quita sus sitios favoritos" on public.favorite_sites for delete to authenticated using (user_id = (select auth.uid()));
