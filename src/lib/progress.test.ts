import { gradeCounts, level, monthlyProgress, periodProgress } from './progress.ts'

const a = (problemId: string, climbedOn: string, problemGrade: number) => ({ problemId, climbedOn, problemGrade })

test('por mes: el máximo y la media de los 5 mejores bloques distintos', () => {
  const rows = [
    a('p1', '2026-01-03', 2), a('p1', '2026-01-20', 2), // repetido: cuenta una vez
    a('p2', '2026-01-04', 4), a('p3', '2026-01-05', 6), a('p4', '2026-01-06', 8), a('p5', '2026-01-07', 10), a('p6', '2026-01-08', 12),
    a('p7', '2026-03-01', 7),
  ]
  expect(monthlyProgress(rows, '2026-03-15')).toEqual([
    { month: '2026-01', max: 12, top: 8, count: 6 },
    { month: '2026-02', max: null, top: null, count: 0 },
    { month: '2026-03', max: 7, top: 7, count: 1 },
  ])
})

test('todo el histórico, desde la primera ascensión hasta hoy; sin ascensiones, nada', () => {
  const months = monthlyProgress([a('p', '2023-03-01', 3)], '2026-02-01')
  expect(months).toHaveLength(36)
  expect(months[0]).toMatchObject({ month: '2023-03', max: 3, top: 3 })
  expect(months.at(-1)!.month).toBe('2026-02')
  expect(monthlyProgress([], '2026-02-01')).toEqual([])
})

test('el nivel actual es la media top 5 de los últimos 90 días; el máximo es de siempre', () => {
  const rows = [a('viejo', '2025-01-01', 20), a('x', '2026-02-01', 6), a('y', '2026-03-01', 8)]
  expect(level(rows, '2026-03-10')).toEqual({ current: 7, best: 20, problems: 3 })
  expect(level([a('viejo', '2025-01-01', 20)], '2026-03-10')).toEqual({ current: null, best: 20, problems: 1 })
})

test('cuántos bloques distintos de cada grado, el más duro primero', () => {
  expect(gradeCounts([a('p1', '2026-01-01', 4), a('p1', '2026-02-01', 4), a('p2', '2026-01-01', 4), a('p3', '2026-01-01', 9)]))
    .toEqual([{ grade: 9, count: 1 }, { grade: 4, count: 2 }])
})

test('por semana (empieza en lunes) y por año', () => {
  const rows = [a('p1', '2026-12-06', 4), a('p2', '2026-12-07', 8), a('p3', '2026-12-13', 6)]
  expect(periodProgress(rows, '2026-12-14', 'week').map((w) => [w.month, w.count])).toEqual([['2026-11-30', 1], ['2026-12-07', 2], ['2026-12-14', 0]])
  expect(periodProgress([a('p', '2024-05-01', 3)], '2026-02-01', 'year').map((y) => y.month)).toEqual(['2024', '2025', '2026'])
})
