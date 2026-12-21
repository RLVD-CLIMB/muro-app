/** Una ascensión, con el grado del bloque (el de consenso si lo hay). */
export type Climb = { problemId: string; climbedOn: string; problemGrade: number }

/** La escala de la gráfica: un punto por semana, por mes o por año */
export type Unit = 'week' | 'month' | 'year'

/** Un punto de la gráfica (se llama Month de cuando solo había meses) */
export type Month = {
  /** Mes: AAAA-MM. Semana: AAAA-MM-DD del lunes. Año: AAAA */
  month: string
  max: number | null
  /** Media de los 5 bloques más duros del mes (índice de grado, sin redondear) */
  top: number | null
  count: number
}

const RECENT_DAYS = 90

/** Los grados de los bloques distintos: repetir un bloque no sube el nivel. */
function grades(climbs: Climb[]): number[] {
  return [...new Map(climbs.map((c) => [c.problemId, c.problemGrade])).values()].sort((a, b) => b - a)
}

const topAverage = (sorted: number[]) => {
  const best = sorted.slice(0, 5)
  return best.length ? best.reduce((s, g) => s + g, 0) / best.length : null
}

const DAY = 86_400_000
const days = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY)
/** Cada escala numera sus periodos seguidos y sabe ponerles nombre */
const SLOT: Record<Unit, { index: (iso: string) => number; key: (n: number) => string }> = {
  // El 1-1-1970 fue jueves: con +3 la semana empieza en lunes
  week: { index: (iso) => Math.floor((days(iso) + 3) / 7), key: (n) => new Date((n * 7 - 3) * DAY).toISOString().slice(0, 10) },
  month: { index: (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1, key: (n) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}` },
  year: { index: (iso) => Number(iso.slice(0, 4)), key: (n) => String(n) },
}

/** Un punto por periodo, desde la primera ascensión hasta hoy: todo el histórico. */
export function periodProgress(climbs: Climb[], today: string, unit: Unit): Month[] {
  if (!climbs.length) return []
  const { index, key } = SLOT[unit]
  const last = index(today)
  const first = Math.min(...climbs.map((c) => index(c.climbedOn)))
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => {
    const n = first + i
    const sorted = grades(climbs.filter((c) => index(c.climbedOn) === n))
    return { month: key(n), max: sorted[0] ?? null, top: topAverage(sorted), count: sorted.length }
  })
}

export const monthlyProgress = (climbs: Climb[], today: string): Month[] => periodProgress(climbs, today, 'month')

export function level(climbs: Climb[], today: string): { current: number | null; best: number | null; problems: number } {
  const since = new Date(Date.parse(today) - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10)
  const all = grades(climbs)
  return { current: topAverage(grades(climbs.filter((c) => c.climbedOn >= since))), best: all[0] ?? null, problems: all.length }
}

export function gradeCounts(climbs: Climb[]): { grade: number; count: number }[] {
  const out = new Map<number, number>()
  for (const g of grades(climbs)) out.set(g, (out.get(g) ?? 0) + 1)
  return [...out].map(([grade, count]) => ({ grade, count })).sort((a, b) => b.grade - a.grade)
}
