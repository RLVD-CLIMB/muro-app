import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { listMyAscents, type MyAscent } from '../data/ascents.ts'
import { listMembers } from '../data/members.ts'
import { Progress } from '../profile/Progress.tsx'

/** El histórico de un miembro, visto por un administrador. */
export function UserProgressPage() {
  const { id = '' } = useParams()
  // El nombre sale de la base de datos, no de la dirección: un enlace manipulado no puede poner otro texto
  const [name, setName] = useState('Usuario')
  const [ascents, setAscents] = useState<MyAscent[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    listMembers().then((all) => { const who = all.find((m) => m.id === id); if (alive && who) setName(who.name) }).catch(() => {})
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
