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
/** Parado este rato, el muro deja su capa y se pinta nítido al tamaño nuevo */
const STILL_MS = 160
const LOUPE_DELAY_MS = 500
/** Ampliación del primer toque: una presa típica pasa de unos 9 px a unos 26 */
const TAP_ZOOM = 3
/** Dos toques así de seguidos y de juntos son un doble toque: cambia la vista, no marca */
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_PX = 20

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
  /** El último `onHoldTap` era la primera mitad de un doble toque: hay que deshacerlo */
  onTapUndone?: () => void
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
/** Último toque del dedo. `at`: cuándo se tocó, no cuándo se atendió (en un móvil lento, marcar retrasa el siguiente). `goTo`: ampliación a la que lleva; `run`: lo que falta por hacer si no viene otro */
type Tap = Press & { at: number; marked: boolean; goTo?: number; undo?: boolean; run?: () => void }

/**
 * Doble toque de ida y vuelta: acerca y, ya ampliado, vuelve a la pared entera. Al elegir
 * presas lo lleva el visor (`onPointerUp`), porque cambiaría dos veces el rol de la presa.
 */
export function zoomOptions(selectingHolds: boolean, zoomed: boolean) {
  return {
    minScale: 1,
    maxScale: 10,
    doubleClick: { disabled: selectingHolds, mode: zoomed ? 'reset' as const : 'zoomIn' as const, step: 1 },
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

export function WallViewer({ data, roles, focus = false, showAllHolds = false, ghostIds, thinIds, loupe = false, imageUrl, tapRadiusPx = TAP_RADIUS_PX, onHoldTap, onTapUndone, onWallTap, onTap, drag, onZoomChange, alignBottom, recenter }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const zoom = useRef<ReactZoomPanPinchRef>(null)
  useEffect(() => { if (recenter) zoom.current?.resetTransform(calm() ? 0 : 200) }, [recenter])
  const press = useRef<Press | null>(null)
  const still = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(still.current), [])
  /** Sin capa propia, Chrome vuelve a pintar el muro entero en cada fotograma del gesto (`.wall-content.moving`) */
  function onMove() {
    const layer = svgRef.current?.closest('.wall-content')
    layer?.classList.add('moving')
    clearTimeout(still.current)
    still.current = setTimeout(() => layer?.classList.remove('moving'), STILL_MS)
  }
  /** Dedos apoyados en el muro: con dos se está ampliando, no eligiendo */
  const fingers = useRef(new Set<number>())
  const [zoomed, setZoomed] = useState(false)
  const lastTap = useRef<Tap | null>(null)
  /** Toque que cambia la vista: espera a `touchend`, porque ahí la librería corta cualquier animación */
  const goTo = useRef<Tap | null>(null)
  const tapRef = useRef(onTap)
  useEffect(() => { tapRef.current = onTap })
  useEffect(() => () => clearTimeout(lastTap.current?.timer), [])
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
    const held = dragging.current
    const p = held ?? press.current
    if (held) endDrag()
    else cancelPress()
    if (!p || (held ? held.moved : Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP_PX)) return
    const { point, hold } = locate(e.clientX, e.clientY)
    const tap: Tap = { x: p.x, y: p.y, at: e.timeStamp, marked: Boolean(hold && !held && onHoldTap) }
    // Con la lupa a la vista ya se sabe qué presa es; el ratón acierta sin acercar
    const finger = loupe && !lens && e.pointerType === 'touch'
    const before = lastTap.current
    if (finger) {
      lastTap.current = tap
      const twice = before && tap.at - before.at < DOUBLE_TAP_MS && Math.hypot(tap.x - before.x, tap.y - before.y) < DOUBLE_TAP_PX
      if (twice) {
        clearTimeout(before.timer)
        tap.undo = before.marked && !before.goTo
        tap.goTo = before.goTo ?? 1
      } else if (!zoomed) tap.goTo = TAP_ZOOM
      if (tap.goTo) { goTo.current = tap; return }
    }
    if (held) return
    onWallTap?.(point)
    if (hold) onHoldTap?.(hold)
    if (!onTap) return
    if (!finger) return onTap(point, hold)
    // Lo que hace `onTap` no siempre se puede deshacer: espera a saber si viene un segundo toque
    if (before?.run) { clearTimeout(before.timer); before.run() }
    tap.run = () => { tap.run = undefined; tapRef.current?.(point, hold) }
    tap.timer = setTimeout(tap.run, DOUBLE_TAP_MS)
  }

  /** Al acercar, el mismo punto queda bajo el dedo, para que el toque siguiente sea en el mismo sitio */
  function onTouchEnd(e: React.TouchEvent) {
    const to = goTo.current
    if (!to) return
    goTo.current = null
    e.preventDefault() // sin el ratón de imitación que viene detrás, que también cortaría la animación
    // Aquí y no en `pointerup`: si el contorno que se toca desaparece antes, `touchend` no llega
    if (to.undo) onTapUndone?.()
    const ms = calm() ? 0 : 250
    if (to.goTo === 1) return zoom.current!.resetTransform(ms)
    const box = zoom.current!.instance.wrapperComponent!.getBoundingClientRect()
    zoom.current!.setTransform((box.left - to.x) * (TAP_ZOOM - 1), (box.top - to.y) * (TAP_ZOOM - 1), TAP_ZOOM, ms)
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
      <TransformWrapper ref={zoom} {...zoomOptions(Boolean(onHoldTap || onTap), zoomed)} panning={{ excluded: ['hold-drag'] }}
        onTransformed={(_ref, state) => { onMove(); const near = state.scale > 1.01; setZoomed(near); onZoomChange?.(near) }}>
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
