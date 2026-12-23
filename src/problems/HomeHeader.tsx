import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'

/** Una sola línea encima del muro: la app, el rocódromo (al tocarlo se cambia) y el perfil. Solo se quita al hacer zoom. */
export function HomeHeader({ site, onChangeSite }: { site?: string; onChangeSite?: () => void }) {
  const { session, profile } = useAuth()
  const name = site ?? 'Tu rocódromo'
  const pill = { className: 'k-site', 'aria-label': `Rocódromo: ${name}. Cambiar` }
  const text = <><span>{name}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></>
  return (
    <header className="wall-header">
      <h1>
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width="30" height="30" />
        <span>Spray<i>wall</i></span>
      </h1>
      {/* Sin cuenta: el nombre del sitio vuelve al mapa */}
      {profile ? <Link {...pill} to="/rocodromo">{text}</Link> : onChangeSite && <button type="button" {...pill} onClick={onChangeSite}>{text}</button>}
      {profile ? <ProfileButton /> : <Link className="enter-btn" to={session ? '/unirse' : '/login'}>Entrar</Link>}
    </header>
  )
}
