import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { ProblemBrowser } from './ProblemBrowser.tsx'
import { useWallProblems } from './useWallProblems.ts'

/** La principal: la pared activa, pública. La cuenta solo hace falta para crear. */
export function HomePage() {
  const { profile } = useAuth()
  const { data, remove } = useWallProblems()

  return (
    <main className="full home">
      <header className="home-head">
        <h1>Spraywall</h1>
        <div className="home-account">
          <Link to="/paredes">Paredes Anteriores</Link>
          {profile ? <Link to="/perfil">Hola, {profile.display_name}</Link> : <Link to="/login">Entrar</Link>}
        </div>
      </header>

      {data.state === 'listo' ? (
        <ProblemBrowser wall={data.wall} problems={data.problems} isAdmin={Boolean(profile?.is_admin)}
          listPath="/bloques" onDeleted={remove} renderActions={(to) => <TabBar bloques={to} />} />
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
          <TabBar />
        </>
      )}
    </main>
  )
}
