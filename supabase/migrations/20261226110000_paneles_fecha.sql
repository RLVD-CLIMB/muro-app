-- Cuándo se añadió cada panel: las miniaturas de un bloque solo dibujan los paneles que ya existían al crearlo.
-- Los paneles actuales cuentan como originales (fecha 1970).
alter table public.panels add column created_at timestamptz not null default now();
update public.panels set created_at = 'epoch';
