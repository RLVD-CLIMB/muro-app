import { useEffect, useMemo, useRef, useState } from 'react'
import { addPanel, saveHolds } from '../data/adminApi.ts'
import type { Panel, WallData } from '../data/walls.ts'
import type { Point, Quad } from '../lib/geometry/homography.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { detectHolds } from '../lib/detect/detectHolds.ts'
import { contourHolds } from '../lib/detect/segmentHolds.ts'
import { bitmapToUrl, cloneBitmap, ImageLoadError, loadImageForRectify } from '../lib/image/load.ts'
import { rectifyInWorker } from '../lib/image/rectify.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { ImagePointPicker } from './ImagePointPicker.tsx'
import { nextPanelOffset } from './layout.ts'
import { buildRectification, type Rectification } from './rectification.ts'

type Step = 'fotos' | 'esquinas' | 'huecos' | 'contorno' | 'presas' | 'datos'

type Props = {
  versionId: string
  /** Posición del primer panel que se añada (los siguientes, detrás) */
  startPosition: number
  /** Paneles que ya tiene la pared: los nuevos se colocan a su derecha */
  existingPanels?: Panel[]
  /** Al terminar la cola, con los paneles guardados */
  onDone: (saved: Panel[]) => void
  onCancel: () => void
}

const STEP_TITLES: Record<Exclude<Step, 'fotos'>, string> = {
  esquinas: 'Insertos de referencia',
  huecos: 'Huecos de rejilla',
  contorno: 'Contorno del panel',
  presas: 'Presas',
  datos: 'Nombre y ángulo',
}

export function PhotoGuide() {
  return (
    <ul className="guide">
      <li>Una foto por cada cara del muro. Puedes elegirlas todas a la vez.</li>
      <li>Usa el objetivo normal (1x): el 0.5x deforma los bordes.</li>
      <li>Ponte de frente al centro del panel, lo más lejos posible, con el móvil paralelo a la pared.</li>
      <li>Sin flash y sin gente delante. Que se vean insertos cerca de las 4 esquinas.</li>
    </ul>
  )
}

export function PanelWizard({ versionId, startPosition, existingPanels = [], onDone, onCancel }: Props) {
  const [step, setStep] = useState<Step>('fotos')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Cola de fotos y paneles ya guardados en esta sesión
  const [queue, setQueue] = useState<File[]>([])
  const [index, setIndex] = useState(0)
  const [saved, setSaved] = useState<Panel[]>([])

  // Estado del panel actual
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [corners, setCorners] = useState<Point[]>([])
  const [cols, setCols] = useState('10')
  const [rows, setRows] = useState('10')
  const [rect, setRect] = useState<Rectification | null>(null)
  const [rectified, setRectified] = useState<{ blob: Blob; url: string } | null>(null)
  const [outline, setOutline] = useState<Point[]>([])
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
  useEffect(() => () => { detectionRun.current++ }, [])

  async function openPhoto(files: File[], i: number, savedCount: number) {
    detectionRun.current++
    setDetecting(false)
    setContourStatus(null)
    setBusy(true)
    setError(null)
    setCorners([])
    setOutline([])
    setRect(null)
    setRectified(null)
    setDetected(null)
    setDetectError(null)
    setAngle('0')
    setName(`Panel ${startPosition + savedCount}`)
    try {
      const bmp = await loadImageForRectify(files[i]!)
      setBitmap(bmp)
      setPhotoUrl(await bitmapToUrl(bmp))
      setStep('esquinas')
    } catch (err) {
      setBitmap(null)
      setPhotoUrl(null)
      setError(err instanceof ImageLoadError ? err.message : 'No se pudo abrir la foto')
      setStep('esquinas')
    } finally {
      setBusy(false)
    }
  }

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

  async function straighten() {
    if (!bitmap) return
    const c = Number(cols)
    const r = Number(rows)
    if (!Number.isInteger(c) || !Number.isInteger(r) || c < 1 || r < 1) {
      setError('Los huecos tienen que ser números enteros, 1 o más')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = buildRectification(corners as Quad, c, r, bitmap.width, bitmap.height)
      // El worker consume el bitmap: se le pasa una copia para poder volver atrás
      const blob = await rectifyInWorker(await cloneBitmap(bitmap), result.h, result.out)
      setRect(result)
      setRectified({ blob, url: URL.createObjectURL(blob) })
      setOutline([])
      setStep('contorno')
    } catch (err) {
      setError(err instanceof Error && err.message.includes('alineadas')
        ? 'Tres de los insertos están alineados. Vuelve atrás y elige 4 que formen un rectángulo.'
        : 'No se pudo enderezar la foto')
    } finally {
      setBusy(false)
    }
  }

  /** Detección automática de las presas dentro del contorno, y después el contorno de cada una */
  async function detect() {
    if (!rectified) return
    const run = ++detectionRun.current
    const stale = () => detectionRun.current !== run
    setStep('presas')
    setDetecting(true)
    setContourStatus(null)
    setDetectError(null)
    setDetected(null)
    let shapes: HoldShape[]
    try {
      shapes = (await detectHolds(rectified.blob, outline)).shapes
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
        const contoured = await contourHolds(rectified.blob, shapes, (done, total) => {
          if (!stale()) setContourStatus(`Contornos: ${done} de ${total}`)
        })
        if (stale()) return
        setDetected(contoured)
      } catch {
        if (stale()) return
        setDetectError('No se pudieron calcular los contornos; las presas quedan como elipses.')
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
      const offset = nextPanelOffset([...existingPanels, ...saved], {
        width_px: rect.out.w, height_px: rect.out.h, px_per_step: rect.pxPerStep, outline: outline as unknown as Panel['outline'],
      })
      const panel = await addPanel({
        versionId,
        image: rectified.blob,
        name: name.trim() || `Panel ${position}`,
        angleDeg: Number(angle) || 0,
        gridCols: Number(cols),
        gridRows: Number(rows),
        pxPerStep: rect.pxPerStep,
        widthPx: rect.out.w,
        heightPx: rect.out.h,
        outline,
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
      const savedNow = [...saved, panel]
      setSaved(savedNow)
      setBusy(false)
      await advance(savedNow)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el panel')
      setBusy(false)
    }
  }

  const progress = queue.length > 0 ? `Panel ${index + 1} de ${queue.length}` : null

  return (
    <section className="wizard">
      <header className="wizard-head">
        <h2>{step === 'fotos' ? 'Fotos de la pared' : `${progress} · ${STEP_TITLES[step]}`}</h2>
        <button type="button" className="link" onClick={() => (saved.length > 0 ? onDone(saved) : onCancel())}>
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
          <label className="file">
            Fotos de los paneles
            <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => choosePhotos(e.target.files)} />
          </label>
          {busy && <p className="muted" aria-busy="true">Abriendo la foto…</p>}
        </div>
      )}

      {step === 'esquinas' && bitmap && photoUrl && (
        <>
          <p className="wizard-hint">
            Toca 4 insertos que formen un rectángulo en la pared: 1 arriba-izquierda, 2 arriba-derecha, 3 abajo-derecha,
            4 abajo-izquierda. Solo sirven para corregir la perspectiva; el contorno del panel lo dibujarás después.
          </p>
          <ImagePointPicker imageUrl={photoUrl} width={bitmap.width} height={bitmap.height} points={corners}
            maxPoints={4} closed onAddPoint={(p) => setCorners((c) => [...c, p])} />
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setCorners((c) => c.slice(0, -1))} disabled={corners.length === 0}>
              Deshacer
            </button>
            <button type="button" onClick={() => { setError(null); setStep('huecos') }} disabled={corners.length < 4}>Siguiente</button>
          </div>
        </>
      )}

      {step === 'huecos' && (
        <div className="wizard-body narrow-inner">
          <p>¿Cuántos huecos de rejilla (de inserto a inserto) hay entre los puntos que has tocado?</p>
          <label>
            Huecos en horizontal
            <input inputMode="numeric" value={cols} onChange={(e) => setCols(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label>
            Huecos en vertical
            <input inputMode="numeric" value={rows} onChange={(e) => setRows(e.target.value.replace(/\D/g, ''))} />
          </label>
          <p className="muted">Cuéntalos haciendo zoom en la foto o en el muro. Sirven para que todos los paneles tengan la misma escala.</p>
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setStep('esquinas')}>Atrás</button>
            <button type="button" onClick={straighten} disabled={busy}>Enderezar</button>
          </div>
          {busy && <p className="muted" aria-busy="true">Enderezando la foto…</p>}
        </div>
      )}

      {step === 'contorno' && rect && rectified && (
        <>
          <p className="wizard-hint">
            Dibuja el contorno del panel tocando sus vértices en orden. Usa todos los puntos que haga falta: el panel no
            tiene por qué ser un rectángulo. Lo que quede fuera no se mostrará. ({outline.length} puntos)
          </p>
          <ImagePointPicker imageUrl={rectified.url} width={rect.out.w} height={rect.out.h} points={outline}
            closed onAddPoint={(p) => setOutline((o) => [...o, p])} />
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setOutline([...rect.cornersOut])}>Usar las 4 esquinas</button>
            <button type="button" className="secondary" onClick={() => setOutline((o) => o.slice(0, -1))} disabled={outline.length === 0}>
              Deshacer
            </button>
            <button type="button" className="secondary" onClick={() => setOutline([])} disabled={outline.length === 0}>Borrar contorno</button>
            <button type="button" onClick={detect} disabled={outline.length < 3}>Siguiente</button>
          </div>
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
            <WallViewer data={previewWall(rect, rectified.url, outline, detected ?? [])} roles={{}} showAllHolds imageUrl={() => rectified.url} />
          </div>
          {detectError && <p role="alert" className="error wizard-error">{detectError}</p>}
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setStep('contorno')} disabled={detecting}>Atrás</button>
            <button type="button" className="secondary" onClick={detect} disabled={detecting}>Repetir detección</button>
            <button type="button" onClick={() => setStep('datos')} disabled={detecting}>Seguir</button>
          </div>
        </>
      )}

      {step === 'datos' && (
        <div className="wizard-body narrow-inner">
          <label>
            Nombre del panel
            <input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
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
    </section>
  )
}

/** Pared provisional con un solo panel para previsualizar las presas detectadas */
function previewWall(rect: Rectification, url: string, outline: Point[], shapes: HoldShape[]): WallData {
  const panel: Panel = {
    id: 'vista-previa', version_id: '', position: 1, name: '', angle_deg: 0, image_path: url,
    width_px: rect.out.w, height_px: rect.out.h, grid_cols: 1, grid_rows: 1, px_per_step: rect.pxPerStep,
    outline: outline as unknown as Panel['outline'], offset_x: 0, offset_y: 0,
  }
  return {
    version: { id: '', name: 'Vista previa', created_at: '', published_at: null, is_active: false },
    panels: [panel],
    holds: shapes.map((shape, i) => ({ id: `det-${i}`, panelId: panel.id, kind: 'hold', shape })),
  }
}
