import type { ReactNode } from 'react'
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { useAuth } from './AuthProvider.tsx'
import { GuestPreview, type PreviewKind } from './GuestPreview.tsx'
import { safeReturnPath, withReturn } from './LoginPage.tsx'
import { useMySites } from './useMySites.ts'
import { INVITE_PATH, keptInvite } from '../data/siteInvites.ts'
import { APP_INVITE_PATH, keptAppInvite } from '../data/appInvites.ts'

export function Loading() {
  return <p className="center muted" aria-busy="true">Cargando…</p>
}

/** Sin red no se sabe si es miembro: se ofrece reintentar en vez de mandarlo a unirse */
function ProfileFailed() {
  const { refreshProfile } = useAuth()
  return (
    <div className="center">
      <p role="alert">No se pudo comprobar tu cuenta. Revisa la conexión.</p>
      <button type="button" onClick={() => { void refreshProfile() }}>Reintentar</button>
    </div>
  )
}

/** Ruta de entrar que, al terminar, vuelve a la pantalla actual. */
export function useLoginPath(): string {
  const loc = useLocation()
  return `/login?volver=${encodeURIComponent(loc.pathname + loc.search)}`
}

/** Solo para quien tiene sesión y se ha unido al grupo. */
export function RequireMember({ children, preview, guest }: { children: ReactNode; preview?: PreviewKind; guest?: ReactNode }) {
  const { session, profile, loading, profileFailed } = useAuth()
  const loginPath = useLoginPath()
  if (loading) return <Loading />
  // Sin cuenta, las pestañas enseñan una muestra y piden crear cuenta; el resto manda a entrar
  if (!session) return guest ?? (preview ? <GuestPreview kind={preview} /> : <Navigate to={loginPath} replace />)
  if (!profile && profileFailed) return <ProfileFailed />
  if (!profile) return <Navigate to={loginPath.replace('/login', '/unirse')} replace />
  return children
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth()
  if (loading) return <Loading />
  if (profile && !profile.is_admin) return <Navigate to="/" replace />
  return <RequireMember>{children}</RequireMember>
}

/** La carpeta de un rocódromo: el administrador general, o quien lo lleva. Solo oculta; quien impide es la base. */
export function RequireSiteAdmin({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth()
  const { siteId } = useParams()
  const { sites, failed, retry } = useMySites(Boolean(profile?.is_admin))
  if (loading) return <Loading />
  if (!profile || profile.is_admin) return <RequireMember>{children}</RequireMember>
  if (failed) {
    return (
      <div className="center">
        <p role="alert">No se pudo comprobar tu rocódromo. Revisa la conexión.</p>
        <button type="button" onClick={retry}>Reintentar</button>
      </div>
    )
  }
  if (!sites) return <Loading />
  return sites.some((s) => s.active && (!siteId || s.id === siteId)) ? children : <Navigate to="/" replace />
}

/** Pantalla de unirse: requiere sesión y no ser miembro todavía. */
export function RequireNotMember({ children }: { children: ReactNode }) {
  const { session, profile, loading, profileFailed } = useAuth()
  const [params] = useSearchParams()
  const volver = safeReturnPath(params.get('volver'))
  if (loading) return <Loading />
  if (!session) return <Navigate to={withReturn('/login', volver)} replace />
  if (!profile && profileFailed) return <ProfileFailed />
  // Vino con un enlace: el alta se termina en su pantalla, que también pide el código si hace falta
  if (!profile && keptInvite()) return <Navigate to={INVITE_PATH} replace />
  if (!profile && keptAppInvite()) return <Navigate to={APP_INVITE_PATH} replace />
  // También al terminar de unirse: se vuelve adonde se iba
  if (profile) return <Navigate to={volver} replace />
  return children
}
