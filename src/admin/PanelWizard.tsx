import { useState } from 'react'
import { addPanel } from '../data/adminApi.ts'
import type { Panel } from '../data/walls.ts'
import type { Point, Quad } from '../lib/geometry/homography.ts'
import { bitmapToUrl, cloneBitmap, ImageLoadError, loadImageForRectify } from '../lib/image/load.ts'
import { rectifyInWorker } from '../lib/image/rectify.ts'
import { ImagePointPicker } from './ImagePointPicker.tsx'
import { nextPanelOffset } from './layout.ts'
import { buildRectification, type Rectification } from './rectification.ts'

type Step = 'foto' | 'esquinas' | 'huecos' | 'contorno' | 'datos'

type Props = {
  versionId: string
  position: number
  /** Paneles que ya tiene la pared: el nuevo se coloca a su derecha */
  existingPanels?: Panel[]
  onDone: (panel: Panel) => void
  onCancel: () => void
}

const STEP_TITLES: Record<Step, string> = {
  foto: '1 · Foto del panel',
  esquinas: '2 · Insertos de referencia',
  huecos: '3 · Huecos de rejilla',
  contorno: '4 · Contorno del panel',
  datos: '5 · Nombre y ángulo',
}

export function PhotoGuide() {
  return (
    <ul className="guide">
      <li>Usa el objetivo normal (1x): el 0.5x deforma los bordes.</li>
      <li>Ponte de frente al centro del panel, lo más lejos posible, con el móvil paralelo a la pared.</li>
      <li>Sin flash y sin gente delante. Que se vean insertos cerca de las 4 esquinas.</li>
    </ul>
  )
}

export function PanelWizard({ versionId, position, existingPanels = [], onDone, onCancel }: Props) {
  const [step, setStep] = useState<Step>('foto')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [corners, setCorners] = useState<Point[]>([])
  const [cols, setCols] = useState('10')
  const [rows, setRows] = useState('10')
  const [rect, setRect] = useState<Rectification | null>(null)
  const [rectified, setRectified] = useState<{ blob: Blob; url: string } | null>(null)
  const [outline, setOutline] = useState<Point[]>([])
  const [name, setName] = useState(`Panel ${position}`)
  const [angle, setAngle] = useState('0')

  async function choosePhoto(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const bmp = await loadImageForRectify(file)
      setBitmap(bmp)
      setPhotoUrl(await bitmapToUrl(bmp))
      setCorners([])
      setStep('esquinas')
    } catch (err) {
      setError(err instanceof ImageLoadError ? err.message : 'No se pudo abrir la foto')
    } finally {
      setBusy(false)
    }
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

  async function save() {
    if (!rect || !rectified) return
    setBusy(true)
    setError(null)
    try {
      const offset = nextPanelOffset(existingPanels, {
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
      onDone(panel)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el panel')
      setBusy(false)
    }
  }

  return (
    <section className="wizard">
      <header className="wizard-head">
        <h2>{STEP_TITLES[step]}</h2>
        <button type="button" className="link" onClick={onCancel}>Cancelar</button>
      </header>

      {step === 'foto' && (
        <div className="wizard-body narrow-inner">
          <PhotoGuide />
          <label className="file">
            Foto del panel
            <input type="file" accept="image/*" disabled={busy} onChange={(e) => choosePhoto(e.target.files?.[0])} />
          </label>
          {busy && <p className="muted" aria-busy="true">Abriendo la foto…</p>}
        </div>
      )}

      {step === 'esquinas' && bitmap && photoUrl && (
        <>
          <p className="wizard-hint">
            Toca 4 insertos que formen un rectángulo en la pared, cerca de las esquinas: 1 arriba-izquierda,
            2 arriba-derecha, 3 abajo-derecha, 4 abajo-izquierda. Pellizca para hacer zoom.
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
            Dibuja el contorno del panel tocando sus vértices en orden. Lo de fuera no se mostrará.
          </p>
          <ImagePointPicker imageUrl={rectified.url} width={rect.out.w} height={rect.out.h} points={outline}
            closed onAddPoint={(p) => setOutline((o) => [...o, p])} />
          <div className="wizard-actions">
            <button type="button" className="secondary" onClick={() => setOutline([...rect.cornersOut])}>Usar las 4 esquinas</button>
            <button type="button" className="secondary" onClick={() => setOutline((o) => o.slice(0, -1))} disabled={outline.length === 0}>
              Deshacer
            </button>
            <button type="button" onClick={() => setStep('datos')} disabled={outline.length < 3}>Siguiente</button>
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
            <button type="button" className="secondary" onClick={() => setStep('contorno')}>Atrás</button>
            <button type="button" onClick={save} disabled={busy}>Guardar panel</button>
          </div>
          {busy && <p className="muted" aria-busy="true">Subiendo…</p>}
        </div>
      )}

      {error && <p role="alert" className="error wizard-error">{error}</p>}
    </section>
  )
}
