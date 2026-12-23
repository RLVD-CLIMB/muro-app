-- Qué avisos de la guía ha visto cada uno. Solo lo lee su dueño, con my_profile().
alter table public.profiles
  add column guides_seen text[] not null default '{}'
    check (array_to_string(guides_seen, ',') ~ '^[a-z0-9,-]*$' and length(array_to_string(guides_seen, ',')) <= 1000);
grant update (guides_seen) on public.profiles to authenticated;
