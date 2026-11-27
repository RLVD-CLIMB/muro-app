import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from './AuthProvider.tsx'

function Loading() {
  return <p className="center muted" aria-busy="true">Cargando…</p>
}

/** Solo para quien tiene sesión y se ha unido al grupo. */
export function RequireMember({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/unirse" replace />
  return children
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth()
  if (loading) return <Loading />
  if (!profile?.is_admin) return <Navigate to="/" replace />
  return <RequireMember>{children}</RequireMember>
}

/** Pantalla de entrar: quien ya tiene sesión no la ve. */
export function RequireSignedOut({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return <Loading />
  if (session) return <Navigate to="/" replace />
  return children
}

/** Pantalla de unirse: requiere sesión y no ser miembro todavía. */
export function RequireNotMember({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace />
  if (profile) return <Navigate to="/" replace />
  return children
}
