import type { ProblemListItem } from '../data/problems.ts'
import { FONT_GRADES, gradeLabel } from '../lib/grades.ts'

export type ProblemFilter = {
  gradeMin?: number
  gradeMax?: number
  minStars?: number
  setterId?: string
  /** Lo que se escribe para buscar a un autor (mínimo tres letras: no sirve para sacar la lista de personas) */
  setterText?: string
  done?: 'mine' | 'notMine'
  feet?: 'free' | 'marked'
  sharing?: 'allowed' | 'forbidden'
  sort: 'newest' | 'popular' | 'grade' | 'gradeDesc'
  minRepeats?: number
  /** Semilla del modo aleatorio: manda sobre `sort` */
  random?: number
}

const SORTS = ['newest', 'popular', 'grade', 'gradeDesc'] as const

/** Un entero dentro del rango, o undefined */
function parseInteger(v: string | null, min: number, max: number): number | undefined {
  if (v === null || v.trim() === '') return undefined
  const n = Number(v)
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

/** Lee los filtros de la URL. Los valores inválidos se ignoran. */
export function filterFromParams(p: URLSearchParams): ProblemFilter {
  const f: ProblemFilter = { sort: 'newest' }
  const lastGrade = FONT_GRADES.length - 1
  const gradeMin = parseInteger(p.get('gmin'), 0, lastGrade)
  const gradeMax = parseInteger(p.get('gmax'), 0, lastGrade)
  const minStars = parseInteger(p.get('stars'), 1, 5)
  const setterId = p.get('autor')
  const done = p.get('hechos')
  const sort = p.get('orden')
  const feet = p.get('pies')
  const sharing = p.get('compartir')
  const minRepeats = parseInteger(p.get('rep'), 1, 1_000_000)
  const random = parseInteger(p.get('azar'), 1, 1_000_000)
  if (minRepeats !== undefined) f.minRepeats = minRepeats
  if (random !== undefined) f.random = random
  if (gradeMin !== undefined) f.gradeMin = gradeMin
  if (gradeMax !== undefined) f.gradeMax = gradeMax
  if (minStars !== undefined) f.minStars = minStars
  if (setterId) f.setterId = setterId
  const setterText = p.get('creador')?.trim()
  if (setterText && setterText.length >= 3) f.setterText = setterText
  if (feet === 'libres') f.feet = 'free'
  if (feet === 'marcados') f.feet = 'marked'
  if (sharing === 'si') f.sharing = 'allowed'
  if (sharing === 'no') f.sharing = 'forbidden'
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
  if (f.setterText) p.set('creador', f.setterText)
  if (f.done) p.set('hechos', f.done)
  if (f.feet) p.set('pies', f.feet === 'free' ? 'libres' : 'marcados')
  if (f.sharing) p.set('compartir', f.sharing === 'allowed' ? 'si' : 'no')
  if (f.sort !== 'newest') p.set('orden', f.sort)
  if (f.minRepeats !== undefined) p.set('rep', String(f.minRepeats))
  if (f.random !== undefined) p.set('azar', String(f.random))
  return p
}

/** El grado que se muestra, filtra y ordena: el consenso si lo hay, o el del marcador. */
export const problemGrade = (r: Pick<ProblemListItem, 'consensus_grade' | 'setter_grade'>) => r.consensus_grade ?? r.setter_grade

/** «7A · ★4.2 · 12 rep.» (sin valoraciones, «★–») */
export function problemSummary(r: ProblemListItem): string {
  const stars = r.avg_stars === null ? '–' : Number(r.avg_stars).toFixed(1).replace('.', ',')
  return `${gradeLabel(problemGrade(r))} · ★${stars} · ${r.repeats} rep.`
}

/** «★4.2 · 12 rep. · Marta» (sin valoraciones, «★–») */
export function problemMeta(r: ProblemListItem): string {
  const stars = r.avg_stars === null ? '–' : Number(r.avg_stars).toFixed(1).replace('.', ',')
  return `★ ${stars} · ${r.repeats} rep.${r.setterName ? ` · ${r.setterName}` : ''}`
}

const FILTER_KEYS = ['gmin', 'gmax', 'stars', 'autor', 'creador', 'hechos', 'orden', 'pies', 'compartir', 'rep', 'azar']

/** Cambia los filtros de una URL sin tocar el resto de sus parámetros. */
export function withFilter(current: URLSearchParams, f: ProblemFilter): URLSearchParams {
  const p = new URLSearchParams(current)
  for (const k of FILTER_KEYS) p.delete(k)
  for (const [k, v] of filterToParams(f)) p.set(k, v)
  return p
}

/** Un número fijo por semilla e id (FNV-1a): ordenar por él baraja sin repetir. */
function shuffleKey(seed: number, id: string): number {
  let h = 2166136261
  for (const c of `${seed}:${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}

/** Sin tildes ni mayúsculas, para buscar un nombre */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Filtra y ordena la lista. Los borradores nunca entran: la lista pinta los propios aparte. */
export function applyFilter(rows: ProblemListItem[], f: ProblemFilter, myAscents: ReadonlySet<string>): ProblemListItem[] {
  const time = (r: ProblemListItem) => Date.parse(r.created_at)
  const newestFirst = (a: ProblemListItem, b: ProblemListItem) => time(b) - time(a)

  const kept = rows.filter((r) => {
    if (r.is_draft) return false
    if (f.gradeMin !== undefined && problemGrade(r) < f.gradeMin) return false
    if (f.gradeMax !== undefined && problemGrade(r) > f.gradeMax) return false
    if (f.minStars !== undefined && (r.avg_stars ?? 0) < f.minStars) return false
    if (f.minRepeats !== undefined && r.repeats < f.minRepeats) return false
    if (f.setterId !== undefined && r.setter_id !== f.setterId) return false
    if (f.setterText && !plain(r.setterName).includes(plain(f.setterText))) return false
    if (f.done === 'mine' && !myAscents.has(r.id)) return false
    if (f.done === 'notMine' && myAscents.has(r.id)) return false
    if (f.feet && (r.feet_rule === 'free') !== (f.feet === 'free')) return false
    if (f.sharing && Boolean(r.no_sharing) !== (f.sharing === 'forbidden')) return false
    return true
  })

  const seed = f.random
  if (seed !== undefined) return kept.sort((a, b) => shuffleKey(seed, a.id) - shuffleKey(seed, b.id))

  const compare: (a: ProblemListItem, b: ProblemListItem) => number =
    f.sort === 'popular' ? (a, b) => b.repeats - a.repeats || newestFirst(a, b)
    : f.sort === 'grade' ? (a, b) => problemGrade(a) - problemGrade(b) || newestFirst(a, b)
    : f.sort === 'gradeDesc' ? (a, b) => problemGrade(b) - problemGrade(a) || newestFirst(a, b)
    : newestFirst
  return kept.sort(compare)
}
