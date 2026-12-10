-- Qué quiere conseguir cada cliente: lo escribe su entrenador y sale en su resumen.
alter table public.coach_clients
  add column goal text not null default '' check (char_length(goal) <= 120 and private.clean_line(goal));
grant update (goal) on public.coach_clients to authenticated;
create policy "el entrenador escribe el objetivo" on public.coach_clients for update to authenticated
  using (coach_id = (select auth.uid()) and status = 'activo')
  with check (coach_id = (select auth.uid()) and status = 'activo');
