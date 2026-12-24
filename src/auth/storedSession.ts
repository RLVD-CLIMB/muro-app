import type { Session } from '@supabase/supabase-js'

/** Donde la guarda supabase-js, que no lo dice: `sb-<proyecto>-auth-token` (storedSession.test.ts avisa si cambia) */
const key = () => `sb-${/^https?:\/\/([^./:]+)/.exec(import.meta.env.VITE_SUPABASE_URL ?? '')?.[1]}-auth-token`

/**
 * La sesión guardada en este móvil, aunque su acceso haya caducado. Sin red la librería no puede renovarlo y contesta
 * «sin sesión», pero no la borra: solo la borra al salir o si el servidor la da por cerrada.
 */
export function storedSession(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(key()) ?? 'null') as Session | null
    return session?.user?.id ? session : null
  } catch {
    return null
  }
}

export function forgetSession() {
  localStorage.removeItem(key())
}
