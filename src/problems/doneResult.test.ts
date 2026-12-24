import { expect, test, vi } from 'vitest'
import { localToday } from '../lib/today.ts'

const m = vi.hoisted(() => ({ climbs: vi.fn(), ascents: vi.fn() }))
vi.mock('../data/community.ts', () => ({ listClimbs: m.climbs }))
vi.mock('../data/ascents.ts', () => ({ listAscents: m.ascents }))
vi.mock('../data/gradePoints.ts', () => ({ listGradePoints: async () => ({ 5: 10, 9: 30 }) }))
const { doneResult } = await import('./doneResult.ts')

const today = localToday()
const climb = (userId: string, problemId: string, grade: number, n = 0) =>
  ({ userId, name: userId, hidden: false, problemId, climbedOn: today, createdAt: `${today}T10:0${n}:00Z`, grade, setterId: 'x', noSharing: false })

test('suma puntos, sube de puesto y dice cuánto falta para la corona', async () => {
  m.climbs.mockResolvedValue([climb('Dani', 'p1', 5, 1), climb('Dani', 'p1', 5, 2), climb('yo', 'p2', 5), climb('Eva', 'p9', 9), climb('yo', 'p1', 5, 3)])
  m.ascents.mockResolvedValue([climb('Dani', 'p1', 5, 1), climb('Dani', 'p1', 5, 2), climb('yo', 'p1', 5, 3)])
  expect(await doneResult('yo', 'p1')).toEqual({ points: 10, lines: [
    ['🏆', 'Subes al 2.º del mes'], ['👑', 'Te faltan 2 veces para quitarle la corona a Dani']] })
})

test('la primera del mes sube; repetir no suma; el rey puede ser uno mismo', async () => {
  m.climbs.mockResolvedValue([climb('yo', 'p1', 5)])
  m.ascents.mockResolvedValue([climb('yo', 'p1', 5)])
  expect(await doneResult('yo', 'p1')).toEqual({ points: 10, lines: [['🏆', 'Subes al 1.º del mes'], ['👑', 'El rey de este bloque eres tú']] })
  m.climbs.mockResolvedValue([climb('yo', 'p1', 5, 1), climb('yo', 'p1', 5, 2)])
  expect(await doneResult('yo', 'p1')).toMatchObject({ points: 0, lines: [['🏆', 'Vas 1.º este mes'], expect.anything()] })
})

test('quien no sale en Comunidad no gana puntos ni corona', async () => {
  const mine = { ...climb('yo', 'p1', 5), hidden: true }
  m.climbs.mockResolvedValue([mine])
  m.ascents.mockResolvedValue([mine])
  expect(await doneResult('yo', 'p1')).toEqual({ points: 0, lines: [] })
})
