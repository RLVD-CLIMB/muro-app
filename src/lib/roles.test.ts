import { HOLD_ROLES, ROLE_STYLE, nextRole } from './roles.ts'

describe('nextRole', () => {
  test('recorre nada → mano → pie → salida → top → nada', () => {
    expect(nextRole(null)).toBe('hand')
    expect(nextRole('hand')).toBe('foot')
    expect(nextRole('foot')).toBe('start')
    expect(nextRole('start')).toBe('top')
    expect(nextRole('top')).toBeNull()
  })
})

describe('ROLE_STYLE', () => {
  test('cada rol tiene su color', () => {
    expect(ROLE_STYLE.start.color).toBe('#22c55e')
    expect(ROLE_STYLE.hand.color).toBe('#3b82f6')
    expect(ROLE_STYLE.foot.color).toBe('#eab308')
    expect(ROLE_STYLE.top.color).toBe('#ef4444')
  })

  test('cada rol se distingue también por la forma del trazo', () => {
    expect(ROLE_STYLE.start.strokeWidth).toBe(4)
    expect(ROLE_STYLE.hand.strokeWidth).toBe(3)
    expect(ROLE_STYLE.foot.dash).toBe('6 4')
    expect(ROLE_STYLE.top.double).toBe(true)
    // Ningún par de roles puede verse igual sin color
    const shapes = HOLD_ROLES.map((r) => {
      const s = ROLE_STYLE[r]
      return `${s.strokeWidth}|${s.dash ?? ''}|${s.double ?? false}`
    })
    expect(new Set(shapes).size).toBe(HOLD_ROLES.length)
  })
})
