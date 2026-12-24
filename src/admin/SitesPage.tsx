import { BackLink } from '../ui/BackLink.tsx'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { findOrphanPhotos, leftBehindFiles, listVersions, removeAllPhotos, type VersionWithPanels } from '../data/adminApi.ts'
import { listGroups, listSites, renameGroup, type Site, type SiteGroup } from '../data/sites.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { NameSheet } from './NameSheet.tsx'
import { ask } from '../ui/ask.ts'

const SiteMap = lazy(() => import('./SiteMap.tsx'))

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const KIND = { rocodromo: 'Rocódromo', calle: 'Muro callejero' }

/** Lo que ve la gente del sitio: según sus paredes; si aún no tiene, como nacerán las nuevas */
function visibility(walls: VersionWithPanels[], fallbackPrivate: boolean): string {
  const priv = walls.filter((w) => w.published_at && w.is_private).length
  const pub = walls.filter((w) => w.published_at && !w.is_private).length
  if (priv && pub) return 'Público y privado'
  return priv || (!pub && fallbackPrivate) ? '🔒 Privado' : 'Público'
}

function wallsLine(walls: VersionWithPanels[]): string {
  const active = walls.filter((w) => w.is_active).length
  if (active) return count(active, 'pared activa', 'paredes activas')
  return walls.some((w) => !w.published_at) ? 'en preparación' : 'sin paredes activas'
}

/** `/admin/paredes`: carpetas de grupos y sitios. Con `?grupo=`, los sitios de ese grupo. */
export function SitesPage() {
  const [params] = useSearchParams()
  const groupId = params.get('grupo')
  const navigate = useNavigate()
  const [data, setData] = useState<{ sites: Site[]; groups: SiteGroup[]; walls: VersionWithPanels[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [map, setMap] = useState(false)
  const [renaming, setRenaming] = useState(false)

  const reload = useCallback(() => Promise.all([listSites(), listGroups(), listVersions()])
    .then(([sites, groups, walls]) => setData({ sites, groups, walls }))
    .catch(() => setError('No se pudieron cargar las paredes')), [])
  useEffect(() => { void reload() }, [reload])

  /** Fotos que quedaron en Storage sin panel porque falló su borrado */
  async function cleanOrphans() {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const [paths, files] = await Promise.all([findOrphanPhotos(), leftBehindFiles()])
      if (paths.length + files.length === 0) return setNotice('No hay fotos sin usar.')
      const what = [paths.length && `${count(paths.length, 'foto', 'fotos')} sin pared`, files.length && `${count(files.length, 'archivo', 'archivos')} de cuentas borradas`]
      if (!await ask(`¿Borrar ${what.filter(Boolean).join(' y ')}?`, 'Borrar')) return
      let left = await removeAllPhotos(paths)
      for (const bucket of new Set(files.map((f) => f.bucket))) left += await removeAllPhotos(files.filter((f) => f.bucket === bucket).map((f) => f.path), bucket)
      const total = paths.length + files.length - left
      const done = files.length ? count(total, 'archivo borrado', 'archivos borrados') : count(total, 'foto borrada', 'fotos borradas')
      setNotice(left > 0 ? `${done}; ${left} no se ${left === 1 ? 'pudo' : 'pudieron'} eliminar.` : `${done}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  const sites = data?.sites ?? []
  const groups = data?.groups ?? []
  const group = groups.find((g) => g.id === groupId)
  const wallsOf = (id: string) => data?.walls.filter((w) => w.site_id === id) ?? []
  const search = plain(query.trim())
  const match = (name: string) => plain(name).includes(search)
  const shownGroups = group || search ? groups.filter((g) => !group && match(g.name)) : groups
  const shownSites = sites.filter((s) => (group ? s.group_id === group.id : search || !s.group_id) && (!search || match(s.name)))
  const newPath = group ? `/admin/paredes/nuevo?grupo=${group.id}` : '/admin/paredes/nuevo'

  return (
    <main className="narrow sitios">
      <div className="nav-top"><BackLink to={group ? '/admin/paredes' : '/admin'} label={group ? 'Sitios y paredes' : 'Administración'} /></div>
      <div className="title-row">
        <h1>{group ? group.name : 'Sitios y paredes'}</h1>
        {group
          ? <button type="button" className="link" onClick={() => setRenaming(true)}>Renombrar</button>
          : <Link className="plus" to={newPath} aria-label="Sitio nuevo">+</Link>}
      </div>
      {data === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {error && <p role="alert" className="error">{error}</p>}

      {data !== null && (
        <>
          <input type="search" aria-label="Buscar sitio" placeholder="Busca un grupo, rocódromo o muro" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="seg" role="group" aria-label="Ver">
            <button type="button" aria-pressed={!map} onClick={() => setMap(false)}>Lista</button>
            <button type="button" aria-pressed={map} onClick={() => setMap(true)}>Mapa</button>
          </div>
          {map ? (
            <>
              <Suspense fallback={<p className="muted" aria-busy="true">Cargando el mapa…</p>}>
                <SiteMap markers={shownSites.concat(group ? [] : sites.filter((s) => s.group_id && !search))
                  .flatMap((s) => (s.lat === null || s.lng === null ? [] : [{ lat: s.lat, lng: s.lng, label: s.name, onTap: () => void navigate(`/admin/paredes/${s.id}`) }]))} />
              </Suspense>
              <p className="muted">Solo salen los sitios que tienen ubicación.</p>
            </>
          ) : (
            <ul className="grupo">
              {shownGroups.map((g) => (
                <li key={g.id}>
                  <Link className="rowlink folder-row" to={`/admin/paredes?grupo=${g.id}`}>
                    <span className="fold-ico" aria-hidden="true">📁</span>
                    <span className="txt">{g.name}<small>Grupo · {count(sites.filter((s) => s.group_id === g.id).length, 'sitio', 'sitios')}</small></span>
                  </Link>
                </li>
              ))}
              {shownSites.map((s) => (
                <li key={s.id}>
                  <Link className="rowlink folder-row" to={`/admin/paredes/${s.id}`}>
                    <span className="fold-ico" aria-hidden="true">{s.kind === 'calle' ? '🧱' : '🏢'}</span>
                    <span className="txt">{s.name}<small>{KIND[s.kind]} · {wallsLine(wallsOf(s.id))}</small></span>
                    <span className="vis-tag">{s.status !== 'aprobado' ? 'En revisión' : visibility(wallsOf(s.id), s.is_private)}</span>
                  </Link>
                </li>
              ))}
              {!shownGroups.length && !shownSites.length && <li className="muted">Nada con ese nombre.</li>}
            </ul>
          )}
          {group && <Link className="button secondary ancho" to={newPath}>+ Sitio nuevo en {group.name}</Link>}
          {!group && (
            <>
              <h2 className="grupo-titulo">Mantenimiento</h2>
              <ul className="grupo">
                <li>
                  <button type="button" className="rowlink folder-row" aria-label="Borrar fotos sin usar" disabled={busy} onClick={cleanOrphans}>
                    <span className="fold-ico" aria-hidden="true">🖼</span>
                    <span className="txt">Borrar fotos sin usar<small>Fotos que ninguna pared usa y archivos de cuentas borradas. Ocupan espacio y no se ven en ningún sitio.</small></span>
                  </button>
                </li>
              </ul>
            </>
          )}
        </>
      )}
      {notice && <p role="alert" className="error">{notice}</p>}
      {renaming && group && (
        <NameSheet title="Nombre del grupo" initial={group.name} onClose={() => setRenaming(false)}
          onSave={async (name) => { await renameGroup(group.id, name); await reload() }} />
      )}
      <TabBar />
    </main>
  )
}
