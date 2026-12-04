import { expect, test } from 'vitest'
import type { Member } from '../data/members.ts'
import { joinedBetween, matchesSearch, shortDate } from './userSearch.ts'

const m = (over: Partial<Member> = {}): Member => ({
  id: 'u', name: 'Nube', isAdmin: false, isGeneric: false, isOwner: false, joinedAt: '2026-05-28T12:00:00Z', problems: 0, isCoach: false, isSelfCoached: false,
  firstName: 'Ana', lastName: 'Gil Ruiz', nickname: 'Nube', ...over,
})

test('sin texto, encajan todos', () => {
  expect(matchesSearch(m(), '  ')).toBe(true)
})

test('busca por apodo, nombre, apellido y nombre y apellido, sin mayúsculas ni acentos', () => {
  expect(matchesSearch(m(), 'nube')).toBe(true)
  expect(matchesSearch(m(), 'ANA')).toBe(true)
  expect(matchesSearch(m(), 'ruiz')).toBe(true)
  expect(matchesSearch(m(), 'ana gil')).toBe(true)
  expect(matchesSearch(m({ firstName: 'José' }), 'jose')).toBe(true)
  expect(matchesSearch(m(), 'pepe')).toBe(false)
})

test('el texto ya no mira la fecha: eso va aparte', () => {
  expect(matchesSearch(m(), '28/05/2026')).toBe(false)
  expect(matchesSearch(m(), '2026')).toBe(false)
})

test('el rango de fechas incluye los dos extremos y cada uno es opcional', () => {
  expect(joinedBetween(m(), '', '')).toBe(true)
  expect(joinedBetween(m(), '2026-05-28', '2026-05-28')).toBe(true)
  expect(joinedBetween(m(), '2026-05-29', '')).toBe(false)
  expect(joinedBetween(m(), '', '2026-05-27')).toBe(false)
  expect(joinedBetween(m(), '2026-05-01', '2026-05-31')).toBe(true)
})

test('quien aún no tiene nombre y apellido por separado se encuentra por su nombre de siempre', () => {
  expect(matchesSearch(m({ firstName: null, lastName: null, nickname: null, name: 'Álvaro' }), 'alvaro')).toBe(true)
})

test('la fecha en números ocupa poco', () => {
  expect(shortDate('2026-05-28T12:00:00Z')).toBe('28/05/26')
})
