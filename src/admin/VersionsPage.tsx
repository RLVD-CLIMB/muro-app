import { BackLink } from '../ui/BackLink.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import {
  createVersion, deletePanel, deleteVersion, deleteWall, listVersions, publishVersion, saveHolds, setVersionActive,
  updatePanelOffsets, wallDeletionSummary, type VersionWithPanels, type WallDeletionSummary,
} from '../data/adminApi.ts'
import { listSites, listWallCodes, renameWall, rotateWallCode, updateSite, type Site } from '../data/sites.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { NameSheet } from './NameSheet.tsx'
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
  const { siteId = '' } = useParams()
  const owner = Boolean(useAuth().profile?.is_owner)
  const [site, setSite] = useState<Site | null>(null)
  const [codes, setCodes] = useState<ReadonlyMap<string, string>>(new Map())
  const [renaming, setRenaming] = useState<{ title: string; name: string; save: (name: string) => Promise<void> } | null>(null)
  /** Activar habiendo otra activa: se pregunta si la sustituye */
  const [activating, setActivating] = useState<VersionWithPanels | null>(null)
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
      const [all, sites, found] = await Promise.all([listVersions(), listSites(), listWallCodes()])
      setCodes(new Map(found.map((c) => [c.version_id, c.code])))
      setVersions(all.filter((v) => v.site_id === siteId))
      setSite(sites.find((s) => s.id === siteId) ?? null)
    } catch {
      setError('No se pudieron cargar las paredes')
    }
  }, [siteId])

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

  const others = (v: VersionWithPanels) => versions?.filter((o) => o.is_active && o.id !== v.id) ?? []

  function toggleActive(v: VersionWithPanels) {
    if (v.is_active) {
      const alone = others(v).length ? '' : 'No quedará ninguna pared activa. '
      if (window.confirm(`${alone}En «${v.name}» ${READ_ONLY}`)) run(() => setVersionActive(v.id, false))
    } else if (others(v).length) setActivating(v)
    else if (window.confirm(`«${v.name}» quedará activa.`)) run(() => setVersionActive(v.id, true))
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
    <main className="narrow walls-admin">
      <div className="nav-top"><BackLink to="/admin/paredes" label="Sitios y paredes" /></div>
      <div className="title-row">
        <h1>{site?.name ?? 'Paredes'}</h1>
        {site && <button type="button" className="icon-btn pencil-btn" aria-label="Renombrar" onClick={() => setRenaming({ title: 'Nombre del sitio', name: site.name, save: (name) => updateSite(site.id, { name }) })}>✎</button>}
      </div>
      {site && (
        <>
          <p className="muted site-kind">{site.kind === 'calle' ? 'Muro callejero' : 'Rocódromo'}</p>
          <div className="card vis-card">
          <p className="fieldlbl">Quién puede verlo</p>
          <div className="seg" role="group" aria-label="Quién puede verlo">
            <button type="button" disabled={busy} aria-pressed={!site.is_private} onClick={() => run(() => updateSite(site.id, { is_private: false }))}>Público</button>
            <button type="button" disabled={busy} aria-pressed={site.is_private} onClick={() => run(() => updateSite(site.id, { is_private: true }))}>🔒 Privado</button>
          </div>
          <p className="muted">{site.is_private ? 'Privado: hace falta la Básica y el código de cada pared.' : 'Público: cualquiera con cuenta lo ve sin código.'}</p>
          </div>
          {site.status !== 'aprobado' && (
            <div className="card">
              <p className="muted">En revisión: todavía no lo ve nadie más.</p>
              {owner && <button type="button" disabled={busy} onClick={() => run(() => updateSite(site.id, { status: 'aprobado' }))}>Aprobar</button>}
            </div>
          )}
        </>
      )}
      {versions === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}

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
              {others(draft).length === 0 ? <p>Al publicar, <strong>{draft.name}</strong> quedará activa.</p> : (
                <p>
                  ¿<strong>{draft.name}</strong> sustituye a la pared de ahora (sus bloques se podrán consultar, pero no añadir nada)
                  o es otra pared más?
                </p>
              )}
              <div className="row">
                <button type="button" disabled={busy} onClick={() => run(() => publishVersion(draft.id))}>{others(draft).length ? 'Sustituir' : 'Sí, publicar'}</button>
                {others(draft).length > 0 && <button type="button" disabled={busy} onClick={() => run(() => publishVersion(draft.id, true))}>Es otra pared</button>}
                <button type="button" className="secondary" onClick={() => setConfirmPublish(null)}>Cancelar</button>
              </div>
            </div>
          )}
        </section>
      ))}

      {published.length > 0 && (
        <section aria-label="Paredes publicadas">
          {[['Paredes activas', published.filter((v) => v.is_active)] as const, ['Antiguas', published.filter((v) => !v.is_active)] as const].map(([title, list]) => list.length > 0 && (
          <div key={title}>
          <h2 className="sec-t">{title} <b>{list.length}</b></h2>
          <ul className="version-list">
            {list.map((v) => (
              <li key={v.id}>
                {v.panels[0] && <img src={panelImageUrl(v.panels[0])} alt="" />}
                <div className="version-info">
                  <strong>{v.name}</strong> {v.is_active && <span className="badge">Activa</span>}
                  <button type="button" className="link" aria-label={`Cambiar el nombre de ${v.name}`} disabled={busy}
                    onClick={() => setRenaming({ title: 'Nombre de la pared', name: v.name, save: (name) => renameWall(v.id, name) })}>Renombrar</button>
                  {site?.is_private && codes.get(v.id) && (
                    <div>Código <strong className="wall-code">{codes.get(v.id)}</strong>{' '}
                      <button type="button" className="link" disabled={busy} aria-label={`Cambiar el código de ${v.name}`}
                        onClick={() => { if (window.confirm('El código de ahora dejará de valer. Quien ya entró sigue dentro.')) run(() => rotateWallCode(v.id)) }}>Cambiar</button>{' '}
                      <Link to={`/admin/paredes/cartel/${v.id}`} aria-label={`Cartel de ${v.name}`}>Cartel</Link>
                    </div>
                  )}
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
          </div>
          ))}
        </section>
      )}

      {versions !== null && (
        <section className="new-wall" aria-labelledby="nueva-titulo">
          <details>
          <summary><h2 id="nueva-titulo">+ Pared nueva</h2></summary>
          <p className="muted">Cuando cambien las presas, crea una pared nueva, sube sus fotos y publícala. Puedes tener varias en preparación y publicarlas de una en una.</p>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (newName.trim()) run(async () => { await createVersion(newName, siteId); setNewName('') }) }}>
            <label>
              Nombre de la pared nueva
              <input required maxLength={60} placeholder="Ej. Muro de enero" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </label>
            <button type="submit" disabled={busy}>Crear pared nueva</button>
          </form>
          </details>
        </section>
      )}

      {notice && <p role="alert" className="error">{notice}</p>}
      {error && !deleting && <p role="alert" className="error">{error}</p>}

      {renaming && (
        <NameSheet title={renaming.title} initial={renaming.name} onClose={() => setRenaming(null)}
          onSave={async (name) => { await renaming.save(name); await reload() }} />
      )}
      {activating && (
        <Sheet title={`Activar «${activating.name}»`} onClose={() => setActivating(null)}>
          <p>Ya hay otra pared activa. ¿La sustituye o es otra pared más?</p>
          <div className="sheet-actions">
            <button type="button" onClick={() => { const v = activating; setActivating(null); run(() => setVersionActive(v.id, true)) }}>Sustituir</button>
            <button type="button" onClick={() => { const v = activating; setActivating(null); run(() => setVersionActive(v.id, true, true)) }}>Es otra pared</button>
          </div>
        </Sheet>
      )}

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
