-- Lo que el detector de presas encontró en cada panel al darlo de alta, tal cual salió (antes de que el
-- administrador corrija). Comparado con las presas finales (`holds`) dice qué acertó el modelo, qué se añadió
-- a mano (fallos) y qué se borró (falsos positivos): es la materia prima para reentrenarlo. Solo el admin.

create table public.panel_detections (
  panel_id uuid primary key references public.panels (id) on delete cascade,
  -- Presas aceptadas por el detector (elipses en px de la foto del panel)
  shapes jsonb not null check (jsonb_typeof(shapes) = 'array' and octet_length(shapes::text) <= 2000000),
  -- Candidatas dudosas que solo se ofrecen como sugerencia
  candidates jsonb not null default '[]' check (jsonb_typeof(candidates) = 'array' and octet_length(candidates::text) <= 500000),
  provider text not null check (char_length(provider) between 1 and 20),
  input_size integer not null check (input_size between 64 and 8192),
  created_at timestamptz not null default now()
);

alter table public.panel_detections enable row level security;

create policy panel_detections_admin on public.panel_detections for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

grant select, insert, update, delete on public.panel_detections to authenticated;
