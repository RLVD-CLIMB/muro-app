import type { Point } from './homography.ts'
import { distanceToShape, shapeArea, type HoldShape } from './shapes.ts'

/**
 * Posición de un panel en el muro desplegado. `scale` = unidades de muro por
 * px de la foto del panel (100 / px_per_step), para que todos compartan escala.
 */
export type PanelPlacement = { offsetX: number; offsetY: number; scale: number; m?: Matrix }

/** Deformación de una cara unida a otra, por filas: x' = a·x + b·y, y' = c·x + d·y */
export type Matrix = [a: number, b: number, c: number, d: number]

/** Cuánto agranda las longitudes (aprox.) la deformación de una cara */
const stretch = (m?: Matrix) => (m ? Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) : 1)

export function applyMatrix(p: Point, m?: Matrix): Point {
  return m ? { x: m[0] * p.x + m[1] * p.y, y: m[2] * p.x + m[3] * p.y } : p
}

/** Deshace la deformación (para vectores o puntos sin desplazamiento) */
export function unapplyMatrix(p: Point, m?: Matrix): Point {
  if (!m) return p
  const det = m[0] * m[3] - m[1] * m[2]
  return { x: (m[3] * p.x - m[1] * p.y) / det, y: (m[0] * p.y - m[2] * p.x) / det }
}

/** Atributo `transform` de SVG para dibujar la foto y las presas de un panel */
export function placementTransform({ offsetX, offsetY, scale, m }: PanelPlacement): string {
  if (!m) return `translate(${offsetX} ${offsetY}) scale(${scale})`
  return `matrix(${m[0] * scale} ${m[2] * scale} ${m[1] * scale} ${m[3] * scale} ${offsetX} ${offsetY})`
}

export function panelToWall(p: Point, pl: PanelPlacement): Point {
  const q = applyMatrix({ x: p.x * pl.scale, y: p.y * pl.scale }, pl.m)
  return { x: q.x + pl.offsetX, y: q.y + pl.offsetY }
}

export function wallToPanel(p: Point, pl: PanelPlacement): Point {
  const q = unapplyMatrix({ x: p.x - pl.offsetX, y: p.y - pl.offsetY }, pl.m)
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
    const d = distanceToShape(wallToPanel(wallPt, pl), hold.shape) * pl.scale * stretch(pl.m)
    if (d > maxDist) continue
    const area = d === 0 ? shapeArea(hold.shape) * (pl.scale * stretch(pl.m)) ** 2 : Infinity
    if (d < bestDist || (d === 0 && bestDist === 0 && area < bestArea)) {
      best = hold
      bestDist = d
      bestArea = area
    }
  }
  return best
}
