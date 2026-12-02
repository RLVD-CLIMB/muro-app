import { describe, expect, it } from 'vitest'
import { safeReturnPath } from './LoginPage.tsx'

describe('safeReturnPath', () => {
  it('acepta rutas internas', () => {
    expect(safeReturnPath('/perfil?x=1')).toBe('/perfil?x=1')
  })
  it.each([null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', 'javascript:alert(1)'])(
    'rechaza %j',
    (v) => expect(safeReturnPath(v)).toBe('/'),
  )
})
