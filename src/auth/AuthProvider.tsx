import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getProfile } from '../data/profiles.ts'
import { supabase, type Profile } from '../data/supabase.ts'

type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** Vuelve a leer el perfil con la sesión actual (p. ej. justo después de unirse). */
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  // Cada lectura de perfil lleva un número; solo cuenta la última (evita que una
  // respuesta antigua sobrescriba a una más reciente)
  const lastRequest = useRef(0)

  const loadProfile = useCallback(async (s: Session | null) => {
    const id = ++lastRequest.current
    const p = s ? await getProfile(s.user.id) : null
    if (id === lastRequest.current) setProfile(p)
  }, [])

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session)
      await loadProfile(data.session)
      if (alive) setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      // Fuera del callback: Supabase recomienda no llamar a su API dentro de él
      setTimeout(() => {
        loadProfile(s).finally(() => alive && setLoading(false))
      }, 0)
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [loadProfile])

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    setSession(data.session)
    await loadProfile(data.session)
  }, [loadProfile])

  const value = useMemo<AuthState>(() => ({
    session,
    profile,
    loading,
    refreshProfile,
    signOut: async () => {
      await supabase.auth.signOut()
    },
  }), [session, profile, loading, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}
