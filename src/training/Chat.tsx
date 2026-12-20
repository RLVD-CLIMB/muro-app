import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react'
import { chatMediaUrls, uploadChatMedia } from '../data/chatMedia.ts'
import { listMessages, markRead, sendMessage, watchMessages, type Message } from '../data/training.ts'
import { shortDate, todayLocal, addDays } from '../lib/training.ts'

const add = (list: Message[], m: Message) => (list.some((x) => x.id === m.id) ? list : [...list, m])
const time = (at: string) => new Date(at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
const dayOf = (at: string) => new Date(at).toLocaleDateString('sv-SE')
function dayLabel(day: string) {
  const today = todayLocal()
  return day === today ? 'Hoy' : day === addDays(today, -1) ? 'Ayer' : shortDate(day, day.slice(0, 4) !== today.slice(0, 4))
}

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
  const [urls, setUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    let alive = true
    listMessages(coachId, clientId)
      .then((ms) => { if (alive) setList((old) => (old ?? []).reduce(add, ms)) })
      .catch(() => { if (alive) setError('No se pudieron cargar los mensajes') })
    const stop = watchMessages(coachId, clientId, (m) => setList((old) => add(old ?? [], m)))
    return () => { alive = false; stop() }
  }, [coachId, clientId])
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }) }, [list, urls])
  const missing = (list ?? []).flatMap((m) => m.attachments?.map((a) => a.path) ?? []).filter((p) => !urls[p]).join()
  useEffect(() => {
    if (missing) chatMediaUrls(missing.split(',')).then((u) => setUrls((old) => ({ ...old, ...u }))).catch(() => setError('No se pudieron cargar las fotos'))
  }, [missing])
  // Abrir la conversación la da por leída hasta el último mensaje del otro
  const last = list?.filter((m) => m.sender_id !== me).at(-1)?.created_at
  useEffect(() => {
    if (last) markRead(coachId, clientId, last).then(() => onRead?.()).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega algo nuevo
  }, [coachId, clientId, last])

  async function send(e: FormEvent | null, file?: File) {
    e?.preventDefault()
    if (!file && !text.trim()) return
    setBusy(true)
    setError(null)
    try {
      const m = file ? await sendMessage(coachId, clientId, text, reply?.id, [await uploadChatMedia(coachId, clientId, file)])
        : await sendMessage(coachId, clientId, text, reply?.id)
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
        {list?.map((m, i) => (
          <Fragment key={m.id}>
            {(i === 0 || dayOf(list[i - 1]!.created_at) !== dayOf(m.created_at)) && <li className="day">{dayLabel(dayOf(m.created_at))}</li>}
            <li className={m.sender_id === me ? 'me' : 'them'}>
              {m.session_log_id && <small>Sobre {sessionLabel?.(m.session_log_id) ?? 'una sesión'}</small>}
              {m.attachments?.map((a) => (!urls[a.path] ? <small key={a.path}>Cargando…</small>
                : a.kind === 'video' ? <video key={a.path} src={urls[a.path]} controls playsInline preload="metadata" />
                  : <a key={a.path} href={urls[a.path]} target="_blank" rel="noreferrer"><img src={urls[a.path]} alt="Foto" /></a>))}
              {m.body && <p>{m.body}</p>}
              <time dateTime={m.created_at}>{time(m.created_at)}</time>
            </li>
          </Fragment>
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
        {busy && <p className="muted sending" role="status">Enviando…</p>}
        <div className="send">
          <label className="attach">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4ZM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" /></svg>
            <input type="file" className="sr-only" accept="image/*,video/*" aria-label="Adjuntar foto o vídeo" disabled={busy}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void send(null, f) }} />
          </label>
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
