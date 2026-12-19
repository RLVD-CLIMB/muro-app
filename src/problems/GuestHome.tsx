import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { guestWall, type GuestSample } from '../data/guest.ts'
import { panelImageUrl } from '../data/wallsApi.ts'
import { gradeLabel } from '../lib/grades.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { HomeHeader } from './HomeHeader.tsx'

type State = 'loading' | 'failed' | GuestSample | null

/** El inicio de quien no tiene sesión: la pared del grupo con unos pocos bloques */
export function GuestHome() {
  const [state, setState] = useState<State>('loading')
  const [index, setIndex] = useState(0)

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

  const { problems } = state
  const current = problems[index]
  const step = (d: number) => setIndex((index + d + problems.length) % problems.length)

  return (
      <main className="full home">
        <div className="stage"><div className="browser-wall">
          <HomeHeader site={state.site} />
          <WallViewer data={state.wall} roles={current?.roles ?? {}} focus={Boolean(current)} imageUrl={panelImageUrl} alignBottom />
        </div></div>
        <div className="guest-card">
          {current ? (
            <div className="guest-problem">
              <button type="button" className="secondary" aria-label="Bloque anterior" onClick={() => step(-1)}>‹</button>
              <p><strong>{gradeLabel(current.grade)} · {current.name}</strong><span className="muted">{current.setter}</span></p>
              <button type="button" className="secondary" aria-label="Bloque siguiente" onClick={() => step(1)}>›</button>
            </div>
          ) : <p>Este muro aún no tiene bloques.</p>}
          <p><Link to="/login">Crea una cuenta</Link> para verlos todos y apuntar los tuyos.</p>
        </div>
        <TabBar />
      </main>
  )
}
