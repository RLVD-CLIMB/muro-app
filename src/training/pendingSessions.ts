// Una sesión de entreno hecha sin cobertura
import { cacheOwner } from '../data/offlineCache.ts'
import { pendingQueue } from '../data/pendingQueue.ts'
import { deleteSessionMarks, getAthlete, getPlan, saveDoneSession, saveExerciseLog, type ExerciseLog, type SessionLog, type SessionLogInput } from '../data/training.ts'
import { applyOpinions, type Said } from './applyOpinions.ts'

export type PendingSession = {
  log: SessionLogInput
  /** Con su id puesto por el móvil: si llegaron pero se perdió la respuesta, reenviarlas no las duplica */
  marks: Omit<ExerciseLog, 'client_id' | 'session_log_id'>[]
  /** Lo que no va bien del plan que preparó la app */
  said?: Said[]
}

const code = (e: unknown) => (e as { cause?: { code?: string } }).cause?.code
const keyOf = (l: Pick<SessionLog, 'plan_session_id' | 'week'>) => `${l.plan_session_id}|${l.week}`

async function saveMark(m: Omit<ExerciseLog, 'client_id'>): Promise<void> {
  try {
    await saveExerciseLog(m)
  } catch (e) {
    if (code(e) === '23505') return // ya había llegado
    // El ejercicio ya no está en el plan: la marca vale igual
    if (code(e) === '23503' && m.session_exercise_id) return saveMark({ ...m, session_exercise_id: null })
    throw e
  }
}

export const pendingSessions = pendingQueue<PendingSession>('spraywall-sesiones', (p) => keyOf(p.log), async ({ log, marks, said }) => {
  const { id } = await saveDoneSession(log).catch((e: unknown) => {
    // El entrenador ha quitado esa sesión, o el plan: lo entrenado se guarda suelto
    if (!log.done || !log.plan_session_id || !['23503', '42501'].includes(code(e) ?? '')) throw e
    return saveDoneSession({ ...log, plan_id: null, plan_session_id: null })
  })
  await deleteSessionMarks(id)
  // Las marcas no dependen unas de otras: se mandan a la vez, no una tras otra
  await Promise.all(marks.map((m) => saveMark({ ...m, session_log_id: id })))
  if (!said?.length) return
  // Al final, para no quitar un ejercicio que aún se está apuntando
  const [detail, athlete] = await Promise.all([getPlan(log.plan_id!), getAthlete()])
  if (detail && athlete?.planId === detail.plan.id) await applyOpinions(detail, athlete, said)
})

/** Lo guardado de una persona con lo que aún no se ha podido enviar puesto encima. */
export function withPending(clientId: string, logs: SessionLog[], marks: ExerciseLog[]) {
  for (const p of clientId === cacheOwner() ? pendingSessions.list() : []) {
    const id = logs.find((l) => keyOf(l) === keyOf(p.log))?.id ?? keyOf(p.log)
    logs = [...logs.filter((l) => l.id !== id), { rpe: null, comment: '', ...p.log, id }]
    marks = [...marks.filter((m) => m.session_log_id !== id), ...p.marks.map((m) => ({ ...m, client_id: clientId, session_log_id: id }))]
  }
  return { logs, marks }
}
