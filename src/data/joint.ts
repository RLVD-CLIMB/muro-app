// Unión de una cara con la anterior por su arista común: se guardan los dos puntos de la arista en cada
// foto y de ellos sale dónde y cómo se dibuja. Las fotos y las presas no cambian.
import { OVERLAP, snapToSeam } from '../admin/seam.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { WALL_UNITS_PER_STEP } from '../lib/geometry/scale.ts'
import { applyMatrix, panelToWall, type Matrix } from '../lib/geometry/wall.ts'
import { panelPlacement, type Panel } from './walls.ts'

export type Seam = [top: Point, bottom: Point]
/** `prev` en px de la foto del panel anterior; `next`, los mismos puntos en la de este */
export type Joint = { prev: Seam; next: Seam }

const isPoint = (p: unknown): p is Point =>
  typeof (p as Point | null)?.x === 'number' && typeof (p as Point).y === 'number'
const isSeam = (s: unknown): s is Seam => Array.isArray(s) && s.length === 2 && s.every(isPoint)

export function parseJoint(value: unknown): Joint | null {
  const j = value as Partial<Joint> | null | undefined
  return j && isSeam(j.prev) && isSeam(j.next) ? { prev: j.prev, next: j.next } : null
}

/**
 * Dónde dibujar `panel` para que su arista caiga exactamente sobre la del anterior (ya colocado).
 * Las líneas horizontales siguen horizontales: se escala y se inclina lo justo, sin girar la cara.
 * `null` si los puntos no sirven (arista tumbada o marcada al revés).
 */
export function solveJoint(previous: Panel, panel: Panel, joint: Joint): { offsetX: number; offsetY: number; m: Matrix } | null {
  const k = WALL_UNITS_PER_STEP / panel.px_per_step
  const [A, B] = joint.prev.map((p) => panelToWall(p, panelPlacement(previous))) as Seam
  const [a, b] = joint.next.map((p) => ({ x: p.x * k, y: p.y * k })) as Seam
  const u = { x: b.x - a.x, y: b.y - a.y }
  const U = { x: B.x - A.x, y: B.y - A.y }
  if (u.y <= 1e-6 || U.y <= 1e-6) return null
  const s = U.y / u.y
  const m: Matrix = [s, (U.x - s * u.x) / u.y, 0, s]
  const moved = applyMatrix(a, m)
  return { offsetX: A.x - moved.x, offsetY: A.y - moved.y, m }
}

/** Dibuja recto, sobre la arista, el lado de una cara unida: así no quedan huecos entre las dos. */
function flatten<T extends Panel>(panel: T, seam: Seam, overlapUnits: number): T {
  const outline = panel.outline as unknown as Point[]
  if (!Array.isArray(outline) || outline.length < 3) return panel
  const overlap = overlapUnits / (WALL_UNITS_PER_STEP / panel.px_per_step)
  return { ...panel, rawOutline: panel.rawOutline ?? panel.outline, outline: snapToSeam(outline, seam, overlap) as unknown as Panel['outline'] }
}

/** Los paneles, en orden, con la colocación y el contorno de las caras unidas ya calculados. */
export function resolvePanels<T extends Panel>(panels: readonly T[]): T[] {
  const out: T[] = []
  for (const stored of [...panels].sort((a, b) => a.position - b.position)) {
    const panel: T = { ...stored, outline: stored.rawOutline ?? stored.outline, rawOutline: undefined, matrix: undefined }
    const joint = parseJoint(panel.joint)
    const previous = out.at(-1)
    const solved = joint && previous ? solveJoint(previous, panel, joint) : null
    if (!joint || !solved) {
      out.push(panel)
      continue
    }
    out[out.length - 1] = flatten(previous!, joint.prev, 0)
    out.push(flatten({ ...panel, offset_x: solved.offsetX, offset_y: solved.offsetY, matrix: solved.m }, joint.next, OVERLAP))
  }
  return out
}

/** Arista propuesta: el lado derecho del contorno anterior y el izquierdo del nuevo (arriba y abajo). */
export function proposeSeam(previousOutline: readonly Point[], outline: readonly Point[]): Joint {
  const best = (pts: readonly Point[], score: (p: Point) => number) =>
    pts.reduce((a, b) => (score(b) > score(a) ? b : a))
  return {
    prev: [best(previousOutline, (p) => p.x - p.y), best(previousOutline, (p) => p.x + p.y)],
    next: [best(outline, (p) => -p.x - p.y), best(outline, (p) => p.y - p.x)],
  }
}
