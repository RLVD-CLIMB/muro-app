import { wallGap } from './wallGap.ts'

const wall = { w: 1000, h: 1250 } // a 375 de ancho: 469 de alto

test('hueco bajo el muro: a medio camino entre pegado abajo y centrado', () => {
  expect(wallGap(wall, 375, 669)).toBe(50) // sobran 200; centrado dejaría 100 debajo
})

test('sin sitio de sobra no sube: la franja de arriba manda', () => {
  expect(wallGap(wall, 375, 560)).toBe(23) // sobran 91
  expect(wallGap(wall, 375, 527)).toBe(6) // sobran 58: la franja ocupa 52
  expect(wallGap(wall, 375, 515)).toBe(4) // sobran 46: no cabe ni la franja
  expect(wallGap(wall, 800, 400)).toBe(4) // apaisado
  expect(wallGap(wall, 0, 0)).toBe(4)
})
