import type { ProblemListItem } from '../data/problems.ts'
import { applyFilter, filterFromParams, filterToParams, withFilter } from './filters.ts'

const p = (id: string, repeats: number) => ({
  id, repeats, is_draft: false, setter_grade: 5, consensus_grade: null, avg_stars: null,
  feet_rule: 'free', no_sharing: false, setter_id: 'u', created_at: '2026-01-01T00:00:00Z',
}) as ProblemListItem
const rows = Array.from({ length: 12 }, (_, i) => p(`p${i}`, i))
const ids = (q: string) => applyFilter(rows, filterFromParams(new URLSearchParams(q)), new Set()).map((r) => r.id)

test('rep= deja los que tienen al menos esas repeticiones', () => {
  expect(ids('rep=10').sort()).toEqual(['p10', 'p11'])
  expect(ids('rep=0')).toHaveLength(12)
  expect(filterToParams({ sort: 'newest', minRepeats: 3 }).toString()).toBe('rep=3')
})

test('azar= baraja todos sin repetir, igual con la misma semilla y distinto con otra', () => {
  expect(ids('azar=7')).toEqual(ids('azar=7'))
  expect([...ids('azar=7')].sort()).toEqual(rows.map((r) => r.id).sort())
  expect(ids('azar=7')).not.toEqual(ids('azar=8'))
  expect(ids('azar=7')).not.toEqual(ids(''))
})

test('quitar el azar y las repeticiones no toca la pared ni la carpeta', () => {
  const next = withFilter(new URLSearchParams('paredes=v1&carpeta=x&azar=3&rep=2'), { sort: 'newest' })
  expect(next.toString()).toBe('paredes=v1&carpeta=x')
})

test('orden por grado en los dos sentidos', () => {
  const graded = [3, 9, 1].map((g, i) => ({ ...p(`g${i}`, 0), setter_grade: g }))
  const order = (q: string) => applyFilter(graded, filterFromParams(new URLSearchParams(q)), new Set()).map((r) => r.setter_grade)
  expect(order('orden=grade')).toEqual([1, 3, 9])
  expect(order('orden=gradeDesc')).toEqual([9, 3, 1])
  expect(filterToParams({ sort: 'gradeDesc' }).toString()).toBe('orden=gradeDesc')
})
