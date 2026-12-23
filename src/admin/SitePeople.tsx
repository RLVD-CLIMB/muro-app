import { useCallback, useEffect, useState } from 'react'
import { listSitePeople, removeFromSite, type SitePerson } from '../data/siteAdmin.ts'
import { profileInitials } from '../lib/initials.ts'
import { ask } from '../ui/ask.ts'

const day = (iso: string) => {
  const d = new Date(iso)
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })
}

/** Quién ha entrado con el código de las paredes de un rocódromo. Sin grados ni correos. `total`: paredes con código */
export function SitePeople({ siteId, total }: { siteId: string; total: number }) {
  const [people, setPeople] = useState<SitePerson[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => listSitePeople(siteId).then(setPeople, (e: Error) => setError(e.message)), [siteId])
  useEffect(() => { void reload() }, [reload])

  const where = (walls: string[]) => walls.length === 0 ? 'Solo paredes antiguas'
    : walls.length === 1 ? walls[0]
      : walls.length < total ? `${walls.length} paredes` : total === 2 ? 'Las dos paredes' : 'Todas las paredes'

  async function remove(p: SitePerson) {
    if (!await ask(`¿Quitar a ${p.name}? Dejará de ver tus paredes. Si conoce el código puede volver a entrar: cámbialo si no quieres.`, 'Quitar')) return
    setBusy(true)
    setError(null)
    try {
      await removeFromSite(siteId, p.id)
      await reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Quién ha entrado">
      <p className="muted">Quien ha entrado con el código de tus paredes.</p>
      {!people && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {people?.length === 0 && <p className="muted no-walls">Aún no ha entrado nadie. Reparte el código o cuelga el cartel.</p>}
      {people && people.length > 0 && (
        <>
          <h2 className="sec-t">Personas <b>{people.length}</b></h2>
          <ul className="rows ulist" aria-label="Personas">
            {people.map((p) => (
              <li key={p.id}>
                <span className="sel">
                  <span className="av" aria-hidden="true">{profileInitials({ display_name: p.name })}</span>
                  <span><strong>{p.name}</strong><small>{where(p.walls)} · desde el {day(p.since)}</small></span>
                </span>
                <button type="button" className="link quitar" disabled={busy} aria-label={`Quitar a ${p.name}`} onClick={() => void remove(p)}>Quitar</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  )
}
