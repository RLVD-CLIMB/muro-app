import { expect, test } from 'vitest'
import { recentTests, withMarks, type TestMark } from './marks.ts'
import type { Answers } from './onboarding.ts'

const a: Answers = { edad: 2, anos: 3, constante: 3, grado: 0, dolor: 0, domi: 0, regleta: 1, objetivo: 0, dias: [0, 2, 4], tiempo: 1, material: [0, 1, 3], fecha: 0, via: 3, disciplina: 0, lesion: 0, roca: [], sueno: 2 }
const mark = (name: string, value: number, date: string): TestMark => ({ name, value, date })

test('vale el último test de cada tipo de los últimos 90 días; los más viejos no', () => {
  const recent = recentTests([mark('Test de dominadas seguidas', 5, '2026-10-01'), mark('Test de dominadas seguidas', 8, '2026-12-10'), mark('Test de bloque máximo', 7, '2026-08-01')], '2026-12-13')
  expect(recent.get('Test de dominadas seguidas')?.value).toBe(8)
  expect(recent.has('Test de bloque máximo')).toBe(false)
})
test('lo medido corrige lo que la persona cree que hace', () => {
  const recent = recentTests([
    mark('Test de dominadas seguidas', 9, '2026-12-10'), mark('Test máximo de dedos', 12.5, '2026-12-10'),
    mark('Test máximo de dominada', 20, '2026-12-10'), mark('Test de bloque máximo', 9, '2026-12-10'),
  ], '2026-12-13')
  expect(withMarks(a, recent)).toMatchObject({ domi: 2, regleta: 4, lastre: 3, grado: 2 })
  expect(withMarks(a, new Map())).toEqual(a)
})
test('sin lastre en dedos se mide el colgado de 14 mm', () => {
  const recent = recentTests([mark('Test de suspensión en regleta de 14 mm', 12, '2026-12-10')], '2026-12-13')
  expect(withMarks(a, recent).regleta).toBe(3)
})
test('el canto del test de dedos se recoge; las marcas sin canto cuentan como 20 mm', () => {
  const at = (edge: number | null) => withMarks(a, recentTests([{ ...mark('Test máximo de dedos', 5, '2026-12-10'), edge_mm: edge }], '2026-12-13'))
  expect(at(35).canto).toBe(1)
  expect(at(null).canto).toBe(4)
})
test('un test de dedos con ayuda (negativo) cuenta como no aguantar 10 s', () => {
  expect(withMarks(a, recentTests([mark('Test máximo de dedos', -5, '2026-12-10')], '2026-12-13')).regleta).toBe(1)
})
