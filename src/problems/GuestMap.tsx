import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listSites, type Site } from '../data/sites.ts'

const SiteMap = lazy(() => import('../admin/SiteMap.tsx'))

/** Lo que ve quien no tiene cuenta: solo los sitios públicos, que no piden código */
const isPublic = (s: Site) => !s.is_private && s.status === 'aprobado' && s.lat !== null && s.lng !== null

/** La primera pantalla sin cuenta: elegir en el mapa dónde se escala */
export function GuestMap({ onPick, note }: { onPick: (siteId: string) => void; note?: string }) {
  const [sites, setSites] = useState<Site[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    listSites().then((all) => { if (alive) setSites(all.filter(isPublic)) }, () => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [])

  return (
    <main className="narrow guest guest-map">
      <h1>¿Dónde escalamos hoy?</h1>
      <p className="muted">Elige tu rocódromo en el mapa</p>
      {note && <p className="muted" role="status">{note}</p>}
      {failed && <p role="alert" className="error">No se pudieron cargar los sitios</p>}
      {!failed && sites === null && <p className="muted" aria-busy="true">Cargando…</p>}
      {sites?.length === 0 && <p>Todavía no hay ningún rocódromo público.</p>}
      {sites && sites.length > 0 && (
        <>
          <Suspense fallback={<p className="muted" aria-busy="true">Cargando el mapa…</p>}>
            <SiteMap locate markers={sites.map((s) => ({ lat: s.lat!, lng: s.lng!, label: s.name, onTap: () => onPick(s.id) }))} />
          </Suspense>
          <ul className="grupo" aria-label="Rocódromos públicos">
            {sites.map((s) => (
              <li key={s.id}>
                <button type="button" className="rowlink" onClick={() => onPick(s.id)}>
                  <span className="ico" aria-hidden="true">{s.kind === 'calle' ? '🧱' : '🏢'}</span>
                  <span className="txt">{s.name}<small>{s.kind === 'calle' ? 'Muro callejero' : 'Rocódromo'}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link className="secondary button-link" to="/login">Entrar o crear cuenta</Link>
    </main>
  )
}
