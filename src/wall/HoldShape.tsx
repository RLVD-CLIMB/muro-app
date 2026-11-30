import type { HoldShape } from '../lib/geometry/shapes.ts'
import { ROLE_STYLE, type HoldRole } from '../lib/roles.ts'

const NEUTRAL = 'rgba(255,255,255,0.55)'

/** Cada punto se aleja `grow` px del centroide (media de los vértices). */
function growPoints(points: { x: number; y: number }[], grow: number) {
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length
  return points.map((p) => {
    const dx = p.x - cx
    const dy = p.y - cy
    const d = Math.hypot(dx, dy)
    return d === 0 ? p : { x: p.x + (dx / d) * grow, y: p.y + (dy / d) * grow }
  })
}

/** Solo la geometría (para recortes y máscaras). */
export function ShapeGeometry({ shape, grow = 0, ...rest }: { shape: HoldShape; grow?: number } & React.SVGProps<SVGElement>) {
  if (shape.type === 'ellipse') {
    return (
      <ellipse
        cx={shape.cx} cy={shape.cy} rx={shape.rx + grow} ry={shape.ry + grow}
        transform={shape.rot ? `rotate(${shape.rot} ${shape.cx} ${shape.cy})` : undefined}
        {...(rest as React.SVGProps<SVGEllipseElement>)}
      />
    )
  }
  const points = grow ? growPoints(shape.points, grow) : shape.points
  return <polygon points={points.map((p) => `${p.x},${p.y}`).join(' ')} {...(rest as React.SVGProps<SVGPolygonElement>)} />
}

/**
 * Contorno de una presa con el estilo de su rol: el color y además la forma del trazo
 * (grueso, discontinuo, doble), para que se distinga sin depender del color.
 */
export function HoldShapeView({ shape, role }: { shape: HoldShape; role: HoldRole | null }) {
  const style = role ? ROLE_STYLE[role] : { color: NEUTRAL, strokeWidth: 1.5 }
  const common = {
    fill: 'none',
    stroke: style.color,
    strokeWidth: style.strokeWidth,
    strokeDasharray: 'dash' in style ? style.dash : undefined,
    vectorEffect: 'non-scaling-stroke' as const,
    strokeLinejoin: 'round' as const,
  }
  const size = shape.type === 'ellipse' ? Math.max(shape.rx, shape.ry) : 20
  return (
    <g data-role={role ?? undefined}>
      {/* Halo oscuro debajo para que el color se lea sobre cualquier presa */}
      {role && <ShapeGeometry shape={shape} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={style.strokeWidth + 3}
        vectorEffect="non-scaling-stroke" data-halo />}
      <ShapeGeometry shape={shape} {...common} />
      {'double' in style && style.double && (
        <ShapeGeometry shape={shape} grow={Math.max(4, size * 0.25)} {...common} />
      )}
    </g>
  )
}
