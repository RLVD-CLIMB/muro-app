import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { sendMessage } from '../data/chat.ts'
import { addToGroup, createGroup, endCoaching, inviteClient, listLinks, removeFromGroup } from '../data/training.ts'
import { deleteRequest, listRequests, sendRequest } from '../data/questionnaires.ts'
import { todayLocal } from '../lib/training.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { useLongPress } from '../ui/useLongPress.ts'
import { AssignSheet } from './AssignSheet.tsx'
import { Icon } from './icons.tsx'
import type { TrainingData } from './TrainingPage.tsx'
import { InviteForm } from './Questionnaires.tsx'
import { initials, useCoachBoard, type CoachBoard } from './useCoachBoard.ts'
import { ask } from '../ui/ask.ts'
import { plain } from '../admin/userSearch.ts'

const ORDERS = { atencion: 'Atención', nombre: 'Nombre', cumplimiento: 'Cumplimiento' } as const
const TONE = { bad: 0, acc: 1, warn: 2 }
const DOT = { ok: 'Hecha', skip: 'Saltada', pend: 'Pendiente' } as const
const who = (names: string[]) => names.length === 0 ? 'Ninguno todavía' : names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '')

/** Clientes del entrenador: los que van solos, los grupos y las invitaciones. */
export function Clients({ data, me, onChange, today = todayLocal(), unread = [], mode, view }: {
  /** La pantalla de dentro: «individuales»; sin ella, los dos bloques */
  view?: string
  mode?: ReactNode
  data: TrainingData; me: string; onChange: () => Promise<unknown>; today?: string; unread?: string[]
}) {
  const board = useCoachBoard(data, me, unread, today)
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(Boolean(useLocation().state?.invitar))
  const [inviting, setInviting] = useState<string | null>(null)
  // La invitación sin contestar que se está tocando; `changing`: ya con el formulario abierto
  const [pending, setPending] = useState<{ id: string; changing?: boolean } | null>(null)
  // Cuestionario sin contestar de cada invitado ('' ninguno); sin entrada: no se sabe
  const [asked, setAsked] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = (id: string) => data.names.get(id) ?? 'Miembro'
  const mine = data.links.filter((l) => l.coach_id === me)
  const invited = mine.filter((l) => l.status === 'invitado').map((l) => l.client_id)
  const groups = data.groups.filter((g) => g.coach_id === me)
  const grouped = new Set(groups.flatMap((g) => g.members))
  const loose = board.clients.filter((c) => !grouped.has(c.id))
  const total = board.clients.length

  const read = (id: string) => listRequests(id)
    .then((list) => setAsked((a) => ({ ...a, [id]: list.find((r) => !r.answered_at)?.name ?? '' })))
    .catch(() => {})
  useEffect(() => {
    if (!view) invited.forEach(read)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambian los invitados
  }, [invited.join(), view])

  const close = () => { setAdding(false); setInviting(null); setPending(null); setError(null) }
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChange()
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }
  /** Las peticiones sin contestar, comprobando antes que no haya aceptado: si no, se acabaría una relación ya en marcha. */
  async function unanswered(id: string) {
    const link = (await listLinks()).find((l) => l.coach_id === me && l.client_id === id)
    if (link?.status !== 'invitado') {
      await onChange()
      throw new Error(link?.status === 'activo' ? 'Ya ha aceptado la invitación.' : 'Esa invitación ya no está.')
    }
    return (await listRequests(id)).filter((r) => !r.answered_at)
  }
  // Las peticiones van antes: sin relación ya no se podrían ver
  const cancel = async (id: string) => {
    if (await ask(`¿Cancelar la invitación a ${name(id)}?`, 'Cancelar la invitación')) void run(async () => {
      for (const r of await unanswered(id)) await deleteRequest(r.id)
      await endCoaching(id)
    })
  }
  // Primero el nuevo: si falla, no se queda sin ninguno
  const change = (id: string, form: Parameters<typeof sendRequest>[1] | null) => run(async () => {
    const old = await unanswered(id)
    try {
      if (form) await sendRequest(id, form)
      for (const r of old) await deleteRequest(r.id)
    } finally {
      await read(id)
    }
  })

  if (view === 'individuales') {
    return (
      <>
        <div className="nav-top"><BackLink to="/entreno?tab=clientes" label="Clientes" /></div>
        <h1>Individuales</h1>
        <ClientList data={data} me={me} onChange={onChange} today={today} board={board} ids={loose.map((c) => c.id)} />
      </>
    )
  }

  const boxes = [
    { to: 'individuales', title: 'Individuales', icon: PERSON, n: loose.length, names: loose.map((c) => c.name), ids: loose.map((c) => c.id) },
    { to: 'grupos', title: 'Grupos', icon: <Icon name="grupo" size={18} />, n: groups.length, names: groups.map((g) => g.name), ids: [...grouped] },
  ]
  const tone = (ids: string[]) => {
    const all = ids.flatMap((id) => board.rows.get(id)?.attention?.tone ?? [])
    return all.sort((a, b) => TONE[a] - TONE[b])[0] ?? 'plain'
  }
  const text = plain(q.trim())
  const nobody = total === 0 && invited.length === 0

  return (
    <>
      <div className="title-row coach-title clients-title con-flecha">
        <BackLink to="/entreno?tab=resumen" label="" name="Volver a Hoy" />
        <h1>Clientes</h1>
        <button type="button" className="plus" aria-label="Invitar cliente" onClick={() => setAdding(true)}>+</button>
      </div>
      <ProfileButton />
      {mode}
      {error && !pending && !inviting && !adding && <p role="alert" className="error">{error}</p>}
      {nobody && (
        <div className="empty">
          <p>Aún no tienes clientes. Invita a alguien: tendrá que aceptar.</p>
          <button type="button" onClick={() => setAdding(true)}>Invitar a un cliente</button>
        </div>
      )}
      {!nobody && <input type="search" className="coach-search" aria-label="Buscar cliente" placeholder={`Buscar entre tus ${total} clientes`} value={q} onChange={(e) => setQ(e.target.value)} />}
      {text ? <ClientList data={data} me={me} onChange={onChange} today={today} board={board} ids={board.clients.filter((c) => plain(c.name).includes(text)).map((c) => c.id)} none="Nadie con ese nombre." />
        : (!nobody || groups.length > 0) && (
          <div className="hoy-grid">
            {boxes.map((b) => (
              <Link key={b.to} className={`hoy-box ${tone(b.ids)}`} to={`/entreno?tab=clientes&ver=${b.to}`}>
                <span className="hb-top"><span className="at-ico" aria-hidden="true">{b.icon}</span><b>{b.n}</b></span>
                <strong>{b.title}</strong>
                <small>{who(b.names)}</small>
              </Link>
            ))}
          </div>
        )}
      {invited.length > 0 && (
        <>
          <h2 className="grupo-titulo">Invitaciones enviadas</h2>
          <ul className="cl-list" aria-label="Invitaciones enviadas">
            {invited.map((id) => <Invited key={id} name={name(id)} asked={asked[id]} onOpen={() => setPending({ id })} />)}
          </ul>
        </>
      )}

      {pending && !pending.changing && (
        <Sheet title={name(pending.id)} onClose={close}>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="choices">
            <button type="button" className="secondary" disabled={busy} onClick={() => { setError(null); setPending({ ...pending, changing: true }) }}>Cambiar el cuestionario</button>
            <button type="button" className="secondary danger" disabled={busy} onClick={() => void cancel(pending.id)}>Cancelar la invitación</button>
          </div>
        </Sheet>
      )}
      {pending?.changing && <InviteForm name={name(pending.id)} changing={asked[pending.id] ?? ''} busy={busy} error={error} onClose={close}
        onInvite={(form) => void change(pending.id, form)} />}
      {inviting && <InviteForm name={name(inviting)} busy={busy} error={error} onClose={close}
        onInvite={(form) => run(async () => {
          await inviteClient(inviting)
          // La invitación ya está hecha: si falla el cuestionario se dice, sin volver a invitar
          if (form) await sendRequest(inviting, form).catch(async () => { await onChange(); throw new Error('Invitación enviada, pero el cuestionario no. Pídeselo desde su ficha cuando acepte.') })
        })} />}
      {adding && <AddClient candidates={[...data.names].filter(([id]) => id !== me && !mine.some((l) => l.client_id === id && l.status !== 'terminado'))} invited={invited.map((id) => [id, name(id)])}
        busy={busy} error={error} onInvite={(id) => { close(); setInviting(id) }} onClose={close} />}
    </>
  )
}

const PERSON = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5.5 19.5c.9-3.6 3.5-5.3 6.5-5.3s5.6 1.7 6.5 5.3" /></svg>

/** Una invitación sin contestar: tocar o mantener pulsada abre sus opciones. */
function Invited({ name, asked, onOpen }: { name: string; asked?: string; onOpen: () => void }) {
  const press = useLongPress(onOpen)
  return (
    <li>
      <button type="button" className="cl-row pending pulsable" {...press} onClick={onOpen}>
        <span className="av" aria-hidden="true">{initials(name)}</span>
        <span className="who"><strong>{name}</strong><small>Falta que acepte{asked === undefined ? '' : asked ? ` · Cuestionario: ${asked}` : ' · Sin cuestionario'}</small></span>
      </button>
    </li>
  )
}

/** Filas de clientes, con orden, selección y lo que se puede hacer con varios a la vez. */
export function ClientList({ data, me, onChange, today = todayLocal(), board, ids, none = 'Ninguno todavía.' }: {
  data: TrainingData; me: string; onChange: () => Promise<unknown>; today?: string; board: CoachBoard; ids: string[]; none?: string
}) {
  const navigate = useNavigate()
  const [order, setOrder] = useState<keyof typeof ORDERS>('atencion')
  const [selected, setSelected] = useState<string[] | null>(null)
  const [sheet, setSheet] = useState<'orden' | 'opciones' | 'grupo' | 'mensaje' | null>(null)
  const [assigning, setAssigning] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const groups = data.groups.filter((g) => g.coach_id === me)
  const groupOf = (id: string) => groups.find((g) => g.members.includes(id))

  const rank = (id: string) => { const t = board.rows.get(id)?.attention?.tone; return t ? TONE[t] : 9 }
  const rate = (id: string) => { const r = board.rows.get(id); return r?.of ? r.done / r.of : 1 }
  const shown = board.clients
    .filter((c) => ids.includes(c.id))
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
      {(error && !sheet) && <p role="alert" className="error">{error}</p>}
      {shown.length === 0 ? <p className="muted">{none}</p> : (
        <>
          <div className="cl-bar">
            <span>{shown.length === 1 ? '1 cliente' : `${shown.length} clientes`}</span>
            <button type="button" className="link" onClick={() => setSheet('orden')}>Orden: {ORDERS[order]} ▾</button>
            <button type="button" className="link" onClick={() => setSelected(selected ? null : [])}>{selected ? 'Cancelar' : 'Seleccionar'}</button>
          </div>
          <p className="wk-leg" aria-hidden="true"><span>Semana (L–D):</span>{Object.entries(DOT).map(([k, t]) => <span key={k}><i className={k} />{t}</span>)}</p>
          {selected && <button type="button" className="link" onClick={() => setSelected(shown.map((c) => c.id))}>Seleccionar {shown.length === 1 ? 'a 1' : `los ${shown.length}`}</button>}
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
          </ul>
        </>
      )}
      {selected && selected.length > 0 && (
        <div className="bulk" role="toolbar" aria-label="Acciones con la selección">
          <span>{selected.length === 1 ? '1 seleccionado' : `${selected.length} seleccionados`}</span>
          <button type="button" className="secondary" onClick={() => setSelected(null)}>Deseleccionar</button>
          <button type="button" onClick={() => setSheet('opciones')}>Opciones</button>
        </div>
      )}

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
            <button type="button" className="secondary" onClick={() => { close(); setAssigning(selected) }}>Asignar plan</button>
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
      {assigning && <AssignSheet data={data} me={me} today={today} people={assigning} onClose={() => setAssigning(null)}
        onAssigned={async () => { await onChange(); setSelected(null) }} />}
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
