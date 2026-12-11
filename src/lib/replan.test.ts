import { expect, test } from 'vitest'
import { cutMonday, remapDays, splitBlocks } from './replan.ts'

test('se cambia desde este lunes, o desde el siguiente si esta semana ya hay algo hecho', () => {
  expect(cutMonday('2027-01-13', '2027-01-04', [])).toBe('2027-01-11')
  expect(cutMonday('2027-01-13', '2027-01-04', ['2027-01-11'])).toBe('2027-01-18')
  expect(cutMonday('2027-01-13', '2027-02-01', [])).toBe('2027-02-01')
})

test('partir el plan: lo pasado se queda, lo de delante se rehace', () => {
  const b = (id: string, position: number, weeks: number) => ({ id, position, name: id, goal: 'base', weeks, custom_weeks: [] })
  const s = splitBlocks([b('a', 0, 2), b('b', 1, 2), b('c', 2, 1)], 3)
  expect(s.shorten).toEqual([{ id: 'b', weeks: 1 }])
  expect(s.drop).toEqual(['c'])
  expect(s.rest.map((r) => [r.block.id, r.weeks])).toEqual([['b', 1], ['c', 1]])
})

test('al cambiar de días las sesiones se reparten: si sobran días se repiten, si faltan se quitan', () => {
  const s = [{ weekday: 0, t: 'dedos' }, { weekday: 3, t: 'gym' }]
  expect(remapDays(s, [4, 1, 5]).map((x) => [x.weekday, x.t])).toEqual([[1, 'dedos'], [4, 'gym'], [5, 'dedos']])
  expect(remapDays(s, [2]).map((x) => [x.weekday, x.t])).toEqual([[2, 'dedos']])
})
