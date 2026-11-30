-- Unión de una cara con la anterior: los dos puntos de su arista común en cada foto (null = separada).
-- Lo cambia solo el admin (política de panels) y nunca en paredes archivadas (guard_wall_content).
alter table public.panels
  add column joint jsonb check (joint is null or jsonb_typeof(joint) = 'object');
