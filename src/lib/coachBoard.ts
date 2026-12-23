import { addDays, mondayOf, shortDate, type PlannedDay } from './training.ts'

export type BoardClient = {
  id: string; name: string; days: PlannedDay[]
  logs: { id: string; date: string; done: boolean; rpe: number | null; comment: string }[]
  plan?: { id: string; end: string }
}
/** `date`: el día que hay que abrir para resolverlo (la sesión saltada, o cuándo empieza el plan siguiente) */
export type Alert = { client: string; ref: string; text: string; date?: string }
export type Dot = 'ok' | 'skip' | 'pend' | ''
export type ClientRow = { week: Dot[]; done: number; of: number; attention?: { text: string; tone: 'bad' | 'acc' | 'warn' } }

const HURTS = /molest|dolor|doler|dol[ií]|duel[ea]|lesi[oó]n|pinchazo|un tir[oó]n|tirones/i
// Al acabar se pregunta por las molestias: a veces se contesta solo con el sitio («el codo derecho»)
const PLACE = /\b(codos?|hombros?|muñecas?|rodillas?|espalda|cuello|antebrazos?|el dedo)\b/i
const FINE = /\b(bien|mejor|buen[ao]?s?|genial|perfect[ao])\b/i
/** ¿El comentario habla de una molestia? «Sin molestias» no cuenta. */
export const hurts = (comment: string) => {
  const text = comment.replace(/\b(sin|ning[uú]na?)\s+(molestias?|dolor(es)?)\b/gi, '')
  return HURTS.test(text) || (PLACE.test(text) && !FINE.test(text))
}
const DAY = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const listed = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`)
const capital = (t: string) => t[0]!.toUpperCase() + t.slice(1)

/** Lo que el entrenador necesita ver de un vistazo. `seen` son los avisos ya quitados con ✓. */
export function coachBoard(clients: BoardClient[], unread: string[], today: string, seen: ReadonlySet<string> = new Set()) {
  const monday = mondayOf(today)
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const hard: Alert[] = []
  const skipped: Alert[] = []
  const ending: Alert[] = []
  const rows = new Map<string, ClientRow>()
  let trained = 0, todayCount = 0, done = 0, due = 0

  for (const c of clients) {
    const inWeek = c.days.filter((d) => week.includes(d.date))
    const late = inWeek.filter((d) => !d.done && d.date < today)
    due += inWeek.filter((d) => d.date <= today).length
    done += inWeek.filter((d) => d.done && d.date <= today).length
    todayCount += inWeek.filter((d) => d.date === today).length
    if (c.logs.some((l) => l.done && l.date >= monday)) trained++

    const mine: ClientRow = {
      week: week.map((day) => {
        const on = inWeek.filter((d) => d.date === day)
        if (on.length === 0) return ''
        return on.every((d) => d.done) ? 'ok' : day < today ? 'skip' : 'pend'
      }),
      done: inWeek.filter((d) => d.done).length,
      of: inWeek.length,
    }
    rows.set(c.id, mine)

    const bad = c.logs.filter((l) => l.done && l.date > addDays(today, -7) && ((l.rpe ?? 0) >= 8 || hurts(l.comment)))
      .sort((a, b) => b.date.localeCompare(a.date)).filter((l) => !seen.has(`hard:${l.id}`))
    if (bad[0]) {
      hard.push({ client: c.id, ref: `hard:${bad[0].id}`, text: [(bad[0].rpe ?? 0) >= 8 && 'Muy duro', bad[0].comment && `«${bad[0].comment}»`, shortDate(bad[0].date)].filter(Boolean).join(' · ') })
    }
    const skipRef = `skip:${c.id}:${monday}:${late.length}`
    if (late.length > 0 && !seen.has(skipRef)) {
      skipped.push({ client: c.id, ref: skipRef, text: `${capital(listed([...new Set(late.map((d) => DAY[week.indexOf(d.date)]!))]))} sin hacer`, date: late[0]!.date })
    }
    const endRef = `end:${c.id}:${c.plan?.id}`
    const soon = c.plan && c.plan.end >= today && c.plan.end <= addDays(today, 7)
    if (soon && !seen.has(endRef)) ending.push({ client: c.id, ref: endRef, text: `Acaba el ${shortDate(c.plan!.end)}`, date: addDays(c.plan!.end, 1) })

    mine.attention = hard.some((a) => a.client === c.id) ? { text: hurts(bad[0]!.comment) ? 'Molestia' : 'Muy duro', tone: 'bad' }
      : skipped.some((a) => a.client === c.id) ? { text: late.length === 1 ? '1 sesión saltada' : `${late.length} sesiones saltadas`, tone: 'bad' }
      : unread.includes(c.id) ? { text: 'Mensaje sin leer', tone: 'acc' }
      : soon ? { text: `Su plan acaba el ${shortDate(c.plan!.end)}`, tone: 'warn' } : undefined
  }

  const needing = new Set([...unread.filter((id) => rows.has(id)), ...hard, ...skipped, ...ending].map((x) => (typeof x === 'string' ? x : x.client)))
  return { hard, skipped, ending, rows, needing, trained, today: todayCount, compliance: due ? Math.round((done / due) * 100) : null }
}
