import { pointsFor, type GradePoints } from './league.ts'
/** Una ascensión de cualquiera del grupo, con lo del bloque que cuenta para ranking y retos. */
export type GroupClimb = {
  userId: string
  name: string
  /** No quiere salir en el ranking */
  hidden: boolean
  problemId: string
  /** La pared del bloque, para filtrar por sitio */
  versionId?: string
  /** AAAA-MM-DD */
  climbedOn: string
  createdAt: string
  /** El del bloque: consenso si lo hay */
  grade: number
  setterId: string
  noSharing: boolean
  /** 1 = a la primera; sin dato en las antiguas */
  attempts?: number | null
}

export type RankRow = { userId: string; name: string; count: number; best: number }

function byUser(climbs: GroupClimb[]): Map<string, GroupClimb[]> {
  const out = new Map<string, GroupClimb[]>()
  for (const c of climbs) out.set(c.userId, [...(out.get(c.userId) ?? []), c])
  return out
}

const distinct = (climbs: GroupClimb[]) => [...new Map(climbs.map((c) => [c.problemId, c])).values()]

/** Las dos listas del ranking: por bloques distintos y por el grado más duro. */
export function ranking(climbs: GroupClimb[]): { byCount: RankRow[]; byGrade: RankRow[] } {
  const rows = [...byUser(climbs.filter((c) => !c.hidden)).values()].map((mine) => ({
    userId: mine[0]!.userId,
    name: mine[0]!.name,
    count: distinct(mine).length,
    best: Math.max(...mine.map((c) => c.grade)),
  }))
  const name = (a: RankRow, b: RankRow) => a.name.localeCompare(b.name, 'es')
  return {
    byCount: [...rows].sort((a, b) => b.count - a.count || b.best - a.best || name(a, b)),
    byGrade: [...rows].sort((a, b) => b.best - a.best || b.count - a.count || name(a, b)),
  }
}

const KING_DAYS = 90
const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10)

/** Quien más veces ha hecho un bloque en 90 días; en empate, quien llegó antes a esa cifra. */
export function king(climbs: Pick<GroupClimb, 'userId' | 'name' | 'hidden' | 'climbedOn' | 'createdAt'>[], today: string) {
  const since = addDays(today, -KING_DAYS)
  const recent = climbs.filter((c) => !c.hidden && c.climbedOn >= since)
    .sort((a, b) => a.climbedOn.localeCompare(b.climbedOn) || a.createdAt.localeCompare(b.createdAt))
  const times = new Map<string, number>()
  let best: { userId: string; name: string; times: number } | null = null
  for (const c of recent) {
    const n = (times.get(c.userId) ?? 0) + 1
    times.set(c.userId, n)
    if (!best || n > best.times) best = { userId: c.userId, name: c.name, times: n }
  }
  return best
}

/** En cuántos bloques es rey `userId` ahora mismo (los 90 días de cada bloque, como en su detalle) */
export function kingCount(climbs: GroupClimb[], userId: string, today: string): number {
  const byProblem = new Map<string, GroupClimb[]>()
  for (const c of climbs) byProblem.set(c.problemId, [...(byProblem.get(c.problemId) ?? []), c])
  return [...byProblem.values()].filter((group) => king(group, today)?.userId === userId).length
}

export const PERIODS = ['week', 'month', 'quarter', 'half', 'year'] as const
export type Period = (typeof PERIODS)[number]
export const PERIOD_NAME: Record<Period, string> = {
  week: 'Semanal', month: 'Mensual', quarter: 'Trimestral', half: 'Semestral', year: 'Anual',
}

const iso = (y: number, month: number, day: number) => new Date(Date.UTC(y, month, day)).toISOString().slice(0, 10)

export function periodRange(period: Period, today: string): { from: string; to: string } {
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7)) - 1
  if (period === 'week') {
    // Lunes = 0
    const from = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))
    return { from, to: addDays(from, 6) }
  }
  const length = { month: 1, quarter: 3, half: 6, year: 12 }[period]
  const start = m - (m % length)
  return { from: iso(y, start, 1), to: iso(y, start + length, 0) }
}

export const METRICS = {
  bloques: { name: 'Bloques', unit: 'bloques', from: 'week', targets: [3, 10, 25, 50, 100] },
  grado: { name: 'Bloques de un grado o más', unit: 'bloques', from: 'week', targets: [1, 5, 12, 25, 50] },
  dias: { name: 'Días escalados', unit: 'días', from: 'week', targets: [2, 8, 24, 48, 96] },
  nuevos: { name: 'Bloques nuevos', unit: 'bloques nuevos', from: 'week', targets: [2, 8, 20, 40, 80] },
  escalera: { name: 'Escalera de grados', unit: 'escalones', from: 'week', targets: [2, 3, 4, 5, 6] },
  equipar: { name: 'Equipar bloques', unit: 'bloques creados', from: 'week', targets: [1, 2, 6, 12, 24] },
  autores: { name: 'Autores distintos', unit: 'autores', from: 'week', targets: [2, 3, 4, 5, 6] },
  estilo: { name: 'Prohibido compartir', unit: 'bloques', from: 'week', targets: [1, 5, 12, 25, 50] },
  puntos: { name: 'Puntos', unit: 'puntos', from: 'week', targets: [40, 150, 450, 900, 1800] },
  constancia: { name: 'Semanas seguidas', unit: 'semanas', from: 'month', targets: [1, 4, 10, 20, 40] },
  maximo: { name: 'Superar tu máximo', unit: 'grado nuevo', from: 'quarter', targets: [1, 1, 1, 1, 1] },
} as const satisfies Record<string, { name: string; unit: string; from: Period; targets: readonly number[] }>

export type Metric = keyof typeof METRICS
export type Challenge = {
  metric: Metric
  target: number
  /** Para «grado» y «escalera»: desde qué grado */
  grade?: number
}

export const metricsFor = (period: Period) =>
  (Object.keys(METRICS) as Metric[]).filter((m) => PERIODS.indexOf(period) >= PERIODS.indexOf(METRICS[m].from))

export const suggestedTarget = (metric: Metric, period: Period) => METRICS[metric].targets[PERIODS.indexOf(period)]!

/** Lunes de la semana de una fecha */
const monday = (date: string) => periodRange('week', date).from

export function longestStreak(dates: string[]): number {
  const weeks = [...new Set(dates.map(monday))].sort()
  let best = 0
  let run = 0
  weeks.forEach((w, i) => {
    run = i && addDays(weeks[i - 1]!, 7) === w ? run + 1 : 1
    best = Math.max(best, run)
  })
  return best
}

/** Cuánto lleva alguien de un reto. `mine` son todas sus ascensiones; `sets`, cuándo creó sus bloques. */
export function challengeProgress(
  challenge: Challenge, mine: GroupClimb[], sets: string[], range: { from: string; to: string }, points: GradePoints = {},
): number {
  const inRange = (date: string) => date >= range.from && date <= range.to
  const now = mine.filter((c) => inRange(c.climbedOn))
  const blocks = distinct(now)
  const before = mine.filter((c) => c.climbedOn < range.from)
  const from = challenge.grade ?? 0
  switch (challenge.metric) {
    case 'bloques': return blocks.length
    case 'grado': return blocks.filter((c) => c.grade >= from).length
    case 'dias': return new Set(now.map((c) => c.climbedOn)).size
    case 'nuevos': {
      const old = new Set(before.map((c) => c.problemId))
      return blocks.filter((c) => !old.has(c.problemId)).length
    }
    case 'escalera': {
      const done = new Set(blocks.map((c) => c.grade))
      let n = 0
      while (n < challenge.target && done.has(from + n)) n++
      return n
    }
    case 'equipar': return sets.filter((s) => inRange(s.slice(0, 10))).length
    case 'autores': return new Set(blocks.map((c) => c.setterId)).size
    case 'estilo': return blocks.filter((c) => c.noSharing).length
    case 'puntos': return blocks.reduce((sum, c) => sum + pointsFor(c.grade, points), 0)
    case 'constancia': return longestStreak(now.map((c) => c.climbedOn))
    case 'maximo': {
      if (!before.length) return 0
      const record = Math.max(...before.map((c) => c.grade))
      return now.some((c) => c.grade > record) ? 1 : 0
    }
  }
}
