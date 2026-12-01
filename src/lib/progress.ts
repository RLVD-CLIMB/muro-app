/** Una ascensión, con el grado del bloque (el de consenso si lo hay). */
export type Climb = { problemId: string; climbedOn: string; problemGrade: number }

export type Month = {
  /** AAAA-MM */
  month: string
  max: number | null
  /** Media de los 5 bloques más duros del mes (índice de grado, sin redondear) */
  top: number | null
  count: number
}

const MONTHS = 12
const RECENT_DAYS = 90

/** Los grados de los bloques distintos: repetir un bloque no sube el nivel. */
function grades(climbs: Climb[]): number[] {
  return [...new Map(climbs.map((c) => [c.problemId, c.problemGrade])).values()].sort((a, b) => b - a)
}

const topAverage = (sorted: number[]) => {
  const best = sorted.slice(0, 5)
  return best.length ? best.reduce((s, g) => s + g, 0) / best.length : null
}

/** Un punto por mes, desde la primera ascensión (como mucho 12 meses) hasta hoy. */
export function monthlyProgress(climbs: Climb[], today: string): Month[] {
  if (!climbs.length) return []
  const index = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
  const last = index(today)
  const first = Math.max(last - MONTHS + 1, Math.min(...climbs.map((c) => index(c.climbedOn))))
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => {
    const n = first + i
    const sorted = grades(climbs.filter((c) => index(c.climbedOn) === n))
    return {
      month: `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`,
      max: sorted[0] ?? null,
      top: topAverage(sorted),
      count: sorted.length,
    }
  })
}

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
