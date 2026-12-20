import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { guestPhotos } from '../data/guest.ts'
import { listSites, type Site } from '../data/sites.ts'
import { SitesMap, type Place } from './SitesMap.tsx'

/** Lo que ve quien no tiene cuenta: solo los sitios públicos, que no piden código */
const isPublic = (s: Site) => !s.is_private && s.status === 'aprobado' && s.lat !== null && s.lng !== null
const kindLabel = (s: Site) => (s.kind === 'calle' ? 'Muro callejero' : 'Rocódromo')

/** La primera pantalla sin cuenta: elegir en el mapa dónde se escala */
export function GuestMap({ onPick, note }: { onPick: (siteId: string) => void; note?: string }) {
  const [sites, setSites] = useState<Site[] | null>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    listSites().then((all) => { if (alive) setSites(all.filter(isPublic)) }, () => { if (alive) setFailed(true) })
    // Las fotos son un adorno: si fallan, las fichas salen sin ellas
    guestPhotos().then((p) => { if (alive) setPhotos(p) }, () => {})
    return () => { alive = false }
  }, [])

  const places: Place[] = (sites ?? []).map((s) => ({ id: s.id, name: s.name, kind: s.kind, lat: s.lat, lng: s.lng, photo: photos[s.id], info: `${kindLabel(s)} · Ver bloques ›` }))
  return (
    <SitesMap places={places} note={note} onPick={(p) => onPick(p.id)}
      status={<>
        {failed && <p role="alert" className="error">No se pudieron cargar los sitios</p>}
        {!failed && sites === null && <p className="muted" aria-busy="true">Cargando…</p>}
        {sites?.length === 0 && <p>Todavía no hay ningún rocódromo público.</p>}
      </>}
      cta={<Link className="button button-link" to="/login">Entrar o crear cuenta</Link>} />
  )
}
