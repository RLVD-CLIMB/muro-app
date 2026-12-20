import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { guestLockedSites, guestPhotos, type LockedSite } from '../data/guest.ts'
import { listSites, type Site } from '../data/sites.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { SitesMap, type Place } from './SitesMap.tsx'

/** Lo que ve quien no tiene cuenta: solo los sitios públicos, que no piden código */
const isPublic = (s: Site) => !s.is_private && s.status === 'aprobado' && s.lat !== null && s.lng !== null
const kindLabel = (s: Site) => (s.kind === 'calle' ? 'Muro callejero' : 'Rocódromo')

/** La primera pantalla sin cuenta: elegir en el mapa dónde se escala */
export function GuestMap({ onPick, note }: { onPick: (siteId: string) => void; note?: string }) {
  const [sites, setSites] = useState<Site[] | null>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [lockedSites, setLockedSites] = useState<LockedSite[]>([])
  const [lockedAsk, setLockedAsk] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    listSites().then((all) => { if (alive) setSites(all.filter(isPublic)) }, () => { if (alive) setFailed(true) })
    // Las fotos son un adorno: si fallan, las fichas salen sin ellas
    guestPhotos().then((p) => { if (alive) setPhotos(p) }, () => {})
    guestLockedSites().then((l) => { if (alive) setLockedSites(l) }, () => {})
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
      cta={<Link className="button button-link" to="/login">Entrar o crear cuenta</Link>} />
    {lockedAsk && (
      <Sheet title={`${lockedAsk} te está esperando`} onClose={() => setLockedAsk(null)}>
        <p>Este muro es privado. Crea tu cuenta y pásate por el rocódromo: en el cartel de su pared está el código que lo desbloquea.</p>
        <div className="sheet-actions">
          <Link className="button button-link" to="/login">Entrar o crear cuenta</Link>
          <button type="button" className="secondary" onClick={() => setLockedAsk(null)}>Seguir mirando</button>
        </div>
      </Sheet>
    )}
    </>
  )
}
