import type { HoldShape } from '../lib/geometry/shapes.ts'
import { ROLE_STYLE, type HoldRole } from '../lib/roles.ts'

const NEUTRAL = 'rgba(255,255,255,0.55)'

/** Solo la geometría (para recortes y máscaras). */
export function ShapeGeometry({ shape, grow = 0, ...rest }: {
  shape: HoldShape
  /** Solo en elipses: px que se añaden a cada radio */
  grow?: number
} & React.SVGProps<SVGElement>) {
  if (shape.type === 'ellipse') {
    return (
      <ellipse
        cx={shape.cx} cy={shape.cy} rx={shape.rx + grow} ry={shape.ry + grow}
        transform={shape.rot ? `rotate(${shape.rot} ${shape.cx} ${shape.cy})` : undefined}
        {...(rest as React.SVGProps<SVGEllipseElement>)}
      />
    )
  }
  return <polygon points={shape.points.map((p) => `${p.x},${p.y}`).join(' ')} {...(rest as React.SVGProps<SVGPolygonElement>)} />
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
  const double = 'double' in style && style.double
  // En un polígono (que puede ser cóncavo) la doble línea se hace con el trazo: una banda ancha
  // del color del rol con una línea oscura por el medio. Agrandar los vértices la cruzaría.
  const banded = double && shape.type === 'polygon'
  const width = banded ? style.strokeWidth * 3 : style.strokeWidth
  return (
    <g data-role={role ?? undefined}>
      {/* Halo oscuro debajo para que el color se lea sobre cualquier presa */}
      {role && <ShapeGeometry shape={shape} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={width + 3}
        vectorEffect="non-scaling-stroke" data-halo />}
      <ShapeGeometry shape={shape} {...common} strokeWidth={width} />
      {banded && <ShapeGeometry shape={shape} {...common} stroke="rgba(0,0,0,0.8)" />}
      {double && shape.type === 'ellipse' && (
        <ShapeGeometry shape={shape} grow={Math.max(4, Math.max(shape.rx, shape.ry) * 0.25)} {...common} />
      )}
    </g>
  )
}
