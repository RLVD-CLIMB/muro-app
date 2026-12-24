-- Chat: ver hasta dónde ha leído el otro (✓✓).
-- Va DESPUÉS de publicar la app. La anterior lee `message_reads` sin decir de quién: con las dos filas a la vista
-- daría por sin leer mensajes ya leídos. Sin esto, la app nueva funciona igual y enseña ✓.
create policy "ver hasta dónde ha leído el otro" on public.message_reads for select to authenticated
  using ((select auth.uid()) in (coach_id, client_id));
alter publication supabase_realtime add table public.message_reads;
