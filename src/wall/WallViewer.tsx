import { placementTransform } from '../lib/geometry/wall.ts'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch'
import { PanelPhoto } from './PanelPhoto.tsx'
import { panelPlacement, placementsById, wallBounds, type Hold, type Panel, type WallData } from '../data/walls.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { nearestHold } from '../lib/geometry/wall.ts'
import type { HoldRole } from '../lib/roles.ts'
import { calm } from '../ui/motion.ts'
import { HoldShapeView, NeutralHolds, ShapeGeometry } from './HoldShape.tsx'
import { Loupe } from './Loupe.tsx'
import { clientToWall, pxPerUnit } from './viewport.ts'

/** Distancia máxima (px de pantalla) entre el dedo y el borde de una presa para elegirla. */
export const TAP_RADIUS_PX = 40
/** Más movimiento que esto entre pulsar y soltar es arrastrar, no tocar. */
const TAP_SLOP_PX = 8
const LOUPE_DELAY_MS = 500
/** Ampliación del primer toque: una presa típica pasa de unos 9 px a unos 26 */
const TAP_ZOOM = 3
/** Un toque tan seguido es la segunda mitad de un doble toque: acerca, no marca */
const DOUBLE_TAP_MS = 400

type Props = {
  data: WallData
  /** Presas marcadas del bloque, con su rol */
  roles: Readonly<Record<string, HoldRole>>
  /** Modo foco: resto del muro oscuro y en gris; las presas del bloque a todo color */
  focus?: boolean
  /** Edición: mostrar todas las presas (contorno neutro las no marcadas) */
  showAllHolds?: boolean
  /** Presas que se dibujan como sugerencia por confirmar (punteadas) */
  ghostIds?: ReadonlySet<string>
  /** Presas con el trazo más fino (lo que se está dibujando a mano) */
  thinIds?: ReadonlySet<string>
  /** Elegir presas en un muro denso con el dedo: con la pared entera, tocar acerca en vez de elegir; mantener saca la lupa */
  loupe?: boolean
  imageUrl: (p: Panel) => string
  /** Distancia máxima (px de pantalla) para elegir una presa; por defecto TAP_RADIUS_PX */
  tapRadiusPx?: number
  onHoldTap?: (hold: Hold) => void
  onWallTap?: (wallPoint: Point) => void
  /** Presa que se puede mover arrastrándola con el dedo (en vez de desplazar el muro) */
  drag?: {
    holdId: string; onDrag: (dx: number, dy: number) => void; onDragEnd: () => void
    /** Editar el contorno: se arrastran sus puntos (el elegido, `selected`) en vez de la presa entera */
    points?: { selected: number | null; onPick: (i: number) => void }
  }
  /** Cada toque, con la presa elegida o null si no hay ninguna cerca */
  onTap?: (wallPoint: Point, hold: Hold | null) => void
  /** Avisa al pasar de la vista entera a ampliada, y al volver */
  onZoomChange?: (zoomed: boolean) => void
  /** Apoyar el muro abajo en vez de centrarlo */
  alignBottom?: boolean
  /** Cada vez que cambia, la vista vuelve a la pared entera y centrada */
  recenter?: number
}

type Press = { x: number; y: number; timer?: ReturnType<typeof setTimeout> }

/**
 * Doble toque = zoom solo cuando no se eligen presas: al crear un bloque, un doble
 * toque cambiaría dos veces el rol de la presa. Entonces se hace zoom pellizcando.
 */
export function zoomOptions(selectingHolds: boolean) {
  return {
    minScale: 1,
    maxScale: 10,
    doubleClick: { disabled: selectingHolds, mode: 'zoomIn' as const, step: 1 },
    wheel: { step: 0.15 },
  }
}

type DragProp = NonNullable<Props['drag']>

/** Una presa del muro. memo: al marcar una solo se rehace esa, no las ~470 (en móviles lentos se notaba). */
const HoldItem = memo(function HoldItem({ h, role, ghost, thin, badge, drag, onStartDrag }: {
  h: Hold; role: HoldRole | null; ghost?: boolean; thin?: boolean; badge?: number; drag?: DragProp; onStartDrag: (e: React.PointerEvent) => void
}) {
  return (
    <g data-hold={h.id}>
      <HoldShapeView shape={h.shape} role={role} ghost={ghost} thin={thin} badge={badge} />
      {drag && drag.points && h.shape.type === 'polygon' && h.shape.points.map((q, i) => (
        // Línea de largo cero con trazo que no escala: un punto del mismo tamaño en pantalla con cualquier zoom
        <g key={i} className="hold-drag" data-point={i} onPointerDown={(e) => { drag.points!.onPick(i); onStartDrag(e) }}>
          <line x1={q.x} y1={q.y} x2={q.x} y2={q.y} stroke="transparent" strokeWidth={28} strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents="all" />
          <line x1={q.x} y1={q.y} x2={q.x} y2={q.y} stroke="#000" strokeWidth={12} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <line x1={q.x} y1={q.y} x2={q.x} y2={q.y} stroke={drag.points!.selected === i ? 'var(--accent)' : '#fff'} strokeWidth={9} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {drag && !drag.points && (
        // Zona de agarre invisible, algo más ancha que la presa para el dedo
        <ShapeGeometry shape={h.shape} className="hold-drag" data-drag fill="transparent" stroke="transparent"
          strokeWidth={28} vectorEffect="non-scaling-stroke" pointerEvents="all" onPointerDown={onStartDrag} />
      )}
    </g>
  )
})

export function WallViewer({ data, roles, focus = false, showAllHolds = false, ghostIds, thinIds, loupe = false, imageUrl, tapRadiusPx = TAP_RADIUS_PX, onHoldTap, onWallTap, onTap, drag, onZoomChange, alignBottom, recenter }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const zoom = useRef<ReactZoomPanPinchRef>(null)
  useEffect(() => { if (recenter) zoom.current?.resetTransform(calm() ? 0 : 200) }, [recenter])
  const press = useRef<Press | null>(null)
  /** Dedos apoyados en el muro: con dos se está ampliando, no eligiendo */
  const fingers = useRef(new Set<number>())
  const [zoomed, setZoomed] = useState(false)
  const zoomedAt = useRef(0)
  /** Toque que va a acercar: espera a `touchend`, porque ahí la librería corta cualquier animación */
  const zoomAt = useRef<{ x: number; y: number } | null>(null)
  /** Arrastre de una presa: último punto en px y si ya ha pasado de un simple toque */
  const dragging = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [lens, setLens] = useState<{ center: Point; k: number; target: Hold | null } | null>(null)

  const viewBox = useMemo(() => wallBounds(data.panels), [data.panels])
  const placements = useMemo(() => placementsById(data.panels), [data.panels])
  /** Unidades de muro que miden 1 px de pantalla (sin zoom), para las letras de salida y top */
  const [unitsPerPx, setUnitsPerPx] = useState(0)
  useEffect(() => {
    const el = svgRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      // El relleno de arriba y abajo no es muro
      const css = getComputedStyle(el)
      const height = el.clientHeight - (parseFloat(css.paddingTop) || 0) - (parseFloat(css.paddingBottom) || 0)
      const k = pxPerUnit({ left: 0, top: 0, width: el.clientWidth, height }, viewBox)
      setUnitsPerPx(k > 0 ? 1 / k : 0)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [viewBox])

  function locate(clientX: number, clientY: number) {
    const rect = svgRef.current!.getBoundingClientRect()
    const k = pxPerUnit(rect, viewBox)
    const point = clientToWall(clientX, clientY, rect, viewBox)
    return { point, k, hold: nearestHold(point, data.holds, placements, tapRadiusPx / k) }
  }

  function cancelPress() {
    clearTimeout(press.current?.timer)
    press.current = null
    setLens(null)
  }

  function onPointerDown(e: React.PointerEvent) {
    // El primer dedo nunca convive con otros: si queda alguno apuntado, es que se perdió su final
    if (e.isPrimary) fingers.current.clear()
    fingers.current.add(e.pointerId)
    if (fingers.current.size > 1) { endDrag(); cancelPress(); return }
    if (dragging.current) { e.stopPropagation(); return }
    const p: Press = { x: e.clientX, y: e.clientY }
    if (loupe && (onHoldTap || onTap)) {
      const { clientX, clientY } = e
      p.timer = setTimeout(() => {
        const { point, k, hold } = locate(clientX, clientY)
        setLens({ center: point, k, target: hold })
      }, LOUPE_DELAY_MS)
    }
    press.current = p
  }

  // Estable (solo usa refs) para que HoldItem no se rehaga en cada render
  const startDrag = useCallback((e: React.PointerEvent) => {
    svgRef.current!.setPointerCapture?.(e.pointerId)
    dragging.current = { x: e.clientX, y: e.clientY, moved: false }
  }, [])

  function endDrag() {
    if (dragging.current?.moved) drag?.onDragEnd()
    dragging.current = null
  }

  function onPointerUp(e: React.PointerEvent) {
    fingers.current.delete(e.pointerId)
    // Con la lupa a la vista ya se sabe qué presa es; el ratón acierta sin acercar
    const far = loupe && !lens && e.pointerType === 'touch' && (!zoomed || Date.now() - zoomedAt.current < DOUBLE_TAP_MS)
    const held = dragging.current
    if (held) {
      endDrag()
      if (far && !held.moved) zoomAt.current = held
      return
    }
    const p = press.current
    cancelPress()
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP_PX) return
    if (far) { zoomAt.current = p; return }
    const { point, hold } = locate(e.clientX, e.clientY)
    onWallTap?.(point)
    if (hold) onHoldTap?.(hold)
    onTap?.(point, hold)
  }

  /** Acerca dejando bajo el dedo el mismo punto, para que el segundo toque sea en el mismo sitio */
  function onTouchEnd(e: React.TouchEvent) {
    const at = zoomAt.current
    if (!at) return
    zoomAt.current = null
    zoomedAt.current = Date.now()
    e.preventDefault() // sin el ratón de imitación que viene detrás, que también la cortaría
    const box = zoom.current!.instance.wrapperComponent!.getBoundingClientRect()
    zoom.current!.setTransform((box.left - at.x) * (TAP_ZOOM - 1), (box.top - at.y) * (TAP_ZOOM - 1), TAP_ZOOM, calm() ? 0 : 250)
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = dragging.current
    if (d) {
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 4) return
      const rect = svgRef.current!.getBoundingClientRect()
      const from = clientToWall(d.x, d.y, rect, viewBox)
      const to = clientToWall(e.clientX, e.clientY, rect, viewBox)
      dragging.current = { x: e.clientX, y: e.clientY, moved: true }
      drag?.onDrag(to.x - from.x, to.y - from.y)
      return
    }
    const p = press.current
    if (p?.timer && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP_PX) {
      clearTimeout(p.timer)
      p.timer = undefined
      setLens(null)
    }
  }

  return (
    <div className="wall-viewer">
      <TransformWrapper ref={zoom} {...zoomOptions(Boolean(onHoldTap || onTap))} panning={{ excluded: ['hold-drag'] }}
        onTransformed={(_ref, state) => { const near = state.scale > 1.01; setZoomed(near); onZoomChange?.(near) }}>
        <TransformComponent wrapperClass="wall-viewport" contentClass="wall-content">
          <svg
            ref={svgRef}
            className="wall-svg"
            viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
            preserveAspectRatio={alignBottom ? 'xMidYMax meet' : 'xMidYMid meet'}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerMove={onPointerMove}
            onTouchEnd={onTouchEnd}
            onPointerCancel={(e) => { fingers.current.delete(e.pointerId); endDrag(); cancelPress() }}
            role="img"
            aria-label={`Muro ${data.version.name}`}
          >
            <defs>
              {/* Modo foco: sin color y más oscuro */}
              <filter id="muro-foco" colorInterpolationFilters="sRGB">
                <feColorMatrix type="saturate" values="0" />
                <feComponentTransfer>
                  <feFuncR type="linear" slope="0.55" />
                  <feFuncG type="linear" slope="0.55" />
                  <feFuncB type="linear" slope="0.55" />
                </feComponentTransfer>
              </filter>
              {focus && data.panels.map((p) => {
                const marked = data.holds.filter((h) => h.panelId === p.id && roles[h.id])
                return marked.length > 0 && (
                  <clipPath key={`m-${p.id}`} id={`presas-${p.id}`}>
                    {marked.map((h) => <ShapeGeometry key={h.id} shape={h.shape} />)}
                  </clipPath>
                )
              })}
            </defs>

            {data.panels.map((p) => {
              const placement = panelPlacement(p)
              const inPanel = data.holds.filter((h) => h.panelId === p.id)
              const marked = inPanel.filter((h) => roles[h.id])
              // En edición las presas sin nada especial van juntas en un solo trazo; el resto, una a una
              const special = (h: Hold) => roles[h.id] || ghostIds?.has(h.id) || thinIds?.has(h.id) || drag?.holdId === h.id
              const visible = showAllHolds ? inPanel.filter(special) : marked
              return (
                <g key={p.id} data-panel={p.id} transform={placementTransform(placement)}>
                  <PanelPhoto panel={p} id={`muro-${p.id}`}>
                    <image data-layer="base" href={imageUrl(p)} width={p.width_px} height={p.height_px}
                      filter={focus ? 'url(#muro-foco)' : undefined} />
                    {focus && marked.length > 0 && (
                      <image data-layer="color" href={imageUrl(p)} width={p.width_px} height={p.height_px}
                        clipPath={`url(#presas-${p.id})`} />
                    )}
                  </PanelPhoto>
                  {showAllHolds && <NeutralHolds shapes={inPanel.filter((h) => !special(h)).map((h) => h.shape)} />}
                  {visible.map((h) => (
                    <HoldItem key={h.id} h={h} role={roles[h.id] ?? null} ghost={ghostIds?.has(h.id)} thin={thinIds?.has(h.id)}
                      badge={((loupe && zoomed ? 5 : 10) * unitsPerPx) / placement.scale || undefined} drag={drag?.holdId === h.id ? drag : undefined} onStartDrag={startDrag} />
                  ))}
                </g>
              )
            })}
          </svg>
        </TransformComponent>
      </TransformWrapper>
      {lens && (
        <Loupe data={data} imageUrl={imageUrl} center={lens.center} pxPerUnit={lens.k} target={lens.target} />
      )}
    </div>
  )
}
