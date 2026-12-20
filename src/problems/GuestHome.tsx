import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getCurrentSite, setCurrentSite } from '../data/currentSite.ts'
import { guestWall, type GuestSample } from '../data/guest.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { GuestMap } from './GuestMap.tsx'
import { HomePage } from './HomePage.tsx'

type State = 'loading' | 'failed' | GuestSample | null

/** El inicio de quien no tiene sesión: elige un sitio público en el mapa, y luego es la misma pantalla con unos pocos bloques */
export function GuestHome() {
  const [site, setSite] = useState<string | null>(getCurrentSite)
  const pick = (id: string) => { setCurrentSite(id); setSite(id) }
  const change = () => { setCurrentSite(''); setSite(null) }
  return site ? <GuestSite key={site} site={site} onPick={pick} onChange={change} /> : <GuestMap onPick={pick} />
}

function GuestSite({ site, onPick, onChange }: { site: string; onPick: (id: string) => void; onChange: () => void }) {
  const [state, setState] = useState<State>('loading')
  useEffect(() => {
    let alive = true
    guestWall(site).then((w) => { if (alive) setState(w) }, () => { if (alive) setState('failed') })
    return () => { alive = false }
  }, [site])

  // Un sitio que ya no es público o no tiene pared: de vuelta al mapa
  if (state === null) return <GuestMap onPick={onPick} note="Ese sitio ya no tiene una pared pública. Elige otro." />
  if (state === 'loading' || state === 'failed') {
    return (
      <main className="narrow guest">
        <h1>Spray<i>wall</i></h1>
        {state === 'loading' && <p className="muted" aria-busy="true">Cargando el muro…</p>}
        {state === 'failed' && <p role="alert" className="error">No se pudo cargar el muro</p>}
        <button type="button" className="secondary" onClick={onChange}>Elegir otro sitio</button>
        <Link className="secondary button-link" to="/login">Entrar o crear cuenta</Link>
        <TabBar />
      </main>
    )
  }

  return <HomePage guest={state} onChangeSite={onChange} />
}
