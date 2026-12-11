import { expect, test } from 'vitest'
import { suggestLoad } from './progression.ts'

const pull = { id: 'x', measure: 'kg', category: 'tiron' }
const mark = (value: number | null, rpe: number | null, date = '2027-01-01') => ({ exercise_id: 'x', date, value, rpe })

test('si sobraba sube, si casi no pudo baja, y si fue lo justo repite', () => {
  expect(suggestLoad([mark(10, 5)], pull, false)).toEqual({ kg: 12.5, text: 'La última vez con 10 kg te sobraba: hoy prueba con 12,5 kg.' })
  expect(suggestLoad([mark(10, 9)], pull, false)!.kg).toBe(7.5)
  expect(suggestLoad([mark(10, 7)], pull, false)!.kg).toBe(10)
  expect(suggestLoad([mark(10, 5)], { ...pull, category: 'dedos' }, false)!.kg).toBe(11)
})

test('manda la última vez; sin peso habla de repeticiones o segundos', () => {
  expect(suggestLoad([mark(20, 5, '2027-01-08'), mark(10, 9, '2027-01-01')], pull, false)!.kg).toBe(22.5)
  expect(suggestLoad([mark(null, 5)], pull, true)!.text).toContain('segundos')
  expect(suggestLoad([mark(null, 7)], pull, false)).toBeNull()
  expect(suggestLoad([], pull, false)).toBeNull()
})
