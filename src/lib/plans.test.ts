import { planSummary } from './plans.ts'

test('resumen del plan', () => {
  expect(planSummary([])).toBe('Cuenta gratuita')
  expect(planSummary(['basica'])).toBe('Básica')
  expect(planSummary(['basica', 'sitio', 'entrenador'])).toBe('Entrenador · Administrador de sitio')
})
