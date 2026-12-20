import { GROUPS, QUESTIONS } from './onboarding.ts'

export const QUESTION_TYPES = { una: 'Elegir una', varias: 'Elegir varias', texto: 'Texto libre', numero: 'Número', fecha: 'Fecha' } as const
export type QType = keyof typeof QUESTION_TYPES
export type CoachQuestion = { id: string; text: string; type: QType; options?: string[]; why?: string }
export type Block = { title: string; questions: CoachQuestion[] }
/** Opciones: posición elegida (o posiciones); número, texto o fecha: el valor. */
export type CoachAnswers = Record<string, number | number[] | string>

export const hasOptions = (t: QType) => t === 'una' || t === 'varias'

/** Nuestro cuestionario como plantilla: un bloque por grupo, editable entero. */
export const ourTemplate = (): Block[] => GROUPS.map((title, g) => ({
  title,
  questions: QUESTIONS.filter((q) => q.group === g).map((q): CoachQuestion => ({
    id: q.key, why: q.why, text: q.num ? `${q.text} (${q.num.unit})` : q.text,
    type: q.num ? 'numero' : q.date ? 'fecha' : q.multi ? 'varias' : 'una',
    ...(q.options.length && { options: [...q.options] }),
  })),
}))

/** Quita huecos (preguntas, opciones y bloques vacíos) antes de guardar. */
export const tidy = (blocks: Block[]): Block[] => blocks.map((b, i) => ({
  title: b.title.trim() || `Bloque ${i + 1}`,
  questions: b.questions.filter((q) => q.text.trim()).map((q) => ({
    ...q, text: q.text.trim(), options: hasOptions(q.type) ? (q.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined,
  })),
})).filter((b) => b.questions.length)

/** Qué falta para poder guardar, o null. */
export function problemWith(name: string, blocks: Block[]): string | null {
  if (!name.trim()) return 'Ponle un nombre'
  const all = tidy(blocks).flatMap((b) => b.questions)
  if (!all.length) return 'Añade al menos una pregunta'
  const short = all.find((q) => hasOptions(q.type) && (q.options?.length ?? 0) < 2)
  return short ? `«${short.text}» necesita al menos dos opciones` : null
}

/** Las de elegir una y los números hay que contestarlas; el resto puede quedar en blanco. */
export const isAnswered = (q: CoachQuestion, a: CoachAnswers) => (q.type === 'una' || q.type === 'numero' ? a[q.id] !== undefined : true)

export function answerText(q: CoachQuestion, a: CoachAnswers): string {
  const v = a[q.id]
  if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) return 'Sin contestar'
  if (Array.isArray(v)) return v.map((i) => q.options?.[i]).join(', ')
  return hasOptions(q.type) ? q.options?.[v as number] ?? '' : String(v)
}
