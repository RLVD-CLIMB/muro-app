import type { GroupClimb } from './community.ts'
import { defaultPoints, league } from './league.ts'

const c = (userId: string, name: string, problemId: string, grade: number, hidden = false): GroupClimb => ({
  userId, name, hidden, problemId, climbedOn: '2026-03-02', createdAt: '2026-03-02T10:00:00Z', grade, setterId: 's', noSharing: false,
})

test('de partida: 10 puntos hasta 6A y 2 más por cada grado por encima', () => {
  expect(defaultPoints(0)).toBe(10)
  expect(defaultPoints(4)).toBe(10)
  expect(defaultPoints(10)).toBe(22)
})

test('suma una vez cada bloque distinto, sin los ocultos, de más a menos puntos', () => {
  const rows = league([c('u1', 'Ana', 'a', 4), c('u1', 'Ana', 'a', 4), c('u2', 'Pau', 'b', 6), c('u3', 'Oculto', 'c', 20, true)])
  expect(rows.map((r) => [r.name, r.points])).toEqual([['Pau', 14], ['Ana', 10]])
})

test('usa los puntos que fija el administrador y, si falta un grado, el de partida', () => {
  const rows = league([c('u1', 'Ana', 'a', 4), c('u1', 'Ana', 'b', 10)], { 4: 1 })
  expect(rows[0]!.points).toBe(1 + 22)
})

test('a igualdad de puntos, por nombre', () => {
  expect(league([c('u2', 'Pau', 'a', 4), c('u1', 'Ana', 'b', 4)]).map((r) => r.name)).toEqual(['Ana', 'Pau'])
})
