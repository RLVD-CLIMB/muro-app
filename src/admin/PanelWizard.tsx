import { useLeaveGuard } from '../ui/useLeaveGuard.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { addPanel, saveDetection, saveHolds, type PanelDetection } from '../data/adminApi.ts'
import { type Panel, type WallData } from '../data/walls.ts'
import type { Point, Quad } from '../lib/geometry/homography.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { detectHolds, releaseDetector } from '../lib/detect/detectHolds.ts'
import { contourHolds } from '../lib/detect/segmentHolds.ts'
import { bitmapToUrl, cloneBitmap, ImageLoadError, loadImageForRectify } from '../lib/image/load.ts'
import { rectifyInWorker } from '../lib/image/rectify.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { ImagePointPicker } from './ImagePointPicker.tsx'
import { panelImageUrl } from '../data/wallsApi.ts'
import { nextPanelOffset } from './layout.ts'
import { boundingQuad, buildRectification, type Rectification } from './rectification.ts'
import { StraightenPreview } from './StraightenPreview.tsx'

/** Hueco entre dos caras, en unidades de muro */
const GAP = 40

type Step = 'fotos' | 'contorno' | 'enderezar' | 'presas' | 'datos'

type Props = {
  versionId: string
  /** Posición del primer panel que se añada (los siguientes, detrás) */
  startPosition: number
  /** Paneles que ya tiene la pared: los nuevos se colocan a su derecha, separados */
  existingPanels?: Panel[]
  /** Fotos ya elegidas: empieza por el contorno de la primera */
  initialFiles?: File[]
  /** Al terminar la cola, con los paneles guardados */
  onDone: (saved: Panel[]) => void
  onCancel: () => void
}

const STEP_TITLES: Record<Exclude<Step, 'fotos'>, string> = {
  contorno: 'Contorno del panel',
  enderezar: 'Enderezar (opcional)',
  presas: 'Presas',
  datos: 'Nombre, tamaño y ángulo',
}

export function PhotoGuide() {
  return (
    <ul className="guide">
      <li>Una foto por cada cara del muro. Puedes elegirlas todas a la vez.</li>
      <li>Usa el objetivo normal (1x): el 0.5x deforma los bordes.</li>
      <li>Ponte de frente al centro del panel, lo más lejos posible, con el móvil paralelo a la pared.</li>
      <li>Sin flash y sin gente delante.</li>
    </ul>
  )
}

export function PanelWizard({ versionId, startPosition, existingPanels = [], initialFiles, onDone, onCancel }: Props) {
  const [step, setStep] = useState<Step>(initialFiles?.length ? 'contorno' : 'fotos')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Cola de fotos y paneles ya guardados en esta sesión
  const [queue, setQueue] = useState<File[]>(initialFiles ?? [])
  const [index, setIndex] = useState(0)
  const [saved, setSaved] = useState<Panel[]>([])

  // Estado del panel actual
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [corners, setCorners] = useState<Point[]>([])
  const [rect, setRect] = useState<Rectification | null>(null)
  // La foto enderezada: cruda (para el detector) y con luz y color corregidos (para el muro)
  const [rectified, setRectified] = useState<{ blob: Blob; url: string; enhanced: Blob; enhancedUrl: string } | null>(null)
  const [enhance, setEnhance] = useState(true)
  const shownUrl = rectified && (enhance ? rectified.enhancedUrl : rectified.url)
  /** Contorno de la cara, en px de la foto original */
  const [outline, setOutline] = useState<Point[]>([])
  /** Contorno definitivo, en px de la imagen que se guarda */
  const [panelShape, setPanelShape] = useState<Point[]>([])
  /** Tamaño de la cara respecto a las demás, en % */
  const [size, setSize] = useState(100)
  const [name, setName] = useState('')
  const [angle, setAngle] = useState('0')
  const [detected, setDetected] = useState<HoldShape[] | null>(null)
  const [detecting, setDetecting] = useState(false)
  const [detectError, setDetectError] = useState<string | null>(null)
  const [contourStatus, setContourStatus] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])

  const thumbs = useMemo(() => queue.map((f) => URL.createObjectURL(f)), [queue])
  useEffect(() => () => thumbs.forEach((u) => URL.revokeObjectURL(u)), [thumbs])

  const position = startPosition + saved.length

  // Cálculo en curso: al cambiar de foto o salir del asistente, lo que llegue tarde se ignora
  const detectionRun = useRef(0)
  // Lo que el detector devolvió tal cual (sin contornos ni correcciones), para guardarlo con el panel
  const rawDetection = useRef<PanelDetection | null>(null)
  useEffect(() => () => { detectionRun.current++ }, [])

  async function openPhoto(files: File[], i: number, savedCount: number) {
    detectionRun.current++
    rawDetection.current = null
    setDetecting(false)
    setContourStatus(null)
    setBusy(true)
    setError(null)
    setCorners([])
    setOutline([])
    setRect(null)
    setRectified(null)
    setPanelShape([])
    setSize(100)
    setDetected(null)
    setDetectError(null)
    setAngle('0')
    setName(`Panel ${startPosition + savedCount}`)
    try {
      const bmp = await loadImageForRectify(files[i]!)
      setBitmap(bmp)
      setPhotoUrl(await bitmapToUrl(bmp))
      setStep('contorno')
    } catch (err) {
      setBitmap(null)
      setPhotoUrl(null)
      setError(err instanceof ImageLoadError ? err.message : 'No se pudo abrir la foto')
      setStep('contorno')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialFiles?.length) void openPhoto(initialFiles, 0, 0)
    // Solo al abrir el asistente
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Con fotos elegidas hay trabajo a medias; un panel a medias no se puede guardar, solo descartar
  const guard = useLeaveGuard(queue.length > 0)

  async function choosePhotos(list: FileList | null) {
    const files = Array.from(list ?? [])
    if (files.length === 0) return
    setQueue(files)
    setIndex(0)
    await openPhoto(files, 0, saved.length)
  }

  /** Pasa a la siguiente foto de la cola, o termina. */
  async function advance(savedNow: Panel[]) {
    const next = index + 1
    if (next >= queue.length) {
      onDone(savedNow)
      return
    }
    setIndex(next)
    await openPhoto(queue, next, savedNow.length)
  }

  /** Guarda la imagen (enderezada según las esquinas) y busca las presas */
  async function straighten() {
    if (!bitmap) return
    setBusy(true)
    setError(null)
    try {
      const result = buildRectification(corners as Quad, outline)
      // El worker consume el bitmap: se le pasa una copia para poder volver atrás
      const { blob, enhanced } = await rectifyInWorker(await cloneBitmap(bitmap), result.h, result.out)
      setRect(result)
      setRectified({ blob, url: URL.createObjectURL(blob), enhanced, enhancedUrl: URL.createObjectURL(enhanced) })
      setPanelShape(result.outlineOut)
      detect(blob, result.outlineOut)
    } catch {
      setError('No se pudo enderezar la foto. Prueba con «Dejar como está».')
    } finally {
      setBusy(false)
    }
  }

  /** Detección automática de las presas dentro del contorno, y después el contorno de cada una */
  async function detect(image: Blob, shape: Point[]) {
    const run = ++detectionRun.current
    const stale = () => detectionRun.current !== run
    setStep('presas')
    setDetecting(true)
    setContourStatus(null)
    setDetectError(null)
    setDetected(null)
    rawDetection.current = null
    let shapes: HoldShape[]
    try {
      const detection = await detectHolds(image, shape)
      shapes = detection.shapes
      rawDetection.current = { shapes, candidates: detection.candidates ?? [], provider: detection.provider, inputSize: detection.inputSize }
      // Antes de cargar el modelo de contornos: los dos a la vez agotan la memoria de un iPhone
      releaseDetector()
    } catch {
      if (stale()) return
      setDetectError('No se pudieron detectar las presas automáticamente. Puedes seguir y marcarlas después a mano en "Marcar presas".')
      setDetecting(false)
      return
    }
    if (stale()) return
    setDetected(shapes)
    if (shapes.length > 0) {
      setContourStatus('Calculando contornos… (la primera vez descarga el modelo, unos segundos)')
      try {
        const contoured = await contourHolds(image, shapes, (done, total) => {
          if (!stale()) setContourStatus(`Contornos: ${done} de ${total}`)
        })
        if (stale()) return
        setDetected(contoured)
      } catch (err) {
        if (stale()) return
        // El motivo ayuda a saber qué falla en cada móvil o navegador
        const reason = err instanceof Error && err.message ? ` (Motivo: ${err.message.slice(0, 160)})` : ''
        setDetectError(`No se pudieron calcular los contornos; las presas quedan como elipses.${reason}`)
      }
      setContourStatus(null)
    }
    setDetecting(false)
  }

  async function save() {
    if (!rect || !rectified) return
    setBusy(true)
    setError(null)
    try {
      const pxPerStep = rect.pxPerStep * (100 / size)
      const offset = placeAfter(pxPerStep)
      const panel = await addPanel({
        versionId,
        image: enhance ? rectified.enhanced : rectified.blob,
        name: name.trim() || `Panel ${position}`,
        angleDeg: Number(angle) || 0,
        // La rejilla ya no se mide: la escala va en px_per_step
        gridCols: Math.max(1, Math.round(rect.out.w / pxPerStep)),
        gridRows: Math.max(1, Math.round(rect.out.h / pxPerStep)),
        pxPerStep,
        widthPx: rect.out.w,
        heightPx: rect.out.h,
        outline: panelShape,
        position,
        offsetX: offset.offsetX,
        offsetY: offset.offsetY,
      })
      if (detected && detected.length > 0) {
        try {
          await saveHolds({
            created: detected.map((shape) => ({ id: crypto.randomUUID(), panelId: panel.id, kind: 'hold', shape })),
            updated: [],
            deleted: [],
          })
        } catch {
          setWarnings((w) => [...w, `${panel.name}: el panel se guardó, pero no sus presas. Márcalas en "Marcar presas".`])
        }
      }
      // Es material de entrenamiento, no parte del panel: si falla, no se molesta al admin
      if (rawDetection.current) await saveDetection(panel.id, rawDetection.current).catch(() => {})
      const savedNow = [...saved, panel]
      setSaved(savedNow)
      setBusy(false)
      await advance(savedNow)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el panel')
      setBusy(false)
    }
  }

  /** Colocación del panel actual: a la derecha de los que hay, alineado por abajo */
  function placeAfter(pxPerStep: number) {
    const others = [...existingPanels, ...saved]
    const offset = nextPanelOffset(others, {
      width_px: rect!.out.w, height_px: rect!.out.h, px_per_step: pxPerStep, outline: panelShape as unknown as Panel['outline'],
    })
    return others.length > 0 ? { ...offset, offsetX: offset.offsetX + GAP } : offset
  }

  const progress = queue.length > 0 ? `Panel ${index + 1} de ${queue.length}` : null

  return (
    <section className="wizard" {...guard.props}>
      <header className="wizard-head">
        <h2>{step === 'fotos' ? 'Fotos de la pared' : `${progress} · ${STEP_TITLES[step]}`}</h2>
        <button type="button" className="link" onClick={() => guard.request(() => (saved.length > 0 ? onDone(saved) : onCancel()))}>
          {saved.length > 0 ? 'Terminar' : 'Cancelar'}
        </button>
      </header>

      {queue.length > 1 && (
        <ol className="thumb-strip" aria-label="Fotos">
          {thumbs.map((u, i) => (
            <li key={u} className={i === index ? 'current' : i < index ? 'done' : ''} aria-current={i === index ? 'step' : undefined}>
              <img src={u} alt={`Foto ${i + 1}`} />
            </li>
          ))}
        </ol>
      )}

      {step === 'fotos' && (
        <div className="wizard-body narrow-inner">
          <PhotoGuide />
          <label className="file-pick" aria-busy={busy || undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.500A1.500 1.500 0 0 1 5.500 7h2.200l1.100-1.600A1.500 1.500 0 0 1 10 4.800h4a1.500 1.500 0 0 1 1.200.600L16.300 7h2.200A1.500 1.500 0 0 1 20 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500ZM12 16a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Z" /></svg>
            <span>Elegir fotos</span>
            <input type="file" accept="image/*" multiple disabled={busy} aria-label="Fotos de los paneles" onChange={(e) => choosePhotos(e.target.files)} />
          </label>
          {busy && <p className="muted" aria-busy="true">Abriendo la foto…</p>}
        </div>
      )}

      {step === 'contorno' && busy && !bitmap && <p className="muted" aria-busy="true">Abriendo la foto…</p>}
      {step === 'contorno' && bitmap && photoUrl && (
        <>
          <p className="wizard-hint">
            Dibuja el contorno de la cara sobre la foto, tocando sus vértices en orden. No tiene por qué ser un
            rectángulo: todo lo que quede dentro se conserva entero. ({outline.length} puntos)
          </p>
          <ImagePointPicker key="contorno" imageUrl={photoUrl} width={bitmap.width} height={bitmap.height} points={outline}
            closed onAddPoint={(p) => setOutline((o) => [...o, p])}
            onMovePoint={(i, p) => setOutline((o) => o.map((q, j) => (j === i ? p : q)))} />
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setOutline((o) => o.slice(0, -1))} disabled={outline.length === 0}>
              Deshacer
            </button>
            <button type="button" className="secondary" onClick={() => setOutline([])} disabled={outline.length === 0}>Borrar contorno</button>
            <button type="button" disabled={outline.length < 3}
              onClick={() => { setCorners(boundingQuad(outline)); setError(null); setStep('enderezar') }}>Siguiente</button>
          </div>
        </>
      )}

      {step === 'enderezar' && bitmap && photoUrl && (
        <>
          <p className="wizard-hint">
            Si la cara se ve torcida, arrastra las 4 esquinas hasta los vértices de algo que en la pared sea un
            rectángulo y mira abajo cómo queda. Si ya se ve bien, pulsa «Seguir» sin tocar nada.
          </p>
          <ImagePointPicker key="enderezar" imageUrl={photoUrl} width={bitmap.width} height={bitmap.height} points={corners}
            maxPoints={4} closed onAddPoint={() => {}}
            onMovePoint={(i, p) => setCorners((c) => c.map((q, j) => (j === i ? p : q)))} />
          <StraightenPreview url={photoUrl} width={bitmap.width} height={bitmap.height} corners={corners as Quad} outline={outline} />
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setStep('contorno')}>Atrás</button>
            <button type="button" className="secondary" onClick={() => setCorners(boundingQuad(outline))}>Dejar como está</button>
            <button type="button" onClick={straighten} disabled={busy}>Seguir</button>
          </div>
          {busy && <p className="muted" aria-busy="true">Preparando la foto…</p>}
        </>
      )}

      {step === 'presas' && rect && rectified && (
        <>
          <p className="wizard-hint" role="status">
            {detecting && (contourStatus ?? 'Detectando presas… (la primera vez descarga el detector, unos segundos)')}
            {!detecting && detected && detected.length > 0 &&
              `Se han encontrado ${detected.length} presas. Si falta alguna o sobra, podrás corregirlo en "Corregir presas".`}
            {!detecting && detected && detected.length === 0 && 'No se ha encontrado ninguna presa. Podrás marcarlas a mano después.'}
          </p>
          <div className="picker">
            <WallViewer data={previewWall(rect, shownUrl!, panelShape, detected ?? [])} roles={{}} showAllHolds imageUrl={() => shownUrl!} />
          </div>
          <div className="wizard-toggle">
            <span>Mejorar luz y color</span>
            <button type="button" role="switch" className="switch" aria-checked={enhance} aria-label="Mejorar luz y color"
              onClick={() => setEnhance(!enhance)} />
          </div>
          {detectError && <p role="alert" className="error wizard-error">{detectError}</p>}
          <div className="wizard-actions">
            <button type="button" className="secondary" disabled={detecting}
              onClick={() => setStep('enderezar')}>Atrás</button>
            <button type="button" className="secondary" onClick={() => detect(rectified.blob, panelShape)} disabled={detecting}>Repetir detección</button>
            <button type="button" onClick={() => setStep('datos')} disabled={detecting}>Seguir</button>
          </div>
        </>
      )}

      {step === 'datos' && rect && rectified && (
        <div className="wizard-body narrow-inner">
          <label>
            Nombre del panel
            <input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {existingPanels.length + saved.length > 0 && (
            <>
              <label>
                Tamaño de la cara ({size} %)
                <input type="range" min={50} max={150} step={1} value={size} onChange={(e) => setSize(Number(e.target.value))} />
              </label>
              <div className="wall-preview">
                <WallViewer data={wallWith(rect, shownUrl!, panelShape, [...existingPanels, ...saved], rect.pxPerStep * (100 / size), placeAfter(rect.pxPerStep * (100 / size)))}
                  roles={{}} imageUrl={(p) => (p.id === 'vista-previa' ? shownUrl! : panelImageUrl(p))} />
              </div>
            </>
          )}
          <label>
            Ángulo (grados)
            <input inputMode="numeric" value={angle} onChange={(e) => setAngle(e.target.value.replace(/[^\d-]/g, ''))} />
          </label>
          <p className="muted">0 = vertical; positivo = desplomado. Aproximado vale: servirá para la vista 3D.</p>
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setStep('presas')}>Atrás</button>
            <button type="button" onClick={save} disabled={busy}>
              {index + 1 < queue.length ? 'Guardar y seguir' : 'Guardar panel'}
            </button>
          </div>
          {busy && <p className="muted" aria-busy="true">Subiendo…</p>}
        </div>
      )}

      {step !== 'fotos' && queue.length > 0 && (
        <div className="wizard-skip">
          <button type="button" className="link" disabled={busy} onClick={() => advance(saved)}>Saltar esta foto</button>
        </div>
      )}

      {warnings.map((w) => <p key={w} className="error wizard-error">{w}</p>)}
      {error && <p role="alert" className="error wizard-error">{error}</p>}
      {step !== 'fotos' && guard.tabs}
      {guard.dialog}
    </section>
  )
}

/** Pared provisional con un solo panel para previsualizar las presas detectadas */
function previewWall(rect: Rectification, url: string, outline: Point[], shapes: HoldShape[]): WallData {
  const panel = previewPanel(rect, url, outline, rect.pxPerStep, { offsetX: 0, offsetY: 0 })
  return {
    version: { id: '', site_id: '', name: 'Vista previa', created_at: '', published_at: null, is_active: false, is_private: false, ends_on: null },
    panels: [panel],
    holds: shapes.map((shape, i) => ({ id: `det-${i}`, panelId: panel.id, kind: 'hold', shape })),
  }
}

function previewPanel(rect: Rectification, url: string, outline: Point[], pxPerStep: number, at: { offsetX: number; offsetY: number }): Panel {
  return {
    id: 'vista-previa', version_id: '', position: 1, name: '', angle_deg: 0, image_path: url,
    width_px: rect.out.w, height_px: rect.out.h, grid_cols: 1, grid_rows: 1, px_per_step: pxPerStep,
    outline: outline as unknown as Panel['outline'], offset_x: at.offsetX, offset_y: at.offsetY,
  }
}

/** La pared entera con el panel nuevo, para elegir su tamaño */
function wallWith(rect: Rectification, url: string, outline: Point[], others: Panel[], pxPerStep: number, at: { offsetX: number; offsetY: number }): WallData {
  return {
    version: { id: '', site_id: '', name: 'Cómo queda', created_at: '', published_at: null, is_active: false, is_private: false, ends_on: null },
    panels: [...others, previewPanel(rect, url, outline, pxPerStep, at)],
    holds: [],
  }
}
