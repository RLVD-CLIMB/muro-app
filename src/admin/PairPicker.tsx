import { useRef } from 'react'
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch'
import { panelVisibleRect, type Hold, type Panel } from '../data/walls.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { shapeCenter } from '../lib/geometry/cut.ts'
import { distanceToShape } from '../lib/geometry/shapes.ts'
import { HoldShapeView } from '../wall/HoldShape.tsx'
import { clientToWall } from '../wall/viewport.ts'

const TAP_SLOP_PX = 8

/** Centro de la presa tocada (más preciso que el dedo); si no hay ninguna cerca, el punto tocado */
export function snapToHold(p: Point, holds: readonly Hold[], maxDist: number): Point {
  let best: Hold | null = null
  let bestDist = maxDist
  for (const h of holds) {
    const d = distanceToShape(p, h.shape)
    if (d <= bestDist) { best = h; bestDist = d }
  }
  return best ? shapeCenter(best.shape) : p
}

/** Foto de un panel para tocar las presas comunes; los pares tocados llevan su número. */
export function PairPicker({ panel, holds, imageUrl, points, label, onPick }: {
  panel: Panel; holds: readonly Hold[]; imageUrl: string; points: readonly (Point | undefined)[]; label: string
  onPick: (p: Point) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const r = panelVisibleRect(panel)
  const size = Math.max(r.w, r.h)
  return (
    <div className="pair-picker">
      <span className="pair-label">{label}</span>
      <TransformWrapper minScale={1} maxScale={8} doubleClick={{ disabled: true }}>
        <TransformComponent wrapperClass="wall-viewport" contentClass="wall-content">
          <svg ref={svg} className="wall-svg" data-pair={panel.id} viewBox={`${r.x} ${r.y} ${r.w} ${r.h}`} preserveAspectRatio="xMidYMid meet"
            onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY } }}
            onPointerUp={(e) => {
              const d = down.current
              down.current = null
              if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP_PX) return
              const p = clientToWall(e.clientX, e.clientY, svg.current!.getBoundingClientRect(), r)
              onPick(snapToHold(p, holds, size * 0.02))
            }}>
            <image href={imageUrl} width={panel.width_px} height={panel.height_px} />
            {holds.map((h) => <HoldShapeView key={h.id} shape={h.shape} role={null} thin />)}
            {points.map((p, i) => p && (
              <g key={i} className="pair-mark" transform={`translate(${p.x} ${p.y})`}>
                <circle r={size * 0.025} />
                <text fontSize={size * 0.03} textAnchor="middle" dominantBaseline="central">{i + 1}</text>
              </g>
            ))}
          </svg>
        </TransformComponent>
      </TransformWrapper>
    </div>
  )
}
