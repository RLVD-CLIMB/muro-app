import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'

/** Nombre de la app y de quien entra, encima del muro. Solo se quita al hacer zoom. */
export function HomeHeader() {
  const { session, profile } = useAuth()
  return (
    <header className="wall-header">
      <h1>Spraywall</h1>
      {profile ? <Link to="/perfil">{profile.display_name}</Link> : <Link to={session ? '/unirse' : '/login'}>Entrar</Link>}
    </header>
  )
}
