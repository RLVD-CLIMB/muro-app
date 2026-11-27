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
    // Entramos con código, no con enlace: no hay sesión que leer de la URL
    detectSessionInUrl: false,
  },
})

export type Profile = Database['public']['Tables']['profiles']['Row']
