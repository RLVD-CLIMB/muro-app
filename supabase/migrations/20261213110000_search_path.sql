-- El disparador de nombres no fijaba su search_path (aviso de seguridad de Supabase).
alter function public.sync_display_name() set search_path = '';
