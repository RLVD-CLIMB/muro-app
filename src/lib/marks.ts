import { EDGES, type Answers } from './onboarding.ts'
import { gradeBand } from './review.ts'
import { addDays } from './training.ts'

/** Un test máximo ya hecho: con su nombre en la biblioteca. */
export type TestMark = { name: string; value: number; date: string; edge_mm?: number | null }

/** Cuántos días vale un test hecho como indicativo; pasado ese tiempo se vuelve a medir. */
export const TEST_VALID_DAYS = 90

/** El último valor de cada test hecho en los últimos 90 días. */
export function recentTests(marks: TestMark[], today: string): Map<string, TestMark> {
  const from = addDays(today, -TEST_VALID_DAYS)
  const latest = new Map<string, TestMark>()
  for (const m of marks) if (m.date >= from && m.date <= today && (!latest.get(m.name) || m.date >= latest.get(m.name)!.date)) latest.set(m.name, m)
  return latest
}

/**
 * Lo medido pesa más que lo que uno cree: las respuestas del cuestionario se ajustan con los tests recientes.
 * shortcut: cortes aproximados entre un valor medido y los tramos del cuestionario; afinar con datos de varias personas.
 */
export function withMarks(a: Answers, recent: Map<string, TestMark>): Answers {
  const out = { ...a }
  const v = (name: string) => recent.get(name)?.value
  const reps = v('Test de dominadas seguidas')
  if (reps != null) out.domi = reps > 12 ? 3 : reps > 5 ? 2 : reps > 0 ? 1 : 0
  const kg = v('Test máximo de dedos 20 mm')
  const hang = v('Test de suspensión en regleta de 14 mm')
  if (kg != null) {
    out.regleta = kg > 0 ? 4 : 2
    const at = EDGES.indexOf(recent.get('Test máximo de dedos 20 mm')?.edge_mm ?? 20)
    if (at >= 0) out.canto = at
  }
  else if (hang != null) out.regleta = hang >= 10 ? 3 : hang >= 5 ? 2 : 1
  const pull = v('Test máximo de dominada')
  if (pull != null) out.lastre = pull <= 0 ? 1 : pull <= 10 ? 2 : pull <= 25 ? 3 : 4
  const grade = v('Test de bloque máximo')
  if (grade != null) out.grado = gradeBand(grade)
  return out
}
