-- El administrador principal ve llegar las solicitudes de rocódromo sin cerrar la app.
-- Quién recibe cada cambio lo decide la regla de lectura de la tabla: quien la envió y el principal.
alter publication supabase_realtime add table public.site_requests;
