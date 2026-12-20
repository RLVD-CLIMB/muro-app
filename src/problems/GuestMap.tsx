import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { guestPhotos } from '../data/guest.ts'
import { listSites, type Site } from '../data/sites.ts'

const SiteMap = lazy(() => import('../admin/SiteMap.tsx'))

/** Lo que ve quien no tiene cuenta: solo los sitios públicos, que no piden código */
const isPublic = (s: Site) => !s.is_private && s.status === 'aprobado' && s.lat !== null && s.lng !== null
const kindLabel = (s: Site) => (s.kind === 'calle' ? 'Muro callejero' : 'Rocódromo')

type Where = { lat: number; lng: number }
/** Distancia en km entre dos puntos (haversine) */
function km(a: Where, b: Where) {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
const kmLabel = (d: number) => (d < 10 ? `${d.toFixed(1).replace('.', ',')} km` : `${Math.round(d)} km`)

/** La primera pantalla sin cuenta: el mapa centrado en ti y, abajo, los sitios públicos para deslizar */
export function GuestMap({ onPick, note }: { onPick: (siteId: string) => void; note?: string }) {
  const [sites, setSites] = useState<Site[] | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [me, setMe] = useState<Where | null>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState(false)
  const strip = useRef<HTMLUListElement>(null)
  useEffect(() => {
    let alive = true
    listSites().then((all) => { if (alive) setSites(all.filter(isPublic)) }, () => { if (alive) setFailed(true) })
    // Las fotos son un adorno: si fallan, las fichas salen sin ellas
    guestPhotos().then((p) => { if (alive) setPhotos(p) }, () => {})
    return () => { alive = false }
  }, [])

  // Con tu ubicación, los más cercanos primero
  const list = sites && (me ? [...sites].sort((a, b) => km(me, { lat: a.lat!, lng: a.lng! }) - km(me, { lat: b.lat!, lng: b.lng! })) : sites)
  const site = list?.find((s) => s.id === chosen) ?? list?.[0]

  // Con más de un sitio, un pequeño deslizamiento enseña que la tira se arrastra
  const several = (list?.length ?? 0) > 1
  useEffect(() => {
    const el = strip.current
    if (!several || !el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    // Sin imán durante el movimiento: si no, vuelve solo a la primera ficha
    const go = setTimeout(() => { el.style.scrollSnapType = 'none'; el.scrollTo({ left: 72, behavior: 'smooth' }) }, 700)
    const back = setTimeout(() => el.scrollTo({ left: 0, behavior: 'smooth' }), 1300)
    const done = setTimeout(() => { el.style.scrollSnapType = '' }, 1900)
    return () => { clearTimeout(go); clearTimeout(back); clearTimeout(done); el.style.scrollSnapType = '' }
  }, [several])

  const choose = (s: Site) => {
    setChosen(s.id)
    strip.current?.querySelector(`[data-site="${s.id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
  }

  return (
    <main className="guest guest-map">
      {list && list.length > 0 && (
        <Suspense fallback={null}>
          <SiteMap locate autoLocate onLocate={setMe} inset={{ top: 130, bottom: 40 }} focus={chosen ? list.find((s) => s.id === chosen) as Where : null}
            markers={list.map((s) => ({ lat: s.lat!, lng: s.lng!, label: s.name, selected: s.id === site?.id, onTap: () => choose(s) }))} />
        </Suspense>
      )}
      <header className="gm-title">
        <h1>¿Dónde escalamos hoy?</h1>
        <p className="muted">Elige tu rocódromo en el mapa</p>
        {note && <p className="muted" role="status">{note}</p>}
      </header>
      <section className="gm-bottom" aria-label="Rocódromos públicos">
        {failed && <p role="alert" className="error">No se pudieron cargar los sitios</p>}
        {!failed && sites === null && <p className="muted" aria-busy="true">Cargando…</p>}
        {sites?.length === 0 && <p>Todavía no hay ningún rocódromo público.</p>}
        {list && list.length > 0 && (
          <ul className="gm-strip" ref={strip}>
            {list.map((s) => (
              <li key={s.id} data-site={s.id}>
                <button type="button" className={photos[s.id] ? 'gm-card photo' : 'gm-card'} aria-current={s.id === site?.id} onClick={() => onPick(s.id)}
                  style={photos[s.id] ? { backgroundImage: `url("${photos[s.id]}")` } : undefined}>
                  <span className="gm-top">
                    <span aria-hidden="true">{s.kind === 'calle' ? '🧱' : '🏢'}</span>
                    {me && <span className="gm-km">{kmLabel(km(me, { lat: s.lat!, lng: s.lng! }))}</span>}
                  </span>
                  <span className="gm-name">{s.name}</span>
                  <small>{kindLabel(s)} · Ver bloques ›</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Link className="button button-link" to="/login">Entrar o crear cuenta</Link>
      </section>
    </main>
  )
}
