import { useEffect, useState, type FormEvent } from 'react'
import { Link as RouterLink } from 'react-router'
import { addToGroup, createGroup, deleteGroup, endCoaching, inviteClient, listClientsSessionLogs, removeFromGroup, sessionTitles, type SessionLog } from '../data/training.ts'
import { shortDate } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import type { TrainingData } from './TrainingPage.tsx'

/** Clientes del entrenador (invitar, terminar) y sus grupos de entrenamiento. */
export function Clients({ data, me, onChange }: { data: TrainingData; me: string; onChange: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [groupName, setGroupName] = useState('')
  const name = (id: string) => data.names.get(id) ?? 'Miembro'
  const mine = data.links.filter((l) => l.coach_id === me)
  const active = mine.filter((l) => l.status === 'activo').map((l) => l.client_id)
  const invited = mine.filter((l) => l.status === 'invitado').map((l) => l.client_id)
  const linked = new Set([...active, ...invited, me])
  const candidates = [...data.names].filter(([id]) => !linked.has(id)).sort((a, b) => a[1].localeCompare(b[1], 'es'))
  const groups = data.groups.filter((g) => g.coach_id === me)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChange()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }
  function addGroup(e: FormEvent) {
    e.preventDefault()
    if (groupName.trim()) run(async () => { await createGroup(groupName); setGroupName('') })
  }

  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      {active.length > 0 && <Activity clients={active} name={name} />}
      <section className="card" aria-labelledby="clientes-titulo">
        <h2 id="clientes-titulo">Clientes</h2>
        {active.length === 0 && invited.length === 0 && <p className="muted">Aún no tienes clientes. Invita a un miembro: tendrá que aceptar.</p>}
        <ul className="plain-list" aria-label="Clientes">
          {active.map((id) => (
            <li key={id}>
              <RouterLink to={`/entreno/clientes/${id}`} className="strong-link">{name(id)}</RouterLink>
              <button type="button" className="link danger" disabled={busy}
                onClick={() => window.confirm(`¿Dejar de entrenar a ${name(id)}? Saldrá de tus grupos.`) && run(() => endCoaching(id))}>Terminar</button>
            </li>
          ))}
          {invited.map((id) => (
            <li key={id}><strong>{name(id)}</strong><span className="muted">Invitación enviada</span></li>
          ))}
        </ul>
        {candidates.length > 0 && (
          <MenuSelect label="Invitar a un miembro" text="Invitar a un miembro" chosen={[]}
            options={candidates.map(([value, label]) => ({ value, label }))} onChange={([id]) => id && run(() => inviteClient(id))} />
        )}
      </section>

      <section className="card" aria-labelledby="grupos-titulo">
        <h2 id="grupos-titulo">Grupos</h2>
        {groups.map((g) => {
          const outside = active.filter((id) => !g.members.includes(id))
          return (
            <div key={g.id} className="group" role="group" aria-label={`Grupo ${g.name}`}>
              <h3>{g.name}</h3>
              <div className="chips">
                {g.members.map((id) => (
                  <button key={id} type="button" aria-label={`Sacar a ${name(id)} de ${g.name}`} disabled={busy}
                    onClick={() => run(() => removeFromGroup(g.id, id))}>{name(id)} ×</button>
                ))}
                {g.members.length === 0 && <span className="muted">Sin miembros</span>}
              </div>
              <div className="row-buttons">
                {outside.length > 0 && (
                  <MenuSelect label={`Añadir a ${g.name}`} text="Añadir cliente" chosen={[]}
                    options={outside.map((id) => ({ value: id, label: name(id) }))} onChange={([id]) => id && run(() => addToGroup(g.id, id))} />
                )}
                <button type="button" className="link danger" disabled={busy}
                  onClick={() => window.confirm(`¿Borrar el grupo ${g.name}? Sus planes de grupo también se borran.`) && run(() => deleteGroup(g.id))}>Borrar grupo</button>
              </div>
            </div>
          )
        })}
        <form className="new-folder" onSubmit={addGroup}>
          <input aria-label="Grupo nuevo" placeholder="Nombre del grupo" maxLength={40} value={groupName} onChange={(e) => setGroupName(e.target.value)} />
          <button type="submit" disabled={busy}>Crear</button>
        </form>
      </section>
    </>
  )
}

type Done = SessionLog & { client_id: string }

/** Lo último que han hecho los clientes, con su esfuerzo y comentario. */
function Activity({ clients, name }: { clients: string[]; name: (id: string) => string }) {
  const [list, setList] = useState<{ logs: Done[]; titles: Map<string, string> }>()
  const [failed, setFailed] = useState(false)
  const key = clients.join(',')
  useEffect(() => {
    let alive = true
    listClientsSessionLogs(key.split(','))
      .then(async (all) => {
        const logs = all.filter((l) => l.done).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
        const titles = await sessionTitles(logs.flatMap((l) => (l.plan_session_id ? [l.plan_session_id] : [])))
        if (alive) setList({ logs, titles })
      })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [key])

  return (
    <section className="card" aria-labelledby="actividad-titulo">
      <h2 id="actividad-titulo">Actividad</h2>
      {failed && <p role="alert" className="error">No se pudo cargar la actividad</p>}
      {list?.logs.length === 0 && <p className="muted">Tus clientes aún no han apuntado sesiones.</p>}
      <ul className="plain-list" aria-label="Actividad">
        {list?.logs.map((l) => (
          <li key={l.id}>
            <RouterLink to={`/entreno/clientes/${l.client_id}`} className="strong-link">{name(l.client_id)}</RouterLink>
            <span className="muted">{list.titles.get(l.plan_session_id ?? '') ?? 'Sesión'} · {shortDate(l.date)}{l.rpe != null && ` · esfuerzo ${l.rpe}/10`}</span>
            {l.comment && <p className="muted">«{l.comment}»</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
