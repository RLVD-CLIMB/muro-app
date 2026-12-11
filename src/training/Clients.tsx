import { useEffect, useState, type FormEvent } from 'react'
import { Link as RouterLink } from 'react-router'
import { addToGroup, createGroup, deleteGroup, getPlan, inviteClient, listClientsSessionLogs, removeFromGroup, sessionTitles, type SessionLog } from '../data/training.ts'
import { clientSummary, phaseOf, planDays, shortDate, todayLocal } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { plansFor, type TrainingData } from './TrainingPage.tsx'

/** Clientes del entrenador (invitar, terminar) y sus grupos de entrenamiento. */
export function Clients({ data, me, onChange, today = todayLocal(), unread = [] }: {
  data: TrainingData; me: string; onChange: () => Promise<unknown>; today?: string; unread?: string[]
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [groupName, setGroupName] = useState('')
  const [adding, setAdding] = useState(false)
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
      <section className="clients" aria-label="Tus clientes">
        {active.length === 0 && invited.length === 0 && <p className="muted">Aún no tienes clientes. Invita a un miembro: tendrá que aceptar.</p>}
        <ul className="client-list" aria-label="Clientes">
          {active.map((id) => (
            <li key={id}>
              <ClientCard id={id} data={data} name={name(id)} goal={mine.find((l) => l.client_id === id)?.goal} today={today} unread={unread.includes(id)} />
            </li>
          ))}
          {invited.map((id) => (
            <li key={id} className="card pending"><strong>{name(id)}</strong><small>Invitación enviada. Falta que acepte.</small></li>
          ))}
        </ul>
        <button type="button" className="big-button" onClick={() => setAdding(true)}>+ Añadir cliente</button>
      </section>
      {adding && <AddClient candidates={candidates} invited={invited.map((id) => [id, name(id)])} busy={busy} error={error}
        onInvite={(id) => run(() => inviteClient(id))} onClose={() => setAdding(false)} />}

      <details className="more">
      <summary>Grupos y actividad</summary>
      {active.length > 0 && <Activity clients={active} name={name} />}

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
      </details>
    </>
  )
}

type Done = SessionLog & { client_id: string }

/** Fase y semana, qué quiere, lo hecho esta semana, cómo le fue y su último comentario. */
export function useClientSummary(id: string, data: TrainingData | undefined, today: string) {
  const [sum, setSum] = useState<ReturnType<typeof clientSummary> & { comment: string }>()
  const plans = data ? plansFor(data, id) : []
  const plan = plans.filter((p) => p.start_date <= today).sort((a, b) => b.start_date.localeCompare(a.start_date))[0] ?? plans[0]
  const planId = plan?.id
  useEffect(() => {
    if (!planId) return
    let alive = true
    Promise.all([getPlan(planId), listClientsSessionLogs([id])])
      .then(([d, logs]) => {
        if (!alive || !d) return
        const last = logs.filter((l) => l.done).sort((a, b) => b.date.localeCompare(a.date))[0]
        setSum({ ...clientSummary(planDays(d.plan, d.blocks, d.sessions, logs.filter((l) => l.plan_id === planId)), logs, today), comment: last?.comment ?? '' })
      })
      .catch(() => {}) // sin resumen la tarjeta sigue llevando a su ficha
    return () => { alive = false }
  }, [planId, id, today])
  return { sum, plan }
}

type Summary = ReturnType<typeof useClientSummary>

export function SummaryLines({ name, goal, sum, plan, unread }: Summary & { name: string; goal?: string; unread?: boolean }) {
  return (
    <>
      <span className="client-head">
        <strong>{name}</strong>
        {sum?.block && <span className="phase-badge">{`${sum.block.name} · semana ${sum.week} de ${sum.block.weeks}`}</span>}
        {!plan && <span className="phase-badge">Sin plan</span>}
      </span>
      {goal && <span>{`Quiere: ${goal}`}</span>}
      {sum && sum.of > 0 && <small>{`Esta semana ${sum.done} de ${sum.of}${sum.effort ? ` · último esfuerzo: ${sum.effort}` : ''}`}</small>}
      {sum?.comment && <small>{`“${sum.comment}”`}</small>}
      {unread && <small className="new">Mensaje nuevo</small>}
    </>
  )
}

export const phaseAttr = (sum: Summary['sum']) => (sum?.block ? phaseOf(sum.block.goal) : 'gris')

function ClientCard({ id, data, name, goal, today, unread }: { id: string; data: TrainingData; name: string; goal?: string; today: string; unread: boolean }) {
  const summary = useClientSummary(id, data, today)
  return (
    <RouterLink to={`/entreno/clientes/${id}${unread ? '?ver=chat' : ''}`} className="client-card" data-fase={phaseAttr(summary.sum)}>
      <SummaryLines {...summary} name={name} goal={goal} unread={unread} />
    </RouterLink>
  )
}

/** Buscar a un miembro e invitarle. */
function AddClient({ candidates, invited, busy, error, onInvite, onClose }: {
  candidates: [string, string][]; invited: [string, string][]; busy: boolean; error: string | null; onInvite: (id: string) => void; onClose: () => void
}) {
  const [q, setQ] = useState('')
  const found = [...candidates, ...invited].filter(([, n]) => n.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a[1].localeCompare(b[1], 'es'))
  return (
    <Sheet title="Añadir cliente" onClose={onClose}>
      {error && <p role="alert" className="error">{error}</p>}
      <input type="search" aria-label="Buscar por nombre" placeholder="Buscar por nombre" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="rows" aria-label="Miembros">
        {found.map(([id, n]) => (
          <li key={id}>
            <span className="num" aria-hidden="true">{n[0]}</span><strong>{n}</strong>
            {invited.some(([i]) => i === id) ? <small>Invitado</small>
              : <button type="button" className="pill" disabled={busy} aria-label={`Invitar a ${n}`} onClick={() => onInvite(id)}>Invitar</button>}
          </li>
        ))}
        {found.length === 0 && <li>Nadie con ese nombre</li>}
      </ul>
      <button type="button" onClick={onClose}>Listo</button>
    </Sheet>
  )
}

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
