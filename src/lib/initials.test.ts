import { expect, test } from 'vitest'
import { initials, profileInitials } from './initials.ts'

test('nombre y apellido: la inicial de cada uno', () => {
  expect(initials('Álvaro Pérez')).toBe('ÁP')
  expect(initials('  ana  maría   de la torre ')).toBe('AT')
})

test('una sola palabra (un mote): sus dos primeras letras', () => {
  expect(initials('Nube')).toBe('NU')
  expect(initials('Ñu')).toBe('ÑU')
})

test('una sola letra o nada', () => {
  expect(initials('Z')).toBe('Z')
  expect(initials('   ')).toBe('?')
  expect(initials('Iker (prueba)')).toBe('IP')
})

test('las del perfil: las del apodo y, sin apodo, las del nombre y apellido', () => {
  const p = { display_name: 'Nube', first_name: 'Ana', last_name: 'Gil', nickname: 'Nube' }
  expect(profileInitials(p)).toBe('NU')
  expect(profileInitials({ ...p, nickname: '  ', display_name: 'Ana' })).toBe('AG')
  expect(profileInitials({ ...p, nickname: null, last_name: null, display_name: 'Ana' })).toBe('AN')
  expect(profileInitials({ display_name: 'Álvaro Pérez' })).toBe('ÁP')
})
