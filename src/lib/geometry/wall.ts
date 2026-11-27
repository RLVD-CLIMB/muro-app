import type { Point } from './homography.ts'
import { distanceToShape, shapeArea, type HoldShape } from './shapes.ts'

/** Posición de un panel dentro del muro desplegado (misma escala para todos). */
export type PanelPlacement = { offsetX: number; offsetY: number }

export function panelToWall(p: Point, pl: PanelPlacement): Point {
  return { x: p.x + pl.offsetX, y: p.y + pl.offsetY }
}

export function wallToPanel(p: Point, pl: PanelPlacement): Point {
  return { x: p.x - pl.offsetX, y: p.y - pl.offsetY }
}

/**
 * Presa que corresponde a un toque en coordenadas de muro.
 * Gana la de borde más cercano; si el toque cae dentro de varias
 * (p. ej. una presa sobre un volumen), gana la de menor área.
 * Devuelve null si ninguna está a `maxDist` o menos.
 */
export function nearestHold<T extends { id: string; panelId: string; shape: HoldShape }>(
  wallPt: Point,
  holds: readonly T[],
  placements: Readonly<Record<string, PanelPlacement>>,
  maxDist: number,
): T | null {
  let best: T | null = null
  let bestDist = Infinity
  let bestArea = Infinity
  for (const hold of holds) {
    const pl = placements[hold.panelId]
    if (!pl) continue
    const d = distanceToShape(wallToPanel(wallPt, pl), hold.shape)
    if (d > maxDist) continue
    const area = d === 0 ? shapeArea(hold.shape) : Infinity
    if (d < bestDist || (d === 0 && bestDist === 0 && area < bestArea)) {
      best = hold
      bestDist = d
      bestArea = area
    }
  }
  return best
}
