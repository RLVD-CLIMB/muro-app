-- Canto (mm) con el que se hizo una marca de colgado: 40, 35, 30, 25, 20, 15… Las marcas antiguas se leen como 20 mm.
alter table public.exercise_logs add column edge_mm smallint check (edge_mm between 5 and 60);
