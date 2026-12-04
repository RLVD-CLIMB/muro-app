import { panelToWall, placementTransform } from '../lib/geometry/wall.ts'
import { useRef, useState } from 'react'
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch'
import { panelCuts, panelOutline, panelPlacement, panelRotation, panelVisibleRect, wallBounds, type Hold, type Panel } from '../data/walls.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { PanelPhoto } from '../wall/PanelPhoto.tsx'
import { PairPicker } from './PairPicker.tsx'
import type { Rect } from '../lib/image/rectify.ts'
import { pxPerUnit } from '../wall/viewport.ts'
import { alignPanel, autoLayout, FIT_WARNING_UNITS, joinCuts, withOffsets, type Offset } from './layout.ts'
import { useLeaveGuard } from '../ui/useLeaveGuard.tsx'

/** Lo que mueve cada toque de flecha, en unidades de muro (1/20 de hueco de rejilla). */
export const NUDGE_UNITS = 5
const TAP_SLOP_PX = 8

type Props = {
  panels: Panel[]
  /** Presas de los paneles, para elegir las comunes al unir dos */
  holds?: readonly Hold[]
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

// Con el giro y los cortes que ya tenga: al guardar, `joint` se reescribe con los dos
const initialOffsets = (panels: readonly Panel[]): Record<string, Offset> =>
  Object.fromEntries(panels.map((p) => [p.id, {
    offsetX: p.offset_x, offsetY: p.offset_y,
    ...(panelRotation(p) ? { rotation: panelRotation(p) } : {}),
    ...(panelCuts(p).length ? { cuts: panelCuts(p) } : {}),
  }]))

/** Unir dos paneles: elegirlos, tocar presas comunes, y ajustar el corte */
type Join = {
  step: 'elegir' | 'pares' | 'corte'
  a?: string
  b?: string
  pairs: { a: Point; b?: Point }[]
  before: Record<string, Offset>
  error?: number
  pivot?: Point
  shift: number
  turn: number
  /** Los pares no daban para alinear (todos en el mismo punto) */
  failed?: boolean
}

/**
 * Coloca los paneles como en el muro real, para que un bloque pueda cruzar de uno a otro.
 * Se toca un panel para elegirlo y se arrastra (o se afina con las flechas) hasta que sus
 * bordes coincidan con los del vecino.
 */
export function LayoutEditor({ panels, holds = [], imageUrl, onSave, onCancel, busy = false }: Props) {
  const [offsets, setOffsets] = useState<Record<string, Offset>>(() => initialOffsets(panels))
  const [frame, setFrame] = useState<Rect>(() => editorFrame(panels))
  const [selected, setSelected] = useState<string | null>(null)
  const [join, setJoin] = useState<Join | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const gesture = useRef<{ id: string; x: number; y: number; start: Offset; moved: boolean } | null>(null)

  const placed = withOffsets(panels, offsets)
  /** Escala con la que se abrió el editor: el tamaño va en % de ella */
  const original = (id: string) => panels.find((p) => p.id === id)!.px_per_step
  const selectedPanel = placed.find((p) => p.id === selected) ?? null

  /** Gira o cambia de tamaño el panel sobre su centro, para que no se escape */
  function reshape(panel: Panel, change: { rotation?: number; pxPerStep?: number }) {
    const r = panelVisibleRect(panel)
    const middle = { x: r.x + r.w / 2, y: r.y + r.h / 2 }
    const before = panelToWall(middle, panelPlacement(panel))
    const after = panelToWall(middle, panelPlacement(withOffsets([panel], { [panel.id]: { offsetX: panel.offset_x, offsetY: panel.offset_y, ...change } })[0]!))
    setOffsets((o) => ({ ...o, [panel.id]: { ...o[panel.id]!, ...change, offsetX: o[panel.id]!.offsetX + before.x - after.x, offsetY: o[panel.id]!.offsetY + before.y - after.y } }))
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
    if (!g || g.moved) return
    if (join?.step === 'elegir') {
      if (!join.a) setJoin({ ...join, a: g.id })
      else if (g.id !== join.a) setJoin({ ...join, b: g.id, step: 'pares' })
    } else if (!join) setSelected(g.id)
  }

  const byId = (id?: string) => placed.find((p) => p.id === id)!
  const complete = join?.pairs.filter((p): p is { a: Point; b: Point } => !!p.b) ?? []

  function pickA(p: Point) {
    setJoin((j) => j && ({ ...j, pairs: j.pairs.at(-1) && !j.pairs.at(-1)!.b ? [...j.pairs.slice(0, -1), { a: p }] : [...j.pairs, { a: p }] }))
  }
  function pickB(p: Point) {
    setJoin((j) => j && (j.pairs.at(-1) && !j.pairs.at(-1)!.b ? { ...j, pairs: [...j.pairs.slice(0, -1), { a: j.pairs.at(-1)!.a, b: p }] } : j))
  }

  /** Pone los cortes de la unión actual en los dos paneles (quitando los que hubiera entre ellos) */
  function cutWith(j: Join, base: Record<string, Offset>): Record<string, Offset> {
    const sized = withOffsets(panels, base)
    const a = sized.find((p) => p.id === j.a)!
    const b = sized.find((p) => p.id === j.b)!
    const bOnTop = panels.findIndex((p) => p.id === j.b) > panels.findIndex((p) => p.id === j.a)
    const cuts = joinCuts(a, b, j.pivot!, j.shift, j.turn, bOnTop)
    const keep = (o: Offset, other: string) => (o.cuts ?? []).filter((c) => c.with !== other)
    return {
      ...base,
      [a.id]: { ...base[a.id]!, cuts: [...keep(base[a.id]!, b.id), cuts.a] },
      [b.id]: { ...base[b.id]!, cuts: [...keep(base[b.id]!, a.id), cuts.b] },
    }
  }

  function align() {
    if (!join) return
    const a = byId(join.a)
    const fit = alignPanel(a, complete)
    if (!fit) {
      setJoin({ ...join, pairs: [], failed: true })
      return
    }
    const { offset, error } = fit
    const aligned = { ...offsets, [join.b!]: { ...offset, cuts: offsets[join.b!]!.cuts } }
    const pa = panelPlacement(a)
    const wallPts = complete.map((p) => panelToWall(p.a, pa))
    const pivot = { x: wallPts.reduce((t, p) => t + p.x, 0) / wallPts.length, y: wallPts.reduce((t, p) => t + p.y, 0) / wallPts.length }
    const next: Join = { ...join, step: 'corte', error, pivot, shift: 0, turn: 0 }
    const withCut = cutWith(next, aligned)
    setJoin(next)
    setOffsets(withCut)
    setFrame(editorFrame(withOffsets(panels, withCut)))
  }

  function moveCut(change: { shift?: number; turn?: number }) {
    if (!join) return
    const next = { ...join, ...change }
    setJoin(next)
    setOffsets((o) => cutWith(next, o))
  }

  /** Línea del corte en el muro, de lado a lado del encuadre, mientras se ajusta */
  const seamCut = join?.step === 'corte' ? panelCuts(byId(join.a)).find((c) => c.with === join.b) : undefined
  const seam: [Point, Point] | undefined = seamCut && (() => {
    const pa = panelPlacement(byId(join!.a))
    const p = panelToWall(seamCut.a, pa)
    const q = panelToWall(seamCut.b, pa)
    const len = Math.hypot(q.x - p.x, q.y - p.y)
    const k = (frame.w + frame.h) / len
    return [{ x: p.x - (q.x - p.x) * k, y: p.y - (q.y - p.y) * k }, { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }] as [Point, Point]
  })()

  function cancelJoin() {
    if (join) {
      setOffsets(join.before)
      setFrame(editorFrame(withOffsets(panels, join.before)))
    }
    setJoin(null)
  }

  const moved = JSON.stringify(offsets) !== JSON.stringify(initialOffsets(panels))
  const guard = useLeaveGuard(moved, async () => (await onSave(offsets)) !== false)

  function arrange() {
    // Con el tamaño que se le haya dado a cada panel
    const sized = withOffsets(panels, Object.fromEntries(panels.map((p) => [p.id, { offsetX: p.offset_x, offsetY: p.offset_y, pxPerStep: offsets[p.id]?.pxPerStep }])))
    // Las uniones dejan de valer: se quitan los cortes
    const auto = Object.fromEntries(Object.entries(autoLayout(sized)).map(([id, o]) =>
      [id, { ...o, pxPerStep: offsets[id]?.pxPerStep, rotation: offsets[id]?.rotation, ...(offsets[id]?.cuts ? { cuts: [] } : {}) }]))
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
        {join?.step === 'elegir' ? (join.a ? `Unir ${byId(join.a).name} con… toca el otro panel` : 'Toca el primer panel que quieres unir')
          : join?.step === 'pares' ? 'Toca una presa en el primero y luego la misma en el segundo. Con 3 o 4 pares encaja mejor.'
          : join?.step === 'corte' ? 'Mueve y gira el corte para que pase por una zona sin presas a medias.'
          : selectedPanel
          ? `Moviendo: ${selectedPanel.name}`
          : 'Toca un panel para moverlo. Arrástralo y gíralo hasta que sus bordes coincidan con los del vecino.'}
      </p>

      {join?.step === 'pares' ? (
        <div className="pair-pickers">
          <PairPicker panel={byId(join.a)} holds={holds.filter((h) => h.panelId === join.a)} imageUrl={imageUrl(byId(join.a))}
            label={byId(join.a).name} points={join.pairs.map((p) => p.a)} onPick={pickA} />
          <PairPicker panel={byId(join.b)} holds={holds.filter((h) => h.panelId === join.b)} imageUrl={imageUrl(byId(join.b))}
            label={byId(join.b).name} points={join.pairs.map((p) => p.b)} onPick={pickB} />
        </div>
      ) : (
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
              {placed.map((p) => {
                const placement = panelPlacement(p)
                const isSel = p.id === selected
                const outline = panelOutline(p).map((q) => `${q.x},${q.y}`).join(' ')
                return (
                  <g key={p.id} data-panel={p.id} transform={placementTransform(placement)}
                    onPointerDown={(e) => onPanelDown(e, p.id)} onPointerUp={(e) => { e.stopPropagation(); onUp() }}
                    style={{ cursor: isSel ? 'move' : 'pointer' }}>
                    <PanelPhoto panel={p} id={`colocar-${p.id}`}>
                      <image href={imageUrl(p)} width={p.width_px} height={p.height_px} opacity={isSel ? 0.7 : 1} />
                    </PanelPhoto>
                    {outline && !join && (
                      <polygon points={outline} fill="none" stroke={isSel ? '#3b82f6' : 'rgba(255,255,255,0.7)'}
                        strokeWidth={isSel ? 3 : 1.5} vectorEffect="non-scaling-stroke" />
                    )}
                  </g>
                )
              })}
              {seam && (
                <line className="seam-line" x1={seam[0].x} y1={seam[0].y} x2={seam[1].x} y2={seam[1].y} vectorEffect="non-scaling-stroke" />
              )}
            </svg>
          </TransformComponent>
        </TransformWrapper>
      </div>
      )}

      {join ? (
        <div className="wizard-actions">
          {join.step === 'pares' && (
            <>
              {join.failed && <p role="alert" className="error">No se pudo alinear: toca presas distintas y separadas entre sí.</p>}
              <p className="wizard-hint">Pares: {complete.length}</p>
              <button type="button" className="secondary" disabled={!join.pairs.length}
                onClick={() => setJoin({ ...join, pairs: join.pairs.slice(0, -1) })}>Quitar el último</button>
              <button type="button" disabled={complete.length < 2} onClick={align}>Alinear</button>
            </>
          )}
          {join.step === 'corte' && (
            <>
              <p className={join.error! > FIT_WARNING_UNITS ? 'error' : 'wizard-hint'} role="status">
                {join.error! > FIT_WARNING_UNITS
                  ? `No encajan bien (desvío medio de ${(join.error! / 100).toFixed(2).replace('.', ',')} huecos). Revisa los pares o endereza las fotos.`
                  : `Encajan bien (desvío medio de ${(join.error! / 100).toFixed(2).replace('.', ',')} huecos).`}
              </p>
              <label className="turn">
                Mover corte
                <input type="range" min={-300} max={300} step={1} value={join.shift} onChange={(e) => moveCut({ shift: Number(e.target.value) })} />
              </label>
              <label className="turn">
                Girar corte ({join.turn}°)
                <input type="range" min={-60} max={60} step={1} value={join.turn} onChange={(e) => moveCut({ turn: Number(e.target.value) })} />
              </label>
              <button type="button" onClick={() => setJoin(null)}>Listo</button>
            </>
          )}
          <button type="button" className="link" onClick={cancelJoin}>Cancelar unión</button>
        </div>
      ) : (
      <div className="wizard-actions">
        {selectedPanel && (
          <label className="turn">
            Girar ({panelRotation(selectedPanel)}°)
            <input type="range" min={-45} max={45} step={0.5} value={panelRotation(selectedPanel)}
              onChange={(e) => reshape(selectedPanel, { rotation: Number(e.target.value) })} />
          </label>
        )}
        {selectedPanel && (
          <label className="turn">
            Tamaño ({Math.round((original(selectedPanel.id) / selectedPanel.px_per_step) * 100)} %)
            <input type="range" min={50} max={200} step={1} value={Math.round((original(selectedPanel.id) / selectedPanel.px_per_step) * 100)}
              onChange={(e) => reshape(selectedPanel, { pxPerStep: (original(selectedPanel.id) * 100) / Number(e.target.value) })} />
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
        {panels.length > 1 && (
          <button type="button" className="secondary" onClick={() => { setSelected(null); setJoin({ step: 'elegir', pairs: [], before: offsets, shift: 0, turn: 0 }) }}>
            Unir paneles
          </button>
        )}
        <button type="button" className="secondary" onClick={arrange}>Colocar automáticamente</button>
        <button type="button" disabled={busy} onClick={() => onSave(offsets)}>Guardar posición</button>
      </div>
      )}
      {guard.tabs}
      {guard.dialog}
    </section>
  )
}
