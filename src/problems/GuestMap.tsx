import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { setCurrentSite } from '../data/currentSite.ts'
import { guestLockedSites, guestPhotos, type LockedSite } from '../data/guest.ts'
import { listSites, type Site } from '../data/sites.ts'
import { WallCodeForm } from '../sites/WallCodeForm.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { SitesMap, type Place } from './SitesMap.tsx'

/** Con ubicación y aprobado; los bloqueados (solo paredes privadas) los dice la base aparte */
const onMap = (s: Site) => s.status === 'aprobado' && s.lat !== null && s.lng !== null
/** Al terminar de entrar se vuelve a poner el código */
const back = (code: string) => `volver=${encodeURIComponent(`/rocodromo?codigo=${code}`)}`
const kindLabel = (s: Site) => (s.kind === 'calle' ? 'Muro callejero' : 'Rocódromo')

/** `/rocodromo` sin cuenta: el mismo mapa, y con el código ya leído si se viene del QR de un cartel */
export function GuestSitePicker() {
  const navigate = useNavigate()
  const code = useSearchParams()[0].get('codigo')
  return <GuestMap scanned={code && /^\d{6}$/.test(code) ? code : null} onPick={(id) => { setCurrentSite(id); void navigate('/') }} />
}

/** La primera pantalla sin cuenta: elegir en el mapa dónde se escala */
export function GuestMap({ onPick, note, scanned = null }: { onPick: (siteId: string) => void; note?: string; scanned?: string | null }) {
  const [sites, setSites] = useState<Site[] | null>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [lockedSites, setLockedSites] = useState<LockedSite[]>([])
  const [lockedAsk, setLockedAsk] = useState<string | null>(null)
  /** Pidiendo el código: de qué sitio, o '' si no se sabe */
  const [asking, setAsking] = useState<string | null>(null)
  /** Código puesto sin cuenta. No se comprueba aquí: solo se guarda para después de entrar */
  const [code, setCode] = useState(scanned)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    Promise.all([listSites(), guestLockedSites()]).then(([all, locked]) => {
      if (!alive) return
      const closed = new Set(locked.map((l) => l.id))
      setSites(all.filter((s) => onMap(s) && !closed.has(s.id)))
      setLockedSites(locked)
    }, () => { if (alive) setFailed(true) })
    // Las fotos son un adorno: si fallan, las fichas salen sin ellas
    guestPhotos().then((p) => { if (alive) setPhotos(p) }, () => {})
    return () => { alive = false }
  }, [])

  const places: Place[] = (sites ?? []).map((s) => ({ id: s.id, name: s.name, kind: s.kind, lat: s.lat, lng: s.lng, photo: photos[s.id], info: `${kindLabel(s)} · Ver bloques ›` }))
  const locked: Place[] = lockedSites.map((s) => ({ ...s, locked: true, info: 'Privado · hace falta su código' }))
  return (
    <>
    <SitesMap places={[...places, ...locked]} note={note} onPick={(p) => onPick(p.id)} onLocked={(p) => setLockedAsk(p.name)}
      status={<>
        {failed && <p role="alert" className="error">No se pudieron cargar los sitios</p>}
        {!failed && sites === null && <p className="muted" aria-busy="true">Cargando…</p>}
        {sites?.length === 0 && lockedSites.length === 0 && <p>Todavía no hay ningún rocódromo público.</p>}
      </>}
      cta={<>
        <Link className="button button-link" to="/login">Entrar o crear cuenta</Link>
        <button type="button" className="secondary" onClick={() => setAsking('')}>🔒 Tengo un código</button>
      </>} />
    {lockedAsk && (
      <Sheet title={`${lockedAsk} te está esperando`} onClose={() => setLockedAsk(null)}>
        <p>Este muro es privado. Pásate por el rocódromo: en el cartel de su pared está el código que lo desbloquea.</p>
        <div className="sheet-actions">
          <button type="button" onClick={() => { setLockedAsk(null); setAsking(lockedAsk) }}>Ya tengo el código</button>
          <Link className="button button-link secondary" to="/login">Ya tengo cuenta</Link>
          <button type="button" className="link" onClick={() => setLockedAsk(null)}>Seguir mirando</button>
        </div>
      </Sheet>
    )}
    {asking !== null && (
      <Sheet title={asking ? `Código de ${asking}` : 'Tengo un código'} onClose={() => setAsking(null)}>
        <WallCodeForm onCode={(c) => { setAsking(null); setCode(c) }} />
      </Sheet>
    )}
    {code && (
      <Sheet title="Te falta la cuenta" onClose={() => setCode(null)}>
        <p>Para entrar en esta pared necesitas una cuenta gratuita. El código se queda guardado: al terminar, entras directamente.</p>
        <div className="sheet-actions">
          <Link className="button button-link" to={`/login?crear=1&${back(code)}`}>Crear cuenta gratis</Link>
          <Link className="button button-link secondary" to={`/login?${back(code)}`}>Ya tengo cuenta</Link>
        </div>
      </Sheet>
    )}
    </>
  )
}
