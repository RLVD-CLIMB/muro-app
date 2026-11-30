import type { HoldShape } from './shapes.ts'
import { nearestHold, panelToWall, wallToPanel, type PanelPlacement } from './wall.ts'

const circle = (cx: number, cy: number, r: number): HoldShape => ({
  type: 'ellipse', cx, cy, rx: r, ry: r, rot: 0,
})

const placements: Record<string, PanelPlacement> = {
  p1: { offsetX: 0, offsetY: 0, scale: 1 },
  p2: { offsetX: 600, offsetY: 60, scale: 1 },
  p3: { offsetX: 1000, offsetY: 0, scale: 2 },
}

describe('panelToWall / wallToPanel', () => {
  test('son inversas', () => {
    const pl = placements.p2!
    const p = { x: 37, y: 120 }
    expect(panelToWall(p, pl)).toEqual({ x: 637, y: 180 })
    expect(wallToPanel(panelToWall(p, pl), pl)).toEqual(p)
  })

  test('aplican la escala del panel', () => {
    const pl = placements.p3!
    expect(panelToWall({ x: 10, y: 20 }, pl)).toEqual({ x: 1020, y: 40 })
    expect(wallToPanel({ x: 1020, y: 40 }, pl)).toEqual({ x: 10, y: 20 })
  })
})

describe('nearestHold', () => {
  test('entre dos presas elige la de borde más cercano', () => {
    const holds = [
      { id: 'a', panelId: 'p1', shape: circle(100, 100, 10) }, // borde a 8 px del toque
      { id: 'b', panelId: 'p1', shape: circle(140, 100, 10) }, // borde a 12 px del toque
    ]
    expect(nearestHold({ x: 118, y: 100 }, holds, placements, 40)?.id).toBe('a')
  })

  test('más lejos que el máximo no elige nada', () => {
    const holds = [{ id: 'a', panelId: 'p1', shape: circle(100, 100, 10) }]
    expect(nearestHold({ x: 151, y: 100 }, holds, placements, 40)).toBeNull() // a 41 px
    expect(nearestHold({ x: 149, y: 100 }, holds, placements, 40)?.id).toBe('a') // a 39 px
  })

  test('dentro de una presa grande gana aunque haya una vecina a 1 px', () => {
    const holds = [
      { id: 'grande', panelId: 'p1', shape: circle(100, 100, 30) },
      { id: 'vecina', panelId: 'p1', shape: circle(145, 100, 10) },
    ]
    expect(nearestHold({ x: 129, y: 100 }, holds, placements, 40)?.id).toBe('grande')
  })

  test('una presa encima de un volumen gana al volumen', () => {
    const holds = [
      { id: 'volumen', panelId: 'p1', shape: circle(100, 100, 60) },
      { id: 'presa', panelId: 'p1', shape: circle(110, 100, 8) },
    ]
    expect(nearestHold({ x: 112, y: 101 }, holds, placements, 40)?.id).toBe('presa')
  })

  test('usa la colocación del panel de cada presa', () => {
    const holds = [{ id: 'a', panelId: 'p2', shape: circle(50, 50, 10) }]
    // En coordenadas de muro la presa está en (650, 110)
    expect(nearestHold({ x: 650, y: 110 }, holds, placements, 40)?.id).toBe('a')
    expect(nearestHold({ x: 50, y: 50 }, holds, placements, 40)).toBeNull()
  })

  test('mide la distancia máxima en unidades de muro, no en px de la foto', () => {
    // Panel a escala 2: 1 px de foto = 2 unidades de muro
    const holds = [{ id: 'a', panelId: 'p3', shape: circle(50, 50, 10) }]
    // Centro en muro (1100, 100); borde en muro a 20 unidades del centro
    expect(nearestHold({ x: 1150, y: 100 }, holds, placements, 31)?.id).toBe('a') // a 30
    expect(nearestHold({ x: 1150, y: 100 }, holds, placements, 29)).toBeNull()
  })

  test('ignora presas de paneles sin colocación', () => {
    const holds = [{ id: 'a', panelId: 'desconocido', shape: circle(50, 50, 10) }]
    expect(nearestHold({ x: 50, y: 50 }, holds, placements, 40)).toBeNull()
  })
})

test('un panel girado se puede deshacer: de foto a muro y vuelta', () => {
  const pl = { offsetX: 100, offsetY: 50, scale: 2, angle: 90 }
  const w = panelToWall({ x: 10, y: 0 }, pl)
  expect(w.x).toBeCloseTo(100, 6)
  expect(w.y).toBeCloseTo(70, 6)
  const back = wallToPanel(w, pl)
  expect(back.x).toBeCloseTo(10, 6)
  expect(back.y).toBeCloseTo(0, 6)
})
