-- Aviso del linter de seguridad: las funciones de los checks de texto, con search_path fijo
alter function private.clean_line(text) set search_path = '';
alter function private.clean_text(text) set search_path = '';
