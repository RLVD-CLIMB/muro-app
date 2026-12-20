import { clearTries, loginBlocked, loginFailed, triesMessage } from './tries.ts'

beforeEach(() => localStorage.clear())

test('avisa desde el tercer fallo y al quinto bloquea', () => {
  expect(triesMessage(4)).toBeNull()
  expect(triesMessage(3)).toBeNull()
  expect(triesMessage(2)).toBe('Te quedan 2 intentos antes de un bloqueo de una hora.')
  expect(triesMessage(1)).toBe('Te queda 1 intento antes de un bloqueo de una hora.')
  expect(triesMessage(0)).toBe('Demasiados intentos. Vuelve a probar dentro de una hora.')
})

test('el quinto fallo al entrar bloquea ese email una hora desde ese momento', () => {
  const t = 1_000_000
  expect(loginBlocked('a@test.invalid', t)).toBe(false)
  expect([0, 1, 2, 3].map((i) => loginFailed('A@test.invalid ', t + i))).toEqual([4, 3, 2, 1])
  expect(loginFailed('a@test.invalid', t + 600_000)).toBe(0)
  expect(loginBlocked('a@test.invalid', t + 600_000 + 3_599_000)).toBe(true)
  expect(loginBlocked('b@test.invalid', t + 600_000)).toBe(false)
  expect(loginBlocked('a@test.invalid', t + 600_000 + 3_600_000)).toBe(false)
  expect(loginFailed('a@test.invalid', t + 600_000 + 3_600_000)).toBe(4)
  clearTries('a@test.invalid')
  expect(loginFailed('a@test.invalid', t)).toBe(4)
})
