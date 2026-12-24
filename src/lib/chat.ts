// El chat entre entrenador y cliente: cómo se ordena, cómo se resume y qué se puede hacer con cada mensaje.

export type Attachment = {
  path: string; kind: 'image' | 'video' | 'audio'; w?: number; h?: number; seconds?: number; poster?: string
  /** Cuándo se borra. null = guardado; sin dato = de antes, no caduca */
  until?: string | null
  peaks?: number[]
  /** De qué ejercicio es: se copia al enviarlo, para que siga diciéndolo si el plan cambia */
  about?: { exercise_id?: string; name: string; detail?: string }
}
export type Message = {
  id: string; coach_id: string; client_id: string; sender_id: string; session_log_id: string | null; body: string; attachments: Attachment[]; created_at: string
  /** A cuál responde y, si comenta un vídeo, en qué segundo */
  reply_to: string | null; at_second: number | null
  edited_at: string | null; deleted_at: string | null; coach_reaction: string | null; client_reaction: string | null
}

export const REACTIONS = ['👍', '💪', '🔥', '❤️', '😂', '👏']
const EDIT_MS = 15 * 60_000
const GROUP_MS = 10 * 60_000

const DATE = (at: string | number) => new Date(at).toLocaleDateString('sv-SE')
const hour = (at: string | number) => new Date(at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
export const messageTime = (m: Message) => hour(m.created_at)
export const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** «Hoy», «Ayer», «Viernes» o «5 ene». `short` es para la lista: hoy, la hora. */
export function dayLabel(at: string, now = Date.now(), short = false): string {
  const days = Math.round((Date.parse(DATE(now)) - Date.parse(DATE(at))) / 86_400_000)
  if (days <= 0) return short ? hour(at) : 'Hoy'
  if (days === 1) return 'Ayer'
  const d = new Date(at)
  if (days < 7) { const w = d.toLocaleDateString('es-ES', { weekday: 'long' }); return w[0]!.toUpperCase() + w.slice(1) }
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  return `${d.getDate()} ${d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}${sameYear ? '' : ` ${d.getFullYear()}`}`
}

/** El texto sin los caracteres invisibles que la base no admite: vienen pegados con algunos teléfonos y direcciones. */
export const plain = (t: string) => t.replace(/(?![\t\n])[\p{Cc}\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').trim()

export type Row = { t: 'day'; at: string } | { t: 'unread'; n: number } | { t: 'msg'; m: Message; first: boolean; last: boolean }
/** La conversación en orden, con sus días y la marca de «sin leer». `readAt`: hasta dónde había leído; null = nunca.
    `until`: lo último que había al abrirla; lo que llega después ya se está viendo. */
export function rows(list: Message[], me: string, readAt: string | null, until?: string): Row[] {
  const seen = readAt === null ? -Infinity : Date.parse(readAt)
  const end = until ? Date.parse(until) : Infinity
  const unread = list.filter((m) => m.sender_id !== me && !m.deleted_at && Date.parse(m.created_at) > seen && Date.parse(m.created_at) <= end)
  const together = (a?: Message, b?: Message) => Boolean(a && b && a.sender_id === b.sender_id && DATE(a.created_at) === DATE(b.created_at)
    && Date.parse(b.created_at) - Date.parse(a.created_at) < GROUP_MS && b !== unread[0])
  return list.flatMap((m, i) => {
    const before = list[i - 1], out: Row[] = []
    if (!before || DATE(before.created_at) !== DATE(m.created_at)) out.push({ t: 'day', at: m.created_at })
    if (m === unread[0]) out.push({ t: 'unread', n: unread.length })
    return [...out, { t: 'msg', m, first: !together(before, m), last: !together(m, list[i + 1]) }]
  })
}

export const expired = (a: Attachment, now = Date.now()) => Boolean(a.until && Date.parse(a.until) < now)

/** El mensaje en una línea: para la lista, las citas y los lectores de pantalla. */
export function summary(m: Message): string {
  if (m.deleted_at) return 'Mensaje eliminado'
  if (m.body) return m.at_second === null ? m.body : `En el vídeo: ${m.body}`
  const [a] = m.attachments
  if (a?.kind === 'audio') return `Nota de voz · ${minutes(a.seconds ?? 0)}`
  if (a?.kind === 'video') return a.about?.name ?? 'Vídeo'
  return m.attachments.length > 1 ? `${m.attachments.length} fotos` : 'Foto'
}

/** Lo que se envía de una vez: las fotos van juntas y cada vídeo es su propio mensaje, para poder comentarlo. El texto va en el último. */
export function byMessage<T extends { meta: Pick<Attachment, 'kind'> }>(files: T[], body: string): { files: T[]; body: string }[] {
  const photos = files.filter((f) => f.meta.kind === 'image')
  const groups = [...(photos.length ? [photos] : []), ...files.filter((f) => f.meta.kind === 'video').map((f) => [f])]
  return groups.map((g, i) => ({ files: g, body: i === groups.length - 1 ? body : '' }))
}

export type Action = 'reply' | 'analyse' | 'copy' | 'edit' | 'keep' | 'delete'
export function actionsFor(m: Message, me: string, readOnly: boolean, now = Date.now()): Action[] {
  if (m.deleted_at) return []
  const mine = m.sender_id === me && !readOnly
  const video = m.attachments.find((a) => a.kind === 'video' && !expired(a, now))
  const can: Record<Action, boolean> = {
    reply: !readOnly,
    analyse: Boolean(video),
    copy: Boolean(m.body),
    edit: mine && Boolean(m.body) && !m.attachments.length && m.at_second === null && now - Date.parse(m.created_at) < EDIT_MS,
    keep: video?.until !== undefined,
    delete: mine,
  }
  return (Object.keys(can) as Action[]).filter((k) => can[k])
}

/** Lo comentado en un vídeo, segundo a segundo. */
export const commentsOf = (list: Message[], videoId: string) =>
  list.filter((m) => m.reply_to === videoId && m.at_second !== null && !m.deleted_at).sort((a, b) => a.at_second! - b.at_second!)
