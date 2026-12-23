import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { addToGroup, copyPlan, createGroup, endCoaching, inviteClient, removeFromGroup, sendMessage } from '../data/training.ts'
import { sendRequest } from '../data/questionnaires.ts'
import { todayLocal } from '../lib/training.ts'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import type { TrainingData } from './TrainingPage.tsx'
import { InviteForm } from './Questionnaires.tsx'
import { initials, useCoachBoard } from './useCoachBoard.ts'
import { ask } from '../ui/ask.ts'
import { plain } from '../admin/userSearch.ts'

const ORDERS = { atencion: 'Atención', nombre: 'Nombre', cumplimiento: 'Cumplimiento' } as const
const TONE = { bad: 0, acc: 1, warn: 2 }
const DOT = { ok: 'Hecha', skip: 'Saltada', pend: 'Pendiente' } as const

/** Clientes del entrenador: buscar, filtrar por grupo y actuar sobre uno o varios. */
export function Clients({ data, me, onChange, today = todayLocal(), unread = [], mode }: {
  mode?: ReactNode
  data: TrainingData; me: string; onChange: () => Promise<unknown>; today?: string; unread?: string[]
}) {
  const board = useCoachBoard(data, me, unread, today)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('')
  const [order, setOrder] = useState<keyof typeof ORDERS>('atencion')
  const [selected, setSelected] = useState<string[] | null>(null)
  const [sheet, setSheet] = useState<'mas' | 'invitar' | 'orden' | 'opciones' | 'grupo' | 'plan' | 'mensaje' | null>(null)
  const [busy, setBusy] = useState(false)
  const [inviting, setInviting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const name = (id: string) => data.names.get(id) ?? 'Miembro'
  const mine = data.links.filter((l) => l.coach_id === me)
  const invited = mine.filter((l) => l.status === 'invitado').map((l) => l.client_id)
  const groups = data.groups.filter((g) => g.coach_id === me)
  const groupOf = (id: string) => groups.find((g) => g.members.includes(id))
  const total = board.clients.length
  const loose = board.clients.filter((c) => !groupOf(c.id)).length

  const rank = (id: string) => { const t = board.rows.get(id)?.attention?.tone; return t ? TONE[t] : 9 }
  const rate = (id: string) => { const r = board.rows.get(id); return r?.of ? r.done / r.of : 1 }
  const shown = board.clients
    .filter((c) => (!group || (group === 'sin' ? !groupOf(c.id) : groupOf(c.id)?.id === group)) && c.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (order === 'atencion' ? rank(a.id) - rank(b.id) : order === 'cumplimiento' ? rate(a.id) - rate(b.id) : 0) || a.name.localeCompare(b.name, 'es'))

  const close = () => { setSheet(null); setError(null) }
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChange()
      setSheet(null)
      setSelected(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }
  const forEach = (action: (id: string) => Promise<unknown>) => run(async () => { for (const id of selected ?? []) await action(id) })
  const toGroup = (groupId: string) => forEach(async (id) => {
    const old = groupOf(id)
    if (old?.id === groupId) return
    if (old) await removeFromGroup(old.id, id)
    await addToGroup(groupId, id)
  })
  const toggle = (id: string) => setSelected((s) => {
    const next = s!.includes(id) ? s!.filter((x) => x !== id) : [...s!, id]
    return next.length ? next : null
  })
  const many = selected?.length === 1 ? '1 cliente' : `${selected?.length ?? 0} clientes`

  return (
    <>
      <div className="title-row coach-title clients-title">
        <h1>Clientes</h1>
        <button type="button" className="plus" aria-label="Añadir" onClick={() => setSheet('mas')}>+</button>
      </div>
      <ProfileButton />
      {mode}
      {(error && !sheet && !inviting) && <p role="alert" className="error">{error}</p>}
      <input type="search" className="coach-search" aria-label="Buscar cliente" placeholder={`Buscar entre tus ${total} clientes`} value={q} onChange={(e) => setQ(e.target.value)} />
      {groups.length > 0 && (
        <div className="scroll-chips" role="group" aria-label="Grupo">
          {[{ id: '', name: 'Todos', n: total }, ...groups.map((g) => ({ id: g.id, name: g.name, n: g.members.length })), { id: 'sin', name: 'Sin grupo', n: loose }].map((g) => (
            <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.name} <small>{g.n}</small></button>
          ))}
        </div>
      )}
      <div className="cl-bar">
        <span>{shown.length === 1 ? '1 cliente' : `${shown.length} clientes`}</span>
        <button type="button" className="link" onClick={() => setSheet('orden')}>Orden: {ORDERS[order]} ▾</button>
        {total > 0 && <button type="button" className="link" onClick={() => setSelected(selected ? null : [])}>{selected ? 'Cancelar' : 'Seleccionar'}</button>}
      </div>
      <p className="wk-leg" aria-hidden="true"><span>Semana (L–D):</span>{Object.entries(DOT).map(([k, t]) => <span key={k}><i className={k} />{t}</span>)}</p>
      {selected && <button type="button" className="link" onClick={() => setSelected(shown.map((c) => c.id))}>Seleccionar {shown.length === 1 ? 'a 1' : `los ${shown.length}`}</button>}
      {total === 0 && invited.length === 0 && <p className="muted">Aún no tienes clientes. Invita a un miembro: tendrá que aceptar.</p>}
      <ul className={selected ? 'cl-list selecting' : 'cl-list'} aria-label="Clientes">
        {shown.map((c) => {
          const row = board.rows.get(c.id)!
          const on = selected?.includes(c.id)
          return (
            <li key={c.id}>
              <button type="button" className="cl-row" aria-pressed={selected ? on : undefined}
                onClick={() => (selected ? toggle(c.id) : navigate(`/entreno/clientes/${c.id}`))}>
                <span className={row.attention?.tone === 'acc' ? 'av dot' : 'av'} aria-hidden="true">{on ? '✓' : initials(c.name)}</span>
                <span className="who">
                  <strong>{c.name}</strong>
                  <small className={row.attention && `at-${row.attention.tone}`}>{row.attention?.text ?? groupOf(c.id)?.name ?? (c.plan ? 'Plan propio' : 'Sin plan')}</small>
                </span>
                <span className="wk" role="img" aria-label={`Esta semana: ${row.done} de ${row.of} hechas`}>{row.week.map((d, i) => <i key={i} className={d || 'no'} />)}</span>
                <b className="cum">{row.done}/{row.of}</b>
              </button>
            </li>
          )
        })}
        {!q && !group && invited.map((id) => (
          <li key={id} className="cl-row pending"><span className="av" aria-hidden="true">{initials(name(id))}</span><span className="who"><strong>{name(id)}</strong><small>Invitación enviada. Falta que acepte.</small></span></li>
        ))}
      </ul>
      <Link className="rowlink all-ok" to="/entreno?tab=clientes&ver=grupos">
        <span className="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" /><path d="M3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M16 5a3.5 3.5 0 0 1 0 6.5M17.5 14.5c2 .6 3.2 2.1 3.7 4.5" /></svg></span>
        <span className="txt">Gestionar grupos<small>{groups.length === 1 ? '1 grupo' : `${groups.length} grupos`} · {loose} sin grupo</small></span>
      </Link>
      <Link className="rowlink all-ok" to="/entreno?tab=clientes&ver=cuestionarios">
        <span className="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 4h8v3H8ZM8 5H5v16h14V5h-3M9 12h6M9 16h6" /></svg></span>
        <span className="txt">Cuestionarios<small>Crear y editar lo que preguntas</small></span>
      </Link>
      {selected && selected.length > 0 && (
        <div className="bulk" role="toolbar" aria-label="Acciones con la selección">
          <span>{selected.length === 1 ? '1 seleccionado' : `${selected.length} seleccionados`}</span>
          <button type="button" className="secondary" onClick={() => setSelected(null)}>Deseleccionar</button>
          <button type="button" onClick={() => setSheet('opciones')}>Opciones</button>
        </div>
      )}

      {sheet === 'mas' && (
        <Sheet title="Añadir" onClose={close}>
          <div className="choices">
            <button type="button" className="secondary" onClick={() => setSheet('invitar')}>Cliente</button>
            <button type="button" className="secondary" onClick={() => navigate('/entreno?tab=clientes&ver=cuestionarios')}>Cuestionario</button>
          </div>
        </Sheet>
      )}
      {inviting && <InviteForm name={name(inviting)} busy={busy} error={error} onClose={() => { setInviting(null); setError(null) }}
        onInvite={(form) => run(async () => {
          await inviteClient(inviting)
          // La invitación ya está hecha: si falla el cuestionario se dice, sin volver a invitar
          if (form) await sendRequest(inviting, form).catch(async () => { await onChange(); throw new Error('Invitación enviada, pero el cuestionario no. Pídeselo desde su ficha cuando acepte.') })
          setInviting(null)
        })} />}
      {sheet === 'invitar' && <AddClient candidates={[...data.names].filter(([id]) => id !== me && !mine.some((l) => l.client_id === id && l.status !== 'terminado'))} invited={invited.map((id) => [id, name(id)])}
        busy={busy} error={error} onInvite={(id) => { close(); setInviting(id) }} onClose={close} />}
      {sheet === 'orden' && (
        <Sheet title="Ordenar clientes" onClose={close}>
          <div className="choices">
            {(Object.keys(ORDERS) as (keyof typeof ORDERS)[]).map((k) => (
              <button key={k} type="button" className="secondary" aria-pressed={order === k} onClick={() => { setOrder(k); close() }}>{ORDERS[k]}{order === k && ' ✓'}</button>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'opciones' && (
        <Sheet title="Opciones" onClose={close}>
          {error && <p role="alert" className="error">{error}</p>}
          <p className="muted">A {many}</p>
          <div className="choices">
            <button type="button" className="secondary" onClick={() => setSheet('grupo')}>Asignar a grupo</button>
            <button type="button" className="secondary" onClick={() => setSheet('plan')}>Asignar plan</button>
            <button type="button" className="secondary" onClick={() => setSheet('mensaje')}>Enviar mensaje</button>
            <button type="button" className="secondary danger" disabled={busy}
              onClick={async () => { if (await ask(`¿Dejar de entrenar a ${many}? Saldrán de tus grupos y conservan su historial.`, 'Dejar de entrenar')) void forEach(endCoaching) }}>Terminar relación…</button>
          </div>
        </Sheet>
      )}
      {sheet === 'grupo' && <AssignGroup groups={groups} busy={busy} error={error} many={many} onClose={close} onPick={toGroup}
        onCreate={(n) => run(async () => {
          await createGroup(n)
          const fresh = (await onChange()) as TrainingData | void
          const made = fresh?.groups.find((g) => g.coach_id === me && g.name === n.trim())
          if (made) for (const id of selected ?? []) { const old = groupOf(id); if (old) await removeFromGroup(old.id, id); await addToGroup(made.id, id) }
        })} />}
      {sheet === 'plan' && (
        <Sheet title="Asignar plan" onClose={close}>
          {error && <p role="alert" className="error">{error}</p>}
          <p className="muted">Cada uno recibe su copia. A {many}.</p>
          <div className="choices">
            {data.plans.filter((p) => p.owner_id === me).map((p) => (
              <button key={p.id} type="button" className="secondary" disabled={busy} onClick={() => forEach((id) => copyPlan(p.id, { client: id }))}>{p.name}</button>
            ))}
          </div>
          {!data.plans.some((p) => p.owner_id === me) && <p>Aún no tienes planes. <Link to="/entreno?tab=planes">Crear uno</Link></p>}
        </Sheet>
      )}
      {sheet === 'mensaje' && <Broadcast to={many} busy={busy} error={error} onClose={close} onSend={(text) => forEach((id) => sendMessage(me, id, text))} />}
    </>
  )
}

export function Broadcast({ to, busy, error, onSend, onClose }: { to: string; busy: boolean; error: string | null; onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  return (
    <Sheet title="Enviar mensaje" onClose={onClose}>
      {error && <p role="alert" className="error">{error}</p>}
      <textarea rows={4} maxLength={2000} aria-label="Mensaje" placeholder="Ej. El jueves no hay muro: pasamos al viernes." value={text} onChange={(e) => setText(e.target.value)} />
      <p className="muted">A {to}. Le llega a cada uno por separado, en su chat contigo.</p>
      <div className="sheet-actions"><button type="button" disabled={busy || !text.trim()} onClick={() => onSend(text)}>Enviar</button></div>
    </Sheet>
  )
}

function AssignGroup({ groups, many, busy, error, onPick, onCreate, onClose }: {
  groups: TrainingData['groups']; many: string; busy: boolean; error: string | null
  onPick: (id: string) => void; onCreate: (name: string) => void; onClose: () => void
}) {
  const [text, setText] = useState('')
  return (
    <Sheet title="Asignar a grupo" onClose={onClose}>
      {error && <p role="alert" className="error">{error}</p>}
      <p className="muted">A {many}</p>
      <div className="choices">
        {groups.map((g) => <button key={g.id} type="button" className="secondary" disabled={busy} onClick={() => onPick(g.id)}>{g.name}</button>)}
      </div>
      <form className="new-folder" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onCreate(text) }}>
        <input aria-label="Grupo nuevo" placeholder="Grupo nuevo" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={busy}>Crear</button>
      </form>
    </Sheet>
  )
}

/** Buscar a un miembro e invitarle. */
function AddClient({ candidates, invited, busy, error, onInvite, onClose }: {
  candidates: [string, string][]; invited: [string, string][]; busy: boolean; error: string | null; onInvite: (id: string) => void; onClose: () => void
}) {
  const [q, setQ] = useState('')
  const all = new Map([...candidates, ...invited])
  // Ninguna pantalla saca la lista de miembros: hay que saber a quién se busca
  const text = plain(q.trim())
  const found = text.length < 3 ? [] : [...all].filter(([, n]) => plain(n).includes(text)).sort((a, b) => a[1].localeCompare(b[1], 'es'))
  return (
    <Sheet title="Invitar cliente" onClose={onClose}>
      {error && <p role="alert" className="error">{error}</p>}
      <input type="search" aria-label="Buscar por nombre" placeholder="Buscar por nombre" value={q} onChange={(e) => setQ(e.target.value)} />
      {found.length > 0 && <ul className="rows" aria-label="Miembros">
        {found.map(([id, n]) => (
          <li key={id}>
            <span className="num" aria-hidden="true">{n[0]}</span><strong>{n}</strong>
            {invited.some(([i]) => i === id) ? <small>Invitado</small>
              : <button type="button" className="pill" disabled={busy} aria-label={`Invitar a ${n}`} onClick={() => onInvite(id)}>Invitar</button>}
          </li>
        ))}
      </ul>}
      {found.length === 0 && <p className="muted" role="status">{text.length < 3 ? 'Escribe al menos 3 letras de su nombre.' : 'Nadie con ese nombre.'}</p>}
      <button type="button" onClick={onClose}>Listo</button>
    </Sheet>
  )
}
