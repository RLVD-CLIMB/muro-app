import { expect, test } from 'vitest'
import { answered, assess, fatigue, fechaFrom, goalCheck, QUESTIONS, TEMPLATES, templatePlan, type Answers, sessionFor, visible, weekendChanges, startPlan } from './onboarding.ts'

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
  expect(last.sessions[0]!.exercises.map((e) => e.name)).toContain('Test máximo de dedos')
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

const extra = (more: Partial<Answers>): Answers => ({ ...strong, ...more })

test('las preguntas van de lo general a lo específico y las que no aplican se saltan', () => {
  const keys = QUESTIONS.map((q) => q.key)
  expect(keys.slice(0, 2)).toEqual(['edad', 'peso'])
  // No cambian el plan: no se preguntan
  expect(keys).not.toContain('altura')
  expect(keys).not.toContain('importancia')
  expect(keys.indexOf('grado')).toBeGreaterThan(keys.indexOf('regleta'))
  expect(keys.indexOf('via')).toBeGreaterThan(keys.indexOf('freno'))
  expect(visible({ material: [3] }).map((q) => q.key)).not.toContain('regleta')
  expect(visible({ material: [0] }).map((q) => q.key)).toContain('regleta')
  expect(visible({ material: [3] }).map((q) => q.key)).not.toContain('lastre')
  expect(visible({ metaTipo: 3 }).map((q) => q.key)).not.toContain('metaGrado')
})
test('el peso pide un número razonable; la fecha es opcional', () => {
  const peso = QUESTIONS.find((q) => q.key === 'peso')!
  expect(answered(peso, {})).toBe(false)
  expect(answered(peso, { peso: 5 })).toBe(false)
  expect(answered(peso, { peso: 70 })).toBe(true)
  expect(answered(QUESTIONS.find((q) => q.key === 'fechaMeta')!, {})).toBe(true)
})
test('los cuestionarios antiguos, sin las preguntas nuevas, siguen dando plan', () => {
  expect(() => assess(strong)).not.toThrow()
  expect(names(strong)).toContain('Suspensión máxima 10"')
})
test('con el peso, la suspensión con lastre trae una carga de partida orientativa', () => {
  const s = assess(extra({ peso: 70 })).plan.blocks[0]!.sessions.flatMap((x) => x.exercises).find((e) => e.name === 'Suspensión máxima 10"')
  expect(s?.notes).toContain('4–7 kg')
})
test('quien nunca ha colgado o vuelve de una pausa larga no empieza con lastre', () => {
  expect(names(extra({ colgado: 0 }))).not.toContain('Suspensión máxima 10"')
  expect(names(extra({ parado: 2 }))).not.toContain('Suspensión máxima 10"')
})
test('dormir poco con estrés baja una serie, y una pausa larga otra más', () => {
  const calm = extra({ sueno: 2, estres: 1, trabajo: 0, parado: 0 })
  const sets = (a: Answers) => assess(a).plan.blocks[0]!.sessions.flatMap((x) => x.exercises).find((e) => e.name === 'Plancha')!.sets!
  expect(fatigue(calm)).toBe(0)
  expect(sets(extra({ sueno: 0, estres: 2 }))).toBe(sets(calm) - 1)
  expect(sets(extra({ sueno: 0, estres: 2, parado: 2 }))).toBe(sets(calm) - 2)
  expect(fatigue(extra({ sueno: 0, estres: 1, trabajo: 0 }))).toBe(0)
})
test('quien ya escala mucho cambia resistencia por movilidad, salvo que quiera aguantar más', () => {
  const kinds = (a: Answers) => assess(a).plan.blocks[0]!.sessions.map((s) => s.kind)
  const base = extra({ objetivo: 3, dias: [0, 1, 2, 3] })
  expect(kinds({ ...base, sesiones: 0 })).toContain('resistencia')
  expect(kinds({ ...base, sesiones: 2 })).not.toContain('resistencia')
  expect(kinds({ ...base, sesiones: 2, objetivo: 2 })).toContain('resistencia')
})
test('la fecha del objetivo se convierte en la distancia que usa el plan', () => {
  expect(fechaFrom(undefined, '2027-01-06')).toBe(0)
  expect(fechaFrom('2027-02-06', '2027-01-06')).toBe(1)
  expect(fechaFrom('2027-09-06', '2027-01-06')).toBe(2)
  expect(fechaFrom('2026-12-01', '2027-01-06')).toBe(0)
})
test('el objetivo se compara con el nivel de hoy y el tiempo que hay', () => {
  const now = extra({ grado: 1, metaTipo: 0 })
  expect(goalCheck(extra({ metaTipo: 3 }), '2027-01-06')).toBeNull()
  expect(goalCheck({ ...now, metaGrado: 1 }, '2027-01-06')).toMatchObject({ adjust: false })
  expect(goalCheck({ ...now, metaGrado: 2, fechaMeta: '2027-06-06' }, '2027-01-06')).toMatchObject({ adjust: false })
  expect(goalCheck({ ...now, metaGrado: 2, fechaMeta: '2027-02-06' }, '2027-01-06')).toMatchObject({ adjust: true })
  expect(goalCheck({ ...now, metaGrado: 3 }, '2027-01-06')).toMatchObject({ adjust: true })
  expect(assess({ ...now, metaGrado: 3 }, '2027-01-06').notes[0]).toContain('objetivo intermedio')
})
test('la técnica y la cabeza no se entrenan con fuerza: se avisa', () => {
  expect(assess(extra({ freno: 2 })).notes.join(' ')).toContain('técnica')
  expect(assess(extra({ freno: 3 })).notes.join(' ')).toContain('cabeza')
  expect(assess(extra({ medico: 1 })).notes.join(' ')).toContain('médico')
})

const testNames = (a: Answers) => sessionFor('test', a, 0).exercises.map((e) => e.name)

test('el test de partida se adapta: con lastre, sin lastre o sin dedos, según lo que cada uno aguanta', () => {
  expect(testNames(strong)).toContain('Test máximo de dedos')
  expect(testNames(strong)).toContain('Test máximo de dominada')
  const medio = extra({ constante: 1, regleta: 2, domi: 1 })
  expect(testNames(medio)).toContain('Test de suspensión en regleta de 14 mm')
  expect(testNames(medio)).not.toContain('Test máximo de dedos')
  expect(testNames(medio)).not.toContain('Test máximo de dominada')
  const novel = extra({ anos: 0, regleta: 1, domi: 0, material: [1] })
  expect(testNames(novel).filter((n) => n.startsWith('Test'))).toEqual([])
  expect(testNames(extra({ dolor: 1 })).filter((n) => /dedos|dominada|bloque/i.test(n))).toEqual([])
  expect(testNames(extra({ edad: 0 }))).not.toContain('Test máximo de dedos')
})

const sessions = (a: Answers, start: string, have: string[] = []) => startPlan(assess(a, start).plan, a, start, have).blocks[0]!.custom?.[0]?.sessions

test('el plan nuevo empieza el día elegido con el test de partida, y no cuentan los días anteriores de esa semana', () => {
  const week1 = sessions(strong, '2027-01-06')! // miércoles
  expect(week1[0]).toMatchObject({ weekday: 2, kind: 'test', title: 'Test de partida' })
  expect(week1.every((x) => x.weekday >= 2)).toBe(true)
  expect(week1.slice(1).map((x) => x.weekday)).toEqual([4]) // días [0,2,4]: el del miércoles lo ocupa el test
  // la semana tipo no cambia: de la segunda semana en adelante se entrena lo normal
  expect(assess(strong, '2027-01-06').plan.blocks[0]!.sessions.map((x) => x.kind)).not.toContain('test')
})
test('si empieza un día que no entrena, el test se hace ese día igualmente', () => {
  const week1 = sessions(strong, '2027-01-07')! // jueves; entrena lunes, miércoles y viernes
  expect(week1.map((x) => [x.weekday, x.kind])).toEqual([[3, 'test'], [4, expect.any(String)]])
})
test('los tests ya hechos no se repiten, y si no falta ninguno no hay test', () => {
  const mine = ['Test máximo de dedos', 'Test de dominadas seguidas', 'Test máximo de dominada', 'Test de bloque máximo']
  const some = sessions(strong, '2027-01-06', ['Test máximo de dedos', 'Test de dominadas seguidas'])!
  expect(some[0]!.exercises.map((e) => e.name)).toEqual(expect.arrayContaining(['Test máximo de dominada', 'Test de bloque máximo']))
  expect(some[0]!.exercises.map((e) => e.name)).not.toContain('Test máximo de dedos')
  expect(some[0]!.exercises.map((e) => e.name)).not.toContain('Calentamiento de dedos')
  // todos hechos, y empezando un miércoles: sin test, pero también sin los días anteriores
  expect(sessions(strong, '2027-01-06', mine)!.map((x) => x.kind)).not.toContain('test')
  // todos hechos y empezando un lunes: el plan queda tal cual
  expect(sessions(strong, '2027-01-04', mine)).toBeUndefined()
})
test('si no hay nada que medir, el plan queda como estaba', () => {
  const a = extra({ anos: 0, regleta: 1, domi: 0, material: [1] })
  const spec = assess(a, '2027-01-04').plan // lunes
  expect(startPlan(spec, a, '2027-01-04')).toBe(spec)
})

test('la nota del test de dedos dice el canto elegido', () => {
  const a = extra({ canto: 1, regleta: 4, constante: 3, material: [0, 1], peso: 70 })
  const day = sessions(a, '2027-01-06')!.find((x) => x.kind === 'test')!
  expect(day.exercises.find((e) => e.name === 'Test máximo de dedos')?.notes).toContain('Canto de 35 mm')
})
