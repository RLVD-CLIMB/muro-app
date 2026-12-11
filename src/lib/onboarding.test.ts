import { expect, test } from 'vitest'
import { assess, TEMPLATES, templatePlan, type Answers, sessionFor, weekendChanges } from './onboarding.ts'

const strong: Answers = { edad: 2, anos: 3, constante: 3, grado: 3, dolor: 0, domi: 3, regleta: 4, objetivo: 0, dias: [0, 2, 4], tiempo: 1, material: [0, 1, 3], fecha: 0, via: 3, disciplina: 0, lesion: 0, roca: [], sueno: 2 }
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
  const { blocks } = assess({ ...strong, dias: [0, 1, 3, 5] }).plan
  expect(blocks.reduce((t, b) => t + b.weeks, 0)).toBe(4)
  expect(blocks[0]!.sessions).toHaveLength(4)
  expect(blocks.at(-1)).toMatchObject({ goal: 'descarga', weeks: 1 })
  expect(blocks.at(-1)!.sessions).toHaveLength(2)
})
test('las plantillas montan un plan y «En blanco» no trae sesiones', () => {
  expect(templatePlan(TEMPLATES[1]!).blocks.flatMap((b) => b.sessions).length).toBeGreaterThan(0)
  expect(templatePlan(TEMPLATES.at(-1)!).blocks.flatMap((b) => b.sessions)).toEqual([])
})
test('con los dedos doloridos tampoco hay dominadas', () => {
  expect(names({ ...strong, objetivo: 1, dolor: 1 }).filter((n) => /Dominadas/.test(n))).toEqual([])
})
test('con roca el fin de semana lo duro va primero y el viernes solo movilidad', () => {
  const week = assess({ ...strong, dias: [0, 1, 3, 4], roca: [0] }).plan.blocks[0]!.sessions
  expect(week.map((s) => s.weekday)).toEqual([0, 1, 3, 4])
  expect(week[0]!.kind).toBe('dedos')
  expect(['resistencia', 'movilidad']).toContain(week[2]!.kind)
  expect(week[3]!.kind).toBe('movilidad')
})
test('la semana de descarga empieza con un test de máximos', () => {
  const last = assess(strong).plan.blocks.at(-1)!
  expect(last.sessions[0]!.kind).toBe('test')
  expect(last.sessions[0]!.exercises.map((e) => e.name)).toContain('Test máximo de dedos 20 mm')
})
test('el finde cambia solo los días de antes; sin roca, ofrece el sábado', () => {
  expect(weekendChanges('sabado')).toEqual([[3, 'movilidad'], [4, null]])
  expect(weekendChanges('domingo')).toEqual([[4, 'movilidad']])
  expect(weekendChanges('no')).toEqual([[5, 'resistencia']])
  expect(sessionFor('movilidad', strong, 3)).toMatchObject({ weekday: 3, kind: 'movilidad', title: 'Movilidad' })
})
test('con cinco días y roca no se pierde la fuerza ni quedan dedos dos días seguidos', () => {
  const week = assess({ ...strong, dias: [0, 2, 3, 4, 5], roca: [0] }).plan.blocks[0]!.sessions
  const kind = (d: number) => week.find((s) => s.weekday === d)!.kind
  expect(week.map((s) => s.kind)).toContain('gimnasio')
  expect([kind(3), kind(4)]).toEqual(['resistencia', 'movilidad'])
  const close = assess({ ...strong, dias: [0, 1, 2, 3, 4], roca: [0] }).plan.blocks[0]!.sessions.map((s) => s.kind)
  expect(close.slice(0, 2)).toEqual(['dedos', 'gimnasio'])
})

test('lo que molesta se quita y lo que no gusta se cambia por otra cosa', () => {
  const a: Answers = { edad: 2, anos: 2, constante: 3, grado: 1, dolor: 0, domi: 2, regleta: 3, objetivo: 3, dias: [0, 2, 4], tiempo: 1, material: [0, 1, 2, 3], fecha: 0, via: 2, disciplina: 0, lesion: 0, roca: [], sueno: 2,
    opinion: { 'Flexiones': 'molesta', 'Plancha': 'gusta' } }
  const names = sessionFor('gimnasio', a, 0).exercises.map((e) => e.name)
  expect(names).not.toContain('Flexiones')
  expect(names).not.toContain('Plancha')
  expect(names).toContain('Hollow body')
})
