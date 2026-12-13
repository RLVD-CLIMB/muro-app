import { EDGES, fatigue, goalCheck, QUESTIONS, type Answers, type Weak } from './onboarding.ts'
import { todayLocal } from './training.ts'

/** Lo que se ha hecho en las últimas cuatro semanas. */
export type Month = {
  due: number; done: number; rpe: number | null; topGrade: number | null
  /** Si ha subido alguna marca o grado; null si no hay con qué comparar. */
  improved?: boolean | null
  /** Lo más duro encadenado en cuerda, y las dominadas del último test. */
  sport?: number | null; pullups?: number | null
  /** El lastre del último test de dedos (kg), para decidir si ya toca bajar de canto. */
  hangKg?: number | null
}
/** Cómo se entrenó un mes y si sirvió: es la memoria de la app. */
export type Past = { dias: number[]; carga: number; improved: boolean | null; top: number | null }

const WEAK: Record<Weak, string> = {
  dedos: 'Lo que más te frena ahora son los dedos',
  tiron: 'Lo que más te frena ahora es la tracción',
  resistencia: 'Aguantas poco en cuerda para lo que sacas en bloque',
}

/** Compara lo que escala con lo que miden sus dedos y sus dominadas. */
// shortcut: cortes aproximados (un escalón del cuestionario por cada escalón de grado); afinar cuando haya datos de varios meses.
function weakest(a: Answers, m: Month): Weak | undefined {
  if (a.dolor !== 0) return
  // En cuerda se sacan normalmente grados más altos que en bloque
  if (m.sport != null && m.topGrade != null && m.sport <= m.topGrade) return 'resistencia'
  const fingers = a.regleta && a.lesion !== 1 ? a.grado + 1 - a.regleta : 0
  const pull = a.grado - a.domi
  if (fingers > 0 && fingers >= pull) return 'dedos'
  if (pull > 0) return 'tiron'
}

/** El tramo del cuestionario en el que cae un grado (índice de la escala). */
export const gradeBand = (g: number) => (g < 4 ? 0 : g < 8 ? 1 : g < 11 ? 2 : 3)

/**
 * La revisión mensual, con reglas fijas: devuelve las respuestas ajustadas para las siguientes
 * cuatro semanas y, en palabras, qué cambia y por qué. `a` trae ya la molestia de este mes.
 */
export function review(a: Answers, m: Month, past: Past[] = [], today = todayLocal()): { answers: Answers; changes: string[] } {
  const answers = { ...a }
  const changes: string[] = []
  const share = m.due ? m.done / m.due : 0
  const load = a.carga ?? 0
  // Si este mes no ha mejorado y antes, entrenando de otra manera, sí: se vuelve a aquello
  const worked = m.improved === false && share >= 0.5 && a.dolor === 0 && (m.rpe == null || m.rpe < 8.5)
    ? [...past].reverse().find((p) => p.improved && (p.carga !== load || p.dias.length !== a.dias.length)) : undefined
  if (worked) {
    answers.dias = worked.dias
    answers.carga = worked.carga
    const sets = worked.carga === load ? '' : worked.carga > load ? ' con más series' : ' con menos series'
    changes.push(`Este mes te has quedado igual y entrenando ${worked.dias.length} días${sets} mejoraste: volvemos a eso.`)
  } else if (m.due >= 4 && share < 0.5 && a.dias.length > 2) {
    answers.dias = [...a.dias].sort((x, y) => x - y).slice(0, -1)
    changes.push(`Has hecho ${m.done} de ${m.due} sesiones: te quito un día para que puedas cumplirlo.`)
  } else if (m.rpe != null && m.rpe >= 8.5) {
    if (load > -1) { answers.carga = load - 1; changes.push('Se te ha hecho muy duro: una serie menos en cada ejercicio.') }
  } else if (share >= 0.8 && (m.rpe == null || m.rpe <= 7.5) && a.dolor === 0 && load < 2) {
    answers.carga = load + 1
    changes.push('Has cumplido y vas con margen: una serie más en cada ejercicio.')
  }
  if (m.topGrade != null && gradeBand(m.topGrade) > a.grado) {
    answers.grado = gradeBand(m.topGrade)
    changes.push(`Ya sacas bloques más difíciles: subo tu nivel a «${QUESTIONS.find((q) => q.key === 'grado')!.options[answers.grado]}».`)
  }
  if (a.dolor === 0 && Object.values(a.opinion ?? {}).includes('molesta')) {
    answers.opinion = Object.fromEntries(Object.entries(a.opinion!).filter(([, said]) => said !== 'molesta'))
    changes.push('Ya no te molesta nada: vuelven los ejercicios que habíamos quitado.')
  }
  // shortcut: con un cuarto de tu peso de lastre se baja un canto y se vuelve a empezar con menos peso; afinar con datos reales.
  if (m.hangKg != null && a.peso && m.hangKg >= a.peso * 0.25 && (a.canto ?? 4) < EDGES.length - 1 && a.dolor === 0 && a.lesion !== 1) {
    answers.canto = (a.canto ?? 4) + 1
    answers.regleta = 3
    changes.push(`Ya cuelgas ${m.hangKg} kg de más en el canto de ${EDGES[a.canto ?? 4]} mm: bajamos al de ${EDGES[answers.canto]} mm con menos peso y volvemos a subir.`)
  }
  // La vara de medir: si no aguantas 10 s limpios en ese canto, se sube de canto hasta que los aguantes
  if (a.regleta === 1 && (a.canto ?? 4) > 0 && a.dolor === 0 && a.lesion !== 1 && answers.canto === a.canto) {
    answers.canto = (a.canto ?? 4) - 1
    answers.regleta = 2
    changes.push(`No aguantas 10 s en el canto de ${EDGES[a.canto ?? 4]} mm: subimos al de ${EDGES[answers.canto]} mm hasta que los aguantes.`)
  }
  if (m.pullups != null) answers.domi = m.pullups > 12 ? 3 : m.pullups > 5 ? 2 : m.pullups > 0 ? 1 : 0
  answers.flojo = weakest(answers, m)
  if (answers.flojo) changes.push(`${WEAK[answers.flojo]}: este mes le damos una serie más.`)
  if (a.dolor === 1) changes.push('Con molestias en los dedos, este mes sin suspensiones ni dominadas.')
  else if (a.dolor > 1) changes.push('Con esa molestia, este mes sin dominadas.')
  if (fatigue(answers) > 0) changes.push('Vas cansado o con mucha carga fuera del entreno: una serie menos en cada ejercicio, con la molestia que digas.')
  const aim = goalCheck(answers, today)
  if (aim?.adjust) changes.push(aim.note)
  if (changes.length === 0) changes.push('Vas bien: mismo nivel de carga otras cuatro semanas.')
  return { answers, changes }
}
