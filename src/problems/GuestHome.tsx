import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { guestWall, type GuestSample } from '../data/guest.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { HomePage } from './HomePage.tsx'

type State = 'loading' | 'failed' | GuestSample | null

/** El inicio de quien no tiene sesión: la misma pantalla, con la pared del grupo y unos pocos bloques */
export function GuestHome() {
  const [state, setState] = useState<State>('loading')
  useEffect(() => {
    let alive = true
    guestWall().then((w) => { if (alive) setState(w) }, () => { if (alive) setState('failed') })
    return () => { alive = false }
  }, [])

  if (state === 'loading' || state === 'failed' || state === null) {
    return (
      <main className="narrow guest">
        <h1>Spray<i>wall</i></h1>
        {state === 'loading' && <p className="muted" aria-busy="true">Cargando el muro…</p>}
        {state === 'failed' && <p role="alert" className="error">No se pudo cargar el muro</p>}
        {state === null && <p>Todavía no hay ninguna pared publicada.</p>}
        <Link className="secondary button-link" to="/login">Entrar o crear cuenta</Link>
        <TabBar />
      </main>
    )
  }

  return <HomePage guest={state} />
}
