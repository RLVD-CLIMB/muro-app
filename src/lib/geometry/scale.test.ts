import { WALL_UNITS_PER_STEP } from './scale.ts'

test('la unidad común del muro es 100 por paso de escala', () => {
  expect(WALL_UNITS_PER_STEP).toBe(100)
})
