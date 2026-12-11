import { WEEKDAYS, type BlockGoal, type SessionKind } from './training.ts'

/** El cuestionario de quien se entrena solo. Las respuestas se guardan (solo las ve su dueño) para poder rehacer el plan. */
export const QUESTIONS: { key: keyof Answers; text: string; why: string; options: string[]; multi?: boolean; required?: boolean }[] = [
  { key: 'edad', text: '¿Qué edad tienes?', why: 'Antes de los 16 no se cargan los dedos con peso.', options: ['Menos de 16', '16 o 17', '18 o más'] },
  { key: 'anos', text: '¿Cuánto llevas escalando?', why: 'Los dedos tardan años en adaptarse.', options: ['Menos de 1 año', '1 o 2 años', 'De 2 a 5 años', 'Más de 5 años'] },
  { key: 'constante', text: '¿Cuánto llevas entrenando 2 o 3 días por semana sin parar?', why: 'Decide si ya puedes usar cargas altas.', options: ['No entreno así', 'Menos de año y medio', 'Entre año y medio y 2', 'Más de 2 años'] },
  { key: 'grado', text: '¿Qué bloques te salen casi siempre?', why: 'Para elegir la dificultad en la pared.', options: ['Hasta 5+', 'De 6A a 6B+', 'De 6C a 7A', '7A+ o más'] },
  { key: 'via', text: '¿Y en cuerda, qué vías te salen casi siempre?', why: 'Para saber de qué partes en deportiva.', options: ['No hago cuerda', 'Hasta 5+', 'De 6a a 6b+', 'De 6c a 7a', '7a+ o más'] },
  { key: 'disciplina', text: '¿Qué es lo que más escalas?', why: 'El plan se inclina hacia eso.', options: ['Bloque', 'Deportiva', 'Vías largas', 'De todo'] },
  { key: 'dolor', text: '¿Te molesta algo ahora mismo?', why: 'No vamos a cargar una zona que duele.', options: ['Nada', 'Los dedos', 'El hombro', 'El codo'] },
  { key: 'lesion', text: '¿Has tenido alguna lesión este año?', why: 'Para ir con cuidado en esa zona.', options: ['Ninguna', 'Dedos o muñeca', 'Codo', 'Hombro'] },
  { key: 'domi', text: '¿Cuántas dominadas seguidas haces?', why: 'Marca cómo entrenar la tracción.', options: ['Ninguna todavía', 'De 1 a 5', 'De 6 a 12', 'Más de 12'] },
  { key: 'regleta', text: '¿Cuánto aguantas colgado en una regleta de 20 mm?', why: 'Es la medida de partida de los dedos.', options: ['No lo sé', 'Menos de 10 segundos', 'De 10 a 20', 'De 20 a 40', 'Más de 40'] },
  { key: 'objetivo', text: '¿Qué quieres mejorar?', why: 'Es lo que más peso tendrá en tu semana.', options: ['Fuerza de dedos', 'Tirar más fuerte', 'Aguantar más', 'Un poco de todo'] },
  { key: 'dias', text: '¿Qué días puedes entrenar?', why: 'Marca los que de verdad vas a cumplir.', options: [...WEEKDAYS], multi: true, required: true },
  { key: 'roca', text: '¿Cuándo sueles salir a escalar a roca?', why: 'Para no cargarte justo antes.', options: ['Sábado', 'Domingo', 'Algún día entre semana', 'Casi nunca'], multi: true },
  { key: 'tiempo', text: '¿Cuánto rato tienes cada día?', why: 'Ajusta cuántos ejercicios entran.', options: ['Media hora', 'Una hora', 'Hora y media'] },
  { key: 'sueno', text: '¿Cuánto duermes normalmente?', why: 'Durmiendo poco se recupera peor.', options: ['Menos de 6 horas', '6 o 7 horas', '8 horas o más'] },
  { key: 'material', text: '¿Qué tienes para entrenar?', why: 'Puedes marcar varias cosas.', options: ['Tabla de dedos', 'Barra de dominadas', 'Gimnasio', 'Muro de bloque'], multi: true },
  { key: 'fecha', text: '¿Te preparas para algo con fecha?', why: 'Un viaje o un proyecto: se baja la carga justo antes.', options: ['No, solo mejorar', 'Sí, en 1 a 3 meses', 'Sí, en 3 a 6 meses'] },
]

/** Cada respuesta es la posición de la opción elegida; `material` admite varias. */
export type Answers = {
  edad: number; anos: number; constante: number; grado: number; dolor: number; domi: number; regleta: number
  objetivo: number; dias: number[]; tiempo: number; material: number[]; fecha: number
  via: number; disciplina: number; lesion: number; roca: number[]; sueno: number
  /** Series de más o de menos que han ido dejando las revisiones mensuales. */
  carga?: number
  /** Lo que ha dicho de cada ejercicio, por su nombre: si molesta se quita; si no gusta se cambia. */
  opinion?: Record<string, Opinion>
  /** El punto débil que vio la última revisión: se le da una serie más. */
  flojo?: Weak
}
export type Weak = 'dedos' | 'tiron' | 'resistencia'
export type Opinion = 'molesta' | 'gusta'
export type Level = 'principiante' | 'intermedio' | 'avanzado'

/** `name` es el nombre del ejercicio en la biblioteca base. */
export type SpecExercise = { name: string; section?: 'calentamiento' | 'compensatorio'; sets?: number; reps?: number; work_s?: number; rest_s?: number; set_rest_s?: number; notes?: string }
export type SpecSession = { weekday: number; kind: SessionKind; title: string; exercises: SpecExercise[] }
export type PlanSpec = { name: string; blocks: { name: string; goal: BlockGoal; weeks: number; sessions: SpecSession[] }[] }

/** Por qué se puede cambiar un ejercicio que no gusta: hace lo mismo y no es más arriesgado. */
export const SWAPS: Record<string, SpecExercise & { needs?: number }> = {
  'Dominadas con lastre': { name: 'Remo con barra', sets: 4, reps: 8, set_rest_s: 120, needs: 2 },
  'Flexiones': { name: 'Press militar', sets: 3, reps: 8, set_rest_s: 120, needs: 2 },
  'Plancha': { name: 'Hollow body', sets: 3, work_s: 30, set_rest_s: 60 },
  '4×4 en bloques': { name: 'Escalada continua de baja intensidad', sets: 2, work_s: 600, set_rest_s: 180 },
  'Escalada continua de baja intensidad': { name: 'Circuito de resistencia', sets: 3, work_s: 180, set_rest_s: 180 },
}

/** El cambio disponible para un ejercicio, si tiene lo que hace falta para hacerlo. */
export function swapFor(name: string, a: Pick<Answers, 'material' | 'opinion'>): SpecExercise | null {
  const found = SWAPS[name]
  if (!found || a.opinion?.[found.name] || (found.needs !== undefined && !a.material.includes(found.needs))) return null
  const { needs: _, ...spec } = found
  return spec
}

type Kind = 'dedos' | 'gimnasio' | 'resistencia' | 'movilidad' | 'test'
const TITLES: Record<Kind, string> = { dedos: 'Dedos', gimnasio: 'Gimnasio', resistencia: 'Resistencia en bloques', movilidad: 'Movilidad', test: 'Test de máximos' }

// shortcut: los cortes (20 s en regleta para añadir peso, 2 años de constancia) son una primera propuesta; que los revise alguien que entrene.
function exercises(kind: Kind, a: Answers, level: Level): SpecExercise[] {
  const has = (i: number) => a.material.includes(i)
  const fingers = a.dolor !== 1
  const shoulder = a.dolor === 2
  const pull = a.dolor === 0 && (has(1) || has(2))
  const weighted = fingers && a.lesion !== 1 && a.edad > 0 && a.constante === 3 && a.regleta >= 3
  const stretch = (name: string): SpecExercise => ({ name, sets: 2, work_s: 60, set_rest_s: 30 })
  const care: SpecExercise[] = shoulder ? [] : [{ name: 'Rotación externa con goma', section: 'compensatorio', sets: 2, reps: 12 }]
  const list: Record<Kind, SpecExercise[]> = {
    dedos: [
      { name: 'Calentamiento de dedos', section: 'calentamiento' },
      ...(fingers && has(0) ? [weighted
        ? { name: 'Suspensión máxima 10"', sets: 3, work_s: 10, set_rest_s: 180 }
        : { name: 'Suspensión en barra o canto grande (iniciación)', sets: 3, work_s: 10, set_rest_s: 120, notes: 'Sin peso extra y en canto grande.' }] : []),
      ...(weighted && level === 'avanzado' && a.domi === 3 && a.edad === 2 && a.dolor === 0 && has(3) ? [{ name: 'Campus board', sets: 4, reps: 6, set_rest_s: 180 }] : []),
      ...care,
    ],
    gimnasio: [
      { name: 'Calentamiento general', section: 'calentamiento' },
      ...(pull ? [a.domi === 0
        ? { name: 'Dominadas excéntricas', sets: 3, reps: 3, set_rest_s: 120, notes: 'Sube de un salto y baja en 5 segundos.' }
        : { name: 'Dominadas con lastre', sets: 4, reps: level === 'principiante' ? 3 : 5, set_rest_s: 150, notes: level === 'principiante' ? 'Sin peso extra.' : '' }] : []),
      ...(shoulder ? [] : [{ name: 'Flexiones', sets: 3, reps: 10, set_rest_s: 90 }]),
      { name: 'Plancha', sets: 3, work_s: 45, set_rest_s: 60 },
      ...care,
    ],
    resistencia: [
      { name: 'Travesías de calentamiento progresivo', section: 'calentamiento' },
      ...(!has(3) ? [{ name: 'Circuito de fuerza general', sets: 3, set_rest_s: 120 }]
        : level === 'principiante' || !fingers ? [{ name: 'Escalada continua de baja intensidad', sets: 2, work_s: 600, set_rest_s: 180 }]
        : [{ name: '4×4 en bloques', sets: 4, reps: 4, set_rest_s: 240 }]),
      { name: 'Estiramiento de antebrazos', section: 'compensatorio', sets: 2, work_s: 60, set_rest_s: 30 },
    ],
    test: [
      { name: 'Calentamiento general', section: 'calentamiento' },
      ...(weighted ? [{ name: 'Test máximo de dedos 20 mm', sets: 3, work_s: 10, set_rest_s: 180 }] : []),
      ...(pull && a.domi > 0 ? [{ name: 'Test de dominadas seguidas', sets: 1 }] : []),
      ...(fingers && has(3) ? [{ name: 'Test de bloque máximo', sets: 1 }] : []),
    ],
    movilidad: [stretch('Estiramiento de cadera (rana)'), stretch('Estiramiento de antebrazos'), ...(shoulder ? [] : [stretch('Movilidad de hombros')])],
  }
  const liked = list[kind].flatMap((e): SpecExercise[] => {
    const said = a.opinion?.[e.name]
    if (!said) return [e]
    const other = said === 'gusta' ? swapFor(e.name, a) : null
    return other ? [other] : said === 'gusta' ? [e] : []
  })
  // La serie de más va solo al primer ejercicio de la sesión que trabaja lo flojo, y nunca con dolor
  const weak = a.dolor === 0 && a.flojo && { dedos: 'dedos', tiron: 'gimnasio', resistencia: 'resistencia' }[a.flojo] === kind
    ? liked.find((e) => e.sets && !e.section) : undefined
  const all = liked.map((e) => (e.sets && !e.section && kind !== 'test' ? { ...e, sets: Math.max(1, e.sets + (a.carga ?? 0) + (e === weak ? 1 : 0)) } : e))
  return a.tiempo === 0 && kind !== 'test' && all.length > 3 ? [...all.slice(0, 2), all.at(-1)!] : all
}

const GOALS = { Base: 'base', Fuerza: 'fuerza', Descarga: 'descarga' } as const
type Phase = keyof typeof GOALS

/** Cuatro semanas: las seguidas de la misma fase forman un bloque; la de descarga lleva solo dos sesiones. */
export const WEEKEND_CHOICES = { sabado: 'Sábado', domingo: 'Domingo', dos: 'Los dos', no: 'No salgo' } as const
export type WeekendChoice = keyof typeof WEEKEND_CHOICES

/** Qué día de la semana cambia y por qué (`null` = descanso). 'suave' es el lunes tras un finde cargado. */
export function weekendChanges(choice: WeekendChoice | 'suave'): [number, Kind | null][] {
  if (choice === 'suave') return [[0, 'movilidad']]
  if (choice === 'no') return [[5, 'resistencia']]
  return choice === 'domingo' ? [[4, 'movilidad']] : [[3, 'movilidad'], [4, null]]
}

/** Una sola sesión a medida, para cambiar un día suelto. */
export function sessionFor(kind: Kind, a: Answers, weekday: number): SpecSession {
  return { weekday, kind, title: TITLES[kind], exercises: exercises(kind, a, assess(a).level) }
}

function build(name: string, phases: Phase[], week: [number, Kind][], a: Answers, level: Level): PlanSpec {
  const blocks: PlanSpec['blocks'] = []
  for (const phase of phases) {
    const last = blocks.at(-1)
    if (last?.name === phase) { last.weeks++; continue }
    let days = phase === 'Descarga' ? week.slice(0, 2) : week
    // La semana de descarga empieza midiendo: es cuando se llega fresco
    if (phase === 'Descarga' && days[0] && exercises('test', a, level).length > 1) days = [[days[0][0], 'test'], ...days.slice(1)]
    blocks.push({ name: phase, goal: GOALS[phase], weeks: 1, sessions: days.map(([weekday, kind]) => ({ weekday, kind, title: TITLES[kind], exercises: exercises(kind, a, level) })) })
  }
  return { name, blocks }
}

export function assess(a: Answers): { level: Level; notes: string[]; plan: PlanSpec } {
  const level: Level = a.anos === 0 || a.constante === 0 || a.edad === 0 ? 'principiante' : a.constante === 3 && a.anos >= 2 && Math.max(a.grado, a.via - 1) >= 2 ? 'avanzado' : 'intermedio'
  const phases: Phase[] = level === 'intermedio' ? ['Fuerza', 'Fuerza', 'Base', 'Descarga']
    : level === 'avanzado' && a.fecha === 1 ? ['Fuerza', 'Fuerza', 'Fuerza', 'Descarga'] : ['Base', 'Base', 'Fuerza', 'Descarga']
  const wanted: Kind[][] = [['dedos', 'gimnasio', 'movilidad', 'resistencia'], ['gimnasio', 'dedos', 'movilidad', 'gimnasio'],
    ['resistencia', 'gimnasio', 'resistencia', 'movilidad'], ['dedos', 'gimnasio', 'resistencia', 'movilidad']]
  // Quien hace sobre todo cuerda y quiere de todo, trabaja más la resistencia
  const goal = a.objetivo === 3 && (a.disciplina === 1 || a.disciplina === 2) ? 2 : a.objetivo
  const kinds = wanted[goal]!.map((k): Kind => (k !== 'dedos' ? k : a.dolor === 1 ? 'movilidad' : level === 'principiante' ? 'resistencia' : 'dedos'))
  const days = a.dias.length ? [...a.dias].sort((x, y) => x - y) : [0, 3]
  const notes = [
    ...(a.dolor === 1 ? ['Te molestan los dedos: fuera las suspensiones y las dominadas. Si sigue, ve a un fisio.'] : []),
    ...(a.dolor >= 2 ? ['Sin dominadas mientras te moleste. Consúltalo con un fisio.'] : []),
    ...(a.dolor !== 1 && (a.edad === 0 || a.constante < 3 || a.regleta < 3) ? ['Suspensiones sin peso extra y en canto grande, de momento.'] : []),
    ...(a.tiempo === 0 ? ['Sesiones cortas: solo lo importante.'] : []),
    ...(a.lesion ? ['Con la lesión reciente, sube poco a poco y para si molesta.'] : []),
    ...(a.sueno === 0 ? ['Duermes poco: si llegas cansado, quita una serie.'] : []),
    ...(weekend(a) ? ['Vas a roca el fin de semana: lo duro va a principios de semana.'] : []),
    ...(a.fecha ? ['La última semana baja la carga para que llegues con fuerzas.'] : []),
    'La cuarta semana es de descarga: ahí es cuando se mejora.',
  ]
  return { level, notes, plan: build('Mi plan', phases, schedule(days, days.map((_, i) => kinds[i % kinds.length]!), a), a, level) }
}

export const weekend = (a: Pick<Answers, 'roca'>) => Boolean(a.roca?.includes(0) || a.roca?.includes(1))
const HARD: Record<Kind, number> = { test: 3, dedos: 3, gimnasio: 2, resistencia: 1, movilidad: 0 }

/** Con roca el fin de semana: lo duro de lunes a miércoles y lo más suave jueves y viernes. */
function schedule(days: number[], kinds: Kind[], a: Answers): [number, Kind][] {
  if (!weekend(a)) return days.map((d, i) => [d, kinds[i]!])
  const sorted = [...kinds].sort((x, y) => HARD[y] - HARD[x])
  // Dos de dedos no van seguidas si hay una de fuerza que meter en medio
  if (sorted[1] === 'dedos' && sorted[2] === 'gimnasio') [sorted[1], sorted[2]] = ['gimnasio', 'dedos']
  const rank = [0, 1, 2, 6, 5, 3, 4]
  const byRank = [...days].sort((x, y) => rank.indexOf(x) - rank.indexOf(y))
  return days.map((d) => [d, sorted[byRank.indexOf(d)]!])
}

export type Template = { name: string; detail: string; phases: Phase[]; week: [number, Kind][]; strong?: boolean }
export const TEMPLATES: Template[] = [
  { name: 'Empezar a entrenar', detail: 'Principiante · 3 días', phases: ['Base', 'Base', 'Base', 'Descarga'], week: [[0, 'resistencia'], [2, 'gimnasio'], [4, 'movilidad']] },
  { name: 'Dedos más fuertes', detail: 'Intermedio · 4 días', phases: ['Base', 'Fuerza', 'Fuerza', 'Descarga'], week: [[0, 'dedos'], [2, 'gimnasio'], [3, 'dedos'], [5, 'movilidad']], strong: true },
  { name: 'Aguantar más', detail: 'Para todos · 3 días', phases: ['Base', 'Base', 'Fuerza', 'Descarga'], week: [[0, 'resistencia'], [2, 'gimnasio'], [3, 'resistencia']] },
  { name: 'En blanco', detail: 'Lo montas tú', phases: ['Base', 'Base', 'Base', 'Base'], week: [] },
]
export function templatePlan(t: Template): PlanSpec {
  const a: Answers = { edad: 2, anos: 2, constante: t.strong ? 3 : 1, grado: 1, dolor: 0, domi: 2, regleta: t.strong ? 3 : 1, objetivo: 3, dias: [], tiempo: 1, material: [0, 1, 2, 3], fecha: 0, via: 2, disciplina: 3, lesion: 0, roca: [], sueno: 1 }
  return build(t.name, t.phases, t.week, a, t.strong ? 'intermedio' : 'principiante')
}
