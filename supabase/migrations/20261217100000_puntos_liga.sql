-- Puntos de la liga: cuánto vale un bloque según su grado. Lo fija el administrador;
-- la liga se calcula en la app con estas cifras.

create table public.grade_points (
  grade integer primary key check (grade between 0 and 21),
  points integer not null check (points between 0 and 1000)
);

alter table public.grade_points enable row level security;

create policy grade_points_leer on public.grade_points for select to authenticated using (private.is_member());
create policy grade_points_crear on public.grade_points for insert to authenticated with check (private.is_admin());
create policy grade_points_cambiar on public.grade_points for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy grade_points_borrar on public.grade_points for delete to authenticated using (private.is_admin());

grant select, insert, update, delete on public.grade_points to authenticated;

-- De partida: 10 hasta 6A (índice 4) y 2 más por cada grado por encima
insert into public.grade_points (grade, points)
select g, 10 + 2 * greatest(0, g - 4) from generate_series(0, 21) g;
