// Unión de una cara con la anterior por su arista común: se guardan los dos puntos de la arista en cada
// foto y de ellos sale dónde y cómo se dibuja. Las fotos y las presas no cambian.
import { OVERLAP, snapToSeam } from '../admin/seam.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { WALL_UNITS_PER_STEP } from '../lib/geometry/scale.ts'
import { panelToWall, type Matrix } from '../lib/geometry/wall.ts'
import { panelPlacement, type Panel } from './walls.ts'

export type Seam = [top: Point, bottom: Point]
/**
 * Alturas de referencia: cada punto de `prev` (px de la foto anterior) está a la misma altura real
 * que su pareja de `next` (px de la de este). No hace falta que sean la misma presa ni que estén en la arista.
 * Con una pareja basta, porque la escala sale de la rejilla; las uniones antiguas guardan dos.
 */
export type Joint = { prev: Point[]; next: Point[] }

const isPoint = (p: unknown): p is Point =>
  typeof (p as Point | null)?.x === 'number' && typeof (p as Point).y === 'number'
const isPoints = (s: unknown): s is Point[] => Array.isArray(s) && (s.length === 1 || s.length === 2) && s.every(isPoint)

export function parseJoint(value: unknown): Joint | null {
  const j = value as Partial<Joint> | null | undefined
  return j && isPoints(j.prev) && isPoints(j.next) && j.prev.length === j.next.length ? { prev: j.prev, next: j.next } : null
}

const outlineOf = (p: Panel): Point[] => {
  const o = (p.rawOutline ?? p.outline) as unknown as Point[] | undefined
  return Array.isArray(o) && o.length >= 3 ? o
    : [{ x: 0, y: 0 }, { x: p.width_px, y: 0 }, { x: p.width_px, y: p.height_px }, { x: 0, y: p.height_px }]
}

/** La arista común según los contornos: lado derecho del anterior e izquierdo de este */
export const edgesOf = (previous: Panel, panel: Panel): { prev: Seam; next: Seam } => proposeSeam(outlineOf(previous), outlineOf(panel))

/** La recta x = p + q·y que pasa por dos puntos, o null si está tumbada */
function line([a, b]: Seam): { p: number; q: number } | null {
  if (Math.abs(b.y - a.y) < 1e-6) return null
  const q = (b.x - a.x) / (b.y - a.y)
  return { p: a.x - q * a.y, q }
}

/**
 * Dónde dibujar `panel` junto al anterior (ya colocado). La altura y la escala salen de las dos parejas
 * de puntos; el lado, de las aristas de los contornos, que se hacen coincidir. Sin girar la cara.
 * `null` si los puntos no sirven (marcados al revés o a la misma altura) o la arista está tumbada.
 */
// shortcut: solo dos alturas exactas; si una foto mal enderezada desajusta el centro, harán falta más parejas
export function solveJoint(previous: Panel, panel: Panel, joint: Joint): { offsetX: number; offsetY: number; m: Matrix } | null {
  const k = WALL_UNITS_PER_STEP / panel.px_per_step
  const before = panelPlacement(previous)
  const edges = edgesOf(previous, panel)
  const [Y1, Y2] = joint.prev.map((p) => panelToWall(p, before).y) as [number, number | undefined]
  const [y1, y2] = joint.next.map((p) => p.y * k) as [number, number | undefined]
  const theirs = line(edges.prev.map((p) => panelToWall(p, before)) as Seam)
  const mine = line(edges.next.map((p) => ({ x: p.x * k, y: p.y * k })) as Seam)
  if (!theirs || !mine) return null
  const two = y2 !== undefined && Y2 !== undefined
  if (two && (y2 - y1 <= 1e-6 || Y2 - Y1 <= 1e-6)) return null
  // Una pareja: las dos caras ya están a la misma escala. Dos: la escala sale de ellas
  const s = two ? (Y2 - Y1) / (y2 - y1) : 1
  const offsetY = Y1 - s * y1
  // La arista de este (escalada e inclinada) cae sobre la del anterior a cualquier altura
  const m: Matrix = [s, s * (theirs.q - mine.q), 0, s]
  return { offsetX: theirs.p + theirs.q * offsetY - s * mine.p, offsetY, m }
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
    const edges = edgesOf(previous!, panel)
    out[out.length - 1] = flatten(previous!, edges.prev, 0)
    out.push(flatten({ ...panel, offset_x: solved.offsetX, offset_y: solved.offsetY, matrix: solved.m }, edges.next, OVERLAP))
  }
  return out
}

/** Arista propuesta: el lado derecho del contorno anterior y el izquierdo del nuevo (arriba y abajo). */
export function proposeSeam(previousOutline: readonly Point[], outline: readonly Point[]): { prev: Seam; next: Seam } {
  const best = (pts: readonly Point[], score: (p: Point) => number) =>
    pts.reduce((a, b) => (score(b) > score(a) ? b : a))
  return {
    prev: [best(previousOutline, (p) => p.x - p.y), best(previousOutline, (p) => p.x + p.y)],
    next: [best(outline, (p) => -p.x - p.y), best(outline, (p) => p.y - p.x)],
  }
}
