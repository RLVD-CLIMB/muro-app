import { expect, it, describe } from 'vitest'
import { askedFor, doneText, kilosFor, missedSession, sessionEffort, sessionWins, weekCount } from './session.ts'
import type { PlannedDay } from './training.ts'

describe('esfuerzo de la sesión', () => {
  it.each([[[5, 7, 9], 7], [[7, 7, 7], 7], [[5, 7], 7], [[7, 9], 9], [[8, 8], 7], [[5, 5, 7], 5], [[null, 9], 9], [[], null], [[null], null]])('%j → %s', (rpes, out) => {
    expect(sessionEffort(rpes)).toBe(out)
  })
})

const DOM = { id: 'dom', name: 'Dominadas con lastre', measure: 'kg', is_test: false }
const PLA = { id: 'pla', name: 'Plancha', measure: 'segundos', is_test: false }
const TEST = { id: 'test', name: 'Test máximo de dominada', measure: 'kg', is_test: true }
const mark = (exercise_id: string, date: string, value: number, more = {}) => ({ exercise_id, date, value, ...more })
const ask = { load_kg: null, load_pct: null, test_exercise_id: null }

describe('kilos ya puestos', () => {
  const marks = [mark('dom', '2026-12-10', 7.5), mark('dom', '2026-12-16', 10), mark('test', '2026-12-01', 40)]
  it('los que pide el plan', () => expect(kilosFor({ ...ask, load_kg: 12 }, DOM, marks)).toBe(12))
  it('el % del último test', () => expect(kilosFor({ ...ask, load_pct: 80, test_exercise_id: 'test' }, DOM, marks)).toBe(32))
  it('lo que sugiere el plan propio manda sobre lo escrito', () => expect(kilosFor({ ...ask, load_kg: 12 }, DOM, marks, 12.5)).toBe(12.5))
  it('si el plan no pide, los de la última vez', () => expect(kilosFor(ask, DOM, marks)).toBe(10))
  it('un % sin el test hecho cae en la última vez', () => expect(kilosFor({ ...ask, load_pct: 80, test_exercise_id: 'otro' }, DOM, marks)).toBe(10))
  it('si no hay nada, vacío', () => expect(kilosFor(ask, DOM, [])).toBeNull())
  it('en un test no se inventa la marca', () => expect(kilosFor({ ...ask, load_kg: 40 }, TEST, marks)).toBeNull())
  it('solo en lo que se mide en kilos', () => expect(kilosFor({ ...ask, load_kg: 5 }, PLA, marks)).toBeNull())
})

describe('lo que toca, en una línea', () => {
  const p = { sets: 4, sets_max: null, reps: null, reps_max: null, work_s: null, rest_s: null }
  it.each([[{ reps: 5 }, 10, '10\u00a0kg · 5 repeticiones'], [{ reps: 1 }, null, '1 repetición'], [{ reps: 3, reps_max: 5 }, null, '3–5 repeticiones'],
    [{ work_s: 45 }, null, '45 segundos'], [{ work_s: 1200 }, null, '20\u00a0min'], [{ work_s: 10, rest_s: 5, reps: 6 }, null, '10 s y descanso de 5 s'],
    [{}, null, '']])('%j con %s kg → %s', (patch, kg, text) => {
    expect(askedFor({ ...p, ...patch }, kg)).toBe(text)
  })
})

describe('lo que hiciste en un ejercicio', () => {
  const p = { sets: 4, sets_max: null, reps: 5, reps_max: null, work_s: null, rest_s: null }
  const m = { value: 12.5, rpe: 7, edge_mm: null, sets_done: [] }
  it.each([
    [p, m, 'kg', '4 × 5 · 12,5\u00a0kg'], [{ ...p, reps: null, work_s: 45 }, { ...m, value: 60 }, 'segundos', '4 series · 60\u00a0s'],
    [{ ...p, reps: null, work_s: 45 }, { ...m, value: null }, 'segundos', '4 series · 45″'], [{ ...p, reps: null, work_s: 10 }, { ...m, edge_mm: 20 }, 'kg', '4 series · 10″ · 12,5\u00a0kg · 20\u00a0mm'],
    [p, { ...m, value: null, rpe: null, sets_done: [{ d: 8, p: 12, e: 5 }, { d: 7, p: null, e: 9 }] }, 'kg', '4 × 5 · CE 8(12), 7 · por serie: fácil, muy duro'],
    [null, m, 'kg', '12,5\u00a0kg'],
  ] as const)('%j con %j', (ask, mark, measure, text) => { expect(doneText(ask, { ...mark, sets_done: [...mark.sets_done] }, measure)).toBe(text) })
})

describe('lo que has mejorado', () => {
  it('en kilos, más que la última vez aunque no sea tu mejor marca', () => {
    const { wins } = sessionWins([{ exercise: DOM, value: 12.5 }], [mark('dom', '2026-11-01', 20), mark('dom', '2026-12-16', 10)])
    expect(wins).toEqual([{ id: 'dom', name: 'Dominadas con lastre', text: 'Ahora, 12,5\u00a0kg', plus: '+2,5\u00a0kg' }])
  })
  it('en segundos, solo si es tu mejor marca', () => {
    const before = [mark('pla', '2026-11-01', 55), mark('pla', '2026-12-16', 40)]
    expect(sessionWins([{ exercise: PLA, value: 50 }], before).wins).toEqual([])
    expect(sessionWins([{ exercise: PLA, value: 60 }], before).wins[0]).toMatchObject({ text: 'Tu mejor: 60\u00a0s', plus: '+5\u00a0s' })
  })
  it('los minutos largos se dicen en minutos', () => {
    expect(sessionWins([{ exercise: PLA, value: 360 }], [mark('pla', '2026-12-01', 315)]).wins[0]).toMatchObject({ text: 'Tu mejor: 6\u00a0min', plus: '+45\u00a0s' })
  })
  it('los grados se dicen por su nombre', () => {
    const x = { id: 'b', name: 'Bloque máximo', measure: 'grado', is_test: true }
    expect(sessionWins([{ exercise: x, value: 6 }], [mark('b', '2026-12-01', 5)]).wins[0]).toMatchObject({ plus: '+1\u00a0grado' })
  })
  it('la primera vez no es una mejora', () => expect(sessionWins([{ exercise: DOM, value: 10 }], []).wins).toEqual([]))
  it('salen primero las mayores en proporción', () => {
    const { wins } = sessionWins([{ exercise: DOM, value: 41 }, { exercise: PLA, value: 60 }], [mark('dom', '2026-12-16', 40), mark('pla', '2026-12-16', 30)])
    expect(wins.map((w) => w.id)).toEqual(['pla', 'dom'])
  })
  it('un ejercicio repetido en la sesión cuenta una vez, con su mejor valor', () => {
    const { wins } = sessionWins([{ exercise: DOM, value: 15 }, { exercise: DOM, value: 12 }], [mark('dom', '2026-12-16', 10)])
    expect(wins).toHaveLength(1)
    expect(wins[0]!.plus).toBe('+5\u00a0kg')
  })
  it('un colgado solo se compara con el mismo canto', () => {
    const x = { id: 'd', name: 'Test máximo de dedos', measure: 'kg', is_test: true }
    const before = [mark('d', '2026-12-01', 10, { edge_mm: 20 })]
    expect(sessionWins([{ exercise: x, value: 15, edge: 25 }], before).wins).toEqual([])
    expect(sessionWins([{ exercise: x, value: 15, edge: 20 }], before).wins).toHaveLength(1)
    expect(sessionWins([{ exercise: x, value: 15, edge: null }], before).wins).toHaveLength(1) // sin canto apuntado = 20 mm
  })
  it('sin mejoras, el primer ejercicio con marca', () => {
    const at = (value: number) => sessionWins([{ exercise: PLA, value: null }, { exercise: DOM, value }], [mark('dom', '2026-12-16', 10)])
    expect(at(10)).toMatchObject({ wins: [], main: { id: 'dom', text: '10\u00a0kg, igual que la última vez', plus: null } })
    expect(at(8).main!.text).toBe('8\u00a0kg')
    expect(sessionWins([{ exercise: PLA, value: null }], []).main).toBeNull()
  })
})

// Semana del lunes 21 al domingo 27
const day = (date: string, id: string, kind = 'gimnasio', more = {}): PlannedDay => ({
  date, scheduledDate: date, planWeek: 1, blockWeek: 1, moved: false, done: false,
  session: { id, kind, title: id, block_id: 'b', week: null, weekday: 0, position: 0 },
  block: { id: 'b', position: 0, name: 'Base', goal: 'base', weeks: 4, custom_weeks: [] }, ...more,
})

it('lo que llevas esta semana cuenta la de hoy, también si era de otra', () => {
  const week = [day('2026-12-21', 'a', 'gimnasio', { done: true }), day('2026-12-23', 'b'), day('2026-12-26', 'c'), day('2026-12-30', 'd')]
  expect(weekCount(week, week[1]!, '2026-12-23')).toEqual({ done: 2, of: 3 })
  expect(weekCount(week, week[3]!, '2026-12-23')).toEqual({ done: 2, of: 4 })
})

describe('sesión saltada', () => {
  const none = new Set<string>()
  it('hoy libre: propone hoy', () => {
    expect(missedSession([day('2026-12-21', 'a'), day('2026-12-23', 'b')], '2026-12-22', none)).toMatchObject({ day: { session: { id: 'a' } }, to: '2026-12-22' })
  })
  it('hoy ocupado: el primer día libre que queda', () => {
    const week = [day('2026-12-21', 'a'), day('2026-12-23', 'b'), day('2026-12-24', 'c'), day('2026-12-25', 'd'), day('2026-12-26', 'e')]
    expect(missedSession(week, '2026-12-23', none)?.to).toBe('2026-12-27')
  })
  it('de dos saltadas, la más reciente', () => {
    expect(missedSession([day('2026-12-21', 'a'), day('2026-12-22', 'b')], '2026-12-23', none)?.day.session.id).toBe('b')
  })
  it('lo hecho, lo quitado y lo de otra semana no salen', () => {
    expect(missedSession([day('2026-12-21', 'a', 'gimnasio', { done: true })], '2026-12-23', none)).toBeNull()
    expect(missedSession([day('2026-12-21', 'a')], '2026-12-23', new Set(['a|1']))).toBeNull()
    expect(missedSession([day('2026-12-18', 'a')], '2026-12-23', none)).toBeNull()
    expect(missedSession([day('2026-12-23', 'a')], '2026-12-23', none)).toBeNull()
  })
  it('una de dedos no se pega a otra de dedos', () => {
    const week = [day('2026-12-21', 'a', 'dedos'), day('2026-12-24', 'b', 'dedos')]
    expect(missedSession(week, '2026-12-23', none)?.to).toBe('2026-12-26')
  })
  it('también si los dedos van dentro de otra sesión', () => {
    const week = [day('2026-12-21', 'a', 'dedos'), day('2026-12-24', 'b')]
    expect(missedSession(week, '2026-12-23', none, new Set(['b']))?.to).toBe('2026-12-26')
  })
  it('sin día posible no propone ninguno', () => {
    const week = [day('2026-12-25', 'a'), day('2026-12-26', 'b'), day('2026-12-27', 'c')]
    expect(missedSession(week, '2026-12-27', none)).toMatchObject({ day: { session: { id: 'b' } }, to: null })
  })
})
