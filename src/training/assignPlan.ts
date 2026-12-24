import { copyPlan, deletePlan, removeFromGroup } from '../data/training.ts'
import { templatePlan, type Template } from '../lib/onboarding.ts'
import { createFromSpec } from './createPlan.ts'

export type Source = { plan: string } | { template: Template }
/** `leaves`: el grupo del que sale, para no quedarse con el plan del grupo y el suyo. */
export type Target = { client: string; leaves?: string } | { group: string }

/** Una copia para cada uno. Lo que falla no deja nada a medias y se dice con quién ha sido. */
export async function assignPlan(source: Source, to: { target: Target; start: string }[], today: string) {
  const done: Target[] = [], failed: Target[] = []
  // Una plantilla de la app se crea una vez, sin dueño, y se copia: nadie ve un plan a medio hacer
  let plan: string
  try {
    plan = 'plan' in source ? source.plan : await createFromSpec(templatePlan(source.template), null, today)
  } catch {
    return { done, failed: to.map((x) => x.target) }
  }
  for (const { target, start } of to) {
    let copy: string | undefined
    try {
      copy = await copyPlan(plan, 'group' in target ? { group: target.group } : { client: target.client }, start)
      if ('client' in target && target.leaves) await removeFromGroup(target.leaves, target.client)
      done.push(target)
    } catch {
      if (copy) await deletePlan(copy).catch(() => {})
      failed.push(target)
    }
  }
  if ('template' in source) await deletePlan(plan).catch(() => {})
  return { done, failed }
}
