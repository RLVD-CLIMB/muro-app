import { shortDate, todayLocal, WEEKDAYS, type BlockGoal, type SessionKind } from './training.ts'

export const GROUPS = ['Tu cuerpo', 'Tu día a día', 'Tu tiempo y material', 'Tu historial', 'Tus marcas', 'Tu escalada', 'Tu objetivo'] as const
export const GRADE_BANDS = ['Hasta 5+', 'De 6A a 6B+', 'De 6C a 7A', '7A+ o más']
export const META_TYPES = ['Encadenar un bloque', 'Encadenar una vía', 'Una prueba o competición', 'Mejorar en general']

export type Question = {
  key: keyof Answers; group: number; text: string; why: string; options: string[]; multi?: boolean; required?: boolean
  /** Respuesta numérica o de fecha en lugar de opciones. */
  num?: { min: number; max: number; unit: string }; date?: boolean; optional?: boolean
  /** Si devuelve true la pregunta no se hace (no aplica a esta persona). */
  skip?: (a: Partial<Answers>) => boolean
}

const noTabla = (a: Partial<Answers>) => !a.material?.includes(0)

/** Los cantos (mm) de la tabla, de más grande a más pequeño. `canto` guarda la posición; sin respuesta (planes antiguos) es 20 mm. */
export const EDGES = [40, 35, 30, 25, 20, 15]
export const edgeOf = (a: Partial<Answers>) => EDGES[a.canto ?? 4] ?? 20

/** El cuestionario de quien se entrena solo, de lo menos específico de la escalada a lo más. Las respuestas se guardan (solo las ve su dueño) para poder rehacer el plan. */
export const QUESTIONS: Question[] = [
  { group: 0, key: 'edad', text: '¿Qué edad tienes?', why: 'Antes de los 16 no se cargan los dedos con peso.', options: ['Menos de 16', '16 o 17', '18 o más'] },
  { group: 0, key: 'peso', text: '¿Cuánto pesas?', why: 'Tu fuerza se mide en relación a tu peso, y las cargas se dan a partir de él.', options: [], num: { min: 30, max: 200, unit: 'kg' } },
  { group: 0, key: 'altura', text: '¿Cuánto mides?', why: 'Tu complexión y tu alcance cuentan para el plan.', options: [], num: { min: 120, max: 230, unit: 'cm' } },
  { group: 0, key: 'dolor', text: '¿Te molesta algo ahora mismo?', why: 'No vamos a cargar una zona que duele.', options: ['Nada', 'Los dedos', 'El hombro', 'El codo'] },
  { group: 0, key: 'lesion', text: '¿Has tenido alguna lesión en los últimos años?', why: 'Una lesión de hace tiempo aún pide ir con cuidado en esa zona.', options: ['Ninguna', 'Dedos o muñeca', 'Codo', 'Hombro'] },
  { group: 0, key: 'medico', text: '¿Te ha dicho un médico que evites algo?', why: 'Hay límites que ningún test detecta.', options: ['No', 'Sí, algo que evitar'] },
  { group: 1, key: 'sueno', text: '¿Cuánto duermes normalmente?', why: 'Durmiendo poco se recupera peor.', options: ['Menos de 6 horas', '6 o 7 horas', '8 horas o más'] },
  { group: 1, key: 'trabajo', text: '¿Cómo es tu trabajo o tu día?', why: 'Si pasas el día de pie o cargando, llegas con menos fuerzas al entrenamiento.', options: ['Sentado casi todo el día', 'De pie o en movimiento', 'Físico, con esfuerzo'] },
  { group: 1, key: 'estres', text: '¿Cuánto estrés tienes ahora?', why: 'El estrés también se recupera, y cuenta como carga.', options: ['Poco', 'Normal', 'Mucho'] },
  { group: 1, key: 'otro', text: '¿Haces otro deporte?', why: 'Se suma a la carga de la semana. Puedes marcar varios o ninguno.', options: ['Correr', 'Bici', 'Gimnasio o pesas', 'Otro deporte'], multi: true },
  { group: 2, key: 'dias', text: '¿Qué días puedes entrenar?', why: 'Marca los que de verdad vas a cumplir.', options: [...WEEKDAYS], multi: true, required: true },
  { group: 2, key: 'tiempo', text: '¿Cuánto rato tienes cada día?', why: 'Ajusta cuántos ejercicios entran.', options: ['Media hora', 'Una hora', 'Hora y media'] },
  { group: 2, key: 'material', text: '¿Qué tienes para entrenar?', why: 'Puedes marcar varias cosas.', options: ['Tabla de dedos', 'Barra de dominadas', 'Gimnasio', 'Muro de bloque'], multi: true },
  { group: 2, key: 'sesiones', text: '¿Cuántas veces a la semana escalas ya?', why: 'Para no sumar carga encima de lo que ya haces.', options: ['Ninguna', '1 o 2', '3 o 4', '5 o más'] },
  { group: 3, key: 'constante', text: '¿Cuánto llevas entrenando 2 o 3 días por semana sin parar?', why: 'Decide si ya puedes usar cargas altas.', options: ['No entreno así', 'Menos de año y medio', 'Entre año y medio y 2', 'Más de 2 años'] },
  { group: 3, key: 'parado', text: '¿Has parado de entrenar hace poco?', why: 'Si vuelves de una pausa, se empieza con menos.', options: ['No', 'Paré menos de 1 mes', 'Paré de 1 a 3 meses'] },
  { group: 3, key: 'pesas', text: '¿Cómo vas con las pesas?', why: 'Decide qué ejercicios de gimnasio entran.', options: ['Nada', 'Algo, con máquinas', 'Peso libre y con técnica'] },
  { group: 3, key: 'colgado', text: '¿Has entrenado colgado de los dedos?', why: 'Si nunca lo has hecho, se empieza sin peso extra.', options: ['Nunca', 'Alguna vez', 'De forma regular'], skip: noTabla },
  { group: 4, key: 'domi', text: '¿Cuántas dominadas seguidas haces?', why: 'Marca cómo entrenar la tracción.', options: ['Ninguna todavía', 'De 1 a 5', 'De 6 a 12', 'Más de 12'] },
  { group: 4, key: 'lastre', text: '¿Qué peso extra aguantas en 5 dominadas?', why: 'Es tu fuerza máxima de tirón.', options: ['No lo sé', 'Ninguno, solo mi peso', 'Hasta 10 kg', 'De 10 a 25 kg', 'Más de 25 kg'], skip: (a) => !a.material?.includes(1) && !a.material?.includes(2) },
  { group: 4, key: 'canto', text: '¿En qué canto cuelgas ahora de los dedos?', why: 'Se empieza donde aguantas 10 segundos limpios; después se baja de canto poco a poco.', options: EDGES.map((e) => `${e} mm`), skip: noTabla },
  { group: 4, key: 'regleta', text: '¿Cuánto aguantas colgado en ese canto, sin peso extra?', why: 'Es la medida de partida de los dedos.', options: ['No lo sé', 'Menos de 10 segundos', 'De 10 a 20', 'De 20 a 40', 'Más de 40'], skip: noTabla },
  { group: 5, key: 'anos', text: '¿Cuánto llevas escalando?', why: 'Los dedos tardan años en adaptarse.', options: ['Menos de 1 año', '1 o 2 años', 'De 2 a 5 años', 'Más de 5 años'] },
  { group: 5, key: 'disciplina', text: '¿Qué es lo que más escalas?', why: 'El plan se inclina hacia eso.', options: ['Bloque', 'Deportiva', 'Vías largas', 'De todo'] },
  { group: 5, key: 'roca', text: '¿Cuándo sueles salir a escalar a roca?', why: 'Para no cargarte justo antes. Puedes dejarlo en blanco.', options: ['Sábado', 'Domingo', 'Algún día entre semana', 'Casi nunca'], multi: true },
  { group: 5, key: 'freno', text: '¿Qué crees que te frena más?', why: 'La técnica y la cabeza no se entrenan con un plan de fuerza: te lo diré si es tu caso.', options: ['La fuerza', 'La resistencia', 'La técnica', 'La cabeza (miedo o nervios)', 'No lo sé'] },
  { group: 5, key: 'grado', text: '¿Qué bloques te salen casi siempre?', why: 'Para elegir la dificultad en la pared.', options: GRADE_BANDS },
  { group: 5, key: 'via', text: '¿Y en cuerda, qué vías te salen casi siempre?', why: 'Para saber de qué partes en deportiva.', options: ['No hago cuerda', 'Hasta 5+', 'De 6a a 6b+', 'De 6c a 7a', '7a+ o más'] },
  { group: 6, key: 'objetivo', text: '¿Qué quieres mejorar?', why: 'Es lo que más peso tendrá en tu semana.', options: ['Fuerza de dedos', 'Tirar más fuerte', 'Aguantar más', 'Un poco de todo'] },
  { group: 6, key: 'metaTipo', text: '¿Cuál es tu objetivo?', why: 'Un objetivo concreto es el que permite medir si avanzas.', options: META_TYPES },
  { group: 6, key: 'metaGrado', text: '¿A qué nivel quieres llegar?', why: 'Lo comparo con tu nivel de hoy para decirte si es realista.', options: ['Hasta 5+', '6A–6B+ (6a–6b+ en vía)', '6C–7A (6c–7a en vía)', '7A+ o más (7a+ en vía)'], skip: (a) => a.metaTipo === undefined || a.metaTipo === 3 },
  { group: 6, key: 'fechaMeta', text: '¿Para qué fecha?', why: 'Con fecha, el plan reparte las fases hacia ella y baja la carga justo antes. Puedes dejarla en blanco.', options: [], date: true, optional: true },
  { group: 6, key: 'importancia', text: '¿Qué importancia tiene para ti?', why: 'Decide cuánto compromiso se te pide.', options: ['Es para pasarlo bien', 'Me importa', 'Es lo más importante este año'] },
  { group: 6, key: 'empieza', text: '¿Cuándo quieres empezar el plan?', why: 'Si empiezas hoy, el test de partida es hoy mismo.', options: ['Hoy', 'Otro día'] },
  { group: 6, key: 'inicio', text: '¿Qué día empiezas?', why: 'Ese día harás el test de partida.', options: [], date: true, skip: (a) => a.empieza !== 1 },
]

/** Preguntas que se hacen a esta persona (las que no aplican se saltan). */
export const visible = (a: Partial<Answers>) => QUESTIONS.filter((q) => !q.skip?.(a))

/** ¿Está contestada? Las opcionales y las de varias opciones sin «required» valen en blanco. */
export function answered(q: Question, a: Partial<Answers>): boolean {
  if (q.optional) return true
  const v = a[q.key]
  if (q.multi) return !q.required || (Array.isArray(v) && v.length > 0)
  return q.num ? typeof v === 'number' && v >= q.num.min && v <= q.num.max : v !== undefined
}

/** Cuántos meses de margen hay hasta la fecha, para el plan (0 = sin fecha, 1 = hasta 3 meses, 2 = más). */
export function fechaFrom(fechaMeta: string | undefined, today: string): number {
  if (!fechaMeta) return 0
  const weeks = (Date.parse(fechaMeta) - Date.parse(today)) / 604_800_000
  return weeks <= 0 ? 0 : weeks <= 13 ? 1 : 2
}
/** Las respuestas con lo que se deduce de la fecha. */
export const withDerived = (a: Answers, today: string): Answers => ({ ...a, fecha: a.fechaMeta ? fechaFrom(a.fechaMeta, today) : a.fecha })

/** Cada respuesta es la posición de la opción elegida; `material` admite varias. */
export type Answers = {
  edad: number; anos: number; constante: number; grado: number; dolor: number; domi: number; regleta: number
  objetivo: number; dias: number[]; tiempo: number; material: number[]; fecha: number
  via: number; disciplina: number; lesion: number; roca: number[]; sueno: number
  /** Añadidas después: sin ellas (cuestionarios antiguos) el plan se calcula como antes. */
  peso?: number; altura?: number; medico?: number; trabajo?: number; estres?: number; otro?: number[]; sesiones?: number
  canto?: number; parado?: number; pesas?: number; colgado?: number; lastre?: number; freno?: number
  metaTipo?: number; metaGrado?: number; fechaMeta?: string; importancia?: number
  /** 0 = hoy, 1 = otro día (`inicio`). */
  empieza?: number; inicio?: string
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
/** `custom`: la semana n del bloque se hace con estas sesiones en lugar de la semana tipo. */
export type PlanSpec = { name: string; blocks: { name: string; goal: BlockGoal; weeks: number; sessions: SpecSession[]; custom?: { week: number; sessions: SpecSession[] }[] }[] }

/**
 * Cómo empieza un plan nuevo: desde el día elegido (los días anteriores de esa semana no cuentan) y, ese primer día,
 * un test de partida adaptado a la persona. `have` son los tests que ya tiene medidos hace poco: esos no se repiten,
 * y si no falta ninguno no hay test. Solo para un plan nuevo: rehacerlo cada mes no vuelve a empezar midiendo.
 * shortcut: si el día de inicio no es uno de sus días de entreno, el test se añade ese día de todas formas.
 */
export function startPlan(spec: PlanSpec, a: Answers, start: string, have: Iterable<string> = []): PlanSpec {
  const first = spec.blocks[0]
  if (!first) return spec
  const skip = new Set(have)
  let list = exercises('test', a, assess(a, start).level).filter((e) => !skip.has(e.name))
  if (!list.some((e) => /^Test (máximo de dedos|de suspensión)/.test(e.name))) list = list.filter((e) => e.name !== 'Calentamiento de dedos')
  const measure = hasTests(list)
  const wd = (Date.parse(start) / 86_400_000 + 3) % 7 | 0 // lunes = 0
  if (wd === 0 && !measure) return spec
  const sorted = [...first.sessions].sort((x, y) => x.weekday - y.weekday)
  const day: SpecSession[] = measure ? [{ weekday: wd, kind: 'test', title: 'Test de partida', exercises: list }] : sorted.filter((x) => x.weekday === wd)
  return { ...spec, blocks: [{ ...first, custom: [{ week: 1, sessions: [...day, ...sorted.filter((x) => x.weekday > wd)] }] }, ...spec.blocks.slice(1)] }
}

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

/** Series de menos por cansancio: duerme poco y va con estrés o con trabajo físico, o vuelve de una pausa larga. */
// shortcut: dos señales de cansancio (o una pausa de más de un mes) bajan una serie; afinar con datos de varios meses.
export const fatigue = (a: Pick<Answers, 'sueno' | 'estres' | 'trabajo' | 'parado'>) =>
  ([a.sueno === 0, a.estres === 2, a.trabajo === 2].filter(Boolean).length >= 2 ? 1 : 0) + (a.parado === 2 ? 1 : 0)

/** ¿Hay algo que medir? Calentar y estirar solos no son un test. */
const hasTests = (list: SpecExercise[]) => list.some((e) => e.name.startsWith('Test'))

type Kind = 'dedos' | 'gimnasio' | 'resistencia' | 'movilidad' | 'test'
const TITLES: Record<Kind, string> = { dedos: 'Dedos', gimnasio: 'Gimnasio', resistencia: 'Resistencia en bloques', movilidad: 'Movilidad', test: 'Test de máximos' }

// shortcut: los cortes (20 s en regleta para añadir peso, 2 años de constancia) son una primera propuesta; que los revise alguien que entrene.
function exercises(kind: Kind, a: Answers, level: Level): SpecExercise[] {
  const has = (i: number) => a.material.includes(i)
  const fingers = a.dolor !== 1
  const shoulder = a.dolor === 2
  const pull = a.dolor === 0 && (has(1) || has(2))
  const weighted = fingers && a.lesion !== 1 && a.edad > 0 && a.constante === 3 && a.regleta >= 3 && a.parado !== 2 && (a.colgado ?? 1) > 0
  const timedHang = !weighted && fingers && has(0) && a.edad > 0 && a.lesion !== 1 && a.parado !== 2 && (a.regleta ?? 0) >= 2
  const kg = (f: number) => Math.round((a.peso ?? 0) * f)
  const stretch = (name: string): SpecExercise => ({ name, sets: 2, work_s: 60, set_rest_s: 30 })
  const care: SpecExercise[] = shoulder ? [] : [{ name: 'Rotación externa con goma', section: 'compensatorio', sets: 2, reps: 12 }]
  const list: Record<Kind, SpecExercise[]> = {
    dedos: [
      { name: 'Calentamiento de dedos', section: 'calentamiento' },
      ...(fingers && has(0) ? [weighted
        ? { name: 'Suspensión máxima 10"', sets: 3, work_s: 10, set_rest_s: 180, ...(a.peso ? { notes: `Canto de ${edgeOf(a)} mm. Carga de partida orientativa: ${kg(0.05)}–${kg(0.1)} kg extra (5–10 % de tu peso). El test de máximos la ajusta.` } : {}) }
        : { name: 'Suspensión en barra o canto grande (iniciación)', sets: 3, work_s: 10, set_rest_s: 120, notes: 'Sin peso extra y en canto grande.' }] : []),
      ...(weighted && level === 'avanzado' && a.domi === 3 && a.edad === 2 && a.dolor === 0 && has(3) ? [{ name: 'Campus board', sets: 4, reps: 6, set_rest_s: 180 }] : []),
      ...care,
    ],
    gimnasio: [
      { name: 'Calentamiento general', section: 'calentamiento' },
      ...(pull ? [a.domi === 0
        ? { name: 'Dominadas excéntricas', sets: 3, reps: 3, set_rest_s: 120, notes: 'Sube de un salto y baja en 5 segundos.' }
        : { name: 'Dominadas con lastre', sets: 4, reps: level === 'principiante' ? 3 : 5, set_rest_s: 150, notes: level === 'principiante' || a.pesas === 0 || a.lastre === 1 ? 'Sin peso extra.' : '' }] : []),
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
    // Cada uno mide lo que puede medir sin riesgo: con lastre quien ya lo aguanta, sin lastre quien cuelga 10 s o más, y nada de dedos para el resto
    test: [
      { name: 'Calentamiento general', section: 'calentamiento' },
      ...(weighted || timedHang ? [{ name: 'Calentamiento de dedos', section: 'calentamiento' as const }] : []),
      ...(weighted ? [{ name: 'Test máximo de dedos 20 mm', sets: 3, work_s: 10, set_rest_s: 180, notes: `Canto de ${edgeOf(a)} mm, 10 s limpios. Empieza sin peso extra y sube 2,5 kg por intento, con 3 min de descanso. Apunta el mayor lastre.${a.peso ? ` Para ti, subidas de ${Math.max(1, Math.round(a.peso * 0.03))} kg también valen.` : ''}` }]
        : timedHang ? [{ name: 'Test de suspensión en regleta de 14 mm', sets: 2, work_s: 20, set_rest_s: 180, notes: 'Cuelga sin peso extra hasta que se te abra la mano, 20 s como máximo. No fuerces.' }] : []),
      ...(pull && a.domi > 0 ? [{ name: 'Test de dominadas seguidas', sets: 1, notes: 'Máximo de dominadas completas sin lastre. Descansa 5 min antes.' }] : []),
      ...(pull && a.domi >= 2 && a.edad === 2 && a.pesas !== 0 && level !== 'principiante' ? [{ name: 'Test máximo de dominada', sets: 1, notes: 'Aproxima con +10 % y +20 % de tu peso hasta una dominada completa muy difícil. Apunta el lastre.' }] : []),
      ...(fingers && has(3) ? [{ name: 'Test de bloque máximo', sets: 1, notes: 'El grado más alto que encadenes hoy, calentando antes.' }] : []),
      { name: 'Estiramiento de antebrazos', section: 'compensatorio', sets: 2, work_s: 60, set_rest_s: 30 },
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
  const flojo = a.flojo ?? (a.freno === 1 ? 'resistencia' : undefined)
  const weak = a.dolor === 0 && flojo && { dedos: 'dedos', tiron: 'gimnasio', resistencia: 'resistencia' }[flojo] === kind
    ? liked.find((e) => e.sets && !e.section) : undefined
  const all = liked.map((e) => (e.sets && !e.section && kind !== 'test' ? { ...e, sets: Math.max(1, e.sets + (a.carga ?? 0) - fatigue(a) + (e === weak ? 1 : 0)) } : e))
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
    if (phase === 'Descarga' && days[0] && hasTests(exercises('test', a, level))) days = [[days[0][0], 'test'], ...days.slice(1)]
    blocks.push({ name: phase, goal: GOALS[phase], weeks: 1, sessions: days.map(([weekday, kind]) => ({ weekday, kind, title: TITLES[kind], exercises: exercises(kind, a, level) })) })
  }
  return { name, blocks }
}

/**
 * ¿Es realista el objetivo? Compara el tramo de grado que quiere con el que saca hoy y el tiempo que hay.
 * shortcut: un escalón del cuestionario ≈ 3 meses de trabajo; afinar con lo que vayan logrando.
 */
export function goalCheck(a: Answers, today: string): { note: string; adjust: boolean } | null {
  if (a.metaTipo === undefined || a.metaTipo === 3 || a.metaGrado === undefined) return null
  const now = a.metaTipo === 1 ? Math.max(0, a.via - 1) : a.grado
  const gap = a.metaGrado - now
  const weeks = a.fechaMeta ? Math.round((Date.parse(a.fechaMeta) - Date.parse(today)) / 604_800_000) : null
  const goal = `${META_TYPES[a.metaTipo]!.toLowerCase()} de nivel ${GRADE_BANDS[a.metaGrado]}${a.fechaMeta ? ` para el ${shortDate(a.fechaMeta, true)}` : ''}`
  if (gap <= 0) return { note: `Tu objetivo, ${goal}, está dentro de tu nivel de hoy: se trata de consolidarlo y llegar con fuerzas.`, adjust: false }
  if (gap === 1 && (weeks === null || weeks >= 12)) return { note: `Tu objetivo, ${goal}, es exigente pero razonable${weeks === null ? '' : ` en ${weeks} semanas`}.`, adjust: false }
  return { note: `Tu objetivo, ${goal}, ${gap === 1 ? `llega muy justo${weeks === null ? '' : ` con ${weeks} semanas`}` : 'sube más de un escalón'}: te propongo un objetivo intermedio y ver cómo avanzas el primer mes.`, adjust: true }
}

export function assess(a: Answers, today = todayLocal()): { level: Level; notes: string[]; plan: PlanSpec } {
  const level: Level = a.anos === 0 || a.constante === 0 || a.edad === 0 ? 'principiante' : a.constante === 3 && a.anos >= 2 && Math.max(a.grado, a.via - 1) >= 2 ? 'avanzado' : 'intermedio'
  const phases: Phase[] = level === 'intermedio' ? ['Fuerza', 'Fuerza', 'Base', 'Descarga']
    : level === 'avanzado' && a.fecha === 1 ? ['Fuerza', 'Fuerza', 'Fuerza', 'Descarga'] : ['Base', 'Base', 'Fuerza', 'Descarga']
  const wanted: Kind[][] = [['dedos', 'gimnasio', 'movilidad', 'resistencia'], ['gimnasio', 'dedos', 'movilidad', 'gimnasio'],
    ['resistencia', 'gimnasio', 'resistencia', 'movilidad'], ['dedos', 'gimnasio', 'resistencia', 'movilidad']]
  // Quien hace sobre todo cuerda y quiere de todo, trabaja más la resistencia
  const goal = a.objetivo === 3 && (a.disciplina === 1 || a.disciplina === 2) ? 2 : a.objetivo
  // Quien ya escala 3 veces o más por semana ya hace resistencia: no se le suma, salvo que sea lo que quiere mejorar
  const climbsMuch = (a.sesiones ?? 0) >= 2 && a.objetivo !== 2
  const kinds = wanted[goal]!.map((k): Kind => (k === 'resistencia' && climbsMuch ? 'movilidad' : k !== 'dedos' ? k : a.dolor === 1 ? 'movilidad' : level === 'principiante' ? 'resistencia' : 'dedos'))
  const days = a.dias.length ? [...a.dias].sort((x, y) => x - y) : [0, 3]
  const aim = goalCheck(a, today)
  const notes = [
    ...(aim ? [aim.note] : []),
    ...(a.freno !== undefined && a.freno >= 2 && a.freno <= 3 ? [`Dices que te frena ${a.freno === 2 ? 'la técnica' : 'la cabeza'}: un plan de fuerza no lo entrena. Dedica una sesión de escalada a eso (proyectos, pies, caídas).`] : []),
    ...(a.medico ? ['Te han dicho que evites algo: enséñale este plan a tu médico o fisio antes de empezar.'] : []),
    ...(a.parado === 2 ? ['Vuelves de una pausa: una serie menos y sin peso extra hasta que te sientas bien.'] : []),
    ...(fatigue(a) > (a.parado === 2 ? 1 : 0) ? ['Duermes poco y vas con estrés o trabajo físico: una serie menos en cada ejercicio.'] : []),
    ...(a.otro?.some((i) => i < 2) ? ['Haces otro deporte: no pongas una sesión dura el día después de uno exigente.'] : []),
    ...((a.sesiones ?? 1) === 0 ? ['No escalas ahora mismo: sal al menos un día por semana, el plan es un complemento.'] : climbsMuch ? ['Ya escalas bastante: cambio la resistencia por movilidad para no sobrecargar.'] : []),
    ...(a.dolor === 1 ? ['Te molestan los dedos: fuera las suspensiones y las dominadas. Si sigue, ve a un fisio.'] : []),
    ...(a.dolor >= 2 ? ['Sin dominadas mientras te moleste. Consúltalo con un fisio.'] : []),
    ...(a.dolor !== 1 && (a.edad === 0 || a.constante < 3 || a.regleta < 3) ? ['Suspensiones sin peso extra y en canto grande, de momento.'] : []),
    ...(a.tiempo === 0 ? ['Sesiones cortas: solo lo importante.'] : []),
    ...(a.lesion ? ['Con la lesión reciente, sube poco a poco y para si molesta.'] : []),
    ...(a.sueno === 0 ? ['Duermes poco: si llegas cansado, quita una serie.'] : []),
    ...(weekend(a) ? ['Vas a roca el fin de semana: lo duro va a principios de semana.'] : []),
    ...(a.fecha ? ['La última semana baja la carga para que llegues con fuerzas.'] : []),
    'La cuarta semana es de descarga: ahí es cuando se mejora.',
    'Cada mes repasamos tu peso, sueño, molestias y escalada, y rehacemos las 4 semanas siguientes.',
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
