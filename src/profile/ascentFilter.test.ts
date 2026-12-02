import { expect, test } from 'vitest'
import { filterAscents, totals } from './ascentFilter.ts'

const a = (id: string, problemId: string, climbedOn: string, grade: number, stars = 3) => ({ id, problemId, problemName: problemId, climbedOn, grade, stars, problemGrade: grade })
const rows = [a('1', 'p1', '2026-03-01', 4, 5), a('2', 'p1', '2026-03-10', 4, 3), a('3', 'p2', '2026-04-02', 8, 4), a('4', 'p3', '2026-05-20', 12, 2)]

test('sin filtros salen todas', () => {
  expect(filterAscents(rows, {})).toHaveLength(4)
})

test('las fechas son un rango cerrado y cada extremo es opcional', () => {
  expect(filterAscents(rows, { from: '2026-03-10', to: '2026-04-02' }).map((r) => r.id)).toEqual(['2', '3'])
  expect(filterAscents(rows, { from: '2026-04-01' }).map((r) => r.id)).toEqual(['3', '4'])
  expect(filterAscents(rows, { to: '2026-03-01' }).map((r) => r.id)).toEqual(['1'])
})

test('el grado es un rango cerrado y cada extremo es opcional', () => {
  expect(filterAscents(rows, { gradeMin: 4, gradeMax: 8 }).map((r) => r.id)).toEqual(['1', '2', '3'])
  expect(filterAscents(rows, { gradeMin: 9 }).map((r) => r.id)).toEqual(['4'])
  expect(filterAscents(rows, { gradeMax: 3 })).toEqual([])
})

test('fecha y grado se suman', () => {
  expect(filterAscents(rows, { from: '2026-03-05', gradeMax: 8 }).map((r) => r.id)).toEqual(['2', '3'])
})

test('el total cuenta ascensiones, bloques distintos y la media de estrellas', () => {
  expect(totals(rows)).toEqual({ count: 4, blocks: 3, stars: 3.5 })
  expect(totals([])).toEqual({ count: 0, blocks: 0, stars: null })
})
