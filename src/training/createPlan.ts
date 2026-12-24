import { deletePlan, listExercises, saveBlock, savePlan, saveSession, saveSessionExercise } from '../data/training.ts'
import type { PlanSpec, SpecSession } from '../lib/onboarding.ts'
import { mondayOf } from '../lib/training.ts'

export const libraryIds = async () => new Map((await listExercises()).filter((x) => x.owner_id === null).map((x) => [x.name, x.id]))

export async function addSession(s: SpecSession, block_id: string, week: number | null, library: Map<string, string>) {
  const session = await saveSession({ block_id, week, weekday: s.weekday, position: 0, kind: s.kind, title: s.title })
  let n = 0
  for (const { name, section, ...e } of s.exercises) {
    const exercise_id = library.get(name)
    if (exercise_id) await saveSessionExercise({ ...e, session_id: session.id, position: n++, exercise_id, section: section ?? 'principal' })
  }
}

/** Crea un plan entero (bloques, sesiones y ejercicios de la biblioteca) desde esta semana. Devuelve su id. `draft`: nace como borrador. */
export async function createFromSpec(spec: PlanSpec, clientId: string | null, today: string, draft = false): Promise<string> {
  const library = await libraryIds()
  const plan = await savePlan({ name: spec.name, start_date: mondayOf(today), client_id: clientId, group_id: null, ...(draft && { is_draft: true }) })
  try {
    for (const [position, b] of spec.blocks.entries()) {
      const block = await saveBlock({ plan_id: plan.id, position, name: b.name, goal: b.goal, weeks: b.weeks, custom_weeks: (b.custom ?? []).map((c) => c.week) })
      for (const s of b.sessions) await addSession(s, block.id, null, library)
      for (const c of b.custom ?? []) for (const s of c.sessions) await addSession(s, block.id, c.week, library)
    }
  } catch (e) {
    await deletePlan(plan.id).catch(() => {}) // a medias no sirve
    throw e
  }
  return plan.id
}
