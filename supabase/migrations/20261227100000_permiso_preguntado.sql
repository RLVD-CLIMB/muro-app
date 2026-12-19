-- Cuándo se le preguntó por el permiso de datos del entreno (haya aceptado o no): así el aviso sale una sola vez
alter table public.profiles add column training_consent_asked_at timestamptz;
grant update (training_consent_asked_at) on public.profiles to authenticated;
