import { panelToWall, placementTransform } from '../lib/geometry/wall.ts'
import { useRef, useState } from 'react'
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch'
import { panelOutline, panelPlacement, panelRotation, panelVisibleRect, wallBounds, type Panel } from '../data/walls.ts'
import type { Rect } from '../lib/image/rectify.ts'
import { pxPerUnit } from '../wall/viewport.ts'
import { autoLayout, withOffsets, type Offset } from './layout.ts'
import { useLeaveGuard } from '../ui/useLeaveGuard.tsx'

/** Lo que mueve cada toque de flecha, en unidades de muro (1/20 de hueco de rejilla). */
export const NUDGE_UNITS = 5
const TAP_SLOP_PX = 8

type Props = {
  panels: Panel[]
  imageUrl: (p: Panel) => string
  /** Puede decir si ha ido bien (para salir solo entonces) */
  onSave: (offsets: Record<string, Offset>) => void | Promise<boolean>
  onCancel: () => void
  busy?: boolean
}

/** Encuadre fijo del editor: los paneles con margen para poder moverlos sin que la vista salte. */
export function editorFrame(panels: readonly Panel[]): Rect {
  const b = wallBounds(panels)
  const m = Math.max(b.w, b.h) * 0.2
  return { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }
}

const initialOffsets = (panels: readonly Panel[]) =>
  Object.fromEntries(panels.map((p) => [p.id, { offsetX: p.offset_x, offsetY: p.offset_y }]))

/**
 * Coloca los paneles como en el muro real, para que un bloque pueda cruzar de uno a otro.
 * Se toca un panel para elegirlo y se arrastra (o se afina con las flechas) hasta que sus
 * bordes coincidan con los del vecino.
 */
export function LayoutEditor({ panels, imageUrl, onSave, onCancel, busy = false }: Props) {
  const [offsets, setOffsets] = useState<Record<string, Offset>>(() => initialOffsets(panels))
  const [frame, setFrame] = useState<Rect>(() => editorFrame(panels))
  const [selected, setSelected] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const gesture = useRef<{ id: string; x: number; y: number; start: Offset; moved: boolean } | null>(null)

  const placed = withOffsets(panels, offsets)
  const selectedPanel = placed.find((p) => p.id === selected) ?? null

  /** Gira el panel sobre su centro, para que no se escape al girarlo */
  function turn(panel: Panel, rotation: number) {
    const r = panelVisibleRect(panel)
    const middle = { x: r.x + r.w / 2, y: r.y + r.h / 2 }
    const before = panelToWall(middle, panelPlacement(panel))
    const after = panelToWall(middle, { ...panelPlacement(panel), angle: rotation })
    setOffsets((o) => ({ ...o, [panel.id]: { offsetX: o[panel.id]!.offsetX + before.x - after.x, offsetY: o[panel.id]!.offsetY + before.y - after.y, rotation } }))
  }

  function move(id: string, dx: number, dy: number) {
    setOffsets((o) => ({ ...o, [id]: { ...o[id], offsetX: o[id]!.offsetX + dx, offsetY: o[id]!.offsetY + dy } }))
  }

  function onPanelDown(e: React.PointerEvent, id: string) {
    e.stopPropagation()
    gesture.current = { id, x: e.clientX, y: e.clientY, start: offsets[id]!, moved: false }
  }

  function onMove(e: React.PointerEvent) {
    const g = gesture.current
    if (!g || g.id !== selected) return // solo se arrastra el panel ya seleccionado
    const k = pxPerUnit(svgRef.current!.getBoundingClientRect(), frame)
    const dx = (e.clientX - g.x) / k
    const dy = (e.clientY - g.y) / k
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < TAP_SLOP_PX) return
    g.moved = true
    setOffsets((o) => ({ ...o, [g.id]: { ...o[g.id], offsetX: Math.round(g.start.offsetX + dx), offsetY: Math.round(g.start.offsetY + dy) } }))
  }

  function onUp() {
    const g = gesture.current
    gesture.current = null
    if (g && !g.moved) setSelected(g.id)
  }

  const moved = JSON.stringify(offsets) !== JSON.stringify(initialOffsets(panels))
  const guard = useLeaveGuard(moved, async () => (await onSave(offsets)) !== false)

  function arrange() {
    const auto = autoLayout(panels)
    setOffsets(auto)
    setFrame(editorFrame(withOffsets(panels, auto)))
  }

  return (
    <section className="wizard" {...guard.props}>
      <header className="wizard-head">
        <h2>Colocar paneles</h2>
        <button type="button" className="link" onClick={() => guard.request(onCancel)}>Cancelar</button>
      </header>
      <p className="wizard-hint">
        {selectedPanel
          ? `Moviendo: ${selectedPanel.name}`
          : 'Toca un panel para moverlo. Arrástralo y gíralo hasta que sus bordes coincidan con los del vecino.'}
      </p>

      <div className="picker">
        {/* Con un panel elegido no se desplaza la vista: el dedo mueve el panel (el zoom sigue con dos dedos) */}
        <TransformWrapper minScale={1} maxScale={12} doubleClick={{ disabled: true }} panning={{ disabled: selected !== null }}>
          <TransformComponent wrapperClass="wall-viewport" contentClass="wall-content">
            <svg
              ref={svgRef}
              className="wall-svg"
              viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}
              preserveAspectRatio="xMidYMid meet"
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerDown={() => { gesture.current = null }}
              onClick={(e) => { if (e.target === svgRef.current) setSelected(null) }}
            >
              <defs>
                {placed.map((p) => (
                  <clipPath key={p.id} id={`colocar-${p.id}`}>
                    <polygon points={panelOutline(p).map((q) => `${q.x},${q.y}`).join(' ')} />
                  </clipPath>
                ))}
              </defs>
              {placed.map((p) => {
                const placement = panelPlacement(p)
                const isSel = p.id === selected
                const outline = panelOutline(p).map((q) => `${q.x},${q.y}`).join(' ')
                return (
                  <g key={p.id} data-panel={p.id} transform={placementTransform(placement)}
                    onPointerDown={(e) => onPanelDown(e, p.id)} onPointerUp={(e) => { e.stopPropagation(); onUp() }}
                    style={{ cursor: isSel ? 'move' : 'pointer' }}>
                    <image href={imageUrl(p)} width={p.width_px} height={p.height_px}
                      clipPath={outline ? `url(#colocar-${p.id})` : undefined} opacity={isSel ? 0.7 : 1} />
                    {outline && (
                      <polygon points={outline} fill="none" stroke={isSel ? '#3b82f6' : 'rgba(255,255,255,0.7)'}
                        strokeWidth={isSel ? 3 : 1.5} vectorEffect="non-scaling-stroke" />
                    )}
                  </g>
                )
              })}
            </svg>
          </TransformComponent>
        </TransformWrapper>
      </div>

      <div className="wizard-actions">
        {selectedPanel && (
          <label className="turn">
            Girar ({panelRotation(selectedPanel)}°)
            <input type="range" min={-45} max={45} step={0.5} value={panelRotation(selectedPanel)}
              onChange={(e) => turn(selectedPanel, Number(e.target.value))} />
          </label>
        )}
        {selectedPanel && (
          <div className="nudge" role="group" aria-label="Ajuste fino">
            <button type="button" className="secondary" aria-label="Mover a la izquierda" onClick={() => move(selectedPanel.id, -NUDGE_UNITS, 0)}>←</button>
            <button type="button" className="secondary" aria-label="Mover arriba" onClick={() => move(selectedPanel.id, 0, -NUDGE_UNITS)}>↑</button>
            <button type="button" className="secondary" aria-label="Mover abajo" onClick={() => move(selectedPanel.id, 0, NUDGE_UNITS)}>↓</button>
            <button type="button" className="secondary" aria-label="Mover a la derecha" onClick={() => move(selectedPanel.id, NUDGE_UNITS, 0)}>→</button>
            <button type="button" className="link" onClick={() => setSelected(null)}>Soltar</button>
          </div>
        )}
        <button type="button" className="secondary" onClick={arrange}>Colocar automáticamente</button>
        <button type="button" disabled={busy} onClick={() => onSave(offsets)}>Guardar posición</button>
      </div>
      {guard.tabs}
      {guard.dialog}
    </section>
  )
}
