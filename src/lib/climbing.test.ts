import { expect, test } from 'vitest'
import { climbSummary, heavyWeekend } from './climbing.ts'

const item = (g: number, a: number, s = true) => ({ g, a, s })

test('resumen de un día: cuántos, pegues y lo más duro que salió', () => {
  expect(climbSummary({ kind: 'bloque', items: [item(4, 2), item(8, 5, false)] })).toBe('2 bloques · 7 pegues · hasta 6A')
  expect(climbSummary({ kind: 'largos', items: [item(4, 1), item(6, 1)] })).toBe('2 largos · hasta 6b')
  expect(climbSummary({ kind: 'deportiva', items: [item(9, 1, false)] })).toBe('1 vía · 1 pegue · sin encadenar')
})

test('fin de semana cargado: dos días o muchos pegues; entre semana no cuenta', () => {
  const log = (date: string, a: number) => ({ date, kind: 'bloque' as const, items: [item(4, a)] })
  // 2027-01-11 es lunes
  expect(heavyWeekend([log('2027-01-09', 3), log('2027-01-10', 3)], '2027-01-11')).toBe(true)
  expect(heavyWeekend([log('2027-01-09', 20)], '2027-01-11')).toBe(true)
  expect(heavyWeekend([log('2027-01-09', 3)], '2027-01-11')).toBe(false)
  expect(heavyWeekend([log('2027-01-06', 30)], '2027-01-11')).toBe(false)
})
