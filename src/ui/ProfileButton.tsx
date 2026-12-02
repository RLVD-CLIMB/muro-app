import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { profileInitials } from '../lib/initials.ts'

/** Círculo con las iniciales, arriba a la derecha: abre el perfil (y desde el perfil, vuelve a Bloques). */
export function ProfileButton({ open = false }: { open?: boolean }) {
  const { profile } = useAuth()
  if (!profile) return null
  return (
    <Link to={open ? '/' : '/perfil'} className="profile-button" data-open={open || undefined}
      aria-label={open ? 'Cerrar perfil' : 'Perfil'} title={profile.display_name}>
      <span aria-hidden="true">{profileInitials(profile)}</span>
    </Link>
  )
}
