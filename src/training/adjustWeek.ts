import { deleteSession, saveSessionLog, type PlanDetail, type SessionLog } from '../data/training.ts'
import { sessionFor, weekendChanges, type Answers, type WeekendChoice } from '../lib/onboarding.ts'
import type { PlannedDay } from '../lib/training.ts'
import { addSession, libraryIds } from './createPlan.ts'
import { retouchWeek } from './editWeek.ts'

/** Cambia solo esta semana según la roca. No toca lo ya hecho. */
export async function adjustWeek(detail: PlanDetail, week: PlannedDay, logs: SessionLog[], answers: Answers, choice: WeekendChoice | 'suave', today: number) {
  const { block, blockWeek, planWeek } = week
  let sessions: { id: string; weekday: number }[]
  if (block.custom_weeks.includes(blockWeek)) {
    sessions = detail.sessions.filter((s) => s.block_id === block.id && s.week === blockWeek)
  } else {
    const old = detail.sessions.filter((s) => s.block_id === block.id && s.week === null)
    sessions = await retouchWeek(detail, block, blockWeek)
    // La semana retocada son copias: lo apuntado tiene que pasar a ellas o dejaría de salir como hecho
    for (const log of logs) {
      const i = old.findIndex((s) => s.id === log.plan_session_id)
      if (i >= 0 && log.week === planWeek) {
        const { plan_id, week, scheduled_date, date, done, rpe, comment } = log
        await saveSessionLog({ plan_id, week, scheduled_date, date, done, rpe, comment, plan_session_id: sessions[i]!.id }, log.id)
      }
    }
  }
  const done = new Set(logs.filter((l) => l.week === planWeek && l.done).map((l) => l.plan_session_id))
  const doneDays = new Set(detail.sessions.filter((s) => done.has(s.id)).map((s) => s.weekday))
  const library = await libraryIds()
  for (const [weekday, kind] of weekendChanges(choice)) {
    if (weekday < today || doneDays.has(weekday)) continue
    const there = sessions.filter((s) => s.weekday === weekday)
    // Un día de descanso sigue siéndolo; solo «no salgo» añade una sesión donde no había
    if (choice === 'no' ? there.length > 0 : there.length === 0) continue
    for (const s of there) await deleteSession(s.id)
    if (kind) await addSession(sessionFor(kind, answers, weekday), block.id, blockWeek, library)
  }
}
