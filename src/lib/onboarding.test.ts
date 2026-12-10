import { expect, test } from 'vitest'
import { assess, TEMPLATES, templatePlan, type Answers } from './onboarding.ts'

const strong: Answers = { edad: 2, anos: 3, constante: 3, grado: 3, dolor: 0, domi: 3, regleta: 4, objetivo: 0, dias: 1, tiempo: 1, material: [0, 1, 3], fecha: 0 }
const names = (a: Answers) => assess(a).plan.blocks.flatMap((b) => b.sessions).flatMap((s) => s.exercises.map((e) => e.name))

test('menos de un año es principiante y no carga los dedos', () => {
  const a = { ...strong, anos: 0 }
  expect(assess(a).level).toBe('principiante')
  expect(names(a)).not.toContain('Suspensión máxima 10"')
})
test('con lastre solo con edad, constancia y regleta suficientes', () => {
  expect(names(strong)).toContain('Suspensión máxima 10"')
  expect(names({ ...strong, edad: 0 })).not.toContain('Suspensión máxima 10"')
  expect(names({ ...strong, constante: 1 })).not.toContain('Suspensión máxima 10"')
  expect(names({ ...strong, regleta: 1 })).not.toContain('Suspensión máxima 10"')
})
test('lo que duele no se carga', () => {
  expect(names({ ...strong, dolor: 1 }).filter((n) => /Suspensi|Campus/.test(n))).toEqual([])
  expect(names({ ...strong, objetivo: 1, dolor: 2 }).filter((n) => /Dominadas|Flexiones|Campus|Rotación/.test(n))).toEqual([])
  expect(names({ ...strong, objetivo: 1, dolor: 3 }).filter((n) => /Dominadas|Campus/.test(n))).toEqual([])
})
test('cuatro semanas, los días pedidos y la última de descarga con dos sesiones', () => {
  const { blocks } = assess({ ...strong, dias: 2 }).plan
  expect(blocks.reduce((t, b) => t + b.weeks, 0)).toBe(4)
  expect(blocks[0]!.sessions).toHaveLength(4)
  expect(blocks.at(-1)).toMatchObject({ goal: 'descarga', weeks: 1 })
  expect(blocks.at(-1)!.sessions).toHaveLength(2)
})
test('las plantillas montan un plan y «En blanco» no trae sesiones', () => {
  expect(templatePlan(TEMPLATES[1]!).blocks.flatMap((b) => b.sessions).length).toBeGreaterThan(0)
  expect(templatePlan(TEMPLATES.at(-1)!).blocks.flatMap((b) => b.sessions)).toEqual([])
})
