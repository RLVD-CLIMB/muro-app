import { Sheet } from '../ui/Sheet.tsx'
import { useLeaveGuard } from '../ui/useLeaveGuard.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { HoldChanges, HoldInUseError } from '../data/adminApi.ts'
import { panelPlacement, panelRotation, type Hold, type Panel, type WallData } from '../data/walls.ts'
import { detectHolds, releaseDetector, type Detection } from '../lib/detect/detectHolds.ts'
import { contourAt, contourHolds } from '../lib/detect/segmentHolds.ts'
import { shapeCenter } from '../lib/geometry/cut.ts'
import { distanceToShape } from '../lib/geometry/shapes.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { panelToWall, rotate, wallToPanel } from '../lib/geometry/wall.ts'
import { Loupe } from '../wall/Loupe.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { NUDGE_UNITS } from './LayoutEditor.tsx'
import { diffHolds, insertPoint, moveHold, movePoint, newHoldAt, panelAt, removePoint, setHoldSize } from './holdEdits.ts'
import { fewerPoints } from '../lib/detect/contour.ts'
import { ActionFan } from './ActionFan.tsx'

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
  return distanceToShape(shapeCenter(inner), outer) === 0
}

const gap = (a: Hold['shape'], b: Hold['shape']) => {
  const p = shapeCenter(a), q = shapeCenter(b)
  return Math.hypot(p.x - q.x, p.y - q.y)
}

const DOUBT_LOUPE_PX = 132
/** Lupa de una presa dudosa: ella en el centro, ocupando media lupa, para ver también lo que la rodea */
function closeUp({ shape }: Hold, panel: Panel) {
  const c = shapeCenter(shape)
  const radius = shape.type === 'ellipse' ? Math.max(shape.rx, shape.ry) : Math.max(...shape.points.map((p) => Math.hypot(p.x - c.x, p.y - c.y)))
  const placement = panelPlacement(panel)
  return { center: panelToWall(c, placement), pxPerUnit: DOUBT_LOUPE_PX / (4 * radius * placement.scale), zoom: 1, size: DOUBT_LOUPE_PX }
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
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>

/** Puntos de un contorno al editarlo a mano */
const EDIT_MAX_POINTS = 12
const THIN_SKETCH: ReadonlySet<string> = new Set(['dibujo'])

export function HoldEditor({ data, imageUrl, onSave, onClose }: Props) {
  const [saved, setSaved] = useState<Hold[]>(data.holds)
  const [{ holds, past }, setEdit] = useState<Edit>({ holds: data.holds, past: [], merge: null })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [help, setHelp] = useState(false)
  const [recenter, setRecenter] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  /** Presa cuyo contorno se edita punto a punto, y el punto elegido */
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pointIdx, setPointIdx] = useState<number | null>(null)
  const pointRef = useRef<number | null>(null)
  const [adding, setAdding] = useState(true)
  /** Contorno que se está dibujando a mano (px de la foto de su panel), o null */
  const [drawing, setDrawing] = useState<{ panel: Panel | null; points: Point[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  /** Presas dudosas que propone el detector; solo entran si se tocan (id con prefijo `sug:`) */
  const [suggestions, setSuggestions] = useState<Hold[]>([])
  const ghostIds = useMemo(() => new Set(suggestions.map((h) => h.id)), [suggestions])
  /** Presas de las que el detector está menos seguro, para mirarlas de una en una, y por cuál se va */
  const [review, setReview] = useState<{ ids: string[]; at: number } | null>(null)
  /** Texto mientras se calculan contornos, o null */
  const [computing, setComputing] = useState<string | null>(null)
  const computingRef = useRef(false)
  /** Sugerencias aceptadas cuyo contorno aún se está calculando */
  const [outlining, setOutlining] = useState(0)
  const mounted = useRef(true)
  /** Fotos de los paneles ya bajadas */
  const images = useRef(new Map<string, Blob>())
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
  // Lo que se haya borrado por otro lado mientras tanto (al deshacer) se salta
  const doubtAt = review ? review.ids.findIndex((id, i) => i >= review.at && holds.some((h) => h.id === id)) : -1
  const doubt = holds.find((h) => h.id === review?.ids[doubtAt]) ?? null
  const doubtPanel = data.panels.find((p) => p.id === doubt?.panelId)
  const editing = selected?.shape.type === 'polygon' && editingId === selected.id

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
    const d = unturn(dx, dy)
    return moveHold(h, d.x, d.y, scale)
  }

  const unturn = (dx: number, dy: number) => rotate({ x: dx, y: dy }, -(selectedPanel ? panelRotation(selectedPanel) : 0))

  function pickPoint(i: number | null) {
    pointRef.current = i
    setPointIdx(i)
  }

  /** Los contornos automáticos traen hasta 48 puntos: con menos se pueden mover a dedo */
  function startEditing(h: Hold) {
    if (h.shape.type !== 'polygon') return
    if (h.shape.points.length > EDIT_MAX_POINTS) update({ ...h, shape: { type: 'polygon', points: fewerPoints(h.shape.points, EDIT_MAX_POINTS) } })
    setEditingId(h.id)
    pickPoint(null)
  }

  function startComputing(text: string) {
    computingRef.current = true
    setComputing(text)
  }

  function stopComputing() {
    computingRef.current = false
    setComputing(null)
  }

  /** Siempre el mismo Blob para cada panel: así los contornos reaprovechan lo ya calculado en esa foto */
  async function panelImage(panel: Panel): Promise<Blob> {
    const kept = images.current.get(panel.id)
    if (kept) return kept
    const response = await fetch(imageUrl(panel))
    if (!response.ok) throw new Error('No se pudo descargar la foto')
    const image = await response.blob()
    images.current.set(panel.id, image)
    return image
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

  /** Pasa el detector por todos los paneles. Devuelve null si va bien; si falla a medias, el motivo entre paréntesis o ''. */
  async function scan(title: string, onPanel: (panel: Panel, detection: Detection) => void): Promise<string | null> {
    startComputing('Buscando presas dudosas…')
    setSuggestions([])
    setReview(null)
    setError(null)
    setNotice(null)
    try {
      for (const [i, panel] of data.panels.entries()) {
        const label = `${title}: panel ${i + 1} de ${data.panels.length}`
        // La fase y los segundos ayudan a ver en un móvil lento si avanza o está atascado
        const t0 = Date.now()
        let phase = 'preparando la foto'
        const tick = setInterval(() => { if (mounted.current) setComputing(`${label} · ${phase} · ${Math.round((Date.now() - t0) / 1000)} s`) }, 1000)
        try {
          setComputing(`${label} · ${phase}`)
          const image = await panelImage(panel)
          if (!mounted.current) return null
          phase = 'detectando (la primera vez baja el modelo)'
          const detection = await detectHolds(image, panel.outline as unknown as Point[])
          if (!mounted.current) return null
          onPanel(panel, detection)
        } finally {
          clearInterval(tick)
        }
      }
      return null
    } catch (err) {
      return err instanceof Error && err.message ? ` (${err.message.slice(0, 160)})` : ''
    } finally {
      // El contorno se calcula al tocar una sugerencia: los dos modelos a la vez agotan la memoria de un iPhone
      releaseDetector()
    }
  }

  /** Busca presas que el detector no se atreve a dar por buenas y las propone como óvalos, sin añadirlas. */
  async function suggest() {
    if (computingRef.current) return
    const found: Hold[] = []
    const failure = await scan('Sugerencias', (panel, detection) => {
      for (const shape of detection.candidates ?? []) {
        found.push({ id: `sug:${crypto.randomUUID()}`, panelId: panel.id, kind: 'hold', shape })
      }
    })
    if (!mounted.current) return
    // No se sugiere lo que ya tiene una presa encima: su centro estaría dentro de una existente
    const fresh = found.filter((c) => !holdsRef.current.some((h) => h.panelId === c.panelId && coversCentre(h.shape, c.shape)))
    setSuggestions(fresh)
    if (failure !== null) setError(`No se han podido buscar todas las sugerencias${failure}`)
    else setNotice(fresh.length > 0
      ? `${plural(fresh.length, 'sugerencia', 'sugerencias')} (punteadas). Toca una para añadirla.`
      : 'No hay sugerencias nuevas')
    stopComputing()
  }

  /** Busca, entre las presas ya marcadas, las que el detector menos seguro está de que lo sean, y pregunta por cada una. */
  async function reviewDoubtful() {
    if (computingRef.current) return
    setSelectedId(null)
    setEditingId(null)
    setDrawing(null)
    const ids = new Set<string>()
    const failure = await scan('Dudosas', (panel, detection) => {
      for (const d of detection.doubtful) {
        // La presa que salió de esa detección: tiene el centro dentro de ella y es la más cercana al suyo
        const [match] = holdsRef.current.filter((h) => h.panelId === panel.id && coversCentre(d, h.shape))
          .sort((a, b) => gap(a.shape, d) - gap(b.shape, d))
        if (match) ids.add(match.id)
      }
    })
    if (!mounted.current) return
    if (ids.size > 0) setReview({ ids: [...ids], at: 0 })
    if (failure !== null) setError(`No se han podido buscar todas las dudosas${failure}`)
    else if (ids.size === 0) setNotice('No hay presas dudosas que revisar')
    stopComputing()
  }

  function answerDoubt(isHold: boolean) {
    if (!review || !doubt) return
    const left = isHold ? holds : holds.filter((h) => h.id !== doubt.id)
    if (!isHold) act((all) => all.filter((h) => h.id !== doubt.id))
    if (review.ids.slice(doubtAt + 1).some((id) => left.some((h) => h.id === id))) {
      setReview({ ...review, at: doubtAt + 1 })
      return
    }
    setReview(null)
    const removed = review.ids.filter((id) => !left.some((h) => h.id === id)).length
    setNotice(removed > 0 ? `Dudosas revisadas: ${plural(removed, 'borrada', 'borradas')}. Pulsa "Guardar".` : 'Dudosas revisadas')
  }

  /** Acepta una sugerencia como presa y retira las que quedan dentro de ella */
  function acceptSuggestion(s: Hold) {
    const h: Hold = { ...s, id: crypto.randomUUID() }
    act((all) => [...all, h])
    setSuggestions((all) => all.filter((x) => x.id !== s.id && !(x.panelId === s.panelId && coversCentre(h.shape, x.shape))))
    setSelectedId(h.id)
    void outline(h)
  }

  /** Cambia el óvalo de una sugerencia aceptada por su contorno. No bloquea: se pueden aceptar varias seguidas. */
  async function outline(h: Hold) {
    setOutlining((n) => n + 1)
    let to: Hold['shape'] | undefined
    try {
      const image = await panelImage(data.panels.find((p) => p.id === h.panelId)!)
      to = (await contourHolds(image, [h.shape]))[0]
    } catch {
      // Sin modelo, sin memoria o sin foto: se queda el óvalo
    }
    if (!mounted.current) return
    setOutlining((n) => n - 1)
    if (to?.type !== 'polygon') {
      setNotice('No se ha podido calcular el contorno; la presa queda como óvalo.')
      return
    }
    // Aceptar y calcular son una sola acción para "Deshacer". Si se ha movido o cambiado mientras tanto, se deja como está
    const swap = (all: Hold[]) => all.map((x) => (x.id === h.id && x.shape === h.shape ? { ...x, shape: to } : x))
    setEdit((e) => ({ ...e, holds: swap(e.holds), past: e.past.map(swap) }))
  }

  function onTap(point: Point, hit: Hold | null) {
    setError(null)
    // Revisando, el muro solo se mira: un toque al ampliar no debe añadir ni seleccionar nada
    if (doubt) return
    // Dibujando, cada toque es un vértice aunque caiga sobre otra presa (así se marca una encima de otra)
    if (drawing) {
      const panel = drawing.panel ?? panelAt(point, data.panels)
      if (panel) setDrawing({ panel, points: [...drawing.points, wallToPanel(point, panelPlacement(panel))] })
      return
    }
    // Editando el contorno, cada toque añade un punto en el lado más cercano
    if (editing && selectedPanel) {
      const r = insertPoint(selected, wallToPanel(point, panelPlacement(selectedPanel)))
      if (r) {
        update(r.hold)
        pickPoint(r.index)
      }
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
      // Las borradas que están en un bloque vuelven solas: si no, una bloquearía todas y no se sabría cuál es
      const used = new Set((err as Partial<HoldInUseError>).holdIds)
      const back = saved.filter((h) => used.has(h.id) && changes.deleted.includes(h.id))
      if (back.length === 0) {
        setError(err instanceof Error ? err.message : 'No se pudieron guardar las presas')
        return
      }
      act((all) => [...all, ...back])
      setError((back.length === 1
        ? '1 presa borrada se usa en algún bloque y vuelve a estar marcada.'
        : `${back.length} presas borradas se usan en algún bloque y vuelven a estar marcadas.`)
        + (pending > back.length ? ' Pulsa "Guardar" para lo demás.' : ''))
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

      {/* El muro ocupa todo; lo demás va por encima y solo cuando hace falta */}
      <div className="hold-stage">
        <div className="picker">
          <WallViewer
            data={{ ...data, holds: [...holds, ...suggestions, ...sketch()] }}
            ghostIds={ghostIds}
            thinIds={drawing ? THIN_SKETCH : undefined}
            roles={drawing ? { dibujo: 'hand' } : selected ? { [selected.id]: 'hand' } : doubt ? { [doubt.id]: 'hand' } : {}}
            showAllHolds
            loupe
            drag={editing ? {
              holdId: selected.id,
              onDrag: (dx, dy) => {
                const i = pointRef.current
                if (i === null) return
                const d = unturn(dx, dy)
                act((all) => all.map((h) => (h.id === selected.id ? movePoint(h, i, d.x, d.y, scale) : h)), `${selected.id}:punto${i}`)
              },
              onDragEnd: endMerge,
              points: { selected: pointIdx, onPick: pickPoint },
            } : selected ? {
              holdId: selected.id,
              // Todo un arrastre cuenta como una sola acción para "Deshacer"
              onDrag: (dx, dy) => act((all) => all.map((h) => (h.id === selected.id ? shift(h, dx, dy) : h)), `${selected.id}:drag`),
              onDragEnd: endMerge,
            } : undefined}
            imageUrl={imageUrl}
            tapRadiusPx={adding ? ADDING_TAP_RADIUS_PX : undefined}
            onTap={onTap}
            recenter={recenter}
            onZoomChange={setZoomed}
          />
        </div>
        <span className="hold-count">{plural(holds.length, 'presa', 'presas')}</span>
        <div className="hold-messages">
          {(computing || outlining > 0) && <p aria-live="polite">{computing ?? `Calculando ${plural(outlining, 'contorno', 'contornos')}…`}</p>}
          {notice && <p role="status">{notice}</p>}
          {suggestions.length > 0 && !computing && (
            <p><button type="button" className="link" onClick={() => { setSuggestions([]); setNotice(null) }}>Descartar sugerencias ({suggestions.length})</button></p>
          )}
          {error && <p role="alert" className="error">{error}</p>}
        </div>
        <div className="hold-bottom">
        {zoomed && <button type="button" className="wall-pill" onClick={() => setRecenter((n) => n + 1)}>Ver todo</button>}
        <ActionFan label="Acciones del editor" items={[
          { key: 'deshacer', label: 'Deshacer', short: 'Deshacer', icon: <Icon d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />, disabled: past.length === 0, run: undo },
          { key: 'anadir', label: 'Añadir presas', short: 'Añadir', icon: <Icon d="M12 5v14M5 12h14" />, pressed: adding, run: () => setAdding((a) => !a) },
          { key: 'mano', label: 'Dibujar a mano', short: 'A mano', icon: <Icon d="m4 20 4-1L19 8l-3-3L5 16Z" />, pressed: drawing !== null,
            run: () => { setSelectedId(null); setReview(null); setDrawing((d) => (d ? null : { panel: null, points: [] })) } },
          { key: 'contornos', label: 'Ajustar contornos', short: 'Contornos', icon: <Icon d="M12 3c5 0 8 3 8 8s-4 9-9 9-7-3-7-8 3-9 8-9Z" />,
            disabled: computing !== null || outlining > 0 || !holds.some((h) => h.shape.type === 'ellipse'), run: adjustContours },
          { key: 'sugerir', label: 'Sugerir presas', short: 'Sugerir', icon: <Icon d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
            disabled: computing !== null || outlining > 0, run: suggest },
          { key: 'dudosas', label: 'Revisar dudosas', short: 'Dudosas', icon: <Icon d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13M15.5 15.5 20 20M7.5 10.5l2.2 2.2 3.8-4" />,
            disabled: computing !== null || outlining > 0 || holds.length === 0, run: reviewDoubtful },
          { key: 'ayuda', label: 'Ayuda', short: 'Ayuda', icon: <Icon d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7V14M12 17.5v.5" />, run: () => setHelp(true) },
        ]} />
        {(drawing || selected || doubt) && (
          <div className="hold-controls">
            {doubt && doubtPanel && review && (
              <div className="doubt">
                <Loupe data={{ ...data, holds }} imageUrl={imageUrl} target={doubt} {...closeUp(doubt, doubtPanel)} />
                <div>
                  <p className="muted" aria-live="polite">Dudosa {doubtAt + 1} de {review.ids.length} · {doubtPanel.name}</p>
                  <h3>¿Es una presa?</h3>
                  <div className="row">
                    <button type="button" onClick={() => answerDoubt(true)}>Sí</button>
                    <button type="button" className="secondary danger" onClick={() => answerDoubt(false)}>No, borrar</button>
                  </div>
                  <button type="button" className="link" onClick={() => setReview(null)}>Terminar</button>
                </div>
              </div>
            )}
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
          <div className="row">
            <p className="muted">Presa seleccionada{selectedPanel ? ` · ${selectedPanel.name}` : ''}</p>
            <button type="button" className="link" onClick={() => { setSelectedId(null); setEditingId(null) }}>Soltar</button>
          </div>
          {editing && (<>
            <p className="muted">Arrastra un punto para moverlo. Toca junto al borde para añadir otro.</p>
            <div className="row">
              <button type="button" className="secondary" disabled={pointIdx === null || selected.shape.type !== 'polygon' || selected.shape.points.length <= 3}
                onClick={() => { if (pointIdx !== null) { update(removePoint(selected, pointIdx)); pickPoint(null) } }}>Quitar punto</button>
              <button type="button" onClick={() => setEditingId(null)}>Listo</button>
            </div>
          </>)}
          {!editing && shape?.type === 'polygon' && (
            <button type="button" className="secondary" onClick={() => startEditing(selected)}>Editar contorno</button>
          )}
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
      </div>

      {help && (
        <Sheet title="Cómo corregir las presas" onClose={() => setHelp(false)}>
          <p>Las herramientas están en el botón «+» de abajo a la derecha: tócalo, o mantenlo pulsado y suelta el dedo sobre una opción.</p>
          <p>Con «Añadir», toca una presa sin contorno para añadirla. Toca un contorno para ajustarlo, moverlo (también arrastrándolo), cambiar su tamaño o borrarlo.</p>
          <p>«A mano» dibuja el contorno punto a punto. «Contornos» recalcula los que sean óvalos. «Sugerir» propone, con óvalos punteados, presas que el detector no da por seguras: toca las buenas para añadirlas con su contorno, o pulsa «Descartar sugerencias». «Dudosas» hace lo contrario: te enseña una a una las presas ya marcadas de las que menos seguro está, por si alguna es una ficha o una marca. Con la pared entera, el primer toque acerca; un doble toque o «Ver todo» vuelven. Mantén el dedo para ver la lupa.</p>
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
