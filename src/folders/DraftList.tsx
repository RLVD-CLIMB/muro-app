import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { deleteProblem, listMyDrafts, type MyDraft } from '../data/problems.ts'
import { ask } from '../ui/ask.ts'

/** La carpeta «Borradores»: todos los propios, de cualquier pared. */
export function DraftList({ userId, onDeleted }: { userId: string; onDeleted: (id: string) => void }) {
  const [drafts, setDrafts] = useState<MyDraft[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    listMyDrafts(userId)
      .then((d) => { if (alive) setDrafts(d) })
      .catch(() => { if (alive) setError('No se pudieron cargar tus borradores') })
    return () => { alive = false }
  }, [userId])

  async function remove(d: MyDraft) {
    if (!await ask(`¿Borrar el borrador «${d.name}»? No se puede deshacer.`, 'Borrar borrador')) return
    setError(null)
    try {
      await deleteProblem(d.id)
      setDrafts((all) => all?.filter((x) => x.id !== d.id) ?? null)
      onDeleted(d.id)
    } catch {
      setError('No se pudo borrar el borrador')
    }
  }

  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      {!drafts && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {drafts?.length === 0 && <p className="muted">No tienes borradores</p>}
      {drafts && drafts.length > 0 && (
        <ul className="problem-list" aria-label="Tus borradores">
          {drafts.map((d) => {
            const info = <><strong>{d.name}</strong> <span className="badge">Borrador</span></>
            return (
              <li key={d.id}>
                {d.editable
                  ? <Link className="problem-item" to={`/bloques/${d.id}/editar`}>{info}</Link>
                  : <div className="problem-item">{info} <span className="muted">{d.wallName}</span></div>}
                <button type="button" className="link danger" onClick={() => remove(d)}>Borrar borrador</button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
