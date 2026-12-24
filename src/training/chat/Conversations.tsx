import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listAllReads, listLastMessages, watchInbox } from '../../data/chat.ts'
import { dayLabel, summary, type Message } from '../../lib/chat.ts'
import './chat.css'
import { Face, Ico, Ticks } from './pieces.tsx'

/** Una conversación de la lista: con quién, dónde se abre y si ya no entrenan juntos. */
export type Talk = { coach_id: string; client_id: string; name: string; to: string; ended: boolean }

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Todas las conversaciones, la más reciente primero. Una terminada sale solo si llegaron a escribirse. */
export function Conversations({ talks, me, unread }: { talks: Talk[]; me: string; unread: Message[] }) {
  const [last, setLast] = useState<Message[]>()
  const [reads, setReads] = useState<Awaited<ReturnType<typeof listAllReads>>>([])
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState('')
  const load = useCallback(() => {
    listLastMessages().then((l) => { setLast(l); setFailed(false) }).catch(() => setFailed(true))
    listAllReads().then(setReads).catch(() => { /* sin ellas, ✓ en vez de ✓✓ */ })
  }, [])
  useEffect(() => { load(); return watchInbox(load) }, [load])

  const same = (t: Talk) => (x: { coach_id: string; client_id: string }) => x.coach_id === t.coach_id && x.client_id === t.client_id
  const list = talks
    .map((t) => ({ ...t, last: last?.find(same(t)), unread: unread.filter(same(t)).length }))
    .filter((t) => (!t.ended || t.last) && plain(t.name).includes(plain(q.trim())))
    .sort((a, b) => (b.last?.created_at ?? '').localeCompare(a.last?.created_at ?? '') || a.name.localeCompare(b.name, 'es'))
  const seen = (t: Talk, m: Message) => reads.some((r) => same(t)(r) && r.user_id !== me && Date.parse(r.read_at) >= Date.parse(m.created_at))
  return (
    <>
      <label className="busca w-busca"><Ico n="search" /><input type="search" aria-label="Buscar" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {failed && <p role="alert" className="error">No se pudieron cargar los mensajes</p>}
      {list.length > 0 && (
        <ul className="conv-list w-convs" aria-label="Conversaciones">
          {list.map((t) => {
            const m = t.last, [a] = m?.attachments ?? []
            return (
              <li key={t.to}>
                <Link className={t.unread ? 'conv w-conv unread' : 'conv w-conv'} to={t.to}>
                  <Face name={t.name} s={50} />
                  <span className="conv-txt">
                    <span><strong>{t.name}</strong>{m && <time dateTime={m.created_at}>{dayLabel(m.created_at, undefined, true)}</time>}</span>
                    <span className="w-ult">
                      <small>
                        {m && m.sender_id === me && !m.deleted_at && <Ticks state={seen(t, m) ? 'read' : 'sent'} />}
                        {a && !m!.body && <Ico n={a.kind === 'video' ? 'video' : 'camera'} s={16} />}
                        <span>{m ? summary(m) : 'Sin mensajes'}</span>
                      </small>
                      {t.ended && <em>Terminado</em>}
                      {t.unread > 0 && <b className="nb" aria-label={`${t.unread} sin leer`}>{t.unread}</b>}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {list.length === 0 && (talks.length === 0
        ? <p className="muted w-nada">Aquí hablarás con tus clientes. Invita al primero desde «Clientes».</p>
        : last && <p className="muted w-nada">{q ? 'Nadie con ese nombre.' : 'Todavía no hay mensajes.'}</p>)}
    </>
  )
}
