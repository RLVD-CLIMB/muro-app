import { panelVisibleRect, wallBounds, type Panel } from '../data/walls.ts'
import { WALL_UNITS_PER_STEP } from '../lib/geometry/scale.ts'

export type Offset = { offsetX: number; offsetY: number; rotation?: number }
type Sized = Pick<Panel, 'width_px' | 'height_px' | 'px_per_step' | 'outline'>

const scaleOf = (p: Sized) => WALL_UNITS_PER_STEP / p.px_per_step
/** Evita guardar -0 */
const z = (n: number) => n + 0

/** Parte visible del panel en unidades de muro, relativa a su propio origen. */
function visibleUnits(p: Sized) {
  const r = panelVisibleRect(p as Panel)
  const s = scaleOf(p)
  return { x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s }
}

/**
 * Colocación automática: paneles en fila según su posición, sin hueco entre ellos
 * y alineados por abajo (el suelo). Punto de partida para ajustar a mano.
 */
export function autoLayout(panels: readonly Panel[]): Record<string, Offset> {
  const sorted = [...panels].sort((a, b) => a.position - b.position)
  const floor = Math.max(0, ...sorted.map((p) => visibleUnits(p).h))
  const result: Record<string, Offset> = {}
  let x = 0
  for (const p of sorted) {
    const v = visibleUnits(p)
    result[p.id] = { offsetX: z(x - v.x), offsetY: z(floor - v.h - v.y) }
    x += v.w
  }
  return result
}

/** Dónde colocar un panel nuevo: a la derecha de los que ya hay, alineado por abajo. */
export function nextPanelOffset(existing: readonly Panel[], panel: Sized): Offset {
  const v = visibleUnits(panel)
  if (existing.length === 0) return { offsetX: z(-v.x), offsetY: z(-v.y) }
  const b = wallBounds(existing)
  return { offsetX: z(b.x + b.w - v.x), offsetY: z(b.y + b.h - v.h - v.y) }
}

export function withOffsets(panels: readonly Panel[], offsets: Readonly<Record<string, Offset>>): Panel[] {
  return panels.map((p) => (offsets[p.id] ? {
    ...p,
    offset_x: offsets[p.id]!.offsetX,
    offset_y: offsets[p.id]!.offsetY,
    ...(offsets[p.id]!.rotation === undefined ? {} : { joint: { rotation: offsets[p.id]!.rotation! } }),
  } : p))
}
