import { TabBar } from '../ui/TabBar.tsx'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  createVersion, deletePanel, deleteVersion, deleteWall, findOrphanPhotos, listVersions, removeAllPhotos, publishVersion, saveHolds, setVersionActive,
  updatePanelOffsets, wallDeletionSummary, type VersionWithPanels, type WallDeletionSummary,
} from '../data/adminApi.ts'
import type { Hold, Panel, WallData } from '../data/walls.ts'
import { loadVersion, panelImageUrl } from '../data/wallsApi.ts'
import { HoldEditor } from './HoldEditor.tsx'
import { LayoutEditor } from './LayoutEditor.tsx'
import { PanelWizard } from './PanelWizard.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { nextPosition } from './rectification.ts'

function formatDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const READ_ONLY = 'no se podrán crear ni editar bloques, apuntar repeticiones ni corregir presas.'

function activationMessage(v: VersionWithPanels, otherActive: boolean): string {
  if (v.is_active) return `No quedará ninguna pared activa. En «${v.name}» ${READ_ONLY}`
  const message = `«${v.name}» será la pared actual. La de ahora, si hay, pasará a ser anterior.`
  return otherActive ? `${message} En la de ahora ${READ_ONLY}` : message
}

function photosLeftMessage(deleted: string, n: number): string {
  return `${deleted}, pero ${n === 1 ? '1 foto no se pudo' : `${n} fotos no se pudieron`} eliminar.`
}

type WallToDelete = { wall: VersionWithPanels; summary: WallDeletionSummary }

type DraftAction = { key: string; label: string; run: () => void }

/** Menú de acciones y, aparte, la papelera: borrar no se elige por descuido en la lista */
function WallActions({ name, actions, deleteLabel, onDelete, disabled }: {
  name: string; actions: DraftAction[]; deleteLabel: string; onDelete: () => void; disabled: boolean
}) {
  return (
    <div className="wall-actions">
      {actions.length > 0 && (
        <MenuSelect label={`Acciones de ${name}`} text="Acciones" chosen={[]}
          options={actions.map((x) => ({ value: x.key, label: x.label }))}
          onChange={([k]) => actions.find((x) => x.key === k)?.run()} />
      )}
      <button type="button" className="trash" aria-label={deleteLabel} disabled={disabled} onClick={onDelete}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
      </button>
    </div>
  )
}

export function VersionsPage() {
  const [versions, setVersions] = useState<VersionWithPanels[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [newName, setNewName] = useState('')
  const [addingTo, setAddingTo] = useState<VersionWithPanels | null>(null)
  const [arranging, setArranging] = useState<VersionWithPanels | null>(null)
  /** Presas del borrador que se coloca, para unir paneles por presas comunes; llegan después */
  const [arrangeHolds, setArrangeHolds] = useState<Hold[]>([])
  function openLayout(draft: VersionWithPanels) {
    setArranging(draft)
    setArrangeHolds([])
    Promise.resolve(loadVersion(draft.id)).then((d) => setArrangeHolds(d?.holds ?? [])).catch(() => {})
  }
  const [editingHolds, setEditingHolds] = useState<WallData | null>(null)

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
  const [confirmPublish, setConfirmPublish] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<WallToDelete | null>(null)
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
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
      return false
    } finally {
      setBusy(false)
      setConfirmPublish(null)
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

  /** Fotos que quedaron en Storage sin panel porque falló su borrado */
  async function cleanOrphans() {
    const paths = await findOrphanPhotos()
    if (paths.length === 0) return setNotice('No hay fotos sueltas.')
    if (!window.confirm(`Hay ${count(paths.length, 'foto', 'fotos')} sin pared. ¿${paths.length === 1 ? 'Borrarla' : 'Borrarlas'}?`)) return
    const left = await removeAllPhotos(paths)
    const done = count(paths.length - left, 'foto borrada', 'fotos borradas')
    setNotice(left > 0 ? `${done}; ${left} no se pudieron eliminar.` : `${done}.`)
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

  function confirmDeleteWall() {
    if (!deleting || busy) return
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

  if (arranging) {
    return (
      <main className="full">
        <LayoutEditor
          panels={arranging.panels}
          holds={arrangeHolds}
          imageUrl={panelImageUrl}
          busy={busy}
          onCancel={() => setArranging(null)}
          onSave={(offsets) => run(() => updatePanelOffsets(offsets)).then((ok) => { setArranging(null); return ok })}
        />
        {error && <p role="alert" className="error">{error}</p>}
      </main>
    )
  }

  /** Solo las que se pueden hacer ahora: el menú no enseña opciones apagadas */
  function draftActions(draft: VersionWithPanels): DraftAction[] {
    const n = draft.panels.length
    const all: (DraftAction | false)[] = [
      { key: 'caras', label: 'Añadir caras', run: () => setAddingTo(draft) },
      n > 0 && { key: 'presas', label: 'Marcar presas', run: () => openHoldEditor(draft.id) },
      n > 1 && { key: 'colocar', label: 'Colocar paneles', run: () => openLayout(draft) },
      n > 0 && { key: 'publicar', label: 'Publicar', run: () => setConfirmPublish(draft.id) },
    ]
    return busy ? [] : all.filter((x): x is DraftAction => x !== false)
  }
  const drafts = versions?.filter((v) => !v.published_at) ?? []
  const published = versions?.filter((v) => v.published_at) ?? []

  return (
    <main className="narrow">
      <p><Link to="/admin">← Administración</Link></p>
      <h1>Paredes</h1>
      {versions === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}

      {versions !== null && (
        <section className="card" aria-labelledby="nueva-titulo">
          <h2 id="nueva-titulo">Pared nueva</h2>
          <p className="muted">Cuando cambien las presas, crea una pared nueva, sube sus fotos y publícala. Puedes tener varias en preparación y publicarlas de una en una.</p>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (newName.trim()) run(async () => { await createVersion(newName); setNewName('') }) }}>
            <label>
              Nombre de la pared nueva
              <input required maxLength={60} placeholder="Ej. Muro de enero" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </label>
            <button type="submit" disabled={busy}>Crear pared nueva</button>
          </form>
        </section>
      )}

      {drafts.map((draft) => (
        <section key={draft.id} aria-labelledby={`borrador-${draft.id}`} className="card">
          <h2 id={`borrador-${draft.id}`}>{drafts.length === 1 ? 'Pared en preparación' : `Borrador «${draft.name}»`}</h2>
          {drafts.length === 1 && <p><strong>{draft.name}</strong></p>}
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
          <WallActions name={draft.name} actions={draftActions(draft)} disabled={busy}
            deleteLabel={`Borrar el borrador ${draft.name}`}
            onDelete={() => { if (window.confirm(`¿Borrar el borrador «${draft.name}» y sus paneles? No se puede deshacer.`)) run(() => removeDraft(draft.id)) }} />
          {confirmPublish === draft.id && (
            <div className="confirm">
              <p>
                Al publicar, <strong>{draft.name}</strong> será la pared actual y la de ahora, si hay, pasará a ser anterior
                (sus bloques se podrán consultar, pero no añadir nada).
              </p>
              <div className="row">
                <button type="button" disabled={busy} onClick={() => run(() => publishVersion(draft.id))}>Sí, publicar</button>
                <button type="button" className="secondary" onClick={() => setConfirmPublish(null)}>Cancelar</button>
              </div>
            </div>
          )}
        </section>
      ))}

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
                  <WallActions name={v.name} disabled={busy} deleteLabel={`Borrar el muro ${v.name}`} onDelete={() => askDeleteWall(v)}
                    actions={v.is_active && !busy ? [
                      { key: 'caras', label: 'Añadir caras', run: () => setAddingTo(v) },
                      { key: 'presas', label: 'Corregir presas', run: () => openHoldEditor(v.id) },
                      v.panels.length > 1 && { key: 'colocar', label: 'Colocar paneles', run: () => openLayout(v) },
                    ].filter((x): x is DraftAction => x !== false) : []} />
                </div>
                <button type="button" role="switch" className="switch" aria-checked={v.is_active} aria-label={`Activa: ${v.name}`}
                  disabled={busy} onClick={() => toggleActive(v)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" className="link" disabled={busy} onClick={() => run(cleanOrphans)}>Buscar fotos sueltas</button>

      {notice && <p role="alert" className="error">{notice}</p>}
      {error && !deleting && <p role="alert" className="error">{error}</p>}

      {deleting && (
        <Sheet title={`¿Borrar «${deleting.wall.name}»?`} onClose={closeDeleteSheet}>
          <p>
            Se borrarán para siempre {count(deleting.summary.problems, 'bloque', 'bloques')} (de ellos,{' '}
            {count(deleting.summary.drafts, 'borrador', 'borradores')}, también de otras personas) y{' '}
            {count(deleting.summary.ascents, 'repetición', 'repeticiones')}.
          </p>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="secondary danger" disabled={busy} onClick={confirmDeleteWall}>Aceptar</button>
            <button type="button" className="link" disabled={busy} onClick={closeDeleteSheet}>Cancelar</button>
          </div>
        </Sheet>
      )}
      <TabBar />
    </main>
  )
}
