import { BackLink } from '../ui/BackLink.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import {
  createVersion, deletePanel, deleteVersion, deleteWall, listVersions, publishVersion, saveHolds, setVersionActive, setWallEnd, setWallPrivacy,
  updatePanelOffsets, wallDeletionSummary, type VersionWithPanels, type WallDeletionSummary,
} from '../data/adminApi.ts'
import { listSites, listWallCodes, renameWall, rotateWallCode, spacedCode, updateSite, type Site } from '../data/sites.ts'
import { renameSite } from '../data/siteAdmin.ts'
import { requestOfSite, type RequestState } from '../data/siteRequests.ts'
import { SitePeople } from './SitePeople.tsx'
import { SiteAdmins } from './SiteAdmins.tsx'
import { useAuth } from '../auth/AuthProvider.tsx'
import { NameSheet } from './NameSheet.tsx'
import { WallEndSheet } from './WallEndSheet.tsx'
import type { Hold, Panel, WallData } from '../data/walls.ts'
import { loadVersion, panelImageUrl } from '../data/wallsApi.ts'
import { HoldEditor } from './HoldEditor.tsx'
import { LayoutEditor } from './LayoutEditor.tsx'
import { PanelWizard } from './PanelWizard.tsx'
import { Guide } from '../ui/Guide.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { nextPosition } from './rectification.ts'
import { ask } from '../ui/ask.ts'
import { ManageCards } from '../sites/ManageCards.tsx'

function formatDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const READ_ONLY = 'no se podrán crear ni editar bloques, apuntar repeticiones ni corregir presas.'

// shortcut: quien lleva un rocódromo no puede limpiar las fotos de una pared ya borrada; las quita el administrador general con «Borrar fotos sin usar»
function photosLeftMessage(deleted: string, n: number): string {
  return `${deleted}, pero ${n === 1 ? '1 foto no se pudo' : `${n} fotos no se pudieron`} eliminar.`
}

type WallToDelete = { wall: VersionWithPanels; summary: WallDeletionSummary }

type WallAction = { key: string; label: string; icon: string; run: () => void }

const ICONS = {
  caras: 'M4 6h16v13H4ZM8 14l3-3 3 3 2-2 4 4',
  presas: 'M3 20 10 6l4 7 2-3 5 10Z',
  colocar: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z',
  publicar: 'M12 19V5M6 11l6-6 6 6',
  ojo: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  fin: 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  borrar: 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
}
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
const PENCIL = 'M4 20h4L19 9l-4-4L4 16ZM13.5 6.5l4 4'

/** Una pared en una línea: foto, nombre, renombrar, interruptor (si está publicada) y «⋯». */
function WallCard({ v, detail, disabled, onRename, onMenu, toggle }: {
  v: VersionWithPanels; detail: string; disabled: boolean; onRename: () => void; onMenu: () => void; toggle?: () => void
}) {
  return (
    <div className="wall-card m">
      {v.panels[0] ? <img src={panelImageUrl(v.panels[0])} alt="" /> : <i className="no-photo" />}
      <span><strong>{v.name}</strong><small>{detail}</small></span>
      <button type="button" className="icon-btn plain ren" aria-label={`Cambiar el nombre de ${v.name}`} disabled={disabled} onClick={onRename}><Icon d={PENCIL} /></button>
      {toggle && <button type="button" role="switch" className="switch" aria-checked={v.is_active} aria-label={`Activa: ${v.name}`} disabled={disabled} onClick={toggle} />}
      <button type="button" className="icon-btn" aria-label={`Acciones de ${v.name}`} disabled={disabled} onClick={onMenu}><Icon d="M5 12h.01M12 12h.01M19 12h.01" /></button>
    </div>
  )
}

/** Al sustituir una pared por otra, quién verá la nueva. */
function SwapNote({ next, now }: { next: VersionWithPanels; now: VersionWithPanels[] }) {
  if (next.is_private && now.some((v) => !v.is_private)) return <p className="muted">Ojo: la de ahora es pública y esta es privada. Solo la verá quien tenga su código.</p>
  if (next.is_private) return <p className="muted">Quien ya entraba entra también en la nueva, y {now.length === 1 ? 'el cartel de siempre sigue valiendo' : 'hará falta un cartel nuevo'}.</p>
  return now.some((v) => v.is_private) ? <p className="muted">Ojo: la de ahora es privada y esta es pública. La verá cualquiera, sin código.</p> : null
}

export function VersionsPage() {
  const { siteId = '' } = useParams()
  const { profile } = useAuth()
  const owner = Boolean(profile?.is_owner)
  const admin = Boolean(profile?.is_admin)
  const [site, setSite] = useState<Site | null>(null)
  /** De qué solicitud salió este sitio (undefined: aún no se sabe); solo le sirve al principal */
  const [request, setRequest] = useState<{ id: string; userId: string; state: RequestState } | null | undefined>(undefined)
  useEffect(() => { if (owner) requestOfSite(siteId).then(setRequest, () => {}) }, [owner, siteId])
  const [codes, setCodes] = useState<ReadonlyMap<string, string>>(new Map())
  const [renaming, setRenaming] = useState<{ title: string; name: string; save: (name: string) => Promise<void> } | null>(null)
  /** Activar habiendo otra activa: se pregunta si la sustituye */
  const [activating, setActivating] = useState<VersionWithPanels | null>(null)
  const [ending, setEnding] = useState<VersionWithPanels | null>(null)
  const [versions, setVersions] = useState<VersionWithPanels[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  /** La pared cuyo «⋯» está abierto */
  const [menuId, setMenuId] = useState<string | null>(null)
  const [tab, setTab] = useState<'paredes' | 'acceso' | 'personas'>('paredes')
  // Qué paredes se enseñan: las públicas o las privadas del sitio (empieza por donde está la que se usa)
  const [seeing, setSeeing] = useState<boolean | null>(null)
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
  const [changed, setChanged] = useState<string | null>(null)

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
    if (photosLeft > 0 && admin) setNotice(photosLeftMessage('Borrador borrado', photosLeft))
  }

  const others = (v: VersionWithPanels) => versions?.filter((o) => o.is_active && o.id !== v.id) ?? []

  async function toggleActive(v: VersionWithPanels) {
    if (v.is_active) {
      const alone = others(v).length ? '' : 'No quedará ninguna pared activa. '
      if (await ask(`¿Apagar «${v.name}»? ${alone}Mientras esté apagada ${READ_ONLY}`, 'Apagar pared')) run(() => setVersionActive(v.id, false))
    } else if (others(v).length) setActivating(v)
    else if (await ask(`¿Activar «${v.name}»?`, 'Activar pared')) run(() => setVersionActive(v.id, true))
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
      if (photosLeft > 0 && admin) setNotice(photosLeftMessage('Muro borrado', photosLeft))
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
  function wallActions(v: VersionWithPanels): WallAction[] {
    const n = v.panels.length
    const draft = !v.published_at
    const privacy: WallAction = { key: 'visibilidad', label: v.is_private ? 'Hacer pública' : 'Hacer privada', icon: ICONS.ojo, run: () => void changePrivacy(v) }
    // Una antigua solo cambia quién la ve
    if (!draft && !v.is_active) return [privacy]
    const all: (WallAction | false)[] = [
      { key: 'caras', label: 'Añadir caras', icon: ICONS.caras, run: () => setAddingTo(v) },
      (n > 0 || !draft) && { key: 'presas', label: draft ? 'Marcar presas' : 'Corregir presas', icon: ICONS.presas, run: () => openHoldEditor(v.id) },
      n > 1 && { key: 'colocar', label: 'Colocar paneles', icon: ICONS.colocar, run: () => openLayout(v) },
      draft && n > 0 && { key: 'publicar', label: 'Publicar', icon: ICONS.publicar, run: () => setConfirmPublish(v.id) },
    ]
    const end: WallAction = { key: 'fin', label: v.ends_on ? 'Cambiar el último día' : 'Poner último día', icon: ICONS.fin, run: () => setEnding(v) }
    return [...all.filter((x): x is WallAction => x !== false), end, privacy]
  }
  const inUse = versions?.filter((v) => v.is_active) ?? []
  const priv = seeing ?? (inUse.length ? inUse.some((v) => v.is_private) : site?.is_private) ?? true
  const drafts = versions?.filter((v) => !v.published_at && v.is_private === priv) ?? []
  const allPublished = versions?.filter((v) => v.published_at) ?? []
  const published = allPublished.filter((v) => v.is_private === priv)
  const coded = allPublished.filter((v) => v.is_private && v.is_active && codes.has(v.id))
  async function changePrivacy(v: VersionWithPanels) {
    const next = !v.is_private
    // Un borrador todavía no lo ve nadie
    if (v.published_at && !await ask(next
      ? `¿Hacer privada «${v.name}»? Dejarán de verla al momento quienes la veían sin código. Para entrar hará falta su código.`
      : `¿Hacer pública «${v.name}»? Cualquiera con cuenta verá sus bloques sin código, y sin cuenta se ve una muestra.`,
    next ? 'Hacer privada' : 'Hacer pública')) return
    setChanged(null)
    if (await run(() => setWallPrivacy(v.id, next))) setChanged(`«${v.name}» ahora es ${next ? 'privada' : 'pública'}. La ves en «${next ? 'Privado' : 'Público'}».`)
  }
  // Los códigos solo tienen sentido en las privadas: las públicas no piden nada
  const shown = !priv || (tab === 'acceso' && !coded.length) ? 'paredes' : tab
  const menu = versions?.find((v) => v.id === menuId)
  const publishing = drafts.find((v) => v.id === confirmPublish)
  const rename = (v: VersionWithPanels) => setRenaming({ title: 'Nombre de la pared', name: v.name, save: (name) => renameWall(v.id, name) })
  const card = (v: VersionWithPanels, detail: string) => (
    <WallCard v={v} detail={detail} disabled={busy} onRename={() => rename(v)} onMenu={() => setMenuId(v.id)}
      toggle={v.published_at ? () => toggleActive(v) : undefined} />
  )
  const panels = (n: number) => count(n, 'panel', 'paneles')

  return (
    <main className="narrow walls-admin">
      <div className="nav-top">{admin ? <BackLink to="/admin/paredes" label="Sitios y paredes" /> : <BackLink to="/perfil" label="Perfil" />}</div>
      <div className="title-row">
        <h1>{site?.name ?? 'Paredes'}</h1>
        {site && <button type="button" className="icon-btn plain ren" aria-label={`Cambiar el nombre de ${site.name}`} onClick={() => setRenaming({ title: 'Nombre del sitio', name: site.name, save: (name) => renameSite(site.id, name) })}><Icon d={PENCIL} /></button>}
      </div>
      {site && (
        <>
          <p className="muted site-kind">{site.kind === 'calle' ? 'Muro callejero' : 'Rocódromo'}</p>
          <ManageCards key={site.id} siteId={site.id} />
          <div className="vis-card">
            <p className="fieldlbl">Quién puede verlo</p>
            <div className="seg" role="group" aria-label="Quién puede verlo">
              <button type="button" aria-pressed={!priv} onClick={() => setSeeing(false)}>Público</button>
              <button type="button" aria-pressed={priv} onClick={() => setSeeing(true)}>🔒 Privado</button>
            </div>
            <p className="muted vis-exp">{priv ? 'Paredes privadas: hacen falta una cuenta y el código de cada pared.' : 'Paredes públicas: cualquiera con cuenta las ve sin código, y sin cuenta se ve una muestra.'} Cambia una desde sus opciones (⋯).</p>
            {site.status !== 'aprobado' && (
              <div className="review">
                <p><strong>En revisión</strong><small className="muted">Todavía no lo ve nadie más.</small></p>
                {owner && request !== undefined && (request ? <Link className="button" to={`/admin/solicitudes/${request.id}`} aria-label="Revisar la solicitud">Revisar</Link>
                  : <button type="button" disabled={busy} onClick={() => run(() => updateSite(site.id, { status: 'aprobado' }))}>Aprobar</button>)}
              </div>
            )}
          </div>
          {owner && site.status === 'aprobado' && <SiteAdmins key={site.id} site={site} askedBy={request?.userId} />}
        </>
      )}
      {priv && published.length > 0 && (
        <div className="seg" role="group" aria-label="Apartados">
          {([['paredes', 'Paredes'], ...(coded.length ? [['acceso', 'Acceso'] as const] : []), ['personas', 'Personas']] as const).map(([key, label]) => (
            <button key={key} type="button" data-guia={key} aria-pressed={shown === key} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
      )}
      {versions === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}

      {shown === 'personas' ? <SitePeople siteId={siteId} total={coded.length} /> : shown === 'acceso' ? (
        <section aria-label="Acceso">
          <p className="muted">Cada pared activa tiene su código y su cartel. Quien lo escanee podrá elegirla.</p>
          {coded.map((v) => (
            <div key={v.id} className="code-card">
              <span className="cc-head">{v.panels[0] && <img className="w-mini" src={panelImageUrl(v.panels[0])} alt="" />}<span><strong>{v.name}</strong><small>Código de esta pared</small></span></span>
              <b className="code wall-code">{spacedCode(codes.get(v.id)!)}</b>
              <div className="dual-actions">
                <Link className="button" to={`/admin/paredes/cartel/${v.id}`} aria-label={`Cartel de ${v.name}`}>Imprimir cartel</Link>
                <button type="button" className="secondary" disabled={busy} aria-label={`Cambiar el código de ${v.name}`}
                  onClick={async () => { if (await ask('¿Cambiar el código? El de ahora dejará de valer. Quien ya entró sigue dentro.', 'Cambiar código')) run(() => rotateWallCode(v.id)) }}>Cambiar código</button>
              </div>
            </div>
          ))}
        </section>
      ) : (
        <>
          {versions?.length === 0 && <p className="muted no-walls">Aún no hay ninguna pared. Crea la primera y sube una foto de cada cara.</p>}
          {versions?.every((v) => v.panels.length === 0) && request && <Link className="button ancho" to={`/admin/solicitudes/${request.id}`}>Montarla con las fotos de la solicitud</Link>}
          {versions !== null && versions.length > 0 && published.length + drafts.length === 0 && <p className="muted no-walls">No hay paredes {priv ? 'privadas' : 'públicas'} en este sitio.</p>}
          {published.length > 0 && (
            <section aria-label="Paredes publicadas">
              {[['Paredes activas', published.filter((v) => v.is_active)] as const, ['Antiguas', published.filter((v) => !v.is_active)] as const].map(([title, list]) => list.length > 0 && (
                <div key={title}>
                  <h2 className="sec-t">{title} <b>{list.length}</b></h2>
                  {list.map((v) => <div key={v.id}>{card(v, `${v.is_active ? `Desde el ${new Date(v.published_at!).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}${v.ends_on ? ` hasta el ${new Date(`${v.ends_on}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : ''}` : formatDate(v.published_at)} · ${panels(v.panels.length)}`)}</div>)}
                </div>
              ))}
            </section>
          )}
          {drafts.length > 0 && <h2 className="sec-t">En preparación <b>{drafts.length}</b></h2>}
          {drafts.map((draft) => (
            <section key={draft.id} aria-label={drafts.length === 1 ? 'Pared en preparación' : `Borrador «${draft.name}»`}>
              {card(draft, `${draft.panels.length ? 'Sin publicar' : 'Sin fotos todavía'} · ${panels(draft.panels.length)}`)}
            </section>
          ))}
          {versions !== null && <button type="button" className="secondary add-muro" onClick={() => setCreating(true)}>+ Pared nueva</button>}
        </>
      )}

      <Guide screen="sitio" />

      {menu && (
        <Sheet title={menu.name} onClose={() => setMenuId(null)}>
          {!menu.published_at && menu.panels.length > 0 && (
            <ul className="panel-list">
              {menu.panels.map((p) => (
                <li key={p.id}>
                  <img src={panelImageUrl(p)} alt={p.name} />
                  <span>{p.position}. {p.name}</span>
                  <button type="button" className="link danger" disabled={busy} aria-label={`Borrar panel ${p.name}`}
                    onClick={async () => { if (await ask(`¿Borrar el panel «${p.name}»?`, 'Borrar panel')) run(() => removePanel(p as Panel)) }}>
                    Borrar
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="menu-sheet">
            <ul className="grupo">
              {wallActions(menu).map((a) => (
                <li key={a.key}><button type="button" className="rowlink noarrow" onClick={() => { setMenuId(null); a.run() }}><span className="ico"><Icon d={a.icon} /></span><span className="txt">{a.label}</span></button></li>
              ))}
              <li>
                <button type="button" className="rowlink noarrow danger" disabled={busy}
                  aria-label={menu.published_at ? `Borrar el muro ${menu.name}` : `Borrar el borrador ${menu.name}`}
                  onClick={async () => {
                    const v = menu
                    if (v.published_at) { setMenuId(null); askDeleteWall(v) }
                    else if (await ask(`¿Borrar el borrador «${v.name}» y sus paneles? No se puede deshacer.`, 'Borrar borrador')) { setMenuId(null); run(() => removeDraft(v.id)) }
                  }}>
                  <span className="ico"><Icon d={ICONS.borrar} /></span><span className="txt">{menu.published_at ? 'Borrar pared…' : 'Borrar borrador…'}</span>
                </button>
              </li>
            </ul>
          </div>
        </Sheet>
      )}
      {publishing && (
        <Sheet title={`Publicar «${publishing.name}»`} onClose={() => setConfirmPublish(null)}>
          {others(publishing).length === 0 ? <p>Al publicar, <strong>{publishing.name}</strong> quedará activa.</p> : (
            <p>
              ¿<strong>{publishing.name}</strong> sustituye a la pared de ahora (sus bloques se podrán consultar, pero no añadir nada)
              o es otra pared más?
            </p>
          )}
          {others(publishing).length > 0 && <SwapNote next={publishing} now={others(publishing)} />}
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={() => run(() => publishVersion(publishing.id))}>{others(publishing).length ? 'Sustituir' : 'Sí, publicar'}</button>
            {others(publishing).length > 0 && <button type="button" disabled={busy} onClick={() => run(() => publishVersion(publishing.id, true))}>Es otra pared</button>}
            <button type="button" className="link" onClick={() => setConfirmPublish(null)}>Cancelar</button>
          </div>
        </Sheet>
      )}
      {creating && (
        <Sheet title="Pared nueva" onClose={() => setCreating(false)}>
          <p className="muted">Cuando cambien las presas, crea una pared nueva, sube sus fotos y publícala.</p>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (newName.trim()) run(async () => { await createVersion(newName, siteId, priv); setNewName(''); setCreating(false) }) }}>
            <label>
              Nombre de la pared nueva
              <input required maxLength={60} placeholder="Ej. Muro de enero" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </label>
            <button type="submit" disabled={busy}>Crear pared nueva</button>
          </form>
          {error && <p role="alert" className="error">{error}</p>}
        </Sheet>
      )}

      {notice && <p role="alert" className="error">{notice}</p>}
      {changed && <p role="status" className="muted">{changed}</p>}
      {error && !deleting && !creating && <p role="alert" className="error">{error}</p>}

      {renaming && (
        <NameSheet title={renaming.title} initial={renaming.name} onClose={() => setRenaming(null)}
          onSave={async (name) => { await renaming.save(name); await reload() }} />
      )}
      {ending && (
        <WallEndSheet name={ending.name} initial={ending.ends_on} onClose={() => setEnding(null)}
          onSave={async (endsOn) => { await setWallEnd(ending.id, endsOn); await reload() }} />
      )}
      {activating && (
        <Sheet title={`Activar «${activating.name}»`} onClose={() => setActivating(null)}>
          <p>Ya hay otra pared activa. ¿La sustituye o es otra pared más?</p>
          <SwapNote next={activating} now={others(activating)} />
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
