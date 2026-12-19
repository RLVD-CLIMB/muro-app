import { challengeProgress, king, kingCount, periodRange, ranking, type GroupClimb } from './community.ts'

const c = (userId: string, problemId: string, climbedOn: string, grade = 4, over: Partial<GroupClimb> = {}): GroupClimb => ({
  userId, name: userId.toUpperCase(), hidden: false, problemId, climbedOn, createdAt: `${climbedOn}T10:00:00Z`,
  grade, setterId: 's1', noSharing: false, ...over,
})

test('ranking: bloques distintos y el grado más duro; los ocultos no salen', () => {
  const r = ranking([
    c('a', 'p1', '2026-03-01', 4), c('a', 'p1', '2026-03-02', 4), c('a', 'p2', '2026-03-03', 5),
    c('b', 'p3', '2026-03-01', 12), c('x', 'p4', '2026-03-01', 20, { hidden: true }),
  ])
  expect(r.byCount).toEqual([{ userId: 'a', name: 'A', count: 2, best: 5 }, { userId: 'b', name: 'B', count: 1, best: 12 }])
  expect(r.byGrade.map((x) => x.userId)).toEqual(['b', 'a'])
})

test('rey del bloque: más veces en 90 días; en empate, quien llegó antes', () => {
  const climbs = [
    c('a', 'p', '2026-01-10'), c('a', 'p', '2026-03-05'), c('b', 'p', '2026-02-01'), c('b', 'p', '2026-02-02'),
    c('x', 'p', '2026-03-01', 4, { hidden: true }), c('x', 'p', '2026-03-02', 4, { hidden: true }), c('x', 'p', '2026-03-03', 4, { hidden: true }),
    c('z', 'p', '2025-01-01'), c('z', 'p', '2025-01-02'), c('z', 'p', '2025-01-03'),
  ]
  expect(king(climbs, '2026-03-10')).toEqual({ userId: 'b', name: 'B', times: 2 })
  expect(king([], '2026-03-10')).toBeNull()
})

test('cada periodo va de su primer día al último', () => {
  expect(periodRange('week', '2026-12-02')).toEqual({ from: '2026-11-30', to: '2026-12-06' }) // miércoles
  expect(periodRange('week', '2026-12-06')).toEqual({ from: '2026-11-30', to: '2026-12-06' }) // domingo
  expect(periodRange('month', '2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  expect(periodRange('quarter', '2026-05-10')).toEqual({ from: '2026-04-01', to: '2026-06-30' })
  expect(periodRange('half', '2026-05-10')).toEqual({ from: '2026-01-01', to: '2026-06-30' })
  expect(periodRange('year', '2026-05-10')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
})

test('cuánto llevo de cada medida, solo con lo del periodo', () => {
  const range = { from: '2026-03-01', to: '2026-03-31' }
  const mine = [
    c('a', 'viejo', '2026-02-01', 8),
    c('a', 'viejo', '2026-03-02', 8),
    c('a', 'n1', '2026-03-02', 4, { setterId: 's2', noSharing: true }),
    c('a', 'n2', '2026-03-10', 5), c('a', 'n3', '2026-03-17', 10, { setterId: 's3' }),
  ]
  const done = (metric: string, grade?: number) =>
    challengeProgress({ metric: metric as never, target: 3, grade }, mine, ['2026-03-05T10:00:00Z', '2026-01-01T10:00:00Z'], range)
  expect(done('bloques')).toBe(4)
  expect(done('grado', 5)).toBe(3)
  expect(done('dias')).toBe(3)
  expect(done('nuevos')).toBe(3)
  expect(done('escalera', 4)).toBe(2) // 4 y 5 hechos, falta el 6
  expect(done('equipar')).toBe(1)
  expect(done('autores')).toBe(3)
  expect(done('estilo')).toBe(1)
  expect(done('puntos')).toBe(18 + 10 + 12 + 22) // los mismos puntos que el ranking
  expect(done('constancia')).toBe(3) // semanas del 2, 9 y 16 seguidas
  expect(done('maximo')).toBe(1) // 10 supera el 8 de antes
})

describe('kingCount', () => {
  const k = (userId: string, problemId: string, climbedOn: string) =>
    ({ userId, name: userId, hidden: false, problemId, climbedOn, createdAt: `${climbedOn}T10:00:00Z`, grade: 4, setterId: 's', noSharing: false })

  test('cuenta los bloques en los que mandas, no los de otros ni los muy antiguos', () => {
    const climbs = [
      k('a', 'p1', '2026-03-01'), k('a', 'p1', '2026-03-02'), k('b', 'p1', '2026-03-03'),
      k('b', 'p2', '2026-03-01'), k('b', 'p2', '2026-03-02'), k('a', 'p2', '2026-03-03'),
      k('a', 'p3', '2025-01-01'), k('a', 'p3', '2025-01-02'),
    ]
    expect(kingCount(climbs, 'a', '2026-03-10')).toBe(1)
    expect(kingCount(climbs, 'b', '2026-03-10')).toBe(1)
    expect(kingCount([], 'a', '2026-03-10')).toBe(0)
  })
})
