import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { ProblemBrowser } from './ProblemBrowser.tsx'
import { useWallProblems } from './useWallProblems.ts'

function actions(listLink: ReactNode) {
  return (
    <>
      <Link className="button" to="/bloques/nuevo">Nuevo Bloque</Link>
      {listLink}
      <Link className="button secondary" to="/paredes">Paredes Anteriores</Link>
    </>
  )
}

/** La principal: la pared activa, pública. La cuenta solo hace falta para crear. */
export function HomePage() {
  const { profile, signOut } = useAuth()
  const { data, remove } = useWallProblems()

  return (
    <main className="full home">
      <header className="home-head">
        <h1>Muro</h1>
        {profile ? (
          <div className="home-account">
            <span>Hola, {profile.display_name}</span>
            {profile.is_admin && <Link to="/admin">Administración</Link>}
            <button type="button" className="link" onClick={signOut}>Cerrar sesión</button>
          </div>
        ) : (
          <div className="home-account"><Link to="/login">Entrar</Link></div>
        )}
      </header>

      {data.state === 'listo' ? (
        <ProblemBrowser wall={data.wall} problems={data.problems} isAdmin={Boolean(profile?.is_admin)}
          listPath="/bloques" onDeleted={remove} renderActions={actions} />
      ) : (
        <>
          <div className="home-message">
            {data.state === 'cargando' && <p className="muted" aria-busy="true">Cargando el muro…</p>}
            {data.state === 'error' && <p role="alert" className="error">No se pudo cargar el muro</p>}
            {data.state === 'sin-pared' && (
              <>
                <p>No hay ninguna pared activa</p>
                {profile?.is_admin && <p><Link to="/admin">Ir a Administración</Link></p>}
              </>
            )}
          </div>
          <nav className="action-bar">
            {actions(<Link className="button secondary" to="/bloques">Ver Bloques</Link>)}
          </nav>
        </>
      )}
    </main>
  )
}
