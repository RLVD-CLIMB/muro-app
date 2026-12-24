import type { Plan } from '../data/training.ts'
import { lastEnd, overlaps, startOn } from './assign.ts'

const hoy = '2026-12-23'
const plan = (id: string, start_date: string) => ({ id, start_date }) as Plan
const block = (plan_id: string, weeks: number) => ({ id: `b${plan_id}`, plan_id, position: 0, name: 'Base', goal: 'base', weeks, custom_weeks: [] })

it('«Al acabar su plan» es el lunes siguiente al final, y nunca antes del lunes que viene', () => {
  expect(startOn('acabar', '2027-02-14', hoy)).toBe('2027-02-15')
  expect(startOn('acabar', '2026-12-27', hoy)).toBe('2026-12-28')
  expect(startOn('acabar', null, hoy)).toBe('2026-12-28')
  expect(startOn('acabar', '2026-11-29', hoy)).toBe('2026-12-28') // ya se le acabó
  expect(startOn('lunes', '2027-02-14', hoy)).toBe('2026-12-28')
  expect(startOn({ date: '2027-01-07' }, null, hoy)).toBe('2027-01-04')
})

it('se pisan si el plan que tiene acaba el día que empieza el nuevo o después', () => {
  expect(overlaps('2027-02-14', '2026-12-28')).toBe(true)
  expect(overlaps('2026-12-27', '2026-12-28')).toBe(false)
  expect(overlaps(null, '2026-12-28')).toBe(false)
})

it('el final que cuenta es el del último plan', () => {
  const blocks = [block('a', 4), block('b', 8), block('ajeno', 40)]
  expect(lastEnd([plan('a', '2026-11-30'), plan('b', '2026-12-21')], blocks)).toBe('2027-02-14')
  expect(lastEnd([], blocks)).toBeNull()
})
