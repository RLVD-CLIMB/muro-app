import { clientToWall } from './viewport.ts'

describe('clientToWall', () => {
  test('sin bandas: el SVG ocupa justo su caja', () => {
    // viewBox 1000×500 dibujado en 500×250 px empezando en (10, 20)
    const rect = { left: 10, top: 20, width: 500, height: 250 }
    expect(clientToWall(10, 20, rect, { x: 0, y: 0, w: 1000, h: 500 })).toEqual({ x: 0, y: 0 })
    expect(clientToWall(260, 145, rect, { x: 0, y: 0, w: 1000, h: 500 })).toEqual({ x: 500, y: 250 })
  })

  test('con bandas laterales (el muro es más alto que la caja)', () => {
    // viewBox 100×200 en una caja de 400×200 px: escala 1, centrado → banda de 150 px a cada lado
    const rect = { left: 0, top: 0, width: 400, height: 200 }
    expect(clientToWall(150, 0, rect, { x: 0, y: 0, w: 100, h: 200 })).toEqual({ x: 0, y: 0 })
    expect(clientToWall(200, 100, rect, { x: 0, y: 0, w: 100, h: 200 })).toEqual({ x: 50, y: 100 })
  })

  test('respeta el origen del viewBox', () => {
    const rect = { left: 0, top: 0, width: 100, height: 100 }
    expect(clientToWall(50, 50, rect, { x: -20, y: 30, w: 100, h: 100 })).toEqual({ x: 30, y: 80 })
  })
})
