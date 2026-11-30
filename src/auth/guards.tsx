import type { ReactNode } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { useAuth } from './AuthProvider.tsx'
import { safeReturnPath, withReturn } from './LoginPage.tsx'

export function Loading() {
  return <p className="center muted" aria-busy="true">Cargando…</p>
}

/** Ruta de entrar que, al terminar, vuelve a la pantalla actual. */
export function useLoginPath(): string {
  const loc = useLocation()
  return `/login?volver=${encodeURIComponent(loc.pathname + loc.search)}`
}

/** Solo para quien tiene sesión y se ha unido al grupo. */
export function RequireMember({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  const loginPath = useLoginPath()
  if (loading) return <Loading />
  if (!session) return <Navigate to={loginPath} replace />
  if (!profile) return <Navigate to="/unirse" replace />
  return children
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth()
  if (loading) return <Loading />
  if (profile && !profile.is_admin) return <Navigate to="/" replace />
  return <RequireMember>{children}</RequireMember>
}

/** Pantalla de unirse: requiere sesión y no ser miembro todavía. */
export function RequireNotMember({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  const [params] = useSearchParams()
  const volver = safeReturnPath(params.get('volver'))
  if (loading) return <Loading />
  if (!session) return <Navigate to={withReturn('/login', volver)} replace />
  // También al terminar de unirse: se vuelve adonde se iba
  if (profile) return <Navigate to={volver} replace />
  return children
}
