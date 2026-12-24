import { FONT_GRADES, gradeLabel } from './grades.ts'
// Lógica pura de los planes de entrenamiento. Fechas como 'AAAA-MM-DD', calculadas en UTC
// para que el cambio de hora no mueva ningún día.

export const SESSION_KINDS = {
  dedos: 'Dedos', gimnasio: 'Gimnasio', resistencia: 'Resistencia', maximos: 'Máximos',
  movilidad: 'Movilidad', escalada: 'Escalada', test: 'Test máximos', otro: 'Otro',
} as const
export type SessionKind = keyof typeof SESSION_KINDS
/** Un objetivo propio se guarda como `color-<tono>` y su nombre es el título de la sesión. */
export const hueOf = (kind: string) => (kind.startsWith('color-') ? Number(kind.slice(6)) : null)
export const kindLabel = (kind: string) => SESSION_KINDS[kind as SessionKind] ?? 'Objetivo propio'

export const BLOCK_GOALS = {
  base: 'Base', fuerza: 'Fuerza', potencia: 'Potencia', resistencia: 'Resistencia',
  resistencia_potencia: 'Resistencia de potencia', descarga: 'Descarga', mantenimiento: 'Mantenimiento',
  acumulacion: 'Acumulación', transformacion: 'Transformación', realizacion: 'Realización', tapering: 'Tapering',
  recuperacion: 'Recuperación', otro: 'Otro',
} as const
export type BlockGoal = keyof typeof BLOCK_GOALS

/** Color de la fase de un bloque de entrenamiento: verde construye, morado aprieta, gris descansa. */
export function phaseOf(goal: string): 'verde' | 'morado' | 'gris' {
  if (['base', 'acumulacion', 'mantenimiento', 'resistencia'].includes(goal)) return 'verde'
  if (['fuerza', 'potencia', 'resistencia_potencia', 'transformacion', 'realizacion'].includes(goal)) return 'morado'
  return 'gris'
}

/** Los colores que puede tener una fase (tono oklch). */
export const PHASE_COLORS = [['Verde', 140], ['Morado', 300], ['Naranja', 60], ['Azul', 255], ['Rosa', 355], ['Turquesa', 195], ['Amarillo', 95], ['Rojo', 25]] as const

/** El tono que se ve en una fase: el elegido o el de su objetivo (el gris no tiene). */
export const colorOf = (b: { goal: string; color?: number | null }) => b.color ?? { verde: 140, morado: 300, gris: null }[phaseOf(b.goal)]

/** Para una fase nueva: el primer color que no use otra o, si están todos, el menos repetido. */
export function nextColor(blocks: { goal: string; color?: number | null }[]): number {
  const uses = (hue: number) => blocks.filter((b) => colorOf(b) === hue).length
  return PHASE_COLORS.map(([, hue]) => hue as number).reduce((best, hue) => (uses(hue) < uses(best) ? hue : best))
}

export const EXERCISE_CATEGORIES = {
  calentamiento: 'Calentamiento', dedos: 'Dedos', tiron: 'Tirón', empuje: 'Empuje',
  core: 'Core', piernas: 'Piernas', escalada: 'Escalada', movilidad: 'Movilidad',
} as const
export type ExerciseCategory = keyof typeof EXERCISE_CATEGORIES

/** Los ejercicios que más salen, de más a menos. `ids`: uno por cada vez. */
export function topExercises(ids: string[], n = 12): string[] {
  const times = new Map<string, number>()
  for (const id of ids) times.set(id, (times.get(id) ?? 0) + 1)
  return [...times].sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id)
}

export const MEASURES = { kg: 'kg', segundos: 'segundos', reps: 'repeticiones', grado: 'grado', libre: 'libre' } as const
export type Measure = keyof typeof MEASURES

/** Unidad corta de cada forma de medir (el grado y lo libre no llevan). */
export const MEASURE_UNIT: Record<string, string> = { kg: 'kg', segundos: 's', reps: 'reps' }
/** Una marca para leer: «6B+», «20 kg», «45 s». */
export const markText = (measure: string, v: number) =>
  (measure === 'grado' ? FONT_GRADES[v] ?? String(v) : MEASURE_UNIT[measure] ? `${v} ${MEASURE_UNIT[measure]}` : String(v))

export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const

export type PlanBlock = { id: string; position: number; name: string; goal: string; weeks: number; custom_weeks: number[]
  /** Tono elegido (0–345); sin él, el color de su objetivo */
  color?: number | null }
export type PlanSession = {
  id: string; block_id: string; week: number | null; weekday: number; position: number; kind: string; title: string
}
export type SessionLogRef = { plan_session_id: string | null; week: number | null; date: string; done: boolean; partial?: boolean }

export type PlannedDay = {
  date: string
  scheduledDate: string
  session: PlanSession
  block: PlanBlock
  planWeek: number // 1 = primera semana del plan
  blockWeek: number // semana dentro del bloque de entrenamiento
  moved: boolean
  done: boolean
}

const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`)
const fromTime = (t: number) => new Date(t).toISOString().slice(0, 10)

/** Hoy en la zona del móvil, AAAA-MM-DD. */
export const todayLocal = () => new Date().toLocaleDateString('sv-SE')
/** «4 dic»; con `year`, «4 dic 2026». */
export const shortDate = (d: string, year = false) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) })

export const addDays = (d: string, n: number) => fromTime(toTime(d) + n * 86_400_000)

/** Día de la semana de `d`: 0 = lunes … 6 = domingo. */
export const weekdayOf = (d: string) => (new Date(toTime(d)).getUTCDay() + 6) % 7
/** Lunes de la semana de `d` (la semana empieza en lunes). */
export const mondayOf = (d: string) => addDays(d, -weekdayOf(d))

/** Semanas (lunes a domingo) que cubren el mes 'AAAA-MM'. */
export function monthGrid(month: string): string[][] {
  const first = `${month}-01`
  const last = addDays(fromTime(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)), -1)
  const weeks: string[][] = []
  for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)))
  }
  return weeks
}

const sortedBlocks = (blocks: PlanBlock[]) => [...blocks].sort((a, b) => a.position - b.position)

/** Último día (domingo) del plan. */
export function planEnd(plan: { start_date: string }, blocks: PlanBlock[]): string {
  const weeks = blocks.reduce((n, b) => n + b.weeks, 0)
  return addDays(mondayOf(plan.start_date), weeks * 7 - 1)
}

/**
 * Las sesiones del plan con su fecha. Cada bloque de entrenamiento repite su semana tipo
 * (sesiones con `week` nulo), salvo en las semanas retocadas (`custom_weeks`), que usan solo
 * las suyas. Lo apuntado por el entrenado puede mover la sesión a otro día y marcarla hecha.
 */
export function planDays(plan: { start_date: string }, blocks: PlanBlock[], sessions: PlanSession[],
  logs: SessionLogRef[]): PlannedDay[] {
  const logOf = new Map(logs.map((l) => [`${l.plan_session_id}|${l.week}`, l]))
  const monday = mondayOf(plan.start_date)
  const days: PlannedDay[] = []
  let planWeek = 0
  for (const block of sortedBlocks(blocks)) {
    for (let blockWeek = 1; blockWeek <= block.weeks; blockWeek++) {
      planWeek++
      const custom = block.custom_weeks.includes(blockWeek)
      for (const session of sessions) {
        if (session.block_id !== block.id || session.week !== (custom ? blockWeek : null)) continue
        const scheduledDate = addDays(monday, (planWeek - 1) * 7 + session.weekday)
        // shortcut: lo hecho se guarda por semana del plan; si el entrenador inserta o quita bloques antes, se desplaza de semana. Guardar la fecha prevista como clave si pasa a menudo.
        const log = logOf.get(`${session.id}|${planWeek}`)
        const date = log?.date ?? scheduledDate
        days.push({ date, scheduledDate, session, block, planWeek, blockWeek, moved: date !== scheduledDate, done: log?.done ?? false })
      }
    }
  }
  return days.sort((a, b) => a.date.localeCompare(b.date) || a.session.position - b.session.position)
}

export type Prescription = {
  sets: number | null; reps: number | null; work_s: number | null; rest_s: number | null; set_rest_s: number | null
  load_kg: number | null; load_pct: number | null; rpe_target: number | null; grade_min: number | null; grade_max: number | null
  problem_ids?: string[]
  sets_max?: number | null; reps_max?: number | null; ce_max?: number | null // rangos y carácter de esfuerzo
  load_step?: number | null // lo que sube la carga (kilos o % del test) cada semana de la fase
}

const within = (v: number | null, up: number, lo: number, hi: number) => (v == null ? null : Math.min(hi, Math.max(lo, v + up)))
/** El ejercicio con la carga de la semana `n` de la fase ya calculada: por eso sale sin subida. */
export function inWeek<T extends Prescription>(e: T, n: number): T {
  const up = (e.load_step ?? 0) * (n - 1)
  return { ...e, load_kg: within(e.load_kg, up, -200, 500), load_pct: within(e.load_pct, up, 0, 200), load_step: null }
}

/** Secciones de una sesión, en el orden en que se hacen. */
export const SESSION_SECTIONS = {
  calentamiento: 'Calentamiento', pared: 'Calentamiento en pared', principal: 'Parte principal',
  compensatorio: 'Compensatorio', vuelta: 'Vuelta a la calma',
} as const
export type SessionSection = keyof typeof SESSION_SECTIONS
const SECTION_ORDER = Object.keys(SESSION_SECTIONS)

/** Ejercicios en el orden de la sesión: por sección y, dentro de ella, por posición. Sin sección = parte principal. */
export function sortBySection<T extends { section?: string; position: number }>(list: T[]): T[] {
  const at = (x: T) => SECTION_ORDER.indexOf(x.section ?? 'principal')
  return [...list].sort((a, b) => at(a) - at(b) || a.position - b.position)
}

/**
 * Lleva un ejercicio de un sitio a otro de la lista, que viene en el orden de la sesión. Toma la parte de donde cae.
 * Solo devuelve lo que hay que guardar.
 */
export function placeAt<T extends { id: string; section?: string; position: number }>(list: T[], from: number, to: number): { id: string; position: number; section: string }[] {
  const it = list[from], there = list[to]
  if (!it || !there || from === to) return []
  const partOf = (e: T) => (e === it ? there : e).section ?? 'principal'
  const next = list.filter((e) => e !== it)
  next.splice(to, 0, it)
  return next.flatMap((e, position) => (e.position === position && (e.section ?? 'principal') === partOf(e) ? [] : [{ id: e.id, position, section: partOf(e) }]))
}

/** Los ejercicios de un día del plan, en orden y con la carga que toca esa semana. */
export const exercisesOf = <T extends Prescription & { session_id: string; section?: string; position: number }>(list: T[], day: PlannedDay): T[] =>
  sortBySection(list.filter((e) => e.session_id === day.session.id)).map((e) => inWeek(e, day.blockWeek))

export const CLIMB_LEVELS = { principiante: 'Principiante', intermedio: 'Intermedio', avanzado: 'Avanzado' } as const
export type ClimbLevel = keyof typeof CLIMB_LEVELS
const LEVEL_RANK: Record<string, number> = { principiante: 0, intermedio: 1, avanzado: 2 }

/** Ejercicios que piden más nivel del que tiene la persona. Sin nivel indicado no se avisa: son orientaciones, no reglas. */
export function levelWarnings(exercises: { name: string; min_level: string | null }[], level: string | null): string[] {
  if (level == null) return []
  return exercises.filter((x) => x.min_level != null && (LEVEL_RANK[x.min_level] ?? 0) > (LEVEL_RANK[level] ?? 0)).map((x) => x.name)
}

/** 90 → 1′30″; 10 → 10″; 180 → 3′ */
export function duration(s: number): string {
  const m = Math.floor(s / 60)
  const r = s % 60
  return m === 0 ? `${r}″` : r === 0 ? `${m}′` : `${m}′${r}″`
}

/** El grado que se pide: uno solo o de uno a otro; vacío si no pide ninguno. */
export function gradeRange(p: Pick<Prescription, 'grade_min' | 'grade_max'>): string {
  if (p.grade_min == null && p.grade_max == null) return ''
  const lo = p.grade_min ?? p.grade_max!
  const hi = p.grade_max ?? p.grade_min!
  return lo === hi ? gradeLabel(lo) : `${gradeLabel(lo)}–${gradeLabel(hi)}`
}

/** La prescripción de un ejercicio en una línea: «4 × 6 · 20 kg · RPE 8 · descanso 1′30″». */
export function prescriptionText(p: Prescription): string {
  const parts: string[] = []
  const comma = (v: number) => String(v).replace('.', ',')
  const range = (n: number, max?: number | null) => (max && max !== n ? `${n}–${max}` : String(n))
  if (p.sets && p.reps) parts.push(`${range(p.sets, p.sets_max)} × ${range(p.reps, p.reps_max)}`)
  else if (p.sets) parts.push(`${range(p.sets, p.sets_max)} ${p.sets === 1 && !p.sets_max ? 'serie' : 'series'}`)
  else if (p.reps) parts.push(`${range(p.reps, p.reps_max)} reps`)
  if (p.work_s) parts.push(p.rest_s ? `${duration(p.work_s)}/${duration(p.rest_s)}` : duration(p.work_s))
  if (p.ce_max && p.work_s) parts.push(`CE ${duration(p.work_s)}(${duration(p.ce_max)})`)
  else if (p.ce_max && p.reps) parts.push(`CE ${p.reps}(${p.ce_max})`)
  if (p.load_pct != null) parts.push(`${comma(p.load_pct)} % del test`)
  else if (p.load_kg != null) parts.push(`${p.load_kg < 0 ? '−' : ''}${comma(Math.abs(p.load_kg))} kg`)
  if (p.rpe_target) parts.push(`RPE ${p.rpe_target}`)
  if (gradeRange(p)) parts.push(gradeRange(p))
  if (p.problem_ids?.length) parts.push(p.problem_ids.length === 1 ? '1 bloque elegido' : `${p.problem_ids.length} bloques elegidos`)
  if (p.set_rest_s) parts.push(`descanso ${duration(p.set_rest_s)}`)
  return parts.join(' · ')
}

/** Miniatura de un vídeo de YouTube; de Instagram o Vimeo no hay sin pedir permiso a su API. */
export function videoThumb(url: string): string | null {
  const id = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/)?.[1]
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
}

export function videoSource(url: string): string {
  const host = url.match(/^https:\/\/(?:www\.|m\.)?([^/]+)/)?.[1] ?? ''
  if (/youtube\.com$|youtu\.be$/.test(host)) return 'YouTube'
  if (host.endsWith('instagram.com')) return 'Instagram'
  if (host.endsWith('vimeo.com')) return 'Vimeo'
  if (host.endsWith('tiktok.com')) return 'TikTok'
  return host || 'Vídeo'
}

// ───────── Sesión del día

export type TimerStep = { kind: 'work' | 'rest' | 'setRest' | 'manual'; seconds: number | null; set: number; rep: number }

/**
 * Pasos del temporizador según la prescripción. Con tiempo de trabajo, cada repetición es trabajo
 * y descanso (7″/3″); sin él, cada serie se marca a mano. Entre series, el descanso de series.
 */
/** `endRest`: un descanso también tras la última serie, antes de pasar al siguiente ejercicio (no en los tests). */
export function timerSteps(p: Pick<Prescription, 'sets' | 'sets_max' | 'reps' | 'work_s' | 'rest_s' | 'set_rest_s'>, endRest = false): TimerStep[] {
  if (!p.sets && !p.work_s) return []
  const min = p.sets ?? 1
  const sets = p.sets_max ?? min // con rango, el temporizador solo pasa del mínimo si se pide otra serie
  const reps = p.work_s && p.rest_s ? p.reps ?? 1 : 1
  const steps: TimerStep[] = []
  for (let set = 1; set <= sets; set++) {
    for (let rep = 1; rep <= reps; rep++) {
      steps.push(p.work_s ? { kind: 'work', seconds: p.work_s, set, rep } : { kind: 'manual', seconds: null, set, rep })
      if (rep < reps) steps.push({ kind: 'rest', seconds: p.rest_s, set, rep })
    }
    if (set < sets && p.set_rest_s) steps.push({ kind: 'setRest', seconds: p.set_rest_s, set, rep: reps })
  }
  const last = p.set_rest_s ?? p.rest_s
  if (endRest && last) steps.push({ kind: 'rest', seconds: last, set: sets, rep: reps })
  return steps
}

/** El esfuerzo apuntado de una serie: lo hecho y lo que habría podido hacer. */
/** Lo apuntado en una serie: lo hecho (`d`), lo que habría podido (`p`) y, si lo dijo en el descanso, cuánto costó (`e`). */
export type SetDone = { d?: number; p: number | null; e?: number }
export const ceText = (sets: SetDone[]) => sets.filter((s) => s.d != null).map((s) => (s.p ? `${s.d}(${s.p})` : String(s.d))).join(', ')
export const SET_EFFORTS = [[5, 'Fácil'], [7, 'Justo'], [9, 'Muy duro']] as const
export const effortText = (sets: SetDone[]) => sets.flatMap((s) => SET_EFFORTS.find(([v]) => v === s.e)?.[1].toLowerCase() ?? []).join(', ')

type Mark = { exercise_id: string; date: string; value: number | null }

/** La última marca apuntada de un ejercicio (la de un test máximo, para las cargas en %). */
export function latestMark(logs: Mark[], exerciseId: string): { date: string; value: number } | null {
  const last = logs.filter((l) => l.exercise_id === exerciseId && l.value != null).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  return last ? { date: last.date, value: last.value! } : null
}

/** shortcut: el % se aplica a la marca del test tal cual (p. ej. el lastre), sin peso corporal; añadirlo si los entrenadores lo piden. */
export const loadFromTest = (pct: number, test: number) => Math.round((test * pct) / 100 * 2) / 2

/** La mejor marca de cada día de un ejercicio, por fecha. */
export function progressSeries(logs: Mark[], exerciseId: string): { date: string; value: number }[] {
  const best = new Map<string, number>()
  for (const l of logs) {
    if (l.exercise_id !== exerciseId || l.value == null) continue
    best.set(l.date, Math.max(best.get(l.date) ?? -Infinity, l.value))
  }
  return [...best].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }))
}

const FINGER_KINDS = ['dedos', 'maximos']

/** Las sesiones que llevan fuerza de dedos, sean del tipo que sean. */
export const fingerSessions = (rows: { session_id: string; exercise_id: string }[], exercises: Map<string, { category: string; capacity?: string | null }>) =>
  new Set(rows.filter((e) => { const x = exercises.get(e.exercise_id); return x?.category === 'dedos' && x.capacity === 'fuerza' }).map((e) => e.session_id))

/** Días con dedos (o máximos) justo después de otro: conviene dejar 48 h. `extra`: sesiones de otro tipo que llevan fuerza de dedos. */
export function fingersBackToBack(days: { date: string; session: { id?: string; kind: string } }[], extra?: Set<string>): string[] {
  const fingerDays = new Set(days.filter((d) => FINGER_KINDS.includes(d.session.kind) || extra?.has(d.session.id ?? '')).map((d) => d.date))
  return [...fingerDays].filter((d) => fingerDays.has(addDays(d, -1))).sort()
}

/** Recomendaciones sobre el orden de una sesión, con sus ejercicios ya en orden. Orientan; no bloquean nada. */
export function orderWarnings(list: { capacity?: string | null }[]): string[] {
  const caps = list.map((x) => x.capacity)
  const out: string[] = []
  const power = caps.indexOf('potencia')
  if (power >= 0 && caps.indexOf('fuerza', power + 1) >= 0) out.push('Pon la fuerza antes que la potencia.')
  if (caps.includes('resistencia') && (caps.includes('fuerza') || caps.includes('potencia'))) {
    out.push('Mezclas resistencia con fuerza o potencia: la fatiga les quita calidad. Mejor en sesiones distintas.')
  }
  return out
}

/** Cumplimiento de las últimas 4 semanas hasta hoy: sesiones que tocaban, hechas y esfuerzo medio. */
export function compliance(days: { date: string; done: boolean }[], logs: { date: string; done: boolean; rpe: number | null }[], today: string) {
  const from = addDays(today, -27)
  const due = days.filter((d) => d.date >= from && d.date <= today)
  const rpes = logs.filter((l) => l.done && l.rpe != null && l.date >= from && l.date <= today).map((l) => l.rpe!)
  return { due: due.length, done: due.filter((d) => d.done).length, rpe: rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : null }
}

export type WallProblem = { id: string; name: string; grade: number }

/** Los bloques del muro que pide un ejercicio de escalada: los elegidos o, si no hay, los de su rango de grado. */
export function wallProblemsFor(wall: WallProblem[], p: { grade_min: number | null; grade_max: number | null; problem_ids: string[] }): WallProblem[] {
  if (p.problem_ids.length) return p.problem_ids.flatMap((id) => wall.filter((w) => w.id === id))
  if (p.grade_min == null && p.grade_max == null) return []
  return wall.filter((w) => w.grade >= (p.grade_min ?? 0) && w.grade <= (p.grade_max ?? Infinity))
    .sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name, 'es'))
}

/**
 * Lo que dura y lo que lleva una sesión, para enseñarlo antes de empezar.
 * shortcut: estimación (45 s por serie sin cronómetro, 2′30″ de cambio entre ejercicios, 10 min si no dice series); medirla con las sesiones hechas si se queda corta.
 */
export function sessionSummary(list: Pick<Prescription, 'sets' | 'sets_max' | 'reps' | 'work_s' | 'rest_s' | 'set_rest_s'>[]) {
  let seconds = 0
  let sets = 0
  for (const p of list) {
    const steps = timerSteps({ ...p, sets_max: null }) // el temporizador empieza con el mínimo
    sets += steps.at(-1)?.set ?? 0
    seconds += 150 + (steps.length ? steps.reduce((t, s) => t + (s.seconds ?? 45), 0) : 600)
  }
  return { exercises: list.length, sets, minutes: Math.round(seconds / 300) * 5 }
}

/** «3 ejercicios · 30 min», para las listas del entrenador. */
export function sessionLine(list: Parameters<typeof sessionSummary>[0]): string {
  const { exercises, minutes } = sessionSummary(list)
  return exercises ? `${exercises} ${exercises === 1 ? 'ejercicio' : 'ejercicios'} · ${minutes} min` : 'Sin ejercicios'
}

export type Read = { coach_id: string; client_id: string; read_at: string }
/** Los posteriores a lo último que leí, solo de relaciones en marcha (en un chat terminado nadie espera respuesta). */
export function unreadMessages<M extends { coach_id: string; client_id: string; created_at: string; deleted_at?: string | null }>(messages: M[], reads: Read[], active: { coach_id: string; client_id: string }[]): M[] {
  const key = (x: { coach_id: string; client_id: string }) => `${x.coach_id} ${x.client_id}`
  const seen = new Map(reads.map((r) => [key(r), Date.parse(r.read_at)]))
  const open = new Set(active.map(key))
  return messages.filter((m) => !m.deleted_at && open.has(key(m)) && Date.parse(m.created_at) > (seen.get(key(m)) ?? 0))
}

const effortWord = (rpe: number) => (rpe <= 5 ? 'fácil' : rpe <= 7 ? 'justo' : 'muy duro')

/** Dónde está un cliente en su plan: la fase de esta semana, cuánto lleva hecho y cómo le fue la última vez. */
export function clientSummary(days: PlannedDay[], logs: { date: string; done: boolean; rpe: number | null }[], today: string) {
  const week = days.filter((d) => mondayOf(d.scheduledDate) === mondayOf(today))
  const last = logs.filter((l) => l.done && l.rpe != null).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  return { block: week[0]?.block, week: week[0]?.blockWeek, done: week.filter((d) => d.done).length, of: week.length, effort: last ? effortWord(last.rpe!) : null }
}
