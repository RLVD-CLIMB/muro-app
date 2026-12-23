import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const SiteMap = lazy(() => import('../admin/SiteMap.tsx'))

export type Place = {
  id: string
  name: string
  kind: 'rocodromo' | 'calle'
  lat: number | null
  lng: number | null
  /** Privado y sin abrir: sale en gris y no deja entrar */
  locked?: boolean
  photo?: string
  info: string
  favorite?: boolean
}

type Where = { lat: number; lng: number }
const placed = (p: Place): Where | null => (p.lat === null || p.lng === null ? null : { lat: p.lat, lng: p.lng })
/** Distancia en km entre dos puntos (haversine) */
function km(a: Where, b: Where) {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
const kmLabel = (d: number) => (d < 10 ? `${d.toFixed(1).replace('.', ',')} km` : `${Math.round(d)} km`)

const Heart = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.6c0 6.2-8.5 11.3-8.5 11.3Z" /></svg>
)

type Props = {
  places: Place[]
  /** Con el que se empieza elegido */
  initial?: string | null
  onPick: (p: Place) => void
  /** Tocar uno bloqueado */
  onLocked?: (p: Place) => void
  /** Con él, cada ficha lleva su corazón */
  onFavorite?: (p: Place) => void
  /** Algo suelto en una ficha (junto al corazón) */
  extra?: (p: Place) => ReactNode
  /** Botones tipo leyenda encima de las fichas */
  legend?: ReactNode
  back?: ReactNode
  note?: string
  /** Mientras no hay fichas: cargando, error o vacío */
  status?: ReactNode
  /** El bloque naranja de abajo */
  cta: ReactNode
}

/** «¿Dónde escalamos hoy?»: el mapa centrado en ti y, debajo, los sitios para deslizar. Lo usan quien no tiene cuenta y quien sí */
export function SitesMap({ places, initial, onPick, onLocked, onFavorite, extra, legend, back, note, status, cta }: Props) {
  const [chosen, setChosen] = useState<string | null>(initial ?? null)
  const [me, setMe] = useState<Where | null>(null)
  const strip = useRef<HTMLUListElement>(null)
  // El zoom va debajo de la cabecera, mida lo que mida con cada texto y tamaño de letra
  const head = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = head.current!
    el.parentElement!.style.setProperty('--cabecera', `${el.offsetHeight + 8}px`)
  })

  // Con tu ubicación, los más cercanos primero; si no, los abiertos primero
  const dist = (p: Place) => { const w = placed(p); return me && w ? km(me, w) : Infinity }
  const list = me ? [...places].sort((a, b) => dist(a) - dist(b)) : [...places].sort((a, b) => Number(!!a.locked) - Number(!!b.locked))
  const site = list.find((p) => p.id === chosen) ?? list[0]

  // Con más de un sitio, un pequeño deslizamiento enseña que la tira se arrastra
  const several = list.length > 1
  useEffect(() => {
    const el = strip.current
    if (!several || !el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    // Sin imán durante el movimiento: si no, vuelve solo a la primera ficha
    const go = setTimeout(() => { el.style.scrollSnapType = 'none'; el.scrollTo({ left: 72, behavior: 'smooth' }) }, 700)
    const back = setTimeout(() => el.scrollTo({ left: 0, behavior: 'smooth' }), 1300)
    const done = setTimeout(() => { el.style.scrollSnapType = '' }, 1900)
    return () => { clearTimeout(go); clearTimeout(back); clearTimeout(done); el.style.scrollSnapType = '' }
  }, [several])

  const choose = (p: Place) => {
    setChosen(p.id)
    strip.current?.querySelector(`[data-site="${p.id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
  }
  const focus = list.find((p) => p.id === chosen)
  const focusAt = focus && placed(focus)
  const mapped = list.filter((p) => placed(p))

  return (
    <main className={legend ? 'guest guest-map with-legend' : 'guest guest-map'}>
      {mapped.length > 0 && (
        <Suspense fallback={null}>
          <SiteMap locate autoLocate onLocate={setMe} inset={{ top: 130, bottom: 40 }} focus={focusAt}
            markers={mapped.map((p) => ({ lat: p.lat!, lng: p.lng!, label: p.name, locked: p.locked, selected: p.id === site?.id, onTap: () => choose(p) }))} />
        </Suspense>
      )}
      <header className="gm-title" ref={head}>
        {back}
        <h1>¿Dónde escalamos hoy?</h1>
        <p className="muted">Elige tu rocódromo en el mapa</p>
        {note && <p className="muted" role="status">{note}</p>}
      </header>
      <section className="gm-bottom" aria-label="Rocódromos">
        {legend}
        {status}
        {list.length > 0 && (
          <ul className="gm-strip" ref={strip}>
            {list.map((p) => (
              <li key={p.id} data-site={p.id}>
                <button type="button" className={['gm-card', p.photo && !p.locked ? 'photo' : '', p.locked ? 'locked' : ''].filter(Boolean).join(' ')}
                  aria-current={p.id === site?.id} onClick={() => (p.locked ? onLocked?.(p) : onPick(p))}
                  style={p.photo && !p.locked ? { backgroundImage: `url("${p.photo}")` } : undefined}>
                  <span className="gm-top">
                    <span aria-hidden="true">{p.locked ? '🔒' : p.kind === 'calle' ? '🧱' : '🏢'}</span>
                    {me && placed(p) && <span className="gm-km">{kmLabel(dist(p))}</span>}
                  </span>
                  <span className="gm-name">{p.name}</span>
                  <small>{p.info}</small>
                </button>
                {extra?.(p)}
                {onFavorite && (
                  <button type="button" className="gm-heart" aria-pressed={!!p.favorite} aria-label={`${p.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}: ${p.name}`} onClick={() => onFavorite(p)}>
                    <Heart on={!!p.favorite} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {cta}
      </section>
    </main>
  )
}
