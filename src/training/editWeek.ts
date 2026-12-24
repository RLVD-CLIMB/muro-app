import { deleteSession, saveBlock, saveSession, saveSessionExercise, type PlanDetail } from '../data/training.ts'
import { inWeek, type PlanBlock } from '../lib/training.ts'

type Session = PlanDetail['sessions'][number]

/**
 * Copia una sesión con sus ejercicios. A una semana concreta va la carga que toca en ella; a la semana tipo, la carga
 * y su subida. `done`: semanas de la fase ya pasadas, para seguir por la carga que tocaba al partir un plan.
 */
export async function copySession(detail: PlanDetail, from: Pick<Session, 'weekday' | 'position' | 'kind' | 'title' | 'notes'> & { id?: string }, block_id: string, week: number | null, done = 0) {
  const copy = await saveSession({ block_id, week, weekday: from.weekday, position: from.position, kind: from.kind, title: from.title, notes: from.notes })
  try {
    for (const { id: _id, session_id: _s, ...e } of detail.exercises.filter((x) => x.session_id === from.id)) {
      await saveSessionExercise({ ...(week === null ? { ...inWeek(e, done + 1), load_step: e.load_step ?? null } : inWeek(e, week)), session_id: copy.id })
    }
  } catch (e) {
    await deleteSession(copy.id).catch(() => {}) // a medias no sirve
    throw e
  }
  return copy
}

/** El hueco siguiente de un día: lo que llega va detrás de lo que ya hay. */
export const nextSpot = (detail: PlanDetail, block_id: string, week: number | null, weekday: number) =>
  Math.max(-1, ...detail.sessions.filter((s) => s.block_id === block_id && s.week === week && s.weekday === weekday).map((s) => s.position)) + 1

/** Copia una sesión a varios días: a todos o a ninguno. */
export async function copyTo(detail: PlanDetail, session: Session, days: number[], block: PlanBlock, week: number | null) {
  const made: string[] = []
  try {
    for (const weekday of days) made.push((await copySession(detail, { ...session, weekday, position: nextSpot(detail, block.id, week, weekday) }, block.id, week)).id)
  } catch (e) {
    for (const id of made) await deleteSession(id).catch(() => {}) // si no, al reintentar saldrían dos veces
    throw e
  }
}

/** Copia la semana tipo a la semana `n` para poder cambiarla solo ahí. Devuelve sus sesiones. */
export async function retouchWeek(detail: PlanDetail, block: PlanBlock, n: number): Promise<{ id: string; weekday: number }[]> {
  const copies = []
  for (const s of detail.sessions.filter((x) => x.block_id === block.id && x.week === null)) {
    copies.push({ id: (await copySession(detail, s, block.id, n)).id, weekday: s.weekday })
  }
  await saveBlock({ custom_weeks: [...block.custom_weeks, n] }, block.id)
  return copies
}

/** Cambia un día de una sola semana: lo deja en descanso (`to` null) o le pone una sesión como `to`, con sus ejercicios. */
export async function setDay(detail: PlanDetail, block: PlanBlock, n: number, weekday: number, to: { id?: string; kind: string; title: string; notes?: string } | null) {
  const sessions = block.custom_weeks.includes(n)
    ? detail.sessions.filter((x) => x.block_id === block.id && x.week === n)
    : await retouchWeek(detail, block, n)
  for (const s of sessions.filter((x) => x.weekday === weekday)) await deleteSession(s.id)
  if (to) await copySession(detail, { notes: '', ...to, weekday, position: 0 }, block.id, n)
}
