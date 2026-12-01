import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { listMyAscents, type MyAscent } from '../data/ascents.ts'
import { Progress } from '../profile/Progress.tsx'

/** El histórico de un miembro, visto por un administrador. */
export function UserProgressPage() {
  const { id = '' } = useParams()
  const name = useSearchParams()[0].get('nombre') ?? 'Usuario'
  const [ascents, setAscents] = useState<MyAscent[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    listMyAscents(id)
      .then((a) => { if (alive) setAscents(a) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [id])

  return (
    <main className="narrow">
      <p><Link to="/admin/usuarios">← Usuarios</Link></p>
      <h1>{name}</h1>
      {failed && <p role="alert" className="error">No se pudo cargar su histórico</p>}
      {!ascents && !failed && <p className="muted" aria-busy="true">Cargando…</p>}
      {ascents && <Progress ascents={ascents} />}
      <TabBar />
    </main>
  )
}
