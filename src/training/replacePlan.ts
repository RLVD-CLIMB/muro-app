import { deleteBlock, deletePlan, saveAthlete, saveBlock, savePlan, type Athlete, type PlanDetail } from '../data/training.ts'
import { assess } from '../lib/onboarding.ts'
import { remapDays, splitBlocks } from '../lib/replan.ts'
import { mondayOf } from '../lib/training.ts'
import { createFromSpec } from './createPlan.ts'
import { copySession } from './editWeek.ts'

const weeksBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / (7 * 86400000))

/** Acaba el plan viejo donde empieza el nuevo: lo ya entrenado se conserva. */
async function endAt(detail: PlanDetail, cut: string) {
  const keep = weeksBetween(mondayOf(detail.plan.start_date), cut)
  if (keep <= 0) return deletePlan(detail.plan.id)
  const { shorten, drop } = splitBlocks(detail.blocks, keep)
  for (const b of shorten) await saveBlock({ weeks: b.weeks }, b.id)
  for (const id of drop) await deleteBlock(id)
}

/** Sin recalcular: lo que quedaba del plan, con las mismas sesiones en otros días. */
export async function moveDays(detail: PlanDetail, me: string, cut: string, days: number[]) {
  const { rest } = splitBlocks(detail.blocks, weeksBetween(mondayOf(detail.plan.start_date), cut))
  if (rest.length === 0) return
  const plan = await savePlan({ name: detail.plan.name, start_date: cut, client_id: me, group_id: null })
  try {
    for (const [position, { block, weeks }] of rest.entries()) {
      const copy = await saveBlock({ plan_id: plan.id, position, name: block.name, goal: block.goal, weeks, color: block.color })
      const week = detail.sessions.filter((s) => s.block_id === block.id && s.week === null)
      // La descarga sigue teniendo las sesiones que tenía, no una por cada día
      for (const s of remapDays(week, block.goal === 'descarga' ? days.slice(0, week.length) : days)) {
        await copySession(detail, { ...s, position: 0 }, copy.id, null, block.weeks - weeks)
      }
    }
  } catch (e) {
    await deletePlan(plan.id).catch(() => {}) // a medias no sirve; el viejo sigue entero
    throw e
  }
  await endAt(detail, cut)
  return plan.id
}

/** Rehace el plan con las respuestas guardadas (y lo que haya cambiado) a partir de `cut`. */
export async function rebuild(detail: PlanDetail, me: string, cut: string, athlete: Athlete) {
  const id = await createFromSpec(assess(athlete.answers).plan, me, cut)
  await saveAthlete({ ...athlete, planId: id })
  await endAt(detail, cut)
  return id
}
