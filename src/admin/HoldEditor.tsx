import { Sheet } from '../ui/Sheet.tsx'
import { useLeaveGuard } from '../ui/useLeaveGuard.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { HoldChanges } from '../data/adminApi.ts'
import { rotate } from '../lib/geometry/wall.ts'
import { panelPlacement, panelRotation, type Hold, type Panel, type WallData } from '../data/walls.ts'
import { detectHolds, releaseDetector } from '../lib/detect/detectHolds.ts'
import { contourAt, contourHolds } from '../lib/detect/segmentHolds.ts'
import { distanceToShape } from '../lib/geometry/shapes.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { wallToPanel } from '../lib/geometry/wall.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { NUDGE_UNITS } from './LayoutEditor.tsx'
import { diffHolds, moveHold, newHoldAt, panelAt, setHoldSize } from './holdEdits.ts'

/** Añadiendo, solo un toque sobre una presa o casi la selecciona: al lado puede haber otra sin marcar. */
const ADDING_TAP_RADIUS_PX = 6

type Props = {
  data: WallData
  imageUrl: (p: Panel) => string
  onSave: (changes: HoldChanges) => Promise<void>
  onClose: () => void
}

/** ¿El centro de la forma `inner` cae dentro de `outer`? */
function coversCentre(outer: Hold['shape'], inner: Hold['shape']): boolean {
  const pts = inner.type === 'ellipse' ? [{ x: inner.cx, y: inner.cy }] : inner.points
  const c = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length }
  return distanceToShape(c, outer) === 0
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Presas actuales y estados anteriores, para "Deshacer". `merge` identifica la última acción continua. */
type Edit = { holds: Hold[]; past: Hold[][]; merge: string | null }

/**
 * Editor de presas: tocar un hueco del panel crea una presa; tocar una presa la selecciona
 * para moverla, cambiar su tamaño y giro, marcarla como volumen o borrarla.
 * Los cambios se guardan juntos con "Guardar".
 * "Deshacer" no toca lo guardado: tras guardar, lo deshecho vuelve a quedar como cambio pendiente.
 */
const THIN_SKETCH: ReadonlySet<string> = new Set(['dibujo'])

export function HoldEditor({ data, imageUrl, onSave, onClose }: Props) {
  const [saved, setSaved] = useState<Hold[]>(data.holds)
  const [{ holds, past }, setEdit] = useState<Edit>({ holds: data.holds, past: [], merge: null })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [help, setHelp] = useState(false)
  const [adding, setAdding] = useState(true)
  /** Contorno que se está dibujando a mano (px de la foto de su panel), o null */
  const [drawing, setDrawing] = useState<{ panel: Panel | null; points: Point[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  /** Presas dudosas que propone el detector; solo entran si se tocan (id con prefijo `sug:`) */
  const [suggestions, setSuggestions] = useState<Hold[]>([])
  const ghostIds = useMemo(() => new Set(suggestions.map((h) => h.id)), [suggestions])
  /** Texto mientras se calculan contornos, o null */
  const [computing, setComputing] = useState<string | null>(null)
  const computingRef = useRef(false)
  const mounted = useRef(true)
  /** Presas actuales, para lo que termina de calcularse más tarde */
  const holdsRef = useRef(holds)
  useLayoutEffect(() => { holdsRef.current = holds }, [holds])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const changes = useMemo(() => diffHolds(saved, holds), [saved, holds])
  const pending = changes.created.length + changes.updated.length + changes.deleted.length
  const selected = holds.find((h) => h.id === selectedId) ?? null
  const selectedPanel = selected ? data.panels.find((p) => p.id === selected.panelId) ?? null : null
  const scale = selectedPanel ? panelPlacement(selectedPanel).scale : 1

  /** Aplica una acción deshacible. Las seguidas con la misma clave `merge` cuentan como una sola. */
  function act(change: (all: Hold[]) => Hold[], merge: string | null = null) {
    setEdit((e) => ({
      holds: change(e.holds),
      past: merge !== null && merge === e.merge ? e.past : [...e.past, e.holds],
      merge,
    }))
    setNotice(null)
  }

  /** El siguiente cambio de un control deslizante empieza una acción nueva */
  function endMerge() {
    setEdit((e) => ({ ...e, merge: null }))
  }

  function undo() {
    setEdit((e) => {
      const previous = e.past.at(-1)
      return previous ? { holds: previous, past: e.past.slice(0, -1), merge: null } : e
    })
    setNotice(null)
    setError(null)
  }

  function update(h: Hold, merge: string | null = null) {
    act((all) => all.map((x) => (x.id === h.id ? h : x)), merge)
  }

  function resize(h: Hold, field: 'widthUnits' | 'heightUnits' | 'rot', value: number) {
    if (h.shape.type !== 'ellipse') return
    const size = { widthUnits: h.shape.rx * 2 * scale, heightUnits: h.shape.ry * 2 * scale, rot: h.shape.rot }
    update(setHoldSize(h, { ...size, [field]: value }, scale), `${h.id}:${field}`)
  }

  /** Mueve una presa según la pantalla, aunque su panel esté girado */
  function shift(h: Hold, dx: number, dy: number) {
    const d = rotate({ x: dx, y: dy }, -(selectedPanel ? panelRotation(selectedPanel) : 0))
    return moveHold(h, d.x, d.y, scale)
  }

  function startComputing(text: string) {
    computingRef.current = true
    setComputing(text)
  }

  function stopComputing() {
    computingRef.current = false
    setComputing(null)
  }

  async function panelImage(panel: Panel): Promise<Blob> {
    const response = await fetch(imageUrl(panel))
    if (!response.ok) throw new Error('No se pudo descargar la foto')
    return response.blob()
  }

  /** Añade la presa que haya en el punto; si no se reconoce, un círculo para ajustar a mano. */
  async function addAt(point: Point, panel: Panel) {
    startComputing('Calculando contorno…')
    setSelectedId(null)
    setNotice(null)
    let shape: Hold['shape'] | null = null
    try {
      shape = await contourAt(await panelImage(panel), wallToPanel(point, panelPlacement(panel)))
    } catch {
      // Sin modelo, sin memoria o sin foto: se añade el círculo
    }
    if (!mounted.current) return
    const circle = newHoldAt(point, panel)
    const h: Hold = shape ? { ...circle, shape } : circle
    act((all) => [...all, h])
    // Si mientras tanto se ha seleccionado otra presa, se respeta
    setSelectedId((current) => current ?? h.id)
    if (!shape) setNotice('No se ha podido reconocer la presa; se ha añadido un círculo.')
    stopComputing()
  }

  /** Cambia las elipses por contornos, panel a panel, sin guardar. */
  async function adjustContours() {
    if (computingRef.current) return
    const panels = data.panels
      .map((panel) => ({ panel, ellipses: holds.filter((h) => h.panelId === panel.id && h.shape.type === 'ellipse') }))
      .filter((p) => p.ellipses.length > 0)
    startComputing('Calculando contornos…')
    setError(null)
    setNotice(null)
    const found = new Map<string, { from: Hold['shape']; to: Hold['shape'] }>()
    let failed = false
    try {
      for (const [i, { panel, ellipses }] of panels.entries()) {
        const label = `Contornos: panel ${i + 1} de ${panels.length}`
        setComputing(label)
        const image = await panelImage(panel)
        if (!mounted.current) return
        const shapes = await contourHolds(image, ellipses.map((h) => h.shape), (done, total) => {
          if (mounted.current) setComputing(`${label} · ${done} de ${total}`)
        })
        if (!mounted.current) return
        ellipses.forEach((h, j) => {
          const to = shapes[j]
          if (to?.type === 'polygon') found.set(h.id, { from: h.shape, to })
        })
      }
    } catch {
      failed = true
    }
    if (!mounted.current) return
    // Una presa movida o cambiada mientras se calculaba se deja como está
    const changed = holdsRef.current.some((h) => found.get(h.id)?.from === h.shape)
    if (changed) {
      act((all) => all.map((h) => {
        const contour = found.get(h.id)
        return contour && contour.from === h.shape ? { ...h, shape: contour.to } : h
      }))
    }
    if (failed) setError('No se han podido ajustar todos los contornos')
    // Tras un fallo se quita el aviso de esperar, si lo había
    setNotice(failed ? null : changed ? 'Contornos ajustados. Revísalos y pulsa "Guardar".' : 'No hay contornos nuevos')
    stopComputing()
  }

  /** Busca presas grandes que el detector no se atreve a dar por buenas y las propone, sin añadirlas. */
  async function suggest() {
    if (computingRef.current) return
    startComputing('Buscando presas dudosas…')
    setError(null)
    setNotice(null)
    const found: Hold[] = []
    let failed = false
    let reason = ''
    try {
      for (const [i, panel] of data.panels.entries()) {
        const label = `Sugerencias: panel ${i + 1} de ${data.panels.length}`
        // La fase y los segundos ayudan a ver en un móvil lento si avanza o está atascado
        const t0 = Date.now()
        let phase = 'preparando la foto'
        const tick = setInterval(() => { if (mounted.current) setComputing(`${label} · ${phase} · ${Math.round((Date.now() - t0) / 1000)} s`) }, 1000)
        try {
          setComputing(`${label} · ${phase}`)
          const image = await panelImage(panel)
          if (!mounted.current) return
          phase = 'detectando (la primera vez baja el modelo)'
          const detection = await detectHolds(image, panel.outline as unknown as Point[])
          // Antes de cargar el modelo de contornos: los dos a la vez agotan la memoria de un iPhone
          releaseDetector()
          console.info(`[sugerir] panel ${i + 1}: detector liberado (${detection.provider}, ${plural(detection.candidates?.length ?? 0, 'candidata', 'candidatas')})`)
          if (!mounted.current) return
          const candidates = detection.candidates ?? []
          if (candidates.length === 0) continue
          phase = `contornos de ${plural(candidates.length, 'candidata', 'candidatas')} (${detection.provider})`
          // Solo valen las que el segmentador confirma con un contorno: una elipse suelta es poco fiable
          const contoured = await contourHolds(image, candidates, (done, total) => {
            phase = `contornos ${done} de ${total} (${detection.provider})`
            console.info(`[sugerir] panel ${i + 1}: ${phase}`)
          })
          if (!mounted.current) return
          for (const shape of contoured) {
            if (shape.type !== 'polygon') continue
            found.push({ id: `sug:${crypto.randomUUID()}`, panelId: panel.id, kind: 'hold', shape })
          }
        } finally {
          clearInterval(tick)
        }
      }
    } catch (err) {
      failed = true
      reason = err instanceof Error && err.message ? ` (${err.message.slice(0, 160)})` : ''
    }
    if (!mounted.current) return
    // No se sugiere lo que ya tiene una presa encima: su centro estaría dentro de una existente
    const fresh = found.filter((c) => !holdsRef.current.some((h) => h.panelId === c.panelId && coversCentre(h.shape, c.shape)))
    setSuggestions(fresh)
    if (failed) setError(`No se han podido buscar todas las sugerencias${reason}`)
    setNotice(failed ? null : fresh.length > 0
      ? `${plural(fresh.length, 'sugerencia', 'sugerencias')} (punteadas). Toca una para añadirla.`
      : 'No hay sugerencias nuevas')
    stopComputing()
  }

  /** Acepta una sugerencia como presa y retira las que quedan dentro de ella */
  function acceptSuggestion(s: Hold) {
    const h: Hold = { ...s, id: crypto.randomUUID() }
    act((all) => [...all, h])
    setSuggestions((all) => all.filter((x) => x.id !== s.id && !(x.panelId === s.panelId && coversCentre(h.shape, x.shape))))
    setSelectedId(h.id)
  }

  function onTap(point: Point, hit: Hold | null) {
    setError(null)
    // Dibujando, cada toque es un vértice aunque caiga sobre otra presa (así se marca una encima de otra)
    if (drawing) {
      const panel = drawing.panel ?? panelAt(point, data.panels)
      if (panel) setDrawing({ panel, points: [...drawing.points, wallToPanel(point, panelPlacement(panel))] })
      return
    }
    if (hit) {
      if (ghostIds.has(hit.id)) acceptSuggestion(hit)
      else setSelectedId(hit.id)
      return
    }
    if (!adding) {
      setSelectedId(null)
      return
    }
    if (computingRef.current) {
      setNotice('Espera a que termine el contorno anterior')
      return
    }
    const panel = panelAt(point, data.panels)
    if (!panel) {
      setSelectedId(null)
      return
    }
    void addAt(point, panel)
  }

  function finishDrawing() {
    if (!drawing?.panel) return
    const h: Hold = { id: crypto.randomUUID(), panelId: drawing.panel.id, kind: 'hold', shape: { type: 'polygon', points: drawing.points } }
    act((all) => [...all, h])
    setDrawing(null)
    setSelectedId(h.id)
  }

  /** Lo dibujado hasta ahora, para verlo sobre el muro */
  function sketch(): Hold[] {
    if (!drawing?.panel || drawing.points.length === 0) return []
    const [first] = drawing.points
    const dot = 4 / panelPlacement(drawing.panel).scale
    const shape: Hold['shape'] = drawing.points.length === 1
      ? { type: 'ellipse', cx: first!.x, cy: first!.y, rx: dot, ry: dot, rot: 0 }
      : { type: 'polygon', points: drawing.points }
    return [{ id: 'dibujo', panelId: drawing.panel.id, kind: 'hold', shape }]
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onSave(changes)
      setSaved(holds)
      setNotice('Guardado')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar las presas')
    } finally {
      setBusy(false)
    }
  }

  // `save` deja el motivo en `error`; aquí solo dice si ha ido bien
  const guard = useLeaveGuard(pending > 0, async () => {
    try {
      await onSave(changes)
      setSaved(holds)
      return true
    } catch {
      return false
    }
  })

  const shape = selected?.shape
  return (
    <section className="wizard holds" {...guard.props}>
      <header className="editor-head">
        <button type="button" className="link" onClick={() => guard.request(onClose)}>Cerrar</button>
        <h2>Presas · {data.version.name}</h2>
        <button type="button" className="link strong" disabled={busy || pending === 0} onClick={save}
          aria-label={pending === 0 ? 'Guardar' : `Guardar (${plural(pending, 'cambio', 'cambios')})`}>
          {pending === 0 ? 'Guardar' : `Guardar (${pending})`}
        </button>
      </header>
      <div className="hold-toolbar">
        <button type="button" className="secondary" disabled={past.length === 0} onClick={undo}>Deshacer</button>
        <button type="button" className={adding ? '' : 'secondary'} aria-pressed={adding} aria-label="Añadir presas"
          onClick={() => setAdding((a) => !a)}>Añadir</button>
        <button type="button" className={drawing ? '' : 'secondary'} aria-pressed={drawing !== null} aria-label="Dibujar a mano"
          onClick={() => { setSelectedId(null); setDrawing((d) => (d ? null : { panel: null, points: [] })) }}>A mano</button>
        <button type="button" className="secondary" onClick={adjustContours} aria-label="Ajustar contornos"
          disabled={computing !== null || !holds.some((h) => h.shape.type === 'ellipse')}>Contornos</button>
        <button type="button" className="secondary" onClick={suggest} aria-label="Sugerir presas" disabled={computing !== null}>Sugerir</button>
        <button type="button" className="secondary" aria-label="Ayuda" onClick={() => setHelp(true)}>?</button>
      </div>

      {/* El muro ocupa todo; lo demás va por encima y solo cuando hace falta */}
      <div className="hold-stage">
        <div className="picker">
          <WallViewer
            data={{ ...data, holds: [...holds, ...suggestions, ...sketch()] }}
            ghostIds={ghostIds}
            thinIds={drawing ? THIN_SKETCH : undefined}
            roles={drawing ? { dibujo: 'hand' } : selected ? { [selected.id]: 'hand' } : {}}
            showAllHolds
            loupe
            drag={selected ? {
              holdId: selected.id,
              // Todo un arrastre cuenta como una sola acción para "Deshacer"
              onDrag: (dx, dy) => act((all) => all.map((h) => (h.id === selected.id ? shift(h, dx, dy) : h)), `${selected.id}:drag`),
              onDragEnd: endMerge,
            } : undefined}
            imageUrl={imageUrl}
            tapRadiusPx={adding ? ADDING_TAP_RADIUS_PX : undefined}
            onTap={onTap}
          />
        </div>
        <span className="hold-count">{plural(holds.length, 'presa', 'presas')}</span>
        <div className="hold-messages">
          {computing && <p aria-live="polite">{computing}</p>}
          {notice && <p role="status">{notice}</p>}
          {suggestions.length > 0 && !computing && (
            <p><button type="button" className="link" onClick={() => { setSuggestions([]); setNotice(null) }}>Descartar sugerencias ({suggestions.length})</button></p>
          )}
          {error && <p role="alert" className="error">{error}</p>}
        </div>
        {(drawing || selected) && (
          <div className="hold-controls">
            {drawing && (<>
              <p className="muted">Toca alrededor de la presa ({drawing.points.length} puntos)</p>
              <div className="row">
                <button type="button" onClick={finishDrawing} disabled={drawing.points.length < 3}>Terminar presa</button>
                <button type="button" className="secondary" disabled={drawing.points.length === 0}
                  onClick={() => setDrawing({ ...drawing, points: drawing.points.slice(0, -1) })}>Quitar punto</button>
                <button type="button" className="link" onClick={() => setDrawing(null)}>Cancelar dibujo</button>
              </div>
            </>)}
            {selected && (<>
          <p className="muted">Presa seleccionada{selectedPanel ? ` · ${selectedPanel.name}` : ''}</p>
          <div className="nudge" role="group" aria-label="Mover">
            <button type="button" className="secondary" aria-label="Mover a la izquierda" onClick={() => update(shift(selected, -NUDGE_UNITS, 0))}>←</button>
            <button type="button" className="secondary" aria-label="Mover arriba" onClick={() => update(shift(selected, 0, -NUDGE_UNITS))}>↑</button>
            <button type="button" className="secondary" aria-label="Mover abajo" onClick={() => update(shift(selected, 0, NUDGE_UNITS))}>↓</button>
            <button type="button" className="secondary" aria-label="Mover a la derecha" onClick={() => update(shift(selected, NUDGE_UNITS, 0))}>→</button>
          </div>
          {shape?.type === 'ellipse' && (
            <div className="sliders">
              <label>
                Ancho
                <input type="range" min={10} max={600} step={2} value={Math.round(shape.rx * 2 * scale)}
                  onPointerDown={endMerge} onChange={(e) => resize(selected, 'widthUnits', Number(e.target.value))} />
              </label>
              <label>
                Alto
                <input type="range" min={10} max={600} step={2} value={Math.round(shape.ry * 2 * scale)}
                  onPointerDown={endMerge} onChange={(e) => resize(selected, 'heightUnits', Number(e.target.value))} />
              </label>
              <label>
                Giro
                <input type="range" min={-90} max={90} step={5} value={shape.rot}
                  onPointerDown={endMerge} onChange={(e) => resize(selected, 'rot', Number(e.target.value))} />
              </label>
            </div>
          )}
          <div className="row">
            <label className="check">
              <input type="checkbox" checked={selected.kind === 'volume'}
                onChange={(e) => update({ ...selected, kind: e.target.checked ? 'volume' : 'hold' })} />
              Es un volumen
            </label>
            <button type="button" className="link danger" onClick={() => {
              act((all) => all.filter((h) => h.id !== selected.id))
              setSelectedId(null)
            }}>Borrar presa</button>
          </div>
            </>)}
          </div>
        )}
      </div>

      {help && (
        <Sheet title="Cómo corregir las presas" onClose={() => setHelp(false)}>
          <p>Con «Añadir», toca una presa sin contorno para añadirla. Toca un contorno para ajustarlo, moverlo (también arrastrándolo), cambiar su tamaño o borrarlo.</p>
          <p>«A mano» dibuja el contorno punto a punto. «Contornos» recalcula los que sean óvalos. «Sugerir» propone, con trazo punteado, presas grandes que el detector no da por seguras: toca una para añadirla o pulsa «Descartar sugerencias». Pellizca para ampliar. Mantén el dedo para ver la lupa.</p>
          <div className="sheet-actions">
            <button type="button" onClick={() => setHelp(false)}>Entendido</button>
          </div>
        </Sheet>
      )}
      {guard.tabs}
      {guard.dialog}
    </section>
  )
}
