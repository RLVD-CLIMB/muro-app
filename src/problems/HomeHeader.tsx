import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'

/** Logo y nombre de la app, y el círculo del perfil, encima del muro. Solo se quita al hacer zoom. */
export function HomeHeader({ site, onChangeSite }: { site?: string; onChangeSite?: () => void }) {
  const { session, profile } = useAuth()
  const name = site ?? 'Tu rocódromo'
  return (
    <>
    <header className="wall-header">
      <h1>
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width="30" height="30" />
        <span>Spray<i>wall</i></span>
      </h1>
      {profile ? <ProfileButton /> : <Link className="enter-btn" to={session ? '/unirse' : '/login'}>Entrar</Link>}
    </header>
    {/* Sin cuenta: el nombre del sitio vuelve al mapa */}
    {!profile && onChangeSite && (
      <button type="button" className="site-line" onClick={onChangeSite} aria-label={`Rocódromo: ${name}. Cambiar`}>
        {name}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
    )}
    {profile && (
      <Link className="site-line" to="/rocodromo" aria-label={`Rocódromo: ${name}. Cambiar`}>
        {name}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </Link>
    )}
    </>
  )
}
