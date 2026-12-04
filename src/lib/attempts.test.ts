import { attemptsLabel } from './attempts.ts'

test('attemptsLabel: flash, número, 10+ y sin dato', () => {
  expect(attemptsLabel(1)).toBe('Flash')
  expect(attemptsLabel(4)).toBe('4 intentos')
  expect(attemptsLabel(10)).toBe('10+ intentos')
  expect(attemptsLabel(null)).toBe('')
})
