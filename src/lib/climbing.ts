import { FONT_GRADES } from './grades.ts'
import { addDays } from './training.ts'

export const CLIMB_KINDS = { bloque: 'Bloque', deportiva: 'Deportiva', largos: 'Largos' } as const
export type ClimbKind = keyof typeof CLIMB_KINDS
/** Un bloque, una vía o un largo: grado (índice), pegues y si salió. */
export type ClimbItem = { g: number; a: number; s: boolean }
export type ClimbLog = { id: string; client_id: string; date: string; kind: ClimbKind; place: string; items: ClimbItem[] }
export const CLIMB_UNIT: Record<ClimbKind, [string, string]> = { bloque: ['bloque', 'bloques'], deportiva: ['vía', 'vías'], largos: ['largo', 'largos'] }

/** En bloque se escribe 6A; en cuerda, 6a. */
export const climbGrade = (kind: ClimbKind, g: number) => (kind === 'bloque' ? FONT_GRADES[g] : FONT_GRADES[g]?.toLowerCase()) ?? '?'

export function climbSummary(l: Pick<ClimbLog, 'kind' | 'items'>): string {
  const n = l.items.length
  const sent = l.items.filter((i) => i.s)
  const tries = l.items.reduce((t, i) => t + i.a, 0)
  return [
    `${n} ${CLIMB_UNIT[l.kind][n === 1 ? 0 : 1]}`,
    ...(l.kind === 'largos' ? [] : [`${tries} ${tries === 1 ? 'pegue' : 'pegues'}`]),
    sent.length ? `hasta ${climbGrade(l.kind, Math.max(...sent.map((i) => i.g)))}` : 'sin encadenar',
  ].join(' · ')
}

/** ¿Fue un fin de semana cargado? Los dos días, muchos pegues o muchos largos. `monday` es el lunes siguiente. */
export function heavyWeekend(logs: Pick<ClimbLog, 'date' | 'kind' | 'items'>[], monday: string): boolean {
  const weekend = logs.filter((l) => l.date === addDays(monday, -2) || l.date === addDays(monday, -1))
  const items = weekend.flatMap((l) => l.items.map((i) => (l.kind === 'largos' ? 2 : i.a)))
  return new Set(weekend.map((l) => l.date)).size === 2 || items.reduce((t, x) => t + x, 0) >= 15
}
