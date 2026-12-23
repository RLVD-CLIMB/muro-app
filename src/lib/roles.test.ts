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
    // Todos finos, para que se vean las presas pequeñas; solo el pie va discontinuo
    for (const r of HOLD_ROLES) expect(ROLE_STYLE[r].strokeWidth).toBe(2)
    expect(ROLE_STYLE.foot.dash).toBe('2.4 2')
    expect(new Set(HOLD_ROLES.map((r) => ROLE_STYLE[r].color)).size).toBe(HOLD_ROLES.length)
  })
})
