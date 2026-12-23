import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { listRecentMessages, type Message } from '../data/training.ts'
import { messageText, shortDate } from '../lib/training.ts'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import type { TrainingData } from './TrainingPage.tsx'
import { initials, useCoachBoard, type CoachBoard } from './useCoachBoard.ts'

export type CoachView = 'mensajes' | 'esfuerzo' | 'saltadas' | 'acaban'

const shortDay = (d: string) => {
  const t = new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[,.]/g, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const at = (view: CoachView) => `/entreno?tab=resumen&ver=${view}`
const ficha = (id: string, ver = '') => `/entreno/clientes/${id}${ver && `?ver=${ver}`}`
const Back = () => <div className="nav-top"><BackLink to="/entreno?tab=resumen" label="Hoy" /></div>

/** «Hoy» del entrenador: cuatro carpetas con lo que pide atención y las cifras de la semana. */
export function CoachHome({ data, me, unread, today, view, mode }: { data: TrainingData; me: string; unread: Message[]; today: string; view?: string; mode?: ReactNode }) {
  const from = unread.map((m) => m.client_id)
  const board = useCoachBoard(data, me, from, today)
  const name = (id: string) => data.names.get(id) ?? 'Miembro'
  if (view === 'mensajes') return <Conversations data={data} me={me} unread={unread} board={board} />
  if (view === 'esfuerzo') {
    return <Alerts title="Esfuerzo alto y molestias" sub="Sesiones «Muy duro» o con una molestia en el comentario" list={board.hard} name={name} board={board}
      actions={(id) => [['Ver sesión', ficha(id, 'sesiones')], ['Escribir', ficha(id, 'chat')]]} />
  }
  if (view === 'saltadas') {
    return <Alerts title="Sesiones saltadas" sub="Esta semana, por cliente" list={board.skipped} name={name} board={board}
      actions={(id, date) => [['Mover sesiones', `${ficha(id, 'calendario')}&dia=${date}`], ['Escribir', ficha(id, 'chat')]]} />
  }
  if (view === 'acaban') {
    return <Alerts title="Planes que se acaban" sub="En los próximos 7 días" list={board.ending} name={name} board={board}
      actions={(id, date) => [['Asignar el siguiente', `/entreno?tab=planes&para=${id}&desde=${date}`]]} />
  }

  const total = board.clients.length
  const talking = [...new Set(from)].filter((id) => board.rows.has(id))
  const who = (ids: string[]) => ids.length === 0 ? 'Nada pendiente' : ids.slice(0, 3).map(name).join(', ') + (ids.length > 3 ? '…' : '')
  const boxes: [CoachView, string, string, string[], string][] = [
    ['mensajes', '💬', 'Mensajes sin leer', talking, 'acc'],
    ['esfuerzo', '⚠️', 'Esfuerzo alto y molestias', board.hard.map((a) => a.client), 'bad'],
    ['saltadas', '⏭', 'Sesiones saltadas', board.skipped.map((a) => a.client), 'warn'],
    ['acaban', '📅', 'Planes que se acaban', board.ending.map((a) => a.client), 'plain'],
  ]
  const fine = total - board.needing.size
  return (
    <>
      <h1>Hoy</h1>
      <p className="muted page-sub">
        {shortDay(today)}{board.ready && board.needing.size > 0 && ` · ${board.needing.size === 1 ? '1 cliente necesita' : `${board.needing.size} clientes necesitan`} algo de ti`}
      </p>
      <ProfileButton />
      {mode}
      {board.failed && <p role="alert" className="error">No se pudo cargar el resumen</p>}
      <div className="hoy-grid">
        {boxes.map(([view, ico, title, ids, tone]) => (
          <Link key={view} className={`hoy-box ${ids.length ? tone : 'plain'}`} to={at(view)}>
            <span className="hb-top"><span className="at-ico" aria-hidden="true">{ico}</span><b>{view === 'mensajes' ? unread.length : ids.length}</b></span>
            <strong>{title}</strong>
            <small>{who(ids)}</small>
          </Link>
        ))}
      </div>
      <dl className="tiles stats">
        <div><dt>Han entrenado</dt><dd>{board.trained}<small>/{total}</small></dd></div>
        <div><dt>Sesiones hoy</dt><dd>{board.today}</dd></div>
        <div><dt>Cumplimiento</dt><dd>{board.compliance === null ? '–' : `${board.compliance} %`}</dd></div>
      </dl>
      <Link className="rowlink all-ok" to="/entreno?tab=clientes">
        <span className="ico" aria-hidden="true">✓</span>
        <span className="txt">{total === 0 ? 'Aún no tienes clientes' : board.needing.size === 0 ? 'Todo en orden' : fine === 0 ? 'Tus clientes' : fine === 1 ? 'El otro, todo en orden' : `Los otros ${fine}, todo en orden`}<small>Ver todos los clientes</small></span>
      </Link>
    </>
  )
}

function Alerts({ title, sub, list, name, board, actions }: {
  title: string; sub: string; list: CoachBoard['hard']; name: (id: string) => string; board: CoachBoard; actions: (id: string, date?: string) => [string, string][]
}) {
  return (
    <>
      <Back />
      <h1>{title}</h1>
      <p className="muted page-sub">{sub}</p>
      {board.ready && list.length === 0 && <p className="muted">✓ Nada pendiente aquí.</p>}
      <ul className="at-list" aria-label={title}>
        {list.map((a) => (
          <li key={a.ref}>
            <Link className="at-who" to={ficha(a.client)}>
              <span className="av" aria-hidden="true">{initials(name(a.client))}</span>
              <span><strong>{name(a.client)}</strong><small>{a.text}</small></span>
            </Link>
            <div className="at-acts">
              {actions(a.client, a.date).map(([text, to], i, all) => <Link key={text} className={i < all.length - 1 ? 'button secondary' : 'button'} to={to}>{text}</Link>)}
              <button type="button" className="seen" aria-label={`Visto: quitar a ${name(a.client)} de la lista`} onClick={() => board.dismiss(a.ref)}>✓</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Todas las conversaciones, la más reciente primero. */
function Conversations({ data, me, unread, board }: { data: TrainingData; me: string; unread: Message[]; board: CoachBoard }) {
  const [recent, setRecent] = useState<Message[]>()
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState('')
  useEffect(() => { listRecentMessages(me).then(setRecent).catch(() => setFailed(true)) }, [me])
  const list = board.clients
    .map((c) => ({ ...c, last: recent?.find((m) => m.client_id === c.id), unread: unread.filter((m) => m.client_id === c.id).length }))
    .filter((c) => data.names.get(c.id)?.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (b.last?.created_at ?? '').localeCompare(a.last?.created_at ?? ''))
  return (
    <>
      <Back />
      <h1>Mensajes</h1>
      <input type="search" className="coach-search" aria-label="Buscar conversación" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
      {failed && <p role="alert" className="error">No se pudieron cargar los mensajes</p>}
      <ul className="conv-list" aria-label="Conversaciones">
        {list.map((c) => (
          <li key={c.id}>
            <Link className={c.unread ? 'conv unread' : 'conv'} to={ficha(c.id, 'chat')}>
              <span className="av" aria-hidden="true">{initials(c.name)}</span>
              <span className="conv-txt">
                <span><strong>{c.name}</strong>{c.last && <time>{shortDate(c.last.created_at.slice(0, 10))}</time>}</span>
                <span><small>{c.last ? `${c.last.sender_id === me ? 'Tú: ' : ''}${messageText(c.last)}` : 'Sin mensajes'}</small>
                  {c.unread > 0 && <b className="nb" aria-label={`${c.unread} sin leer`}>{c.unread}</b>}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
