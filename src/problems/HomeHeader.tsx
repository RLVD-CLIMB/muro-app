import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'

/** Logo y nombre de la app, y el círculo del perfil, encima del muro. Solo se quita al hacer zoom. */
export function HomeHeader() {
  const { session, profile } = useAuth()
  return (
    <header className="wall-header">
      <h1>
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width="30" height="30" />
        <span>Spray<i>wall</i></span>
      </h1>
      {profile ? <ProfileButton /> : <Link className="enter-btn" to={session ? '/unirse' : '/login'}>Entrar</Link>}
    </header>
  )
}
