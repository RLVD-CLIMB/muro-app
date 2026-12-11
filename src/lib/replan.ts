import { addDays, mondayOf, type PlanBlock } from './training.ts'

/** Desde qué lunes se cambia el plan: esta semana, salvo que ya tenga algo hecho (entonces la siguiente). */
export function cutMonday(today: string, startDate: string, done: Iterable<string>): string {
  const now = mondayOf(today)
  const cut = [...done].some((d) => mondayOf(d) === now) ? addDays(now, 7) : now
  return cut > mondayOf(startDate) ? cut : mondayOf(startDate)
}

/** Parte el plan tras `keep` semanas: qué bloques se acortan o se borran, y qué queda por delante. */
export function splitBlocks(blocks: PlanBlock[], keep: number) {
  const shorten: { id: string; weeks: number }[] = []
  const drop: string[] = []
  const rest: { block: PlanBlock; weeks: number }[] = []
  let used = 0
  for (const block of [...blocks].sort((a, b) => a.position - b.position)) {
    const left = Math.max(0, Math.min(block.weeks, keep - used))
    used += block.weeks
    if (left === 0) drop.push(block.id)
    else if (left < block.weeks) shorten.push({ id: block.id, weeks: left })
    if (left < block.weeks) rest.push({ block, weeks: block.weeks - left })
  }
  return { shorten, drop, rest }
}

/** Reparte las sesiones de una semana en los días elegidos: sobran las últimas, y si faltan se repiten. */
export function remapDays<T extends { weekday: number }>(sessions: T[], days: number[]): (T & { weekday: number })[] {
  const list = [...sessions].sort((a, b) => a.weekday - b.weekday)
  if (list.length === 0) return []
  return [...days].sort((a, b) => a - b).map((weekday, i) => ({ ...list[i % list.length]!, weekday }))
}
