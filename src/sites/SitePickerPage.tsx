import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { listProblems } from '../data/problems.ts'
import { setCurrentSite, siteWalls } from '../data/currentSite.ts'
import { leaveWalls, listFavoriteSites, listMyAccess, listSites, redeemWallCode, setFavoriteSite, wrongCode, type Site } from '../data/sites.ts'
import { listPublishedWalls, panelImageUrl, signPhotos, type PublishedWall } from '../data/wallsApi.ts'
import { SitesMap, type Place } from '../problems/SitesMap.tsx'
import { BackLink } from '../ui/BackLink.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { codeFromPhoto } from './qr.ts'
import { ask } from '../ui/ask.ts'

/** `/rocodromo`: el mapa para elegir el sitio que se ve, con favoritos, sitios bloqueados y el código de pared */
export function SitePickerPage() {
  const userId = useAuth().profile!.id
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
  const [code, setCode] = useState(scanned)
  const [busy, setBusy] = useState(false)
  const camera = useRef<HTMLInputElement>(null)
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

  function choose(s: Site) {
    if (!open(s)) return setLocked(s)
    setCurrentSite(s.id)
    void navigate('/')
  }

  async function redeem(value: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const found = await redeemWallCode(value)
      if (!found) return setError(await wrongCode('Ese código no es de ninguna pared'))
      setCurrentSite(found.site_id)
      void navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void redeem(code)
  }

  async function scan(file: File) {
    setError(null)
    const found = await codeFromPhoto(file).catch(() => null)
    if (!found) return setError('No se lee el QR en la foto. Acércate, que salga entero, o escribe el código.')
    setCode(found)
    await redeem(found)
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

  const closeSheet = () => { setAsking(null); setCode(''); setError(null) }

  const activeWalls = (s: Site) => walls.filter((w) => w.site_id === s.id && w.is_active)
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const info = (s: Site) => {
    if (!open(s)) return 'Privado · hace falta su código'
    const active = activeWalls(s)
    return [plural(active.length, 'pared', 'paredes'), ...(counts ? [plural(active.reduce((t, w) => t + (counts[w.id] ?? 0), 0), 'bloque', 'bloques')] : [])].join(' · ')
  }
  const photo = (s: Site) => {
    const first = activeWalls(s)[0]?.panels?.slice().sort((x, y) => x.position - y.position)[0]
    return first ? panelImageUrl(first) : undefined
  }
  const places: Place[] = sites
    .filter((s) => !onlyFavs || favs.includes(s.id))
    .map((s) => ({ id: s.id, name: s.name, kind: s.kind, lat: s.lat, lng: s.lng, locked: !open(s), photo: photo(s), info: info(s), favorite: favs.includes(s.id) }))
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
          {error && asking === null && <p role="alert" className="error">{error}</p>}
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
        <Sheet title={asking ? `Código de ${asking}` : 'Tengo un código'} onClose={closeSheet}>
          {basic ? (
            <form onSubmit={submit}>
              <label htmlFor="wall-code">Código de la pared</label>
              <div className="pw">
                <input id="wall-code" inputMode="numeric" autoComplete="off" required maxLength={7} pattern="[0-9]{6}" placeholder="6 cifras"
                  value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                <button type="button" className="pw-eye" aria-label="Hacer una foto al QR" onClick={() => camera.current?.click()}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4ZM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /></svg>
                </button>
              </div>
              <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Foto del QR"
                onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void scan(file) }} />
              <p className="muted">Está en el cartel de la pared. Toca la cámara y haz una foto a su QR.</p>
              {error && <p role="alert" className="error">{error}</p>}
              <div className="sheet-actions"><button type="submit" disabled={busy || code.length < 6}>Entrar</button></div>
            </form>
          ) : (
            <>
              <p>Para entrar en paredes privadas hace falta la Básica.</p>
              <div className="sheet-actions"><button type="button" onClick={closeSheet}>Entendido</button></div>
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
