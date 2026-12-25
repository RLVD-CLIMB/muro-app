import { supabase } from './supabase.ts'

/** Avisa cuando cambia algo en una tabla, y al volver a la app. Las reglas de lectura deciden qué llega. */
export function watchTable(table: string, cb: () => void): () => void {
  // El nombre es único: dos pantallas pueden escuchar a la vez
  const live = supabase.channel(`buzon:${table}:${crypto.randomUUID()}`).on('postgres_changes', { event: '*', schema: 'public', table }, cb)
    // Al conectar, y cada vez que se recupera la conexión: lo que llegó mientras tanto no avisa
    .subscribe((status: string) => { if (status === 'SUBSCRIBED') cb() })
  const wake = () => { if (document.visibilityState === 'visible') cb() }
  document.addEventListener('visibilitychange', wake)
  return () => { document.removeEventListener('visibilitychange', wake); void supabase.removeChannel(live) }
}
