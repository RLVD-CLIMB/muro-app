import type { BlockGoal, SessionKind } from './training.ts'

/** El cuestionario de quien se entrena solo. Las respuestas (edad, dolores) solo sirven para montar el plan: no se guardan. */
export const QUESTIONS: { key: keyof Answers; text: string; why: string; options: string[]; multi?: boolean }[] = [
  { key: 'edad', text: '¿Qué edad tienes?', why: 'Antes de los 16 no se cargan los dedos con peso.', options: ['Menos de 16', '16 o 17', '18 o más'] },
  { key: 'anos', text: '¿Cuánto llevas escalando?', why: 'Los dedos tardan años en adaptarse.', options: ['Menos de 1 año', '1 o 2 años', 'De 2 a 5 años', 'Más de 5 años'] },
  { key: 'constante', text: '¿Cuánto llevas entrenando 2 o 3 días por semana sin parar?', why: 'Decide si ya puedes usar cargas altas.', options: ['No entreno así', 'Menos de año y medio', 'Entre año y medio y 2', 'Más de 2 años'] },
  { key: 'grado', text: '¿Qué bloques te salen casi siempre?', why: 'Para elegir la dificultad en la pared.', options: ['Hasta 5+', 'De 6A a 6B+', 'De 6C a 7A', '7A+ o más'] },
  { key: 'dolor', text: '¿Te molesta algo ahora mismo?', why: 'No vamos a cargar una zona que duele.', options: ['Nada', 'Los dedos', 'El hombro', 'El codo'] },
  { key: 'domi', text: '¿Cuántas dominadas seguidas haces?', why: 'Marca cómo entrenar la tracción.', options: ['Ninguna todavía', 'De 1 a 5', 'De 6 a 12', 'Más de 12'] },
  { key: 'regleta', text: '¿Cuánto aguantas colgado en una regleta de 20 mm?', why: 'Es la medida de partida de los dedos.', options: ['No lo sé', 'Menos de 10 segundos', 'De 10 a 20', 'De 20 a 40', 'Más de 40'] },
  { key: 'objetivo', text: '¿Qué quieres mejorar?', why: 'Es lo que más peso tendrá en tu semana.', options: ['Fuerza de dedos', 'Tirar más fuerte', 'Aguantar más', 'Un poco de todo'] },
  { key: 'dias', text: '¿Cuántos días puedes entrenar?', why: 'Mejor pocos y cumplidos.', options: ['2 días', '3 días', '4 días'] },
  { key: 'tiempo', text: '¿Cuánto rato tienes cada día?', why: 'Ajusta cuántos ejercicios entran.', options: ['Media hora', 'Una hora', 'Hora y media'] },
  { key: 'material', text: '¿Qué tienes para entrenar?', why: 'Puedes marcar varias cosas.', options: ['Tabla de dedos', 'Barra de dominadas', 'Gimnasio', 'Muro de bloque'], multi: true },
  { key: 'fecha', text: '¿Te preparas para algo con fecha?', why: 'Un viaje o un proyecto: se baja la carga justo antes.', options: ['No, solo mejorar', 'Sí, en 1 a 3 meses', 'Sí, en 3 a 6 meses'] },
]

/** Cada respuesta es la posición de la opción elegida; `material` admite varias. */
export type Answers = {
  edad: number; anos: number; constante: number; grado: number; dolor: number; domi: number; regleta: number
  objetivo: number; dias: number; tiempo: number; material: number[]; fecha: number
}
export type Level = 'principiante' | 'intermedio' | 'avanzado'

/** `name` es el nombre del ejercicio en la biblioteca base. */
export type SpecExercise = { name: string; section?: 'calentamiento' | 'compensatorio'; sets?: number; reps?: number; work_s?: number; rest_s?: number; set_rest_s?: number; notes?: string }
export type SpecSession = { weekday: number; kind: SessionKind; title: string; exercises: SpecExercise[] }
export type PlanSpec = { name: string; blocks: { name: string; goal: BlockGoal; weeks: number; sessions: SpecSession[] }[] }

type Kind = 'dedos' | 'gimnasio' | 'resistencia' | 'movilidad'
const TITLES: Record<Kind, string> = { dedos: 'Dedos', gimnasio: 'Gimnasio', resistencia: 'Resistencia en bloques', movilidad: 'Movilidad' }

// shortcut: los cortes (20 s en regleta para añadir peso, 2 años de constancia) son una primera propuesta; que los revise alguien que entrene.
function exercises(kind: Kind, a: Answers, level: Level): SpecExercise[] {
  const has = (i: number) => a.material.includes(i)
  const fingers = a.dolor !== 1
  const shoulder = a.dolor === 2
  const pull = !shoulder && a.dolor !== 3 && (has(1) || has(2))
  const weighted = fingers && a.edad > 0 && a.constante === 3 && a.regleta >= 3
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
    movilidad: [stretch('Estiramiento de cadera (rana)'), stretch('Estiramiento de antebrazos'), ...(shoulder ? [] : [stretch('Movilidad de hombros')])],
  }
  const all = list[kind]
  return a.tiempo === 0 && all.length > 3 ? [...all.slice(0, 2), all.at(-1)!] : all
}

const GOALS = { Base: 'base', Fuerza: 'fuerza', Descarga: 'descarga' } as const
type Phase = keyof typeof GOALS

/** Cuatro semanas: las seguidas de la misma fase forman un bloque; la de descarga lleva solo dos sesiones. */
function build(name: string, phases: Phase[], week: [number, Kind][], a: Answers, level: Level): PlanSpec {
  const blocks: PlanSpec['blocks'] = []
  for (const phase of phases) {
    const last = blocks.at(-1)
    if (last?.name === phase) { last.weeks++; continue }
    const days = phase === 'Descarga' ? week.slice(0, 2) : week
    blocks.push({ name: phase, goal: GOALS[phase], weeks: 1, sessions: days.map(([weekday, kind]) => ({ weekday, kind, title: TITLES[kind], exercises: exercises(kind, a, level) })) })
  }
  return { name, blocks }
}

export function assess(a: Answers): { level: Level; notes: string[]; plan: PlanSpec } {
  const level: Level = a.anos === 0 || a.constante === 0 || a.edad === 0 ? 'principiante' : a.constante === 3 && a.anos >= 2 && a.grado >= 2 ? 'avanzado' : 'intermedio'
  const phases: Phase[] = level === 'intermedio' ? ['Fuerza', 'Fuerza', 'Base', 'Descarga']
    : level === 'avanzado' && a.fecha === 1 ? ['Fuerza', 'Fuerza', 'Fuerza', 'Descarga'] : ['Base', 'Base', 'Fuerza', 'Descarga']
  const wanted: Kind[][] = [['dedos', 'gimnasio', 'movilidad', 'resistencia'], ['gimnasio', 'dedos', 'movilidad', 'gimnasio'],
    ['resistencia', 'gimnasio', 'resistencia', 'movilidad'], ['dedos', 'gimnasio', 'resistencia', 'movilidad']]
  const kinds = wanted[a.objetivo]!.map((k): Kind => (k !== 'dedos' ? k : a.dolor === 1 ? 'movilidad' : level === 'principiante' ? 'resistencia' : 'dedos'))
  const days = [[0, 3], [0, 3, 5], [0, 1, 3, 5]][a.dias]!
  const notes = [
    ...(a.dolor === 1 ? ['Te molestan los dedos: fuera las suspensiones. Si sigue, ve a un fisio.'] : []),
    ...(a.dolor >= 2 ? ['Sin dominadas mientras te moleste. Consúltalo con un fisio.'] : []),
    ...(a.dolor !== 1 && (a.edad === 0 || a.constante < 3 || a.regleta < 3) ? ['Suspensiones sin peso extra y en canto grande, de momento.'] : []),
    ...(a.tiempo === 0 ? ['Sesiones cortas: solo lo importante.'] : []),
    ...(a.fecha ? ['La última semana baja la carga para que llegues con fuerzas.'] : []),
    'La cuarta semana es de descarga: ahí es cuando se mejora.',
  ]
  return { level, notes, plan: build('Mi plan', phases, days.map((d, i) => [d, kinds[i % kinds.length]!]), a, level) }
}

export type Template = { name: string; detail: string; phases: Phase[]; week: [number, Kind][]; strong?: boolean }
export const TEMPLATES: Template[] = [
  { name: 'Empezar a entrenar', detail: 'Principiante · 3 días', phases: ['Base', 'Base', 'Base', 'Descarga'], week: [[0, 'resistencia'], [2, 'gimnasio'], [4, 'movilidad']] },
  { name: 'Dedos más fuertes', detail: 'Intermedio · 4 días', phases: ['Base', 'Fuerza', 'Fuerza', 'Descarga'], week: [[0, 'dedos'], [2, 'gimnasio'], [3, 'dedos'], [5, 'movilidad']], strong: true },
  { name: 'Aguantar más', detail: 'Para todos · 3 días', phases: ['Base', 'Base', 'Fuerza', 'Descarga'], week: [[0, 'resistencia'], [2, 'gimnasio'], [3, 'resistencia']] },
  { name: 'En blanco', detail: 'Lo montas tú', phases: ['Base', 'Base', 'Base', 'Base'], week: [] },
]
export function templatePlan(t: Template): PlanSpec {
  const a: Answers = { edad: 2, anos: 2, constante: t.strong ? 3 : 1, grado: 1, dolor: 0, domi: 2, regleta: t.strong ? 3 : 1, objetivo: 3, dias: 1, tiempo: 1, material: [0, 1, 2, 3], fecha: 0 }
  return build(t.name, t.phases, t.week, a, t.strong ? 'intermedio' : 'principiante')
}
