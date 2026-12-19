import { useState } from 'react'
import { Link } from 'react-router'
import { guestSample, type GuestSample } from '../data/guest.ts'
import { panelImageUrl } from '../data/wallsApi.ts'
import { gradeLabel } from '../lib/grades.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { WallViewer } from '../wall/WallViewer.tsx'
import { HomeHeader } from './HomeHeader.tsx'

type State = { at: 'ask' | 'looking' | 'outside' } | { at: 'denied'; message: string } | { at: 'here'; sample: GuestSample }

/** El inicio de quien no tiene sesión: solo ve algo si está junto a un muro público */
export function GuestHome() {
  const [state, setState] = useState<State>({ at: 'ask' })
  const [index, setIndex] = useState(0)

  function locate() {
    if (!navigator.geolocation) return setState({ at: 'denied', message: 'Este dispositivo no da la ubicación' })
    setState({ at: 'looking' })
    navigator.geolocation.getCurrentPosition(
      (p) => guestSample(p.coords.latitude, p.coords.longitude)
        .then((sample) => setState(sample ? { at: 'here', sample } : { at: 'outside' }))
        .catch(() => setState({ at: 'denied', message: 'No se pudo cargar el muro' })),
      () => setState({ at: 'denied', message: 'Sin tu ubicación no podemos saber si estás junto a un muro. Revisa el permiso del navegador.' }),
      { timeout: 15_000, maximumAge: 60_000 },
    )
  }

  const problems = state.at === 'here' ? state.sample.problems : []
  const current = problems[index]
  const step = (d: number) => setIndex((index + d + problems.length) % problems.length)

  if (state.at === 'here') {
    return (
      <main className="full home">
        <div className="stage"><div className="browser-wall">
          <HomeHeader site={state.sample.site} />
          <WallViewer data={state.sample.wall} roles={current?.roles ?? {}} focus={Boolean(current)} imageUrl={panelImageUrl} alignBottom />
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

  return (
    <main className="narrow guest">
      <h1>Spray<i>wall</i></h1>
      {state.at === 'outside' ? (
        <>
          <h2>No estás junto a un muro</h2>
          <p className="muted">Sin cuenta solo se ven los bloques de un muro público cuando estás en él.</p>
        </>
      ) : (
        <>
          <p>Si estás junto a un muro público, puedes ver algunos de sus bloques sin cuenta.</p>
          <p className="muted">Tu ubicación solo se usa para buscar el muro y no se guarda.</p>
        </>
      )}
      {state.at === 'denied' && <p role="alert" className="error">{state.message}</p>}
      <button type="button" disabled={state.at === 'looking'} onClick={locate}>{state.at === 'looking' ? 'Buscando…' : 'Usar mi ubicación'}</button>
      <Link className="secondary button-link" to="/login">Entrar o crear cuenta</Link>
      <TabBar />
    </main>
  )
}
