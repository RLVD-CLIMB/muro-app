import type { ProblemListItem } from '../data/problems.ts'

export type ProblemFilter = {
  gradeMin?: number
  gradeMax?: number
  minStars?: number
  setterId?: string
  done?: 'mine' | 'notMine'
  sort: 'newest' | 'popular' | 'grade'
}

const SORTS = ['newest', 'popular', 'grade'] as const

function parseNumber(v: string | null): number | undefined {
  if (v === null || v.trim() === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

/** Lee los filtros de la URL. Los valores inválidos se ignoran. */
export function filterFromParams(p: URLSearchParams): ProblemFilter {
  const f: ProblemFilter = { sort: 'newest' }
  const gradeMin = parseNumber(p.get('gmin'))
  const gradeMax = parseNumber(p.get('gmax'))
  const minStars = parseNumber(p.get('stars'))
  const setterId = p.get('autor')
  const done = p.get('hechos')
  const sort = p.get('orden')
  if (gradeMin !== undefined) f.gradeMin = gradeMin
  if (gradeMax !== undefined) f.gradeMax = gradeMax
  if (minStars !== undefined) f.minStars = minStars
  if (setterId) f.setterId = setterId
  if (done === 'mine' || done === 'notMine') f.done = done
  if (sort && (SORTS as readonly string[]).includes(sort)) f.sort = sort as ProblemFilter['sort']
  return f
}

/** Escribe los filtros en la URL. El orden por defecto no se escribe. */
export function filterToParams(f: ProblemFilter): URLSearchParams {
  const p = new URLSearchParams()
  if (f.gradeMin !== undefined) p.set('gmin', String(f.gradeMin))
  if (f.gradeMax !== undefined) p.set('gmax', String(f.gradeMax))
  if (f.minStars !== undefined) p.set('stars', String(f.minStars))
  if (f.setterId) p.set('autor', f.setterId)
  if (f.done) p.set('hechos', f.done)
  if (f.sort !== 'newest') p.set('orden', f.sort)
  return p
}

/** Filtra y ordena la lista. El grado es el consenso si lo hay, o el del marcador. */
export function applyFilter(rows: ProblemListItem[], f: ProblemFilter, myAscents: Set<string>): ProblemListItem[] {
  const grade = (r: ProblemListItem) => r.consensus_grade ?? r.setter_grade
  const time = (r: ProblemListItem) => Date.parse(r.created_at)
  const newestFirst = (a: ProblemListItem, b: ProblemListItem) => time(b) - time(a)

  const kept = rows.filter((r) => {
    if (f.gradeMin !== undefined && grade(r) < f.gradeMin) return false
    if (f.gradeMax !== undefined && grade(r) > f.gradeMax) return false
    if (f.minStars !== undefined && (r.avg_stars ?? 0) < f.minStars) return false
    if (f.setterId !== undefined && r.setter_id !== f.setterId) return false
    if (f.done === 'mine' && !myAscents.has(r.id)) return false
    if (f.done === 'notMine' && myAscents.has(r.id)) return false
    return true
  })

  const compare: (a: ProblemListItem, b: ProblemListItem) => number =
    f.sort === 'popular' ? (a, b) => b.repeats - a.repeats || newestFirst(a, b)
    : f.sort === 'grade' ? (a, b) => grade(a) - grade(b) || newestFirst(a, b)
    : newestFirst
  return kept.sort(compare)
}
