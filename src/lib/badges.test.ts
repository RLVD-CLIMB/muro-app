import { expect, test } from 'vitest'
import { BADGE_KINDS, badgeName, badges, badgeValue, DEFAULT_BADGES, KINDS, type BadgeContext, type BadgeDef } from './badges.ts'
import type { GroupClimb } from './community.ts'

const c = (problemId: string, climbedOn: string, grade = 4, over: Partial<GroupClimb> = {}): GroupClimb => ({
  userId: 'u', name: 'U', hidden: false, problemId, climbedOn, createdAt: `${climbedOn}T10:00:00Z`, grade, setterId: 's1', noSharing: false, ...over,
})
const ctx = (climbs: GroupClimb[] = [], over: Partial<BadgeContext> = {}): BadgeContext => ({ climbs, stars5: 0, kings: 0, sets: 0, ...over })
const def = (kind: BadgeDef['kind'], target: number, grade?: number): BadgeDef => ({ id: kind, icon: 'x', kind, target, ...(grade === undefined ? {} : { grade }) })
const value = (d: BadgeDef, climbs: GroupClimb[], over: Partial<BadgeContext> = {}) => badgeValue(d, ctx(climbs, over))

test('hay veinte formas de medir y cada una tiene su texto y su nombre', () => {
  expect(BADGE_KINDS).toHaveLength(20)
  expect(new Set(BADGE_KINDS).size).toBe(20)
  for (const k of BADGE_KINDS) expect(KINDS[k].text.length).toBeGreaterThan(5)
})

test('las de la maqueta, en su orden y con su nombre', () => {
  expect(badges(DEFAULT_BADGES, ctx()).map((b) => [b.icon, b.label, b.earned])).toEqual([
    ['🏅', '10 en un mes', false], ['👑', 'Rey de 2', false], ['🔥', '4 semanas', false], ['⛰️', 'Primer 7B', false],
  ])
})

test('totales: bloques distintos, días, meses y puntos', () => {
  const climbs = [c('a', '2026-03-01'), c('a', '2026-03-02'), c('b', '2026-04-01', 10)]
  expect(value(def('bloques', 1), climbs)).toBe(2)
  expect(value(def('dias', 1), climbs)).toBe(3)
  expect(value(def('meses', 1), climbs)).toBe(2)
  expect(value(def('puntos', 1), climbs)).toBe(50 + 110)
})

test('mejores marcas en un día, una semana y un mes: cuentan bloques distintos', () => {
  const climbs = [c('a', '2026-03-02'), c('b', '2026-03-02'), c('c', '2026-03-03'), c('c', '2026-03-03'), c('d', '2026-03-20')]
  expect(value(def('dia', 1), climbs)).toBe(2)
  expect(value(def('semana', 1), climbs)).toBe(3)
  expect(value(def('mes', 1), climbs)).toBe(4)
})

test('rachas: días seguidos, semanas seguidas, y fines de semana', () => {
  const days = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-10'].map((d, i) => c(`p${i}`, d))
  expect(value(def('racha', 1), days)).toBe(3)
  const weeks = ['2026-03-02', '2026-03-09', '2026-03-16', '2026-03-23'].map((d, i) => c(`p${i}`, d))
  expect(value(def('semanas', 1), weeks)).toBe(4)
  // 7 y 8 de marzo de 2026 son sábado y domingo
  expect(value(def('finde', 1), [c('a', '2026-03-07'), c('b', '2026-03-08'), c('c', '2026-03-09')])).toBe(2)
})

test('grados: el primero de un grado, los de un grado o más, los distintos y la escalera', () => {
  const climbs = [c('a', '2026-03-01', 4), c('b', '2026-03-01', 5), c('c', '2026-03-01', 6), c('d', '2026-03-01', 10), c('e', '2026-03-01', 10)]
  expect(badges([def('grado', 1, 10)], ctx(climbs))[0]!.earned).toBe(true)
  expect(badges([def('grado', 1, 11)], ctx(climbs))[0]!.earned).toBe(false)
  expect(value(def('dificiles', 1, 6), climbs)).toBe(3)
  expect(value(def('grados', 1), climbs)).toBe(4)
  expect(value(def('escalera', 1), climbs)).toBe(3)
})

test('repetir un bloque, autores distintos y bloques sin compartir', () => {
  const climbs = [c('a', '2026-03-01'), c('a', '2026-03-05'), c('a', '2026-03-09'), c('b', '2026-03-01', 4, { setterId: 's2', noSharing: true })]
  expect(value(def('repetir', 1), climbs)).toBe(3)
  expect(value(def('autores', 1), climbs)).toBe(2)
  expect(value(def('sinCompartir', 1), climbs)).toBe(1)
})

test('rey, creados y cinco estrellas salen del contexto', () => {
  expect(value(def('rey', 1), [], { kings: 2 })).toBe(2)
  expect(value(def('creados', 1), [], { sets: 3 })).toBe(3)
  expect(value(def('estrellas5', 1), [], { stars5: 4 })).toBe(4)
})

test('sin ascensiones todo vale cero; y las del administrador llevan su nombre', () => {
  for (const k of BADGE_KINDS) expect(value(def(k, 1, 0), [])).toBe(0)
  expect(badgeName({ ...def('bloques', 50), name: 'Medio centenar' })).toBe('Medio centenar')
  expect(badgeName(def('dificiles', 10, 8))).toBe('10 de 6C+')
})

test('son acumulables: una misma persona puede tener primer 6A, primer 6B y primer 7A a la vez', () => {
  const firsts = [4, 6, 10].map((grade) => ({ ...def('grado', 1, grade), id: `g${grade}` }))
  const earned = (climbs: GroupClimb[]) => badges(firsts, ctx(climbs)).map((b) => b.earned)
  expect(earned([])).toEqual([false, false, false])
  expect(earned([c('a', '2026-03-01', 6)])).toEqual([true, true, false])
  expect(earned([c('a', '2026-03-01', 4), c('b', '2026-03-02', 6), c('c', '2026-03-03', 10)])).toEqual([true, true, true])
})
