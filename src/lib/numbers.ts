import type { SessionExercise } from '../data/training.ts'

/** Lo que se puede decir de un ejercicio en una sesión, en el orden de «Más opciones». `load`: el peso, en kilos o en % de un test. */
export const FIELDS = ['sets_max', 'reps_max', 'ce_max', 'rpe_target', 'section', 'notes',
  'sets', 'reps', 'work_s', 'rest_s', 'grade_min', 'grade_max', 'load', 'set_rest_s', 'problem_ids'] as const
export type Field = (typeof FIELDS)[number]
export type NumberField = Exclude<Field, 'problem_ids' | 'section' | 'notes'>
type Kind = { measure: string; category: string }
type Numbers = Partial<Omit<SessionExercise, 'id' | 'session_id' | 'position' | 'exercise_id' | 'section' | 'problem_ids' | 'notes'>>

const hangs = (x: Kind) => x.category === 'dedos'
/** Los números que pide cada medida, en el orden en que salen. */
function basics(x: Kind): Field[] {
  if (x.measure === 'kg') return ['sets', hangs(x) ? 'work_s' : 'reps', 'load', 'set_rest_s']
  if (x.measure === 'segundos') return ['sets', 'work_s', 'set_rest_s']
  if (x.measure === 'reps') return ['sets', 'reps', 'set_rest_s']
  if (x.measure === 'grado') return ['grade_min', 'grade_max', 'sets', 'reps', 'set_rest_s', 'problem_ids']
  return ['notes']
}
const ORDER: Field[] = ['sets', 'reps', 'work_s', 'rest_s', 'load', 'set_rest_s']

/** Qué va a la vista (lo que su medida pide y lo que ya tenga un número puesto) y qué en «Más opciones». */
export function fieldsFor(x: Kind, e: SessionExercise): { main: Field[]; more: Field[] } {
  const has = (f: Field) => (f === 'load' ? e.load_kg ?? e.load_pct : e[f as 'sets']) != null
  // Si está puesto en repeticiones un ejercicio que suele ir por tiempo (o al revés), manda lo puesto
  const base = basics(x).map((f): Field => (f === 'work_s' && !e.work_s && e.reps ? 'reps' : f === 'reps' && !e.reps && e.work_s ? 'work_s' : f))
  const extra = ORDER.filter((f) => !base.includes(f) && has(f))
  // Lo añadido entra en su sitio entre los números; el grado va delante y la nota y los bloques conservan el suyo
  const main = [...base.filter((f) => f.startsWith('grade') || f === 'notes'), ...ORDER.filter((f) => base.includes(f) || extra.includes(f)), ...base.filter((f) => f === 'problem_ids')]
  const climbing = x.measure === 'grado' || e.grade_min != null || e.grade_max != null || e.problem_ids.length > 0
  return { main, more: FIELDS.filter((f) => !main.includes(f) && (climbing || !['grade_min', 'grade_max', 'problem_ids'].includes(f))) }
}

const KEEP = ['sets', 'sets_max', 'reps', 'reps_max', 'work_s', 'ce_max', 'rest_s', 'set_rest_s', 'load_kg', 'load_step', 'load_pct', 'test_exercise_id', 'rpe_target', 'grade_min', 'grade_max'] as const
/** Con qué números entra un ejercicio: los de la última vez en este plan o los normales de su medida. */
export function startNumbers(x: Kind, last?: SessionExercise): Numbers {
  if (last) return Object.fromEntries(KEEP.map((k) => [k, last[k] ?? null]))
  if (x.measure === 'kg') return hangs(x) ? { sets: 3, work_s: 10, set_rest_s: 180 } : { sets: 3, reps: 8, set_rest_s: 120 }
  if (x.measure === 'segundos') return x.category === 'calentamiento' ? { sets: 1, work_s: 300 } : { sets: 3, work_s: 30, set_rest_s: 60 }
  if (x.measure === 'reps') return { sets: 3, reps: 10, set_rest_s: 60 }
  if (x.measure === 'grado') return { sets: 4, reps: 4, set_rest_s: 240 }
  return {}
}

/** Mínimo, máximo y por dónde se empieza al tocar + o − sin nada puesto. */
export const LIMITS: Record<NumberField | 'pct', [min: number, max: number, start: number]> = {
  sets: [1, 50, 3], reps: [1, 500, 8], work_s: [1, 3600, 30], rest_s: [0, 3600, 5], set_rest_s: [0, 3600, 60], grade_min: [0, 21, 4], grade_max: [0, 21, 8],
  sets_max: [1, 50, 5], reps_max: [1, 500, 10], ce_max: [1, 3600, 10], rpe_target: [1, 10, 7], load: [-200, 500, 0], pct: [0, 200, 80],
}
/** Los que hacen falta para que el ejercicio se entienda: se paran en su mínimo. Los demás, por debajo, se quedan sin decir. */
const FIRM = ['sets', 'reps', 'work_s', 'load', 'pct', 'set_rest_s', 'rest_s']

const secondsStep = (v: number) => (v < 60 ? 5 : v < 300 ? 15 : 60)
const restStep = (v: number) => (v < 120 ? 15 : v < 300 ? 30 : 60)
/** Lo que cambia el peso con cada toque: en dedos, de kilo en kilo. */
export const loadStep = (category: string) => (category === 'dedos' ? 1 : 2.5)

/** Un toque en + o −. */
export function bump(f: NumberField | 'pct', v: number | null, dir: 1 | -1, category: string): number | null {
  const [min, max, start] = LIMITS[f]
  if (v == null && f !== 'load') return start
  const now = v ?? start
  // Al bajar cuenta el paso del tramo de abajo, para volver por donde se subió
  const at = dir > 0 ? now : now - 1
  const step = f === 'load' ? loadStep(category) : f === 'pct' ? 5 : f === 'set_rest_s' ? restStep(at) : f === 'work_s' ? (category === 'dedos' ? 1 : secondsStep(at)) : 1
  const next = Math.round((now + dir * step) * 10) / 10
  if (next < min && !FIRM.includes(f)) return null
  return Math.min(max, Math.max(min, next))
}

const atLeast = (max: number | null | undefined, min: number | null) => (max == null || min == null ? null : Math.max(max, min))
/** Deja los números como los admite la base: topes nunca por debajo de su mínimo y sin restos de lo que ya no cuenta. */
export function tidy(e: SessionExercise): SessionExercise {
  const load_pct = e.test_exercise_id ? e.load_pct : null
  const load_step = (e.load_kg ?? load_pct) == null ? null : e.load_step || null
  return {
    ...e, load_pct, load_step, test_exercise_id: load_pct == null ? null : e.test_exercise_id, load_kg: e.load_kg || (load_step ? e.load_kg : null),
    sets_max: atLeast(e.sets_max, e.sets), reps_max: atLeast(e.reps_max, e.reps), ce_max: atLeast(e.ce_max, e.work_s ?? e.reps),
    grade_max: e.grade_max != null && e.grade_min != null ? Math.max(e.grade_max, e.grade_min) : e.grade_max, notes: e.notes.trim(),
  }
}

/** 45 → «45 s»; 90 → «1 min 30 s». */
export const clock = (s: number) => (s < 60 ? `${s} s` : [`${Math.floor(s / 60)} min`, s % 60 && `${s % 60} s`].filter(Boolean).join(' '))

/** Un toque en un número del ejercicio, con los demás ya en su sitio. */
export function tap(e: SessionExercise, f: NumberField, dir: 1 | -1, category: string): SessionExercise {
  if (f === 'load') return tidy(e.load_pct != null ? { ...e, load_pct: bump('pct', e.load_pct, dir, category) } : { ...e, load_kg: bump('load', e.load_kg, dir, category) })
  let next = bump(f, e[f] ?? null, dir, category)
  // Un tope empieza por encima de su mínimo y, al bajarlo hasta él, deja de ser un tope
  const floor = f === 'sets_max' ? e.sets : f === 'reps_max' ? e.reps : f === 'ce_max' ? e.work_s ?? e.reps : null
  if (floor != null && next != null && next <= floor) next = e[f] == null ? floor + 1 : null
  return tidy({ ...e, [f]: next })
}
