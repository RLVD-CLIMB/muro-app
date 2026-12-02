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

/** Contorno de una presa con el color de su rol (el pie, además, discontinuo). */
export function HoldShapeView({ shape, role, badge }: { shape: HoldShape; role: HoldRole | null; badge?: number }) {
  const style = role ? ROLE_STYLE[role] : { color: NEUTRAL, strokeWidth: 1.5 }
  return (
    <g data-role={role ?? undefined}>
      {/* Halo oscuro y fino debajo para que el color se lea sobre cualquier presa */}
      {role && <ShapeGeometry shape={shape} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={style.strokeWidth + 1.5}
        vectorEffect="non-scaling-stroke" data-halo />}
      <ShapeGeometry shape={shape} fill="none" stroke={style.color} strokeWidth={style.strokeWidth}
        strokeDasharray={'dash' in style ? style.dash : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {/* Salida y top, además, con su letra: así no dependen solo del color. `badge` es el radio en unidades de muro */}
      {role && badge && LETTER[role] && (() => {
        const at = above(shape, badge * 1.2)
        return (
          <g data-badge transform={`translate(${at.x} ${at.y})`} aria-hidden="true">
            <circle r={badge} fill={style.color} stroke="rgba(0,0,0,0.55)" strokeWidth={badge * 0.12} />
            <text y={badge * 0.38} textAnchor="middle" fontSize={badge * 1.15} fontWeight={800} fill="#000">{LETTER[role]}</text>
          </g>
        )
      })()}
    </g>
  )
}
