import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { sendMessage } from '../data/chat.ts'
import { addToGroup, createGroup, deleteGroup, removeFromGroup, renameGroup, type Group, getPlan } from '../data/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { todayLocal } from '../lib/training.ts'
import { Broadcast, ClientList } from './Clients.tsx'
import type { TrainingData } from './TrainingPage.tsx'
import { activeClients, initials, useCoachBoard } from './useCoachBoard.ts'
import { ask } from '../ui/ask.ts'

const GROUPS = '/entreno?tab=clientes&ver=grupos'

type Props = { data: TrainingData; me: string; onChange: () => Promise<unknown>; today?: string; unread?: string[] }

/** Grupos de entrenamiento: quién está en cada uno y qué plan comparten. */
export function Groups({ data, me, onChange, today = todayLocal(), unread = [] }: Props) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const inside = params.get('ver') === 'grupo' ? params.get('id') ?? '' : null
  const [open, setOpen] = useState<string | 'nuevo' | null>(null)
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = (id: string) => data.names.get(id) ?? 'Miembro'
  const groups = data.groups.filter((g) => g.coach_id === me)
  const active = activeClients(data, me)
  const loose = active.filter((id) => !groups.some((g) => g.members.includes(id)))
  const group = groups.find((g) => g.id === (inside ?? open))
  const planOf = (g: Group) => data.plans.find((p) => p.group_id === g.id)

  const show = (id: string | 'nuevo' | null) => { setOpen(id); setError(null); setText(groups.find((g) => g.id === id)?.name ?? '') }
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChange()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
      return false
    } finally {
      setBusy(false)
    }
  }

  // Los días de la semana tipo del plan de cada grupo
  const [days, setDays] = useState<Record<string, string>>({})
  useEffect(() => {
    for (const g of data.groups) {
      const plan = data.plans.find((p) => p.group_id === g.id)
      if (!plan) continue
      Promise.resolve(getPlan(plan.id)).then((d) => {
        if (!d) return
        const on = [...new Set(d.sessions.filter((x) => x.week === null).map((x) => x.weekday))].sort()
        setDays((now) => ({ ...now, [g.id]: on.map((x) => 'LMXJVSD'[x]).join(' ') }))
      }).catch(() => {})
    }
  }, [data])

  if (inside !== null && !group) return <Navigate to={GROUPS} replace />
  const plan = group && planOf(group)
  const add = group && loose.length > 0 && <MenuSelect label={`Añadir a ${group.name}`} text="Añadir cliente" chosen={[]}
    options={loose.map((id) => ({ value: id, label: name(id) }))} onChange={([id]) => id && void run(() => addToGroup(group.id, id))} />

  return (
    <>
      {inside !== null && group ? (
        <>
          <div className="nav-top">
            <BackLink to={GROUPS} label="Grupos" />
            <button type="button" className="icon-btn" aria-label="Opciones del grupo" onClick={() => show(group.id)}>⋯</button>
          </div>
          <h1>{group.name}</h1>
          <p className="muted page-sub">Plan: {plan ? <Link to={`/entreno/planes/${plan.id}`}>{plan.name}</Link> : <>ninguno. Se asigna desde <Link to="/entreno?tab=planes">Planes</Link>.</>}</p>
          {error && !open && <p role="alert" className="error">{error}</p>}
          {group.members.length === 0 ? (
            <div className="empty">
              <p>Aún no hay nadie en este grupo.</p>
              {add || <p>Todos tus clientes están ya en un grupo.</p>}
            </div>
          ) : <Members key={group.id} data={data} me={me} onChange={onChange} today={today} unread={unread} ids={group.members} />}
        </>
      ) : (
        <>
          <div className="nav-top"><BackLink to="/entreno?tab=clientes" label="Clientes" /></div>
          <div className="title-row">
            <h1>Grupos</h1>
            <button type="button" className="plus" aria-label="Grupo nuevo" onClick={() => show('nuevo')}>+</button>
          </div>
          <p className="muted">Un grupo comparte plan y días.</p>
          <ul className="grp-list" aria-label="Grupos">
            {groups.map((g) => (
              <li key={g.id}>
                <button type="button" className="grp-card" onClick={() => navigate(`/entreno?tab=clientes&ver=grupo&id=${g.id}`)}>
                  <span><strong>{g.name}</strong><small>{g.members.length === 1 ? '1 cliente' : `${g.members.length} clientes`} · {planOf(g)?.name ?? 'Sin plan'}{days[g.id] && ` · ${days[g.id]}`}</small></span>
                  <span className="avs" aria-hidden="true">
                    {g.members.slice(0, 5).map((id) => <i key={id}>{initials(name(id))}</i>)}
                    {g.members.length > 5 && <i className="mas">+{g.members.length - 5}</i>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {open && !writing && (
        <Sheet title={group?.name ?? 'Grupo nuevo'} onClose={() => show(null)}>
          {error && <p role="alert" className="error">{error}</p>}
          <form className="new-folder" onSubmit={async (e) => {
            e.preventDefault()
            if (text.trim() && await run(() => (group ? renameGroup(group.id, text) : createGroup(text)))) setOpen(null)
          }}>
            <input aria-label="Nombre del grupo" placeholder="Nombre del grupo" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" disabled={busy}>{group ? 'Guardar' : 'Crear'}</button>
          </form>
          {group && (
            <>
              <div className="chips">
                {group.members.map((id) => (
                  <button key={id} type="button" aria-label={`Sacar a ${name(id)} de ${group.name}`} disabled={busy}
                    onClick={() => void run(() => removeFromGroup(group.id, id))}>{name(id)} ×</button>
                ))}
                {group.members.length === 0 && <span className="muted">Sin miembros</span>}
              </div>
              <div className="choices">
                {add}
                {group.members.length > 0 && <button type="button" className="secondary" onClick={() => setWriting(true)}>Escribir a todo el grupo</button>}
                <button type="button" className="link danger" disabled={busy} onClick={async () => {
                  if (await ask(`¿Borrar el grupo ${group.name}? Sus planes de grupo también se borran.`, 'Borrar grupo') && await run(() => deleteGroup(group.id))) setOpen(null)
                }}>Borrar grupo</button>
              </div>
            </>
          )}
        </Sheet>
      )}
      {writing && group && (
        <Broadcast to={group.name} busy={busy} error={error} onClose={() => setWriting(false)}
          onSend={async (body) => { if (await run(async () => { for (const id of group.members) await sendMessage(me, id, body) })) { setWriting(false); setOpen(null) } }} />
      )}
    </>
  )
}

/** Los miembros, con su semana y la misma selección que en Individuales. */
function Members({ ids, unread = [], today = todayLocal(), ...rest }: Props & { ids: string[] }) {
  const board = useCoachBoard(rest.data, rest.me, unread, today)
  return <ClientList {...rest} today={today} board={board} ids={ids} />
}
