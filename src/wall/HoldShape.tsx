import { memo, useId } from 'react'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { ROLE_STYLE, type HoldRole } from '../lib/roles.ts'

const NEUTRAL = 'rgba(255,255,255,0.55)'
const LETTER: Partial<Record<HoldRole, string>> = { start: 'S', top: 'T' }

/** Punto justo encima de la presa, a `gap` unidades de su borde de arriba */
function above(shape: HoldShape, gap: number) {
  if (shape.type === 'ellipse') return { x: shape.cx, y: shape.cy - Math.max(shape.rx, shape.ry) - gap }
  const top = shape.points.reduce((a, p) => (p.y < a.y ? p : a))
  return { x: top.x, y: top.y - gap }
}

/** Sitio para el trazo alrededor de la presa, en px de la foto: 2,5 px de pantalla son unos 30 con la pared entera */
const ROOM = 300

/** La presa con su trazo: lo que se repinta al marcarla */
function around(shape: HoldShape) {
  const r = shape.type === 'ellipse' ? Math.max(shape.rx, shape.ry) : 0
  const xs = shape.type === 'ellipse' ? [shape.cx - r, shape.cx + r] : shape.points.map((p) => p.x)
  const ys = shape.type === 'ellipse' ? [shape.cy - r, shape.cy + r] : shape.points.map((p) => p.y)
  const x = Math.min(...xs) - ROOM, y = Math.min(...ys) - ROOM
  return { x, y, width: Math.max(...xs) + ROOM - x, height: Math.max(...ys) + ROOM - y }
}

/** Solo la geometría (para recortes y máscaras). */
export function ShapeGeometry({ shape, ...rest }: { shape: HoldShape } & React.SVGProps<SVGElement>) {
  if (shape.type === 'ellipse') {
    return (
      <ellipse
        cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry}
        transform={shape.rot ? `rotate(${shape.rot} ${shape.cx} ${shape.cy})` : undefined}
        {...(rest as React.SVGProps<SVGEllipseElement>)}
      />
    )
  }
  return <polygon points={shape.points.map((p) => `${p.x},${p.y}`).join(' ')} {...(rest as React.SVGProps<SVGPolygonElement>)} />
}

/** Trazado SVG de una presa (para juntar muchas en un solo `<path>`) */
export function shapePath(shape: HoldShape): string {
  if (shape.type === 'polygon') return 'M' + shape.points.map((p) => `${p.x} ${p.y}`).join('L') + 'Z'
  const t = (shape.rot * Math.PI) / 180
  const dx = shape.rx * Math.cos(t), dy = shape.rx * Math.sin(t)
  const a = `${shape.rx} ${shape.ry} ${shape.rot}`
  return `M${shape.cx - dx} ${shape.cy - dy}A${a} 1 0 ${shape.cx + dx} ${shape.cy + dy}A${a} 1 0 ${shape.cx - dx} ${shape.cy - dy}Z`
}

/** Contorno de una presa con el color de su rol (el pie, además, discontinuo). */
/** Trazo fino por fuera de la presa: se dibuja doble y una máscara oculta la mitad que cae encima, para no tapar presas pequeñas. */
/** Lado de una zona, en px de la foto (unos 40 px de pantalla con la pared entera) */
const ZONE = 500

/**
 * Contorno neutro de las presas sin marcar, juntas por zonas. Sueltas (474 elementos) hacían lento el zoom en móviles
 * modestos; y todas en un solo trazo, cada toque volvía a pintar el muro entero en vez de solo esa zona.
 */
export function NeutralHolds({ shapes }: { shapes: readonly HoldShape[] }) {
  const zones = new Map<string, string>()
  for (const s of shapes) {
    const at = s.type === 'ellipse' ? { x: s.cx, y: s.cy } : s.points[0]!
    const zone = `${Math.floor(at.x / ZONE)},${Math.floor(at.y / ZONE)}`
    zones.set(zone, (zones.get(zone) ?? '') + shapePath(s))
  }
  // En orden fijo: si marcar una presa cambiara el orden, React movería los trazos y se repintarían todos
  return [...zones].sort(([a], [b]) => (a < b ? -1 : 1)).map(([zone, d]) => (
    <path key={zone} data-neutral d={d} fill="none" stroke={NEUTRAL} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
  ))
}

const OUTER = 1.5
const HALO = 1

/** Sugerencia de presa por confirmar: trazo cian punteado, distinto de cualquier rol */
const GHOST = '#22d3ee'

// memo: al marcar una presa solo se vuelve a dibujar esa; sin él se rehacían las ~470 del muro en cada toque
export const HoldShapeView = memo(function HoldShapeView({ shape, role, badge, ghost, thin }: { shape: HoldShape; role: HoldRole | null; badge?: number; ghost?: boolean; thin?: boolean }) {
  const maskId = useId()
  const outer = thin ? OUTER / 2 : OUTER
  const halo = thin ? HALO / 2 : HALO
  if (ghost) {
    return (
      <g data-ghost>
        <ShapeGeometry shape={shape} fill={GHOST} fillOpacity={0.12} stroke="rgba(0,0,0,0.55)" strokeWidth={3.5}
          vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <ShapeGeometry shape={shape} fill="none" stroke={GHOST} strokeWidth={2} strokeDasharray="7 5"
          vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </g>
    )
  }
  if (role) {
    const st = ROLE_STYLE[role]
    const area = around(shape)
    const at = badge && LETTER[role] ? above(shape, badge * 1.2) : null
    return (
      <g data-role={role}>
        <mask id={maskId} maskUnits="userSpaceOnUse" {...area}>
          <rect {...area} fill="#fff" />
          <ShapeGeometry shape={shape} fill="#000" />
        </mask>
        <g mask={`url(#${maskId})`}>
          <ShapeGeometry shape={shape} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={(outer + halo) * 2}
            vectorEffect="non-scaling-stroke" data-halo />
          <ShapeGeometry shape={shape} fill="none" stroke={st.color} strokeWidth={outer * 2}
            strokeDasharray={st.dash} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </g>
        {/* Salida y top, además, con su letra: así no dependen solo del color. `badge` es el radio en unidades de muro */}
        {at && badge && (
          <g data-badge transform={`translate(${at.x} ${at.y})`} aria-hidden="true">
            <circle r={badge} fill={st.color} stroke="rgba(0,0,0,0.55)" strokeWidth={badge * 0.12} />
            <text y={badge * 0.38} textAnchor="middle" fontSize={badge * 1.15} fontWeight={800} fill="#000">{LETTER[role]}</text>
          </g>
        )}
      </g>
    )
  }
  return (
    <g>
      <ShapeGeometry shape={shape} fill="none" stroke={NEUTRAL} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </g>
  )
})
