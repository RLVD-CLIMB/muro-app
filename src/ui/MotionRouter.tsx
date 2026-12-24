import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Router, UNSAFE_createBrowserHistory as createBrowserHistory } from 'react-router'
import { calm, currentTab, direction, placeOf, slidePill } from './motion.ts'
import { takeDetour, trail } from './trail.ts'

// Las pantallas que se cargan aparte se traen en un rato libre: así no se llega a un «Cargando…»
const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500))
if (import.meta.env.MODE !== 'test') idle(() => { void import('../problems/ProblemEditorPage.tsx'); void import('../sites/SitePickerPage.tsx') })

/** El enrutador de siempre, pero cada cambio de pantalla se anima según a dónde se va (View Transitions). Sin soporte, cambia al instante. */
export function MotionRouter({ basename, children }: { basename: string; children: ReactNode }) {
  const [history] = useState(() => createBrowserHistory({ v5Compat: true }))
  const [state, setState] = useState({ action: history.action, location: history.location })
  const shown = useRef(placeOf(state.location))
  const swiped = useRef(false)
  useLayoutEffect(() => {
    // Si el propio móvil ya ha animado el gesto de volver, no se repite
    const pop = (e: PopStateEvent) => { swiped.current = Boolean((e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) }
    addEventListener('popstate', pop, true)
    trail.note(history.location)
    const stop = history.listen(({ action, location }) => {
    const to = action === 'POP' ? takeDetour() : null
    if (to) return history.replace(to)
    trail.note(location)
    const nav = direction(shown.current, placeOf(location))
    shown.current = placeOf(location)
    const next = { action, location }
    const native = swiped.current
    swiped.current = false
    if (!nav || native || typeof document.startViewTransition !== 'function' || calm() || document.hidden) return setState(next)
    const root = document.documentElement
    root.dataset.nav = nav
    const tab = currentTab()?.getBoundingClientRect()
    const change = document.startViewTransition(() => {
      flushSync(() => setState(next))
      if (nav === 'tab' && tab) slidePill(tab, currentTab())
      if (nav !== 'pop' && nav !== 'zoom-out') scrollTo(0, 0)
    })
    change.ready.catch(() => {}) // otra navegación la ha interrumpido
    change.finished.finally(() => { if (root.dataset.nav === nav) delete root.dataset.nav })
  })
    return () => { removeEventListener('popstate', pop, true); stop() }
  }, [history])
  return <Router basename={basename} location={state.location} navigationType={state.action} navigator={history}>{children}</Router>
}
