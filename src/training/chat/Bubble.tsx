import { expired, messageTime, minutes, summary, type Attachment, type Message } from '../../lib/chat.ts'
import { ExerciseTag, Ico, Play, Ticks } from './pieces.tsx'
import type { Chat, Shown } from './useConversation.ts'

type Props = {
  m: Shown; first: boolean; last: boolean; chat: Chat; me: string; name: string
  sessionLabel?: (logId: string) => string | undefined
  onOpen: (url: string, kind: Attachment['kind']) => void
  onGo: (id: string) => void
  onMenu: (bubble: HTMLElement, id: string) => void
}

const tickOf = (m: Shown, readByOther?: string) =>
  (m.state ? (m.state === 'fallo' ? 'failed' : 'waiting') : readByOther && Date.parse(readByOther) >= Date.parse(m.created_at) ? 'read' : 'sent')

const Thumb = ({ a, url, still }: { a: Attachment; url?: string; still?: boolean }) => (a.kind === 'video' && !still
  // Con el instante puesto, el iPhone enseña la primera imagen en vez de un hueco negro
  ? <video src={url && (url.startsWith('blob:') ? url : `${url}#t=0.05`)} muted playsInline preload="metadata" />
  : <img src={url} alt="" draggable={false} />)

/** Un mensaje en el chat, con su cita, sus fotos, su hora y sus reacciones. */
export function Bubble({ m, first, last, chat, me, name, sessionLabel, onOpen, onGo, onMenu }: Props) {
  const mine = m.sender_id === me
  const reactions = [m.coach_reaction, m.client_reaction].filter(Boolean) as string[]
  const meta = (
    <span className="w-meta">{m.edited_at && 'Editado '}<time dateTime={m.created_at}>{messageTime(m)}</time>{mine && !m.deleted_at && <Ticks state={tickOf(m, chat.readByOther)} />}</span>
  )
  const text = m.body && <p className="w-texto"><span>{m.body}</span><span className="w-sitio" aria-hidden="true">{m.edited_at ? 'Editado ' : ''}00:00{mine ? '........' : ''}</span></p>
  const over = m.session_log_id && <p className="w-sesion">Sobre {sessionLabel?.(m.session_log_id) ?? 'una sesión'}</p>
  const quote = m.reply_to && <Quote m={chat.find(m.reply_to)} chat={chat} me={me} name={name} onGo={onGo} />
  const gone = m.attachments.find((a) => expired(a))
  let inside
  if (m.deleted_at) inside = <div className="w-b"><p className="w-texto w-borrado"><Ico n="none" s={17} />{mine ? 'Eliminaste este mensaje' : 'Mensaje eliminado'}</p>{meta}</div>
  else if (gone) {
    const { about } = gone
    inside = <div className="w-b">{over}{quote}<p className="w-texto w-borrado"><Ico n="video" s={17} /><span>{about ? [about.name, about.detail].filter(Boolean).join(' · ') : 'Vídeo'}<br />Se borró a los 60 días</span></p>{text}{meta}</div>
  } else if (m.attachments.length) {
    const [a] = m.attachments
    inside = (
      <div className={`w-b w-bmedio${text || quote || over ? ' con-texto' : ''}`}>
        {over}{quote}
        <div className={`w-medios n${m.attachments.length}`} style={m.attachments.length === 1 ? { aspectRatio: `${a!.w && a!.h ? Math.max(0.72, Math.min(1.6, a!.w / a!.h)) : 0.75}` } : undefined}>
          {m.attachments.map((x, i) => {
            const url = chat.urlOf(m, i)
            return (
              <button key={x.path} type="button" className="w-medio" aria-label={x.kind === 'video' ? `Ver el vídeo${x.about ? ` de ${x.about.name}` : ''}` : 'Ver la foto'} onClick={() => url && onOpen(url, x.kind)}>
                <Thumb a={x} {...chat.thumbOf(m, i)} />
                {x.kind === 'video' && !m.state && <Play />}
                {x.seconds !== undefined && <span className="w-dur"><Ico n="video" s={14} />{minutes(x.seconds)}</span>}
              </button>
            )
          })}
          {a!.about && <ExerciseTag about={a!.about} />}
          {m.state === 'subiendo' && <button type="button" className={m.progress === undefined ? 'w-anillo' : 'w-anillo va'} aria-label={m.progress === undefined ? 'Subiendo. Cancelar' : `Subiendo, ${Math.round(m.progress * 100)} %. Cancelar`} onClick={() => chat.cancel(m.id)}><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" /><circle cx="24" cy="24" r="21" pathLength="1" style={m.progress === undefined ? undefined : { strokeDashoffset: 1 - m.progress }} /></svg><Ico n="x" s={20} /></button>}
          {m.state === 'pendiente' && <span className="w-reintenta quieta"><Ico n="clock" s={18} />Sin cobertura</span>}
          {m.state === 'fallo' && !m.why && <button type="button" className="w-reintenta" onClick={() => chat.retry(m.id)}><Ico n="retry" s={18} />Reintentar</button>}
          {!text && meta}
        </div>
        {text}{text && meta}
      </div>
    )
  } else inside = <div className="w-b">{over}{quote}{text}{meta}</div>
  return (
    <li className={`w-fila ${mine ? 'mio' : 'suyo'}${last ? ' ult' : ''}${first ? ' pri' : ''}${reactions.length ? ' con-reac' : ''}`} data-id={m.id}>
      <span className="w-resp" aria-hidden="true"><Ico n="reply" s={20} /></span>
      <div className="w-mueve">
        {inside}
        {reactions.length > 0 && <span className="w-reac" role="img" aria-label={`Reacciones: ${reactions.join(' ')}`}>{reactions[0] === reactions[1] ? reactions[0] : reactions.join('')}{reactions.length > 1 && <small>{reactions.length}</small>}</span>}
        {m.state === 'fallo' && (m.why || !m.attachments.length) && <button type="button" className="w-otra" onClick={() => chat.retry(m.id)}>{m.why ?? 'No se ha enviado.'} <b>Reintentar</b></button>}
        {/* Con el dedo se mantiene pulsado; con teclado o lector de pantalla, este botón, que solo se ve al enfocarlo */}
        {!m.deleted_at && <button type="button" className="w-opciones" aria-label="Opciones del mensaje" onClick={(e) => { e.currentTarget.focus(); onMenu(e.currentTarget.parentElement!, m.id) }}><Ico n="down" s={18} /></button>}
      </div>
    </li>
  )
}

function Quote({ m, chat, me, name, onGo }: { m?: Message; chat: Chat; me: string; name: string; onGo: (id: string) => void }) {
  if (!m) return <span className="w-cita"><span className="w-cita-t"><b>…</b><small>…</small></span></span>
  const [a] = m.attachments
  return (
    <button type="button" className="w-cita" onClick={() => { if (!m.deleted_at) onGo(m.id) }}>
      <span className="w-cita-t"><b>{m.sender_id === me ? 'Tú' : name}</b><small>{summary(m)}</small></span>
      {a && a.kind !== 'audio' && !expired(a) && <span className="w-cita-f"><Thumb a={a} {...chat.thumbOf(m, 0)} /></span>}
    </button>
  )
}
