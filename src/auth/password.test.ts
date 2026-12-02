import { describe, expect, it } from 'vitest'
import { passwordProblem, weakPasswordMessage } from './password.ts'

describe('passwordProblem', () => {
  it('acepta una contraseña que cumple todo', () => expect(passwordProblem('Secreta123!')).toBeNull())
  it.each([
    ['Ab1!', '8 caracteres'],
    ['secreta123!', 'una mayúscula'],
    ['SECRETA123!', 'una minúscula'],
    ['Secretaaaa!', 'un número'],
    ['Secreta1234', 'un símbolo'],
  ])('%s: dice qué falta', (p, falta) => expect(passwordProblem(p)).toContain(falta))
})

describe('weakPasswordMessage', () => {
  it('reconoce el error de contraseña débil', () => {
    expect(weakPasswordMessage({ code: 'weak_password', message: 'x' })).toContain('requisitos')
    expect(weakPasswordMessage({ message: 'Password should contain at least one character of each' })).toContain('requisitos')
  })
  it('ignora otros errores', () => {
    expect(weakPasswordMessage(null)).toBeNull()
    expect(weakPasswordMessage({ message: 'User already registered' })).toBeNull()
  })
})
