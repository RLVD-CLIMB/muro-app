-- Insignias que el administrador crea. Cada una es una regla (qué medir y cuánto);
-- quién la tiene se calcula en la app con las ascensiones de cada uno.

create table public.badge_defs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  icon text not null check (char_length(icon) between 1 and 8),
  kind text not null check (kind in ('mes', 'semanas', 'grado', 'bloques', 'rey', 'creados')),
  target integer not null check (target between 1 and 1000),
  grade integer check (grade between 0 and 21),
  created_at timestamptz not null default now(),
  -- Solo «grado» lleva un grado
  check ((kind = 'grado') = (grade is not null))
);

alter table public.badge_defs enable row level security;

create policy badge_defs_leer on public.badge_defs for select to authenticated using (private.is_member());
create policy badge_defs_admin on public.badge_defs for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

grant select, insert, update, delete on public.badge_defs to authenticated;
