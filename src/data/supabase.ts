import { createClient } from '@supabase/supabase-js'
import type { Database } from './types.ts'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
const key: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Faltan VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (copia .env.example a .env.local)')
}

export const supabase = createClient<Database>(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // Entrar con Google vuelve a la app con ?code=… en la URL: PKCE lo canjea por la sesión.
    // (El email y la contraseña, y los enlaces de recuperación, no pasan por aquí)
    flowType: 'pkce',
    detectSessionInUrl: true,
  },
})

export type Profile = Database['public']['Tables']['profiles']['Row']
