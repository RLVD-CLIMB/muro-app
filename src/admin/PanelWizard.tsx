import { useEffect, useMemo, useRef, useState } from 'react'
import { addPanel, saveHolds } from '../data/adminApi.ts'
import { resolvePanels, solveJoint, type Joint, type Seam } from '../data/joint.ts'
import { type Panel, type WallData } from '../data/walls.ts'
import type { Point, Quad } from '../lib/geometry/homography.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { detectHolds } from '../lib/detect/detectHolds.ts'
import { contourHolds } from '../lib/detect/segmentHolds.ts'
import { bitmapToUrl, cloneBitmap, ImageLoadError, loadImageForRectify } from '../lib/image/load.ts'
import { rectifyInWorker } from '../lib/image/rectify.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { ImagePointPicker } from './ImagePointPicker.tsx'
import { panelImageUrl } from '../data/wallsApi.ts'
import { nextPanelOffset } from './layout.ts'
import { buildRectification, gridFromHoles, type Rectification } from './rectification.ts'
import { SEPARATE_GAP } from './seam.ts'
import { snapToInsert } from './snapInsert.ts'

type Step = 'fotos' | 'contorno' | 'esquinas' | 'huecos' | 'union' | 'presas' | 'datos'

type Props = {
  versionId: string
  /** Posición del primer panel que se añada (los siguientes, detrás) */
  startPosition: number
  /** Paneles que ya tiene la pared: los nuevos se unen al último o se colocan a su derecha */
  existingPanels?: Panel[]
  /** Al terminar la cola, con los paneles guardados */
  onDone: (saved: Panel[]) => void
  onCancel: () => void
}

const STEP_TITLES: Record<Exclude<Step, 'fotos'>, string> = {
  esquinas: 'Insertos de referencia',
  huecos: 'Agujeros de referencia',
  contorno: 'Contorno del panel',
  union: 'Unir con el panel anterior',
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
  /** Tres agujeros de la rejilla: uno, el 2.º a su derecha y el 2.º por debajo */
  const [holes, setHoles] = useState<Point[]>([])
  const [rect, setRect] = useState<Rectification | null>(null)
  const [rectified, setRectified] = useState<{ blob: Blob; url: string } | null>(null)
  /** Contorno de la cara, en px de la foto original */
  const [outline, setOutline] = useState<Point[]>([])
  /** Foto ya enderezada, a la espera de decidir si se une a la anterior */
  const [base, setBase] = useState<{ rect: Rectification; blob: Blob; url: string } | null>(null)
  /** Contorno definitivo, en px de la imagen que se guarda */
  const [panelOutlineShape, setPanelOutline] = useState<Point[]>([])
  const [joint, setJoint] = useState<Joint | null>(null)
  const [seamPrev, setSeamPrev] = useState<Point[]>([])
  const [seamNext, setSeamNext] = useState<Point[]>([])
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
  const previous = resolvePanels([...existingPanels, ...saved]).at(-1)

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
    setHoles([])
    setOutline([])
    setRect(null)
    setRectified(null)
    setBase(null)
    setPanelOutline([])
    setJoint(null)
    setSeamPrev([])
    setSeamNext([])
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

  /** Medida del rectángulo de los insertos, en huecos de rejilla */
  const grid = corners.length === 4 && holes.length === 3
    ? gridFromHoles(corners as Quad, holes as [Point, Point, Point])
    : null

  // El worker consume el bitmap: se le pasa una copia para poder volver atrás
  async function render(r: Rectification) {
    const blob = await rectifyInWorker(await cloneBitmap(bitmap!), r.h, r.out)
    return { blob, url: URL.createObjectURL(blob) }
  }

  function fail(err: unknown) {
    const message = err instanceof Error ? err.message : ''
    setError(message.includes('alineadas')
      ? 'Tres de los insertos están alineados. Vuelve atrás y elige 4 que formen un rectángulo.'
      : message.includes('horizonte')
        ? 'El contorno llega demasiado lejos para esos insertos. Elige un rectángulo más grande o ajusta el contorno.'
        : 'No se pudo enderezar la foto')
  }

  async function straighten() {
    if (!bitmap) return
    if (!grid) {
      setError('Los puntos no cuadran: el 2 va a la derecha del 1 y el 3, por debajo')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = buildRectification(corners as Quad, grid.cols, grid.rows, bitmap.width, bitmap.height, outline)
      const image = await render(result)
      setBase({ rect: result, ...image })
      if (previous) {
        // Sin propuesta: solo quien conoce el muro sabe qué está a la misma altura
        setSeamPrev([])
        setSeamNext([])
        setStep('union')
      } else accept(result, image, result.outlineOut, null)
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  /** Une la cara a la anterior por la arista marcada. Las fotos no cambian: solo cómo se dibuja. */
  function join() {
    if (!base || !previous) return
    const marked: Joint = { prev: seamPrev as Seam, next: seamNext as Seam }
    const probe = { px_per_step: base.rect.pxPerStep, outline: base.rect.outlineOut as unknown as Panel['outline'] } as Panel
    const solved = solveJoint(previous, probe, marked)
    if (!solved) {
      setError('No se pueden unir: revisa el contorno de las dos caras en el lado que comparten')
      return
    }
    setError(null)
    accept(base.rect, base, base.rect.outlineOut, marked)
  }

  /** Fija la imagen y el contorno definitivos y busca las presas */
  function accept(r: Rectification, image: { blob: Blob; url: string }, shape: Point[], marked: Joint | null) {
    setRect(r)
    setRectified(image)
    setPanelOutline(shape)
    setJoint(marked)
    detect(image.blob, shape)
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
    let shapes: HoldShape[]
    try {
      shapes = (await detectHolds(image, shape)).shapes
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
      const offset = nextPanelOffset(resolvePanels([...existingPanels, ...saved]), {
        width_px: rect.out.w, height_px: rect.out.h, px_per_step: rect.pxPerStep, outline: panelOutlineShape as unknown as Panel['outline'],
      })
      // Las caras separadas dejan un hueco con la anterior; las unidas se colocan solas
      if (previous && !joint) offset.offsetX += SEPARATE_GAP
      const panel = await addPanel({
        versionId,
        image: rectified.blob,
        name: name.trim() || `Panel ${position}`,
        angleDeg: Number(angle) || 0,
        // Orientativo: la escala exacta va en px_per_step
        gridCols: Math.max(1, Math.round(grid!.cols)),
        gridRows: Math.max(1, Math.round(grid!.rows)),
        pxPerStep: rect.pxPerStep,
        widthPx: rect.out.w,
        heightPx: rect.out.h,
        outline: panelOutlineShape,
        joint,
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
            <button type="button" onClick={() => setStep('esquinas')} disabled={outline.length < 3}>Siguiente</button>
          </div>
        </>
      )}

      {step === 'esquinas' && bitmap && photoUrl && (
        <>
          <p className="wizard-hint">
            Toca 4 insertos que formen un rectángulo en la pared: 1 arriba-izquierda, 2 arriba-derecha, 3 abajo-derecha,
            4 abajo-izquierda. Cada punto se pega al inserto; arrástralo para afinar. Solo sirven para enderezar: no recortan nada.
          </p>
          <ImagePointPicker key="esquinas" imageUrl={photoUrl} width={bitmap.width} height={bitmap.height} points={corners}
            maxPoints={4} closed onAddPoint={(p) => setCorners((c) => [...c, snapToInsert(bitmap, p)])}
            onMovePoint={(i, p) => setCorners((c) => c.map((q, j) => (j === i ? p : q)))}
            onDropPoint={(i) => setCorners((c) => c.map((q, j) => (j === i ? snapToInsert(bitmap, q) : q)))} />
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setStep('contorno')}>Atrás</button>
            <button type="button" className="secondary" onClick={() => setCorners((c) => c.slice(0, -1))} disabled={corners.length === 0}>
              Deshacer
            </button>
            <button type="button" onClick={() => { setError(null); setStep('huecos') }} disabled={corners.length < 4}>Siguiente</button>
          </div>
        </>
      )}

      {step === 'huecos' && bitmap && photoUrl && (
        <>
          <p className="wizard-hint">
            Toca 3 agujeros de la rejilla de tornillos: <strong>1</strong>, uno cualquiera; <strong>2</strong>, el 2.º a
            su derecha; <strong>3</strong>, el 2.º por debajo del 1 (cuenta 2 saltos: se salta uno, que puede estar tapado). Así la
            app sabe las medidas reales de la cara.
          </p>
          <ImagePointPicker key="huecos" imageUrl={photoUrl} width={bitmap.width} height={bitmap.height} points={holes}
            maxPoints={3} onAddPoint={(p) => setHoles((v) => [...v, snapToInsert(bitmap, p)])}
            onMovePoint={(i, p) => setHoles((v) => v.map((q, j) => (j === i ? p : q)))}
            onDropPoint={(i) => setHoles((v) => v.map((q, j) => (j === i ? snapToInsert(bitmap, q) : q)))} />
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setStep('esquinas')}>Atrás</button>
            <button type="button" className="secondary" onClick={() => setHoles((v) => v.slice(0, -1))} disabled={holes.length === 0}>Deshacer</button>
            <button type="button" onClick={straighten} disabled={busy || holes.length < 3}>Enderezar</button>
          </div>
          {busy && <p className="muted" aria-busy="true">Enderezando la foto…</p>}
        </>
      )}

      {step === 'union' && base && previous && (
        <>
          <p className="wizard-hint">
            Izquierda, el panel anterior; derecha, el nuevo. Busca algo cerca de la arista en cada cara que en la pared
            esté a la misma altura y tócalo en las dos fotos. Si las caras no deben verse pegadas, elige «Separadas».
          </p>
          <div className="seam-pickers">
            <ImagePointPicker imageUrl={panelImageUrl(previous)} width={previous.width_px} height={previous.height_px}
              points={seamPrev} maxPoints={1} onAddPoint={(p) => setSeamPrev((v) => [...v, p])}
              onMovePoint={(i, p) => setSeamPrev((v) => v.map((q, j) => (j === i ? p : q)))} />
            <ImagePointPicker imageUrl={base.url} width={base.rect.out.w} height={base.rect.out.h}
              points={seamNext} maxPoints={1} onAddPoint={(p) => setSeamNext((v) => [...v, p])}
              onMovePoint={(i, p) => setSeamNext((v) => v.map((q, j) => (j === i ? p : q)))} />
          </div>
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setStep('huecos')}>Atrás</button>
            <button type="button" className="secondary" onClick={() => { setSeamPrev([]); setSeamNext([]) }}>Borrar puntos</button>
            <button type="button" className="secondary" onClick={() => accept(base.rect, base, base.rect.outlineOut, null)}>Separadas</button>
            <button type="button" onClick={join} disabled={seamPrev.length < 1 || seamNext.length < 1}>Unidas</button>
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
            <WallViewer data={previewWall(rect, rectified.url, panelOutlineShape, detected ?? [])} roles={{}} showAllHolds imageUrl={() => rectified.url} />
          </div>
          {detectError && <p role="alert" className="error wizard-error">{detectError}</p>}
          <div className="wizard-actions">
            <button type="button" className="secondary" disabled={detecting}
              onClick={() => setStep(previous ? 'union' : 'huecos')}>Atrás</button>
            <button type="button" className="secondary" onClick={() => detect(rectified.blob, panelOutlineShape)} disabled={detecting}>Repetir detección</button>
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
