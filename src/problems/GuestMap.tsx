import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listSites, type Site } from '../data/sites.ts'

const SiteMap = lazy(() => import('../admin/SiteMap.tsx'))

/** Lo que ve quien no tiene cuenta: solo los sitios públicos, que no piden código */
const isPublic = (s: Site) => !s.is_private && s.status === 'aprobado' && s.lat !== null && s.lng !== null
const kindLabel = (s: Site) => (s.kind === 'calle' ? 'Muro callejero' : 'Rocódromo')

/** La primera pantalla sin cuenta: el mapa a pantalla completa y, abajo, el sitio elegido */
export function GuestMap({ onPick, note }: { onPick: (siteId: string) => void; note?: string }) {
  const [sites, setSites] = useState<Site[] | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    listSites().then((all) => { if (alive) setSites(all.filter(isPublic)) }, () => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [])
  const site = sites?.find((s) => s.id === chosen) ?? sites?.[0]

  return (
    <main className="guest guest-map">
      {sites && sites.length > 0 && (
        <Suspense fallback={null}>
          <SiteMap locate inset={{ top: 130, bottom: 330 }} markers={sites.map((s) => ({ lat: s.lat!, lng: s.lng!, label: s.name, selected: s.id === site?.id, onTap: () => setChosen(s.id) }))} />
        </Suspense>
      )}
      <header className="gm-title">
        <h1>¿Dónde escalamos hoy?</h1>
        <p className="muted">Elige tu rocódromo en el mapa</p>
        {note && <p className="muted" role="status">{note}</p>}
      </header>
      <section className="gm-panel" aria-label="Sitio elegido">
        <div className="sheet-grabber" aria-hidden="true" />
        {failed && <p role="alert" className="error">No se pudieron cargar los sitios</p>}
        {!failed && sites === null && <p className="muted" aria-busy="true">Cargando…</p>}
        {sites?.length === 0 && <p>Todavía no hay ningún rocódromo público.</p>}
        {site && (
          <>
            <div className="gm-site">
              <strong>{site.name}</strong>
              <span className="muted">{kindLabel(site)}</span>
            </div>
            <button type="button" className="secondary" onClick={() => onPick(site.id)}>Ver los bloques ›</button>
            {sites!.length > 1 && (
              <div className="gm-chips" role="group" aria-label="Rocódromos públicos">
                {sites!.map((s) => (
                  <button key={s.id} type="button" aria-pressed={s.id === site.id} onClick={() => setChosen(s.id)}>
                    {s.kind === 'calle' ? '🧱' : '🏢'} {s.name}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <Link className="button button-link" to="/login">Entrar o crear cuenta</Link>
      </section>
    </main>
  )
}
