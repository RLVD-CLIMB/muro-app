import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { ProblemBrowser } from '../problems/ProblemBrowser.tsx'
import { useWallProblems } from '../problems/useWallProblems.ts'

/** Una pared anterior: su muro y sus bloques, solo para consultar (el admin puede borrar). */
export function ArchivedWallPage() {
  const { id } = useParams()
  const { profile } = useAuth()
  const [params] = useSearchParams()
  const { data, remove } = useWallProblems(id)

  const version = data.state === 'listo' ? data.wall.version : null
  // Si el admin la ha vuelto a activar, su sitio es la principal
  if (version?.is_active) return <Navigate to={{ pathname: '/', search: params.toString() }} replace />

  return (
    <main className="full">
      <header className="home-head">
        <h1>{version?.published_at ? version.name : 'Pared anterior'}</h1>
        <div className="home-account"><Link to="/paredes">Paredes Anteriores</Link></div>
      </header>
      {data.state === 'listo' && data.wall.version.published_at ? (
        <ProblemBrowser wall={data.wall} problems={data.problems} isAdmin={Boolean(profile?.is_admin)}
          listPath={`/bloques?pared=${data.wall.version.id}`} onDeleted={remove} />
      ) : (
        <div className="home-message">
          {data.state === 'cargando' && <p className="muted" aria-busy="true">Cargando el muro…</p>}
          {data.state === 'error' && <p role="alert" className="error">No se pudo cargar el muro</p>}
          {(data.state === 'sin-pared' || data.state === 'listo') && <p>Esa pared no existe</p>}
        </div>
      )}
    </main>
  )
}
