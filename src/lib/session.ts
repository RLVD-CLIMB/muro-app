// Lo que la sesión sabe por ti: los kilos que tocan, cómo ha ido entera, qué has mejorado y qué quedó sin hacer
import { gradeLabel } from './grades.ts'
import { addDays, fingersBackToBack, latestMark, loadFromTest, mondayOf, SET_EFFORTS, type PlannedDay, type Prescription } from './training.ts'

/** El botón (Fácil, Justo, Muy duro) que toca a un esfuerzo del 1 al 10. */
export const effortOf = (rpe: number) => SET_EFFORTS[rpe < 7 ? 0 : rpe < 9 ? 1 : 2]

/** Cómo ha ido la sesión según sus ejercicios: la media, llevada al botón más cercano; en empate, el más duro. */
export function sessionEffort(rpes: (number | null)[]): number | null {
  const known = rpes.flatMap((r) => (r == null ? [] : effortOf(r)[0]))
  if (known.length === 0) return null
  const mean = known.reduce<number>((a, b) => a + b, 0) / known.length
  return mean >= 8 ? 9 : mean >= 6 ? 7 : 5
}

type Mark = { exercise_id: string; date: string; value: number | null; edge_mm?: number | null }
type Measured = { id: string; name: string; measure: string; is_test: boolean }

/** Los kilos que ya salen puestos al acabar: los que tocan hoy o, si el plan no pide, los de la última vez. En un test, nada: sería inventar la marca. */
export function kilosFor(ask: Pick<Prescription, 'load_kg' | 'load_pct'> & { test_exercise_id: string | null }, x: Measured, marks: Mark[], tip?: number | null): number | null {
  if (x.is_test || x.measure !== 'kg') return null
  const test = ask.load_pct != null && ask.test_exercise_id ? latestMark(marks, ask.test_exercise_id) : null
  return tip ?? (test ? loadFromTest(ask.load_pct!, test.value) : ask.load_kg) ?? latestMark(marks, x.id)?.value ?? null
}

/** Una cantidad con su unidad y sin que se parta en dos líneas: «12,5 kg», «6 min», «6B+». */
export function amount(measure: string, v: number, diff = false): string {
  const n = String(Math.round(v * 100) / 100).replace('.', ',')
  if (measure === 'grado') return diff ? `${n}\u00a0${v === 1 ? 'grado' : 'grados'}` : gradeLabel(v)
  if (measure === 'segundos') return v >= 120 ? `${Math.floor(v / 60)}\u00a0min${v % 60 ? ` ${v % 60}\u00a0s` : ''}` : `${n}\u00a0s`
  return measure === 'kg' || measure === 'reps' ? `${n}\u00a0${measure}` : n
}

export type Win = { id: string; name: string; text: string; plus: string | null }

/**
 * Lo mejorado hoy, de más a menos. En kilos se compara con la última vez (el peso sube y baja según lo que pide el plan);
 * en lo demás, con tu mejor marca. La primera vez no cuenta. `main`: qué enseñar si no hay mejoras.
 */
export function sessionWins(today: { exercise: Measured; value: number | null; edge?: number | null }[], before: Mark[]): { wins: Win[]; main: Win | null } {
  const best = new Map<string, { exercise: Measured; value: number; edge: number }>()
  for (const { exercise, value, edge } of today) {
    if (value == null || exercise.measure === 'libre' || value <= (best.get(exercise.id)?.value ?? -Infinity)) continue
    best.set(exercise.id, { exercise, value, edge: edge ?? 20 })
  }
  const all = [...best.values()].map(({ exercise: x, value, edge }) => {
    const old = before.filter((m) => m.exercise_id === x.id && m.value != null && (m.edge_mm ?? 20) === edge)
    const last = latestMark(old, x.id)?.value ?? null
    const ref = x.measure === 'kg' || last == null ? last : Math.max(...old.map((m) => m.value!))
    const gain = ref == null ? 0 : value - ref
    const now = amount(x.measure, value)
    const win = gain > 0
    return {
      gain: gain / Math.max(Math.abs(ref ?? 1), 1),
      row: {
        id: x.id, name: x.name, plus: win ? `+${amount(x.measure, gain, true)}` : null,
        text: win ? `${x.measure === 'kg' ? 'Ahora,' : 'Tu mejor:'} ${now}` : value === last ? `${now}, igual que la última vez` : now,
      },
    }
  })
  return { wins: all.filter((w) => w.row.plus).sort((a, b) => b.gain - a.gain).map((w) => w.row), main: all[0]?.row ?? null }
}

export const missedKey = (d: PlannedDay) => `${d.session.id}|${d.planWeek}`

/**
 * La última sesión de esta semana que se quedó sin hacer y el día libre al que puede pasar (null si no queda ninguno).
 * `skip`: las empezadas y los avisos quitados. `fingers`: sesiones de otro tipo que llevan fuerza de dedos.
 */
export function missedSession(days: PlannedDay[], today: string, skip: ReadonlySet<string>, fingers?: Set<string>): { day: PlannedDay; to: string | null } | null {
  const monday = mondayOf(today)
  const day = days.filter((d) => d.date >= monday && d.date < today && !d.done && !skip.has(missedKey(d))).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  if (!day) return null
  // Lo que ya pasó sin hacerse no cansa los dedos
  const others = days.filter((d) => d !== day && (d.done || d.date >= today))
  const free = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d >= today && !days.some((x) => x.date === d))
  const to = free.find((d) => {
    const close = fingersBackToBack([...others, { ...day, date: d }], fingers)
    return !close.includes(d) && !close.includes(addDays(d, 1))
  })
  return { day, to: to ?? null }
}
