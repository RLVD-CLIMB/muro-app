import type { Point } from './homography.ts'
import { distanceToShape, shapeArea, type HoldShape } from './shapes.ts'

/**
 * Posición de un panel en el muro desplegado. `scale` = unidades de muro por
 * px de la foto del panel (100 / px_per_step), para que todos compartan escala.
 */
export type PanelPlacement = { offsetX: number; offsetY: number; scale: number; angle?: number }

/** Gira un punto (o un desplazamiento) `degrees` grados alrededor del origen */
export function rotate({ x, y }: Point, degrees = 0): Point {
  if (!degrees) return { x, y }
  const a = (degrees * Math.PI) / 180
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) }
}

/** Atributo `transform` de SVG para dibujar la foto y las presas de un panel */
export const placementTransform = ({ offsetX, offsetY, scale, angle }: PanelPlacement) =>
  `translate(${offsetX} ${offsetY})${angle ? ` rotate(${angle})` : ''} scale(${scale})`

export function panelToWall(p: Point, pl: PanelPlacement): Point {
  const q = rotate({ x: p.x * pl.scale, y: p.y * pl.scale }, pl.angle)
  return { x: q.x + pl.offsetX, y: q.y + pl.offsetY }
}

export function wallToPanel(p: Point, pl: PanelPlacement): Point {
  const q = rotate({ x: p.x - pl.offsetX, y: p.y - pl.offsetY }, -(pl.angle ?? 0))
  return { x: q.x / pl.scale, y: q.y / pl.scale }
}

/**
 * Presa que corresponde a un toque en coordenadas de muro.
 * Gana la de borde más cercano; si el toque cae dentro de varias
 * (p. ej. una presa sobre un volumen), gana la de menor área.
 * Devuelve null si ninguna está a `maxDist` (en unidades de muro) o menos.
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
    // Distancia en unidades de muro: la de la foto multiplicada por la escala
    const d = distanceToShape(wallToPanel(wallPt, pl), hold.shape) * pl.scale
    if (d > maxDist) continue
    const area = d === 0 ? shapeArea(hold.shape) * pl.scale ** 2 : Infinity
    if (d < bestDist || (d === 0 && bestDist === 0 && area < bestArea)) {
      best = hold
      bestDist = d
      bestArea = area
    }
  }
  return best
}
