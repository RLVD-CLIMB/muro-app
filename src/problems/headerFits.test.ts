import { headerFits } from './HomeHeader.tsx'

test('la franja sale solo si el muro, ajustado al ancho, deja sitio arriba', () => {
  const wall = { w: 1000, h: 1250 }
  expect(headerFits(wall, 375, 660)).toBe(true) // 469 de muro: sobran 95 arriba
  expect(headerFits(wall, 375, 560)).toBe(false) // sobran 45: no caben
  expect(headerFits(wall, 800, 400)).toBe(false) // apaisado: manda el alto
  expect(headerFits(wall, 0, 0)).toBe(false)
})
