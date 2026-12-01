import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { deleteProblem, type ProblemListItem } from '../data/problems.ts'
import type { PublishedWall } from '../data/wallsApi.ts'
import { problemSummary } from './filters.ts'

type Props = {
  problems: ProblemListItem[]
  /** null mientras cargan */
  filtered: ProblemListItem[] | null
  walls: PublishedWall[]
  onPick: (p: ProblemListItem) => void
  onDeleted: (id: string) => void
}

/** La lista de la tarjeta: tus borradores y los bloques según los filtros. */
export function ProblemList({ problems, filtered, walls, onPick, onDeleted }: Props) {
  const { profile } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const drafts = problems.filter((p) => p.is_draft && p.setter_id === profile?.id)
  const wallOf = (p: ProblemListItem) => walls.find((w) => w.id === p.version_id)

  async function removeDraft(p: ProblemListItem) {
    if (!window.confirm(`¿Borrar el borrador «${p.name}»? No se puede deshacer.`)) return
    setError(null)
    try {
      await deleteProblem(p.id)
      onDeleted(p.id)
    } catch {
      setError('No se pudo borrar el borrador')
    }
  }

  return (
    <div className="card-list">
      {drafts.length > 0 && (
        <ul className="problem-list" aria-label="Tus borradores">
          {drafts.map((p) => {
            const info = <><strong>{p.name}</strong> <span className="badge">Borrador</span></>
            return (
              <li key={p.id}>
                {wallOf(p)?.is_active
                  ? <Link className="problem-item" to={`/bloques/${p.id}/editar`}>{info}</Link>
                  : <div className="problem-item">{info}</div>}
                <button type="button" className="link danger" onClick={() => removeDraft(p)}>Borrar borrador</button>
              </li>
            )
          })}
        </ul>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      {!filtered && <p className="muted" aria-busy="true">Cargando…</p>}
      {filtered?.length === 0 && (
        <p className="muted">{problems.some((p) => !p.is_draft) ? 'Ningún bloque con esos filtros' : 'Aún no hay bloques en esta pared'}</p>
      )}
      {filtered && filtered.length > 0 && (
        <ul className="problem-list" aria-label="Bloques">
          {filtered.map((p) => {
            const wall = wallOf(p)
            return (
              <li key={p.id}>
                <button type="button" className="problem-item" onClick={() => onPick(p)}>
                  <strong>{p.name}</strong>
                  <span className="muted">
                    {problemSummary(p)}{p.setterName && ` · ${p.setterName}`}{wall && !wall.is_active && ` · ${wall.name}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
