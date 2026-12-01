-- Comunidad: ocultarse del ranking y los retos que cada uno se pone.

alter table public.profiles
  add column hide_ranking boolean not null default false,
  add column challenges jsonb not null default '{}'
    check (jsonb_typeof(challenges) = 'object' and pg_column_size(challenges) < 4000);

-- La política «cada uno edita su perfil» ya limita a la fila propia
grant update (hide_ranking, challenges) on public.profiles to authenticated;
