import { useEffect, useRef, useState, type FormEvent } from 'react'
import { listMessages, sendMessage, watchMessages, type Message } from '../data/training.ts'

const when = (t: string) => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const add = (list: Message[], m: Message) => (list.some((x) => x.id === m.id) ? list : [...list, m])

/** Conversación entre un entrenador y un cliente, en vivo. Un mensaje puede ir sobre una sesión apuntada. */
export function Chat({ coachId, clientId, me, title, reply, onReplied, sessionLabel }: {
  coachId: string; clientId: string; me: string; title: string
  reply?: { id: string; label: string } | null; onReplied?: () => void; sessionLabel?: (logId: string) => string | undefined
}) {
  const [list, setList] = useState<Message[]>()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const end = useRef<HTMLLIElement>(null)

  useEffect(() => {
    let alive = true
    listMessages(coachId, clientId)
      .then((ms) => { if (alive) setList((old) => (old ?? []).reduce(add, ms)) })
      .catch(() => { if (alive) setError('No se pudieron cargar los mensajes') })
    const stop = watchMessages(coachId, clientId, (m) => setList((old) => add(old ?? [], m)))
    return () => { alive = false; stop() }
  }, [coachId, clientId])
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }) }, [list])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    setError(null)
    try {
      const m = await sendMessage(coachId, clientId, text, reply?.id)
      setList((old) => add(old ?? [], m))
      setText('')
      onReplied?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el mensaje')
    }
    setBusy(false)
  }

  return (
    <section className="card chat" aria-label={title}>
      <h2>{title}</h2>
      {!list && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {list?.length === 0 && <p className="muted">Aún no hay mensajes.</p>}
      <ol className="messages" aria-label="Mensajes">
        {list?.map((m) => (
          <li key={m.id} className={m.sender_id === me ? 'mine' : 'theirs'}>
            {m.session_log_id && <small className="about">Sobre {sessionLabel?.(m.session_log_id) ?? 'una sesión'}</small>}
            <p>{m.body}</p>
            <small>{when(m.created_at)}</small>
          </li>
        ))}
        <li ref={end} aria-hidden="true" className="end" />
      </ol>
      {error && <p role="alert" className="error">{error}</p>}
      <form className="chat-form" onSubmit={send}>
        {reply && (
          <p className="replying">Sobre {reply.label}
            <button type="button" className="link" aria-label="No responder a esa sesión" onClick={onReplied}>×</button>
          </p>
        )}
        <textarea aria-label="Mensaje" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={busy || !text.trim()}>Enviar</button>
      </form>
    </section>
  )
}
