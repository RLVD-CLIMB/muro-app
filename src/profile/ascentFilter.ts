import type { MyAscent } from '../data/ascents.ts'

export type AscentFilter = {
  /** AAAA-MM-DD, incluido */
  from?: string
  /** AAAA-MM-DD, incluido */
  to?: string
  gradeMin?: number
  gradeMax?: number
}

/** Las ascensiones que cumplen todos los filtros puestos (los que no se ponen no limitan) */
export function filterAscents<T extends Pick<MyAscent, 'climbedOn' | 'grade'>>(rows: T[], f: AscentFilter): T[] {
  return rows.filter((r) =>
    (!f.from || r.climbedOn >= f.from) && (!f.to || r.climbedOn <= f.to)
    && (f.gradeMin === undefined || r.grade >= f.gradeMin) && (f.gradeMax === undefined || r.grade <= f.gradeMax))
}

/** Lo que suman: ascensiones, bloques distintos y estrellas de media (null si no hay ninguna) */
export function totals(rows: Pick<MyAscent, 'problemId' | 'stars'>[]): { count: number; blocks: number; stars: number | null } {
  return {
    count: rows.length,
    blocks: new Set(rows.map((r) => r.problemId)).size,
    stars: rows.length ? rows.reduce((sum, r) => sum + r.stars, 0) / rows.length : null,
  }
}
