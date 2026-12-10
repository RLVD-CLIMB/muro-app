import { deletePlan, listExercises, saveBlock, savePlan, saveSession, saveSessionExercise } from '../data/training.ts'
import type { PlanSpec } from '../lib/onboarding.ts'
import { mondayOf } from '../lib/training.ts'

/** Crea un plan entero (bloques, sesiones y ejercicios de la biblioteca) desde esta semana. Devuelve su id. */
export async function createFromSpec(spec: PlanSpec, clientId: string | null, today: string): Promise<string> {
  const library = new Map((await listExercises()).filter((x) => x.owner_id === null).map((x) => [x.name, x.id]))
  const plan = await savePlan({ name: spec.name, start_date: mondayOf(today), client_id: clientId, group_id: null })
  try {
    for (const [position, b] of spec.blocks.entries()) {
      const block = await saveBlock({ plan_id: plan.id, position, name: b.name, goal: b.goal, weeks: b.weeks })
      for (const s of b.sessions) {
        const session = await saveSession({ block_id: block.id, week: null, weekday: s.weekday, position: 0, kind: s.kind, title: s.title })
        let n = 0
        for (const { name, section, ...e } of s.exercises) {
          const exercise_id = library.get(name)
          if (exercise_id) await saveSessionExercise({ ...e, session_id: session.id, position: n++, exercise_id, section: section ?? 'principal' })
        }
      }
    }
  } catch (e) {
    await deletePlan(plan.id).catch(() => {}) // a medias no sirve
    throw e
  }
  return plan.id
}
