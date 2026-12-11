import { useEffect, useRef, useState, type FormEvent } from 'react'
import { listMessages, markRead, sendMessage, watchMessages, type Message } from '../data/training.ts'

const add = (list: Message[], m: Message) => (list.some((x) => x.id === m.id) ? list : [...list, m])

/** Conversación entre un entrenador y un cliente, en vivo. Un mensaje puede ir sobre una sesión apuntada. */
export function Chat({ coachId, clientId, me, title, heading, reply, onReplied, sessionLabel, onRead }: {
  coachId: string; clientId: string; me: string; title: string; heading?: boolean
  reply?: { id: string; label: string } | null; onReplied?: () => void; sessionLabel?: (logId: string) => string | undefined; onRead?: () => void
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
  // Abrir la conversación la da por leída hasta el último mensaje del otro
  const last = list?.filter((m) => m.sender_id !== me).at(-1)?.created_at
  useEffect(() => {
    if (last) markRead(coachId, clientId, last).then(() => onRead?.()).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega algo nuevo
  }, [coachId, clientId, last])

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
    <section className={heading ? 'chat several' : 'chat'} aria-label={title}>
      {heading && <h2>{title}</h2>}
      {!list && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {list?.length === 0 && <p className="muted">Aún no hay mensajes.</p>}
      <ol className="talk" aria-label="Mensajes">
        {list?.map((m) => (
          <li key={m.id} className={m.sender_id === me ? 'me' : 'them'}>
            {m.session_log_id && <small>Sobre {sessionLabel?.(m.session_log_id) ?? 'una sesión'}</small>}
            <p>{m.body}</p>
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
        <div className="send">
          <textarea aria-label="Mensaje" placeholder="Mensaje" rows={1} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />
          <button type="submit" aria-label="Enviar" disabled={busy || !text.trim()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 3 10.5l7 3 3 7ZM10 13.5 21 3" /></svg>
          </button>
        </div>
      </form>
    </section>
  )
}
