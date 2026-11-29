import { useRef } from 'react'
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch'
import type { Point } from '../lib/geometry/homography.ts'
import { clientToWall } from '../wall/viewport.ts'

const TAP_SLOP_PX = 8

type Props = {
  imageUrl: string
  /** Tamaño real de la imagen en px */
  width: number
  height: number
  points: readonly Point[]
  onAddPoint: (p: Point) => void
  maxPoints?: number
  /** Unir el último punto con el primero (contorno) */
  closed?: boolean
}

/**
 * Imagen con zoom (pellizco o rueda) en la que cada toque añade un punto, en px de la imagen.
 * Para tocar los 4 insertos y para dibujar el contorno del panel.
 */
export function ImagePointPicker({ imageUrl, width, height, points, onAddPoint, maxPoints, closed = false }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const viewBox = { x: 0, y: 0, w: width, h: height }

  function onPointerUp(e: React.PointerEvent) {
    const d = down.current
    down.current = null
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP_PX) return
    if (maxPoints !== undefined && points.length >= maxPoints) return
    const rect = svgRef.current!.getBoundingClientRect()
    const p = clientToWall(e.clientX, e.clientY, rect, viewBox)
    if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) return
    onAddPoint({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })
  }

  // Radio de los marcadores, proporcional a la imagen (≈ 1/80 del lado largo)
  const r = Math.max(width, height) / 80
  const line = points.map((p) => `${p.x},${p.y}`).join(' ')

  return (
    <div className="picker">
      <TransformWrapper minScale={1} maxScale={12} doubleClick={{ disabled: true }} wheel={{ step: 0.15 }}>
        <TransformComponent wrapperClass="wall-viewport" contentClass="wall-content">
          <svg
            ref={svgRef}
            className="wall-svg"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY } }}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { down.current = null }}
          >
            <image href={imageUrl} width={width} height={height} />
            {points.length > 1 && (closed && points.length > 2
              ? <polygon points={line} fill="rgba(59,130,246,0.15)" stroke="#3b82f6" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              : <polyline points={line} fill="none" stroke="#3b82f6" strokeWidth={2} vectorEffect="non-scaling-stroke" />)}
            {points.map((p, i) => (
              <g key={i} data-point={i + 1}>
                <circle cx={p.x} cy={p.y} r={r} fill="rgba(0,0,0,0.5)" stroke="#22c55e" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                <text x={p.x + r * 1.3} y={p.y - r * 1.3} fill="#22c55e" fontSize={r * 1.8} fontWeight={700}>{i + 1}</text>
              </g>
            ))}
          </svg>
        </TransformComponent>
      </TransformWrapper>
    </div>
  )
}
