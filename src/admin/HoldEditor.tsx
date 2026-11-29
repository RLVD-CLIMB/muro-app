import { useMemo, useState } from 'react'
import type { HoldChanges } from '../data/adminApi.ts'
import { panelPlacement, type Hold, type Panel, type WallData } from '../data/walls.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { WallViewer } from '../wall/WallViewer.tsx'
import { NUDGE_UNITS } from './LayoutEditor.tsx'
import { diffHolds, moveHold, newHoldAt, panelAt, setHoldSize } from './holdEdits.ts'

type Props = {
  data: WallData
  imageUrl: (p: Panel) => string
  onSave: (changes: HoldChanges) => Promise<void>
  onClose: () => void
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * Editor de presas: tocar un hueco del panel crea una presa; tocar una presa la selecciona
 * para moverla, cambiar su tamaño y giro, marcarla como volumen o borrarla.
 * Los cambios se guardan juntos con "Guardar".
 */
export function HoldEditor({ data, imageUrl, onSave, onClose }: Props) {
  const [saved, setSaved] = useState<Hold[]>(data.holds)
  const [holds, setHolds] = useState<Hold[]>(data.holds)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [adding, setAdding] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const changes = useMemo(() => diffHolds(saved, holds), [saved, holds])
  const pending = changes.created.length + changes.updated.length + changes.deleted.length
  const selected = holds.find((h) => h.id === selectedId) ?? null
  const selectedPanel = selected ? data.panels.find((p) => p.id === selected.panelId) ?? null : null
  const scale = selectedPanel ? panelPlacement(selectedPanel).scale : 1

  function update(h: Hold) {
    setHolds((all) => all.map((x) => (x.id === h.id ? h : x)))
    setNotice(null)
  }

  function onTap(point: Point, hit: Hold | null) {
    setError(null)
    if (hit) {
      setSelectedId(hit.id)
      return
    }
    if (!adding) {
      setSelectedId(null)
      return
    }
    const panel = panelAt(point, data.panels)
    if (!panel) {
      setSelectedId(null)
      return
    }
    const h = newHoldAt(point, panel)
    setHolds((all) => [...all, h])
    setSelectedId(h.id)
    setNotice(null)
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

  function close() {
    if (pending > 0 && !window.confirm(`Tienes ${plural(pending, 'cambio', 'cambios')} sin guardar. ¿Salir igualmente?`)) return
    onClose()
  }

  const shape = selected?.shape
  return (
    <section className="wizard">
      <header className="wizard-head">
        <h2>Presas · {data.version.name}</h2>
        <button type="button" className="link" onClick={close}>Cerrar</button>
      </header>
      <div className="hold-toolbar">
        <span className="muted">{plural(holds.length, 'presa', 'presas')}</span>
        <button type="button" className={adding ? '' : 'secondary'} aria-pressed={adding} onClick={() => setAdding((a) => !a)}>
          Añadir presas
        </button>
      </div>
      <p className="wizard-hint">
        {adding ? 'Toca una presa sin contorno para añadirla. ' : ''}Toca un contorno para ajustarlo. Mantén el dedo para ver la lupa.
      </p>

      <div className="picker">
        <WallViewer
          data={{ ...data, holds }}
          roles={selected ? { [selected.id]: 'hand' } : {}}
          showAllHolds
          loupe
          imageUrl={imageUrl}
          onTap={onTap}
        />
      </div>

      {/* Hueco siempre reservado: si apareciera al seleccionar, el muro se encogería y el siguiente toque fallaría */}
      <div className="hold-controls">
        {!selected && <p className="muted">Toca un contorno para moverlo, cambiar su tamaño o borrarlo.</p>}
        {selected && (<>
          <p className="muted">Presa seleccionada{selectedPanel ? ` · ${selectedPanel.name}` : ''}</p>
          <div className="nudge" role="group" aria-label="Mover">
            <button type="button" className="secondary" aria-label="Mover a la izquierda" onClick={() => update(moveHold(selected, -NUDGE_UNITS, 0, scale))}>←</button>
            <button type="button" className="secondary" aria-label="Mover arriba" onClick={() => update(moveHold(selected, 0, -NUDGE_UNITS, scale))}>↑</button>
            <button type="button" className="secondary" aria-label="Mover abajo" onClick={() => update(moveHold(selected, 0, NUDGE_UNITS, scale))}>↓</button>
            <button type="button" className="secondary" aria-label="Mover a la derecha" onClick={() => update(moveHold(selected, NUDGE_UNITS, 0, scale))}>→</button>
          </div>
          {shape?.type === 'ellipse' && (
            <div className="sliders">
              <label>
                Ancho
                <input type="range" min={10} max={600} step={2} value={Math.round(shape.rx * 2 * scale)}
                  onChange={(e) => update(setHoldSize(selected, { widthUnits: Number(e.target.value), heightUnits: shape.ry * 2 * scale, rot: shape.rot }, scale))} />
              </label>
              <label>
                Alto
                <input type="range" min={10} max={600} step={2} value={Math.round(shape.ry * 2 * scale)}
                  onChange={(e) => update(setHoldSize(selected, { widthUnits: shape.rx * 2 * scale, heightUnits: Number(e.target.value), rot: shape.rot }, scale))} />
              </label>
              <label>
                Giro
                <input type="range" min={-90} max={90} step={5} value={shape.rot}
                  onChange={(e) => update(setHoldSize(selected, { widthUnits: shape.rx * 2 * scale, heightUnits: shape.ry * 2 * scale, rot: Number(e.target.value) }, scale))} />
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
              setHolds((all) => all.filter((h) => h.id !== selected.id))
              setSelectedId(null)
            }}>Borrar presa</button>
          </div>
        </>)}
      </div>

      <div className="wizard-actions">
        <button type="button" disabled={busy || pending === 0} onClick={save}>
          {pending === 0 ? 'Guardar' : `Guardar (${plural(pending, 'cambio', 'cambios')})`}
        </button>
      </div>
      {notice && <p role="status" className="wizard-error muted">{notice}</p>}
      {error && <p role="alert" className="error wizard-error">{error}</p>}
    </section>
  )
}
