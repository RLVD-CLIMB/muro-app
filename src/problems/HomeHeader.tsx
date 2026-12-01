import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'

/** Alto de la franja (px). */
const HEADER_PX = 48

/** ¿Queda hueco negro arriba para la franja sin encoger el muro? El muro se centra en su caja. */
export function headerFits(wall: { w: number; h: number }, boxW: number, boxH: number): boolean {
  if (!boxW || !boxH) return false
  return (boxH - boxW * (wall.h / wall.w)) / 2 >= HEADER_PX
}

/** Nombre de la app y de quien entra, sobre la franja negra que sobra encima del muro. */
export function HomeHeader() {
  const { session, profile } = useAuth()
  return (
    <header className="wall-header">
      <h1>Spraywall</h1>
      {profile ? <Link to="/perfil">{profile.display_name}</Link> : <Link to={session ? '/unirse' : '/login'}>Entrar</Link>}
    </header>
  )
}
