import { expect, test } from 'vitest'
import type { Answers } from './onboarding.ts'
import { gradeBand, review } from './review.ts'

const a: Answers = { edad: 2, anos: 2, constante: 3, grado: 1, dolor: 0, domi: 2, regleta: 3, objetivo: 3, dias: [0, 2, 4], tiempo: 1, material: [0], fecha: 0, via: 2, disciplina: 0, lesion: 0, roca: [], sueno: 2 }
const month = { due: 12, done: 11, rpe: 6, topGrade: null }

test('si cumples y vas con margen, sube la carga, hasta un tope', () => {
  expect(review(a, month).answers.carga).toBe(1)
  expect(review({ ...a, carga: 2 }, month).answers.carga).toBe(2)
  expect(review({ ...a, dolor: 1 }, month).answers.carga).toBeUndefined()
})

test('si ha sido muy duro baja, y si no llegas a la mitad quita un día', () => {
  expect(review(a, { ...month, rpe: 9 }).answers.carga).toBe(-1)
  expect(review(a, { ...month, done: 4 }).answers.dias).toEqual([0, 2])
})

test('un grado nuevo sube el nivel', () => {
  expect(gradeBand(8)).toBe(2)
  const r = review(a, { ...month, topGrade: 8 })
  expect(r.answers.grado).toBe(2)
  expect(r.changes.join(' ')).toContain('De 6C a 7A')
})

test('si este mes no mejora y antes sí, vuelve a lo que funcionó', () => {
  const past = [{ dias: [0, 2], carga: 0, improved: true, top: 6 }]
  const r = review(a, { ...month, improved: false }, past)
  expect(r.answers.dias).toEqual([0, 2])
  expect(r.changes[0]).toContain('entrenando 2 días mejoraste')
  expect(review(a, { ...month, improved: true }, past).answers.dias).toEqual(a.dias)
  expect(review({ ...a, dolor: 1 }, { ...month, improved: false }, past).answers.dias).toEqual(a.dias)
})

test('detecta el punto débil', () => {
  expect(review({ ...a, grado: 2, regleta: 1 }, month).answers.flojo).toBe('dedos')
  expect(review({ ...a, grado: 2 }, { ...month, pullups: 3 }).answers.flojo).toBe('tiron')
  expect(review(a, { ...month, topGrade: 6, sport: 6 }).answers.flojo).toBe('resistencia')
  expect(review({ ...a, grado: 2, regleta: 1, dolor: 1 }, month).answers.flojo).toBeUndefined()
})

test('cuando ya no molesta nada, vuelve lo que se quitó', () => {
  expect(review({ ...a, opinion: { 'Flexiones': 'molesta', 'Plancha': 'gusta' } }, month).answers.opinion).toEqual({ 'Plancha': 'gusta' })
})

test('el repaso mensual avisa del cansancio y de un objetivo que ya no cuadra', () => {
  const tired = review({ ...a, sueno: 0, estres: 2 }, month).changes.join(' ')
  expect(tired).toContain('una serie menos')
  const goal = review({ ...a, grado: 1, metaTipo: 0, metaGrado: 3, fechaMeta: '2027-02-01' }, month, [], '2027-01-06').changes.join(' ')
  expect(goal).toContain('objetivo intermedio')
  expect(review({ ...a, grado: 1, metaTipo: 0, metaGrado: 1 }, month, [], '2027-01-06').changes.join(' ')).not.toContain('objetivo intermedio')
})

test('con un cuarto de tu peso de lastre se baja un canto con menos peso; sin peso suficiente se queda', () => {
  const b = { ...a, peso: 70, canto: 1, regleta: 4 }
  const r = review(b, { ...month, hangKg: 18 })
  expect(r.answers).toMatchObject({ canto: 2, regleta: 3 })
  expect(r.changes.join(' ')).toContain('bajamos al de 30 mm')
  expect(review(b, { ...month, hangKg: 10 }).answers.canto).toBe(1)
  expect(review({ ...b, canto: 5 }, { ...month, hangKg: 30 }).answers.canto).toBe(5) // 15 mm es el último
})

test('si no aguantas 10 s en el canto, se sube de canto; en el más grande ya no hay más', () => {
  const r = review({ ...a, regleta: 1, canto: 4 }, month)
  expect(r.answers).toMatchObject({ canto: 3, regleta: 2 })
  expect(r.changes.join(' ')).toContain('subimos al de 25 mm')
  expect(review({ ...a, regleta: 1, canto: 0 }, month).answers.canto).toBe(0)
})
