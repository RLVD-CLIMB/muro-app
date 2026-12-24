import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { useMySites } from '../auth/useMySites.ts'
import { listProblems } from '../data/problems.ts'
import { setCurrentSite, siteWalls } from '../data/currentSite.ts'
import { leaveWalls, listFavoriteSites, listMyAccess, listSites, redeemWallCode, setFavoriteSite, wrongCode, type Site } from '../data/sites.ts'
import { listPublishedWalls, panelImageUrl, signPhotos, type PublishedWall } from '../data/wallsApi.ts'
import { SitesMap, type Place } from '../problems/SitesMap.tsx'
import { BackLink } from '../ui/BackLink.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { WallCodeForm } from './WallCodeForm.tsx'
import { ask } from '../ui/ask.ts'

/** `/rocodromo`: el mapa para elegir el sitio que se ve, con favoritos, sitios bloqueados y el código de pared */
export function SitePickerPage() {
  const { id: userId, is_admin } = useAuth().profile!
  const { sites: mine } = useMySites(is_admin)
  const basic = useBasic()
  const navigate = useNavigate()
  const [data, setData] = useState<{ sites: Site[]; walls: PublishedWall[]; access: string[] } | null>(null)
  const [favs, setFavs] = useState<string[]>([])
  const [onlyFavs, setOnlyFavs] = useState(false)
  const [locked, setLocked] = useState<Site | null>(null)
  const [counts, setCounts] = useState<Record<string, number> | null>(null)
  const [params] = useSearchParams()
  const scanned = params.get('codigo')?.replace(/\D/g, '').slice(0, 6) ?? ''
  const [asking, setAsking] = useState<string | null>(scanned ? '' : null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => Promise.all([listSites(), listPublishedWalls(), listMyAccess(userId), listFavoriteSites().catch(() => [] as string[])])
    .then(async ([sites, walls, access, favorites]) => {
      await signPhotos(walls.flatMap((w) => (w.is_active ? w.panels ?? [] : []).map((p) => p.image_path)))
      setData({ sites, walls, access }); setFavs(favorites)
    })
    .catch(() => setError('No se pudieron cargar los sitios')), [userId])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    if (!data) return
    let alive = true
    // Sin la cuenta de bloques la pantalla sirve igual
    Promise.all(data.walls.filter((w) => w.is_active).map(async (w) => [w.id, (await listProblems(w.id)).length] as const))
      .then((entries) => { if (alive) setCounts(Object.fromEntries(entries)) }, () => {})
    return () => { alive = false }
  }, [data])

  const sites = data?.sites.filter((s) => s.status === 'aprobado') ?? []
  const walls = data?.walls ?? []
  const current = siteWalls(walls)[0]?.site_id
  const entered = (s: Site) => walls.filter((w) => w.site_id === s.id && data?.access.includes(w.id)).map((w) => w.id)
  const enteredPrivate = (s: Site) => walls.some((w) => w.site_id === s.id && w.is_private && data?.access.includes(w.id))
  /** Se puede ver: tiene alguna pared a la vista (la base solo enseña las permitidas) */
  const open = (s: Site) => walls.some((w) => w.site_id === s.id)

  /** Lo gestiona: si no se ve es que aún no tiene paredes, no que le falte el código */
  const runs = (s: Site) => is_admin || Boolean(mine?.some((m) => m.active && m.id === s.id))

  function choose(s: Site) {
    if (!open(s)) return runs(s) ? void navigate(`/admin/paredes/${s.id}`) : setLocked(s)
    setCurrentSite(s.id)
    void navigate('/')
  }

  async function redeem(value: string) {
    const found = await redeemWallCode(value)
    if (!found) throw new Error(await wrongCode('Ese código no es de ninguna pared'))
    setCurrentSite(found.site_id)
    void navigate('/')
  }

  async function leave(s: Site) {
    if (!await ask(`¿Quitar «${s.name}» de tus sitios? Para volver te hará falta su código.`, 'Quitar sitio')) return
    try {
      await leaveWalls(userId, entered(s))
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    }
  }

  const activeWalls = (s: Site) => walls.filter((w) => w.site_id === s.id && w.is_active)
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const info = (s: Site) => {
    if (!open(s)) return runs(s) ? 'Aún sin paredes · Gestionar ›' : 'Privado · hace falta su código'
    const active = activeWalls(s)
    return [plural(active.length, 'pared', 'paredes'), ...(counts ? [plural(active.reduce((t, w) => t + (counts[w.id] ?? 0), 0), 'bloque', 'bloques')] : [])].join(' · ')
  }
  const photo = (s: Site) => {
    const first = activeWalls(s)[0]?.panels?.slice().sort((x, y) => x.position - y.position)[0]
    return first ? panelImageUrl(first) : undefined
  }
  const places: Place[] = sites
    .filter((s) => !onlyFavs || favs.includes(s.id))
    .map((s) => ({ id: s.id, name: s.name, kind: s.kind, lat: s.lat, lng: s.lng, locked: !open(s) && !runs(s), photo: photo(s), info: info(s), favorite: favs.includes(s.id) }))
  const byId = (id: string) => sites.find((s) => s.id === id)!

  async function favorite(p: Place) {
    const on = !favs.includes(p.id)
    setFavs((f) => (on ? [...f, p.id] : f.filter((x) => x !== p.id)))
    try { await setFavoriteSite(p.id, on) } catch (err) {
      setFavs((f) => (on ? f.filter((x) => x !== p.id) : [...f, p.id]))
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    }
  }

  return (
    <>
      <SitesMap places={places} initial={current} onPick={(p) => choose(byId(p.id))} onLocked={(p) => setLocked(byId(p.id))} onFavorite={basic ? (p) => void favorite(p) : undefined}
        back={<BackLink to="/" label="Muro" />}
        legend={basic ? <div className="quick gm-legend" role="group" aria-label="Ver"><button type="button" aria-pressed={onlyFavs} onClick={() => setOnlyFavs((v) => !v)}>♥ Favoritos</button></div> : undefined}
        extra={(p) => { const s = byId(p.id); return enteredPrivate(s) ? <button type="button" className="link danger gm-leave" aria-label={`Quitar ${s.name}`} onClick={() => void leave(s)}>Quitar</button> : null }}
        status={<>
          {data === null && !error && <p className="muted" aria-busy="true">Cargando…</p>}
          {error && <p role="alert" className="error">{error}</p>}
          {data && onlyFavs && places.length === 0 && <p>Todavía no tienes favoritos. Toca el corazón de un sitio para guardarlo.</p>}
        </>}
        cta={<button type="button" className="code-btn" onClick={() => setAsking('')}>🔒 Tengo un código</button>} />
      {locked && (
        <Sheet title={`${locked.name} te está esperando`} onClose={() => setLocked(null)}>
          <p>Este muro es privado. Pásate por el rocódromo, busca el cartel de su pared, escanea el QR o apunta el código y se desbloquea al momento.</p>
          <div className="sheet-actions">
            <button type="button" onClick={() => { setLocked(null); setAsking(locked.name) }}>Ya tengo el código</button>
            <button type="button" className="secondary" onClick={() => setLocked(null)}>Seguir mirando</button>
          </div>
        </Sheet>
      )}
      {asking !== null && (
        <Sheet title={asking ? `Código de ${asking}` : 'Tengo un código'} onClose={() => setAsking(null)}>
          <WallCodeForm initial={scanned} onCode={redeem} />
        </Sheet>
      )}
    </>
  )
}
