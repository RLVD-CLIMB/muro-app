import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listArchivedWalls, panelImageUrl, type ArchivedWall } from '../data/wallsApi.ts'

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Paredes Anteriores: una «carpeta» por cada pared publicada que ya no es la activa. */
export function ArchivePage() {
  const [walls, setWalls] = useState<ArchivedWall[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    listArchivedWalls()
      .then((w) => { if (alive) setWalls(w) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [])

  return (
    <main className="narrow">
      <p><Link to="/">Volver al muro</Link></p>
      <h1>Paredes Anteriores</h1>
      {!walls && !failed && <p className="muted" aria-busy="true">Cargando…</p>}
      {failed && <p role="alert" className="error">No se pudieron cargar las paredes</p>}
      {walls?.length === 0 && <p className="muted">Aún no hay paredes anteriores</p>}
      {walls && walls.length > 0 && (
        <ul className="problem-list archive-list" aria-label="Paredes anteriores">
          {walls.map((w) => (
            <li key={w.id}>
              <Link className="problem-item" to={`/paredes/${w.id}`}>
                {w.coverPanel && <img src={panelImageUrl(w.coverPanel)} alt="" />}
                <span>
                  <strong>{w.name}</strong>
                  <span className="muted">
                    Publicada el {formatDate(w.publishedAt)} · {w.problemCount} {w.problemCount === 1 ? 'bloque' : 'bloques'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
