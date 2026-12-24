import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { clearOfflineCache, setCacheOwner } from '../data/offlineCache.ts'
import { dropInvite } from '../data/siteInvites.ts'
import { dropAppInvite } from '../data/appInvites.ts'
import { getProfile } from '../data/profiles.ts'
import { supabase, type Profile } from '../data/supabase.ts'
import { forgetSession, storedSession } from './storedSession.ts'

type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** No se pudo leer el perfil (p. ej. sin red): no es lo mismo que no tenerlo */
  profileFailed: boolean
  /** Vuelve a leer el perfil con la sesión actual (p. ej. justo después de unirse). */
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

/** Sin red vale la guardada: con ella se ve la copia del móvil. No se espera a la librería, que tarda unos 25 s en rendirse. */
async function currentSession(): Promise<Session | null> {
  const stored = navigator.onLine ? null : storedSession()
  return stored ?? (await supabase.auth.getSession()).data.session ?? storedSession()
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileFailed, setProfileFailed] = useState(false)
  // Cada lectura de perfil lleva un número; solo cuenta la última (evita que una
  // respuesta antigua sobrescriba a una más reciente)
  const lastRequest = useRef(0)

  const loadProfile = useCallback(async (s: Session | null) => {
    const id = ++lastRequest.current
    setCacheOwner(s?.user.id)
    try {
      const p = s ? await getProfile(s.user.id) : null
      if (id === lastRequest.current) { setProfile(p); setProfileFailed(false) }
    } catch {
      // Se conserva el perfil que hubiera: un fallo de red no saca a nadie del grupo
      if (id === lastRequest.current) setProfileFailed(true)
    }
    // Solo la última lectura termina la carga: si acabara una descartada, se vería «sin perfil»
    // un instante y un enlace directo acabaría en «Unirse» y luego en la portada
    if (id === lastRequest.current) setLoading(false)
  }, [])

  useEffect(() => {
    let alive = true
    currentSession().then(async (s) => {
      if (!alive) return
      setSession(s)
      await loadProfile(s)
    }).catch(() => { if (alive) { setProfileFailed(true); setLoading(false) } })
    const { data } = supabase.auth.onAuthStateChange((event, found) => {
      // Al rendirse sin red avisa de «sin sesión»; si la cierran de verdad el aviso es SIGNED_OUT
      const s = event === 'INITIAL_SESSION' ? found ?? storedSession() : found
      setSession(s)
      // Fuera del callback: Supabase recomienda no llamar a su API dentro de él
      setTimeout(() => {
        void loadProfile(s)
      }, 0)
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [loadProfile])

  const refreshProfile = useCallback(async () => {
    const s = await currentSession()
    setSession(s)
    await loadProfile(s)
  }, [loadProfile])

  const value = useMemo<AuthState>(() => ({
    session,
    profile,
    loading,
    profileFailed,
    refreshProfile,
    signOut: async () => {
      const offline = !navigator.onLine
      if (offline) forgetSession()
      // Este móvil deja de recibir los avisos de la cuenta que sale
      const quiet = import('../data/push.ts').then((m) => m.disablePush()).catch(() => {})
      if (!offline) await quiet
      // Sin poder hablar con el servidor la librería deja la sesión puesta: se quita de este móvil, y ella termina detrás
      if (offline || (await supabase.auth.signOut()).error) {
        forgetSession()
        setSession(null)
        void loadProfile(null)
        void supabase.auth.signOut({ scope: 'local' })
      }
      clearOfflineCache()
      dropInvite()
      dropAppInvite()
    },
  }), [session, profile, loading, profileFailed, refreshProfile, loadProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}
