import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { profileInitials } from '../lib/initials.ts'
import { pendingLabel, usePendingRequests } from './pendingRequests.ts'

/** Círculo con las iniciales, arriba a la derecha: abre el perfil (y desde el perfil, vuelve a donde estabas). */
export function ProfileButton({ open = false }: { open?: boolean }) {
  const { profile } = useAuth()
  const { pathname, search, state } = useLocation()
  const requests = usePendingRequests()
  const mark = !open && requests > 0
  if (!profile) return null
  const from = (state as { from?: string } | null)?.from ?? '/'
  return (
    <Link to={open ? from : '/perfil'} state={open ? undefined : { from: pathname + search }} className="profile-button" data-open={open || undefined}
      aria-label={open ? 'Cerrar perfil' : mark ? `Perfil, ${pendingLabel(requests)}` : 'Perfil'} title={profile.display_name}>
      <span aria-hidden="true">{profileInitials(profile)}</span>
      {mark && <b className="badge-count" aria-hidden="true">{requests > 9 ? '9+' : requests}</b>}
    </Link>
  )
}
