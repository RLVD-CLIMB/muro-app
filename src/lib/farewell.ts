import type { ProblemListItem } from '../data/problems.ts'
import type { GroupClimb } from './community.ts'

const DAYS = 14

/** Días hasta el último de la pared: 0, hoy; negativo, ya pasó. Fechas AAAA-MM-DD */
export const daysLeft = (endsOn: string, today: string) => Math.round((Date.parse(endsOn) - Date.parse(today)) / 86_400_000)

/** La despedida sale desde dos semanas antes hasta dos después */
export const isLeaving = (endsOn: string | null | undefined, today: string): endsOn is string =>
  Boolean(endsOn) && Math.abs(daysLeft(endsOn!, today)) <= DAYS

export function daysLeftText(endsOn: string, today: string): string {
  const n = daysLeft(endsOn, today)
  if (n === 0) return 'Hoy es el último día'
  if (n === 1) return 'Mañana es el último día'
  if (n > 0) return `Quedan ${n} días`
  return `Su último día fue el ${new Date(`${endsOn}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`
}

export type Highlight = { label: string; name: string; userId: string; n: number }

/** Quién más tiene de algo. Sin nadie, null */
function top(label: string, entries: { userId: string; name: string }[]): Highlight | null {
  const by = new Map<string, Highlight>()
  for (const e of entries) {
    const h = by.get(e.userId) ?? { label, name: e.name, userId: e.userId, n: 0 }
    h.n++
    by.set(e.userId, h)
  }
  return [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'es'))[0] ?? null
}

/** El resumen de una pared. Destaca a unos pocos y no lista a nadie más; quien se oculta en el ranking no sale. */
export function farewell(problems: ProblemListItem[], climbs: GroupClimb[], userId: string) {
  const list = problems.filter((p) => !p.is_draft)
  const rank = (a: ProblemListItem, b: ProblemListItem) =>
    Number(b.avg_stars ?? 0) - Number(a.avg_stars ?? 0) || b.repeats - a.repeats || a.name.localeCompare(b.name, 'es')
  const mine = climbs.filter((c) => c.userId === userId)
  const done = new Set(mine.map((c) => c.problemId))
  const seen = climbs.filter((c) => !c.hidden)
  // Bloques distintos: repetir el mismo no cuenta
  const distinct = [...new Map(seen.map((c) => [`${c.userId} ${c.problemId}`, c])).values()]
  const flash = [...new Map(seen.filter((c) => c.attempts === 1).map((c) => [`${c.userId} ${c.problemId}`, c])).values()]
  return {
    blocks: list.length,
    repeats: climbs.length,
    chances: list.filter((p) => !done.has(p.id)).sort(rank),
    best: list.filter((p) => p.avg_stars !== null).sort(rank).slice(0, 5),
    mine: {
      done: done.size,
      flash: new Set(mine.filter((c) => c.attempts === 1).map((c) => c.problemId)).size,
      set: list.filter((p) => p.setter_id === userId).length,
    },
    highlights: [
      top('Más bloques hechos', distinct),
      top('Más veces a la primera', flash),
      top('Más bloques creados', list.map((p) => ({ userId: p.setter_id, name: p.setterName }))),
    ].filter((h) => h !== null),
  }
}
