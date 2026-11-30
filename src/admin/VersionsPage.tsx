import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  createVersion, deletePanel, deleteVersion, deleteWall, listVersions, publishVersion, saveHolds, setVersionActive,
  updatePanelOffsets, updatePanelJoints, wallDeletionSummary, type VersionWithPanels, type WallDeletionSummary,
} from '../data/adminApi.ts'
import type { Panel, WallData } from '../data/walls.ts'
import { loadVersion, panelImageUrl } from '../data/wallsApi.ts'
import { HoldEditor } from './HoldEditor.tsx'
import { JoinEditor } from './JoinEditor.tsx'
import { LayoutEditor } from './LayoutEditor.tsx'
import { PanelWizard } from './PanelWizard.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { nextPosition } from './rectification.ts'

function formatDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const READ_ONLY = 'no se podrán crear ni editar bloques, apuntar repeticiones ni corregir presas.'

function activationMessage(v: VersionWithPanels, otherActive: boolean): string {
  if (v.is_active) return `No quedará ninguna pared activa. En «${v.name}» ${READ_ONLY}`
  const message = `«${v.name}» será la pared actual. La de ahora, si hay, pasará a Paredes Anteriores.`
  return otherActive ? `${message} En la de ahora ${READ_ONLY}` : message
}

function photosLeftMessage(deleted: string, n: number): string {
  return `${deleted}, pero ${n === 1 ? '1 foto no se pudo' : `${n} fotos no se pudieron`} eliminar.`
}

/** Para comparar el nombre escrito: el teclado del móvil cambia las comillas rectas por tipográficas */
const straightQuotes = (s: string) => s.replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″«»]/g, '"')
const sameName = (typed: string, name: string) => straightQuotes(typed) === straightQuotes(name)

type WallToDelete = { wall: VersionWithPanels; summary: WallDeletionSummary }

export function VersionsPage() {
  const [versions, setVersions] = useState<VersionWithPanels[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [newName, setNewName] = useState('')
  const [addingTo, setAddingTo] = useState<VersionWithPanels | null>(null)
  const [arranging, setArranging] = useState<VersionWithPanels | null>(null)
  const [editingHolds, setEditingHolds] = useState<WallData | null>(null)
  const [joining, setJoining] = useState<VersionWithPanels | null>(null)

  async function openHoldEditor(versionId: string) {
    setBusy(true)
    setError(null)
    try {
      const data = await loadVersion(versionId)
      if (data) setEditingHolds(data)
    } catch {
      setError('No se pudieron cargar las presas')
    } finally {
      setBusy(false)
    }
  }
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [deleting, setDeleting] = useState<WallToDelete | null>(null)
  const [typedName, setTypedName] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setVersions(await listVersions())
    } catch {
      setError('No se pudieron cargar las paredes')
    }
  }, [])

  useEffect(() => {
    // Carga inicial desde la base de datos
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()
  }, [reload])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await action()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
      setConfirmPublish(false)
    }
  }

  async function removePanel(panel: Panel) {
    const { photosLeft } = await deletePanel(panel)
    if (photosLeft > 0) setNotice('Panel borrado, pero su foto no se pudo eliminar.')
  }

  async function removeDraft(id: string) {
    const { photosLeft } = await deleteVersion(id)
    if (photosLeft > 0) setNotice(photosLeftMessage('Borrador borrado', photosLeft))
  }

  function toggleActive(v: VersionWithPanels) {
    const otherActive = !!versions?.some((o) => o.is_active && o.id !== v.id)
    if (window.confirm(activationMessage(v, otherActive))) run(() => setVersionActive(v.id, !v.is_active))
  }

  // El recuento se pide antes de abrir la hoja: sin saber qué se pierde no se ofrece borrar
  async function askDeleteWall(wall: VersionWithPanels) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const summary = await wallDeletionSummary(wall.id)
      setTypedName('')
      setDeleting({ wall, summary })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  function closeDeleteSheet() {
    if (busy) return
    setDeleting(null)
    setError(null)
  }

  function confirmDeleteWall(e: FormEvent) {
    e.preventDefault()
    if (!deleting || busy || !sameName(typedName, deleting.wall.name)) return
    const { id } = deleting.wall
    run(async () => {
      const { photosLeft } = await deleteWall(id)
      setDeleting(null)
      if (photosLeft > 0) setNotice(photosLeftMessage('Muro borrado', photosLeft))
    })
  }

  if (addingTo) {
    return (
      <main className="full">
        <PanelWizard
          versionId={addingTo.id}
          startPosition={nextPosition(addingTo.panels)}
          existingPanels={addingTo.panels}
          onDone={() => { setAddingTo(null); reload() }}
          onCancel={() => setAddingTo(null)}
        />
      </main>
    )
  }

  if (editingHolds) {
    return (
      <main className="full">
        <HoldEditor data={editingHolds} imageUrl={panelImageUrl} onSave={saveHolds}
          onClose={() => { setEditingHolds(null); reload() }} />
      </main>
    )
  }

  if (joining) {
    return (
      <main className="full">
        <JoinEditor panels={joining.panels} imageUrl={panelImageUrl} busy={busy} onCancel={() => setJoining(null)}
          onSave={(changes) => run(() => updatePanelJoints(changes)).then(() => setJoining(null))} />
        {error && <p role="alert" className="error">{error}</p>}
      </main>
    )
  }

  if (arranging) {
    return (
      <main className="full">
        <LayoutEditor
          panels={arranging.panels}
          imageUrl={panelImageUrl}
          busy={busy}
          onCancel={() => setArranging(null)}
          onSave={(offsets) => run(() => updatePanelOffsets(offsets)).then(() => setArranging(null))}
        />
        {error && <p role="alert" className="error">{error}</p>}
      </main>
    )
  }

  const draft = versions?.find((v) => !v.published_at) ?? null
  const published = versions?.filter((v) => v.published_at) ?? []

  return (
    <main className="narrow">
      <p><Link to="/">← Volver al muro</Link></p>
      <h1>Administración</h1>
      {versions === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}

      {draft ? (
        <section aria-labelledby="borrador-titulo" className="card">
          <h2 id="borrador-titulo">Pared en preparación</h2>
          <p><strong>{draft.name}</strong></p>
          {draft.panels.length === 0 && <p className="muted">Aún no tiene paneles. Añade una foto por cada cara del muro.</p>}
          <ul className="panel-list">
            {draft.panels.map((p) => (
              <li key={p.id}>
                <img src={panelImageUrl(p)} alt={p.name} />
                <span>{p.position}. {p.name}</span>
                <button type="button" className="link danger" disabled={busy} aria-label={`Borrar panel ${p.name}`}
                  onClick={() => { if (window.confirm(`¿Borrar el panel "${p.name}"?`)) run(() => removePanel(p as Panel)) }}>
                  Borrar
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <button type="button" disabled={busy} onClick={() => setAddingTo(draft)}>Añadir paneles</button>
            {draft.panels.length >= 1 && (
              <button type="button" className="secondary" disabled={busy} onClick={() => openHoldEditor(draft.id)}>Marcar presas</button>
            )}
            {draft.panels.length >= 2 && (
              <button type="button" className="secondary" disabled={busy} onClick={() => setJoining(draft)}>Corregir unión</button>
            )}
            {/* Las caras unidas se colocan solas: arrastrarlas no tendría efecto */}
            {draft.panels.length >= 2 && !draft.panels.some((p) => p.joint) && (
              <button type="button" className="secondary" disabled={busy} onClick={() => setArranging(draft)}>Colocar paneles</button>
            )}
            <button type="button" className="secondary" disabled={busy || draft.panels.length === 0} onClick={() => setConfirmPublish(true)}>
              Publicar
            </button>
          </div>
          {confirmPublish && (
            <div className="confirm">
              <p>
                Al publicar, <strong>{draft.name}</strong> será la pared actual y la de ahora, si hay, pasará a Paredes Anteriores
                (sus bloques se podrán consultar, pero no añadir nada).
              </p>
              <div className="row">
                <button type="button" disabled={busy} onClick={() => run(() => publishVersion(draft.id))}>Sí, publicar</button>
                <button type="button" className="secondary" onClick={() => setConfirmPublish(false)}>Cancelar</button>
              </div>
            </div>
          )}
          <button type="button" className="link danger" disabled={busy}
            onClick={() => { if (window.confirm(`¿Borrar el borrador "${draft.name}" y sus paneles?`)) run(() => removeDraft(draft.id)) }}>
            Borrar este borrador
          </button>
        </section>
      ) : versions !== null && (
        <section className="card" aria-labelledby="nueva-titulo">
          <h2 id="nueva-titulo">Pared nueva</h2>
          <p className="muted">Cuando cambien las presas, crea una pared nueva, sube sus fotos y publícala.</p>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (newName.trim()) run(() => createVersion(newName)) }}>
            <label>
              Nombre de la pared nueva
              <input required maxLength={60} placeholder="Ej. Muro de enero" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </label>
            <button type="submit" disabled={busy}>Crear pared nueva</button>
          </form>
        </section>
      )}

      {published.length > 0 && (
        <section aria-labelledby="publicadas-titulo">
          <h2 id="publicadas-titulo">Paredes publicadas</h2>
          <ul className="version-list">
            {published.map((v) => (
              <li key={v.id}>
                {v.panels[0] && <img src={panelImageUrl(v.panels[0])} alt="" />}
                <div className="version-info">
                  <strong>{v.name}</strong> {v.is_active && <span className="badge">Actual</span>}
                  <div className="muted">Publicada el {formatDate(v.published_at)} · {count(v.panels.length, 'panel', 'paneles')}</div>
                  <div className="version-actions">
                    {v.is_active && (
                      <button type="button" className="link" disabled={busy} onClick={() => openHoldEditor(v.id)}>Corregir presas</button>
                    )}
                    {v.is_active && v.panels.length >= 2 && (
                      <button type="button" className="link" disabled={busy} onClick={() => setJoining(v)}>Corregir unión</button>
                    )}
                    <button type="button" className="link danger" disabled={busy} onClick={() => askDeleteWall(v)}>Borrar muro</button>
                  </div>
                </div>
                <button type="button" role="switch" className="switch" aria-checked={v.is_active} aria-label={`Activa: ${v.name}`}
                  disabled={busy} onClick={() => toggleActive(v)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {notice && <p role="alert" className="error">{notice}</p>}
      {error && !deleting && <p role="alert" className="error">{error}</p>}

      {deleting && (
        <Sheet title={`Borrar «${deleting.wall.name}»`} onClose={closeDeleteSheet}>
          <form className="sheet-form" onSubmit={confirmDeleteWall}>
            <p>
              Se borrarán para siempre {count(deleting.summary.problems, 'bloque', 'bloques')} (de ellos,{' '}
              {count(deleting.summary.drafts, 'borrador', 'borradores')}, también de otras personas) y{' '}
              {count(deleting.summary.ascents, 'repetición', 'repeticiones')}.
            </p>
            <label>
              Escribe el nombre del muro
              <input autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={deleting.wall.name}
                value={typedName} onChange={(e) => setTypedName(e.target.value)} />
            </label>
            {error && <p role="alert" className="error">{error}</p>}
            <button type="submit" className="secondary danger" disabled={busy || !sameName(typedName, deleting.wall.name)}>
              Borrar para siempre
            </button>
            <button type="button" className="link" disabled={busy} onClick={closeDeleteSheet}>Cancelar</button>
          </form>
        </Sheet>
      )}
    </main>
  )
}
