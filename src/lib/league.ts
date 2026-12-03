import type { GroupClimb } from './community.ts'
import { FONT_GRADES } from './grades.ts'

const GRADE_6A = 4

/** Puntos por grado que fija el administrador; el que falte vale lo de partida */
export type GradePoints = Readonly<Record<number, number>>

/** De partida: 10 puntos hasta 6A y 2 más por cada grado por encima */
export const defaultPoints = (grade: number) => 10 + 2 * Math.max(0, grade - GRADE_6A)

export const DEFAULT_POINTS: GradePoints = Object.fromEntries(FONT_GRADES.map((_, g) => [g, defaultPoints(g)]))

export const pointsFor = (grade: number, table: GradePoints = {}) => table[grade] ?? defaultPoints(grade)

export type LeagueRow = { userId: string; name: string; points: number }

/** Cada bloque distinto del mes suma sus puntos una vez; los que se ocultan no salen */
export function league(climbs: GroupClimb[], table: GradePoints = {}): LeagueRow[] {
  const by = new Map<string, LeagueRow & { seen: Set<string> }>()
  for (const c of climbs) {
    if (c.hidden) continue
    const r = by.get(c.userId) ?? { userId: c.userId, name: c.name, seen: new Set(), points: 0 }
    if (!r.seen.has(c.problemId)) { r.seen.add(c.problemId); r.points += pointsFor(c.grade, table) }
    by.set(c.userId, r)
  }
  return [...by.values()].map(({ userId, name, points }) => ({ userId, name, points }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'es'))
}
