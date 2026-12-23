import type { ProblemListItem } from '../data/problems.ts'
import type { GroupClimb } from './community.ts'
import { daysLeftText, farewell, isLeaving } from './farewell.ts'

const p = (id: string, avg_stars: number | null, repeats: number, setter_id = 's', extra = {}) =>
  ({ id, name: id, avg_stars, repeats, setter_id, setterName: setter_id, is_draft: false, ...extra }) as unknown as ProblemListItem
const c = (userId: string, problemId: string, attempts: number | null = 2, hidden = false) =>
  ({ userId, name: userId, problemId, attempts, hidden }) as unknown as GroupClimb

test('la despedida sale dos semanas antes y dos después; sin fecha, nunca', () => {
  expect(isLeaving(null, '2026-12-23')).toBe(false)
  expect(isLeaving('2027-01-06', '2026-12-23')).toBe(true)
  expect(isLeaving('2027-01-07', '2026-12-23')).toBe(false)
  expect(isLeaving('2026-12-09', '2026-12-23')).toBe(true)
  expect(isLeaving('2026-12-08', '2026-12-23')).toBe(false)
})

test('los días que quedan, dichos como una persona', () => {
  expect(daysLeftText('2026-12-28', '2026-12-23')).toBe('Quedan 5 días')
  expect(daysLeftText('2026-12-24', '2026-12-23')).toBe('Mañana es el último día')
  expect(daysLeftText('2026-12-23', '2026-12-23')).toBe('Hoy es el último día')
  expect(daysLeftText('2026-12-20', '2026-12-23')).toBe('Su último día fue el 20 de diciembre')
})

test('última oportunidad: lo que no he hecho, lo mejor valorado primero y sin borradores', () => {
  const f = farewell([p('a', 3, 1), p('b', 5, 1), p('c', null, 0), p('d', 5, 9), p('x', 5, 0, 's', { is_draft: true })], [c('yo', 'a')], 'yo')
  expect(f.chances.map((x) => x.id)).toEqual(['d', 'b', 'c'])
  expect(f.best.map((x) => x.id)).toEqual(['d', 'b', 'a'])
  expect(f.blocks).toBe(4)
})

test('lo mío y los protagonistas cuentan bloques distintos; quien se oculta no sale', () => {
  const f = farewell([p('a', 3, 1, 'yo'), p('b', 3, 1, 'ana'), p('d', 3, 1, 'ana')],
    [c('yo', 'a', 1), c('yo', 'a', 1), c('ana', 'a', 1), c('ana', 'b'), c('secreta', 'a', 1, true), c('secreta', 'b', 1, true), c('secreta', 'd', 1, true)], 'yo')
  expect(f.mine).toEqual({ done: 1, flash: 1, set: 1 })
  expect(f.highlights.map((h) => [h.label, h.name, h.n])).toEqual([
    ['Más bloques hechos', 'ana', 2], ['Más veces a la primera', 'ana', 1], ['Más bloques creados', 'ana', 2],
  ])
  expect(farewell([], [], 'yo').highlights).toEqual([])
})
