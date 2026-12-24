import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../auth/AuthProvider.tsx'
import { markSeen, seenSteps } from '../data/guide.ts'
import { GUIDE, LIGHT, placeGuide, type GuideScreen, type GuideStep } from '../lib/guide.ts'
import { useCloseWatcher } from './useCloseWatcher.ts'
import './guide.css'

const TICK_MS = 250
/** Comprobaciones seguidas con los mismos botones antes de abrir: la pantalla ha dejado de cambiar */
const STEADY = 3
/** Comprobaciones sin ningún botón antes de dejarlo para otra visita */
const GIVE_UP = 40
/** Nunca dos cosas a la vez: con esto en la página, la guía espera */
export const BUSY = '.intro, [role="dialog"], .select-options, [aria-busy="true"]'

const find = (step: GuideStep) => [...document.querySelectorAll(step.at)].filter((el) => el.checkVisibility?.() !== false)

/** Lo que hay que iluminar, en la pantalla: el conjunto de sus elementos o el cuadrado */
function area(step: GuideStep) {
  const rects = find(step).map((el) => el.getBoundingClientRect())
  if (!rects.length) return null
  const x = Math.min(...rects.map((r) => r.left)), y = Math.min(...rects.map((r) => r.top))
  const w = Math.max(...rects.map((r) => r.right)) - x, h = Math.max(...rects.map((r) => r.bottom)) - y
  if (step.box) {
    const [side, dx, dy] = step.box
    return { x: x + (w - side) / 2 + dx, y: y + (h - side) / 2 + dy, w: side, h: side }
  }
  const pad = step.pad ?? 0
  return { x: x - pad, y: y - pad, w: w + 2 * pad, h: h + 2 * pad }
}

/** La primera vez que alguien entra en una pantalla: ilumina sus botones uno a uno y dice para qué sirven. */
export function Guide({ screen }: { screen: GuideScreen }) {
  const { profile } = useAuth()
  /** Los avisos que se enseñan: null, aún no; vacío, ya se ha cerrado */
  const [steps, setSteps] = useState<GuideStep[] | null>(null)
  const [at, setAt] = useState(0)
  const [place, setPlace] = useState<ReturnType<typeof placeGuide> | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const note = useRef<HTMLDivElement>(null)
  const id = useId()
  const step = steps?.[at]

  useEffect(() => {
    if (steps || !profile) return
    const seen = seenSteps(profile)
    const left = seen ? GUIDE[screen].filter((s) => !seen.has(s.id)) : []
    if (!left.length) return
    let last = '', same = 0, empty = 0
    const timer = setInterval(() => {
      if (!navigator.onLine || document.hidden || document.querySelector(BUSY)) { same = 0; return }
      const here = left.filter((s) => find(s).length)
      const now = here.map((s) => s.id).join()
      if (!now) { if (++empty === GIVE_UP) clearInterval(timer); return }
      same = now === last ? same + 1 : 1
      last = now
      if (same === STEADY) setSteps(here)
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [steps, profile, screen])

  const close = useCallback((ids: string[]) => {
    setSteps([])
    // Si no se puede guardar, saldrá otra vez otro día
    markSeen(profile!, ids).catch(() => {})
  }, [profile])
  const skip = useCallback(() => close(GUIDE[screen].map((s) => s.id)), [close, screen])

  // Al abrir, el foco entra en el aviso y no sale a la página; al cerrar, todo vuelve a donde estaba.
  // Va antes de mover la página: si no, apuntaría la posición de después
  const open = Boolean(step)
  useLayoutEffect(() => {
    if (!open) return
    const before = document.activeElement
    const scroll = window.scrollY
    const page = document.getElementById('root')
    if (page) page.inert = true
    note.current?.focus({ preventScroll: true })
    return () => {
      if (page) page.inert = false
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
      if (window.scrollY !== scroll) window.scrollTo(0, scroll)
    }
  }, [open])

  // Lleva el botón al centro y la luz con él; si algo se mueve después (una foto, girar el móvil), la luz lo sigue
  useLayoutEffect(() => {
    if (!step) return
    const el = find(step)[0]
    const moves = el instanceof HTMLElement && !step.box
    if (moves) el.scrollIntoView?.({ block: 'center' })
    /** Coloca la luz y el aviso; devuelve cuánto hay que subir la página si el botón no cabe entero encima del aviso */
    const read = () => {
      const target = area(step)
      if (!target || !root.current || !note.current) return 0
      const pad = getComputedStyle(root.current)
      const top = parseFloat(pad.paddingTop) || 0
      const next = placeGuide(target, note.current.getBoundingClientRect().height, {
        w: root.current.offsetWidth || innerWidth,
        top,
        bottom: (root.current.offsetHeight || innerHeight) - (parseFloat(pad.paddingBottom) || 0),
      })
      setPlace((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
      return next.below ? Math.min(Math.floor(target.y + target.h - next.light.y - next.light.h + LIGHT), target.y - top - 12) : 0
    }
    const up = read()
    if (moves && up > 0) { window.scrollBy(0, up); read() }
    const timer = setInterval(read, TICK_MS)
    return () => clearInterval(timer)
  }, [step])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') skip() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, skip])
  useCloseWatcher(skip, open)

  if (!step) return null
  const last = at === steps!.length - 1
  const light = place && { left: place.light.x, top: place.light.y, width: place.light.w, height: place.light.h, borderRadius: step.round + 5 }
  return createPortal(
    <div className="guia" ref={root}>
      <div className="g-luz" style={light ?? { visibility: 'hidden' }} />
      <div className={`g-nota ${place?.below ? 'bajo' : 'sobre'}`} ref={note} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={`${id}t`} aria-describedby={`${id}x`}
        style={place ? { top: place.noteTop, left: place.noteLeft, width: place.noteW, '--x': `${place.arrow - place.noteLeft}px` } as React.CSSProperties : undefined}>
        <div aria-live="polite">
          <strong id={`${id}t`}>{step.title}</strong>
          <p id={`${id}x`}>{step.text}</p>
        </div>
        <div className="g-pie">
          <span>{at + 1} de {steps!.length}</span>
          {!last && <button type="button" className="link" onClick={skip}>Saltar</button>}
          <button type="button" onClick={() => (last ? close(steps!.map((s) => s.id)) : setAt(at + 1))}>{last ? 'Entendido' : 'Siguiente'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
