import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { profileInitials } from '../lib/initials.ts'

/** Círculo con las iniciales, arriba a la derecha: abre el perfil (y desde el perfil, vuelve a donde estabas). */
export function ProfileButton({ open = false }: { open?: boolean }) {
  const { profile } = useAuth()
  const { pathname, search, state } = useLocation()
  if (!profile) return null
  const from = (state as { from?: string } | null)?.from ?? '/'
  return (
    <Link to={open ? from : '/perfil'} state={open ? undefined : { from: pathname + search }} className="profile-button" data-open={open || undefined}
      aria-label={open ? 'Cerrar perfil' : 'Perfil'} title={profile.display_name}>
      <span aria-hidden="true">{profileInitials(profile)}</span>
    </Link>
  )
}
