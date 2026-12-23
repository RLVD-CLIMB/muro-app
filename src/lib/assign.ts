import type { Plan } from '../data/training.ts'
import { addDays, mondayOf, planEnd, type PlanBlock } from './training.ts'

/** Cuándo empieza lo que se asigna: al acabar lo que tenga cada uno, el lunes que viene u otra fecha. */
export type Start = 'acabar' | 'lunes' | { date: string }
export type BlockOf = PlanBlock & { plan_id: string }

/** El último día del último plan. */
export function lastEnd(plans: Plan[], blocks: BlockOf[]): string | null {
  return plans.map((p) => planEnd(p, blocks.filter((b) => b.plan_id === p.id))).sort().at(-1) ?? null
}

/** Siempre un lunes: los planes van por semanas enteras. */
export function startOn(when: Start, end: string | null, today: string): string {
  if (typeof when === 'object') return mondayOf(when.date)
  const next = addDays(mondayOf(today), 7)
  const after = when === 'acabar' && end ? addDays(mondayOf(end), 7) : next
  return after > next ? after : next
}

export const overlaps = (end: string | null, start: string): boolean => end !== null && end >= start
