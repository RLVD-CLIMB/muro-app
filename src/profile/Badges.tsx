import { useState, type PointerEvent } from 'react'
import type { Badge } from '../lib/badges.ts'
import { Sheet } from '../ui/Sheet.tsx'

const state = (b: Badge) => (b.earned ? '¡Hecha!' : b.value ? `${b.value}/${b.target}` : 'Te queda lejos')

function One({ badge, onOpen }: { badge: Badge; onOpen: () => void }) {
  return (
    <li className={badge.earned ? 'got' : badge.value ? '' : 'zero'}>
      <button type="button" onClick={onOpen} aria-label={`${badge.label}: ${state(badge)}`}>
        <span className="ringc" style={{ '--p': badge.earned ? 100 : Math.min(100, Math.round(badge.value / (badge.target || 1) * 100)) } as React.CSSProperties}><span aria-hidden="true">{badge.icon}</span></span>
        <small>{badge.label}</small>
        <em>{state(badge)}</em>
      </button>
    </li>
  )
}

/** Las insignias en una fila; al tocar una se explica, y «Ver todas» las pone en rejilla */
export function Badges({ list }: { list: Badge[] }) {
  const [open, setOpen] = useState<Badge | null>(null)
  const [all, setAll] = useState(false)
  return (
    <section aria-label="Insignias">
      <div className="sec-head">
        <h2>Insignias</h2>
        <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Ver menos' : 'Ver todas ›'}</button>
      </div>
      <ul className={all ? 'medals rings all' : 'medals rings'} onPointerDown={all ? undefined : dragScroll}>
        {list.map((b) => <One key={b.id} badge={b} onOpen={() => setOpen(b)} />)}
      </ul>
      {open && (
        <Sheet title={open.label} onClose={() => setOpen(null)}>
          <p>{open.icon} {open.how}</p>
          <p><strong>{open.earned ? '¡Ya la tienes!' : `Llevas ${open.value} de ${open.target}`}</strong></p>
          <div className="sheet-actions"><button type="button" onClick={() => setOpen(null)}>Entendido</button></div>
        </Sheet>
      )}
    </section>
  )
}

/** Arrastrar con el ratón desplaza la fila (con el dedo ya lo hace el navegador): al soltar sigue con inercia y se asienta en una insignia. */
function dragScroll(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return
  const el = e.currentTarget
  const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  let last = { x: e.clientX, t: performance.now() }
  let v = 0 // px/ms, hacia la derecha del contenido
  el.classList.add('dragging')
  const move = (m: globalThis.PointerEvent) => {
    const now = performance.now()
    const dt = Math.max(1, now - last.t)
    v = 0.8 * v + 0.2 * ((last.x - m.clientX) / dt) // media móvil: ignora un pico suelto
    el.scrollLeft += last.x - m.clientX
    last = { x: m.clientX, t: now }
  }
  const settle = () => {
    const first = el.firstElementChild as HTMLElement | null
    const stops = [...el.children].map((c) => (c as HTMLElement).offsetLeft - (first?.offsetLeft ?? 0))
    const to = stops.reduce((best, x) => (Math.abs(x - el.scrollLeft) < Math.abs(best - el.scrollLeft) ? x : best), 0)
    el.scrollTo?.({ left: Math.min(to, el.scrollWidth - el.clientWidth), behavior: reduced ? 'auto' : 'smooth' })
    setTimeout(() => el.classList.remove('dragging'), reduced ? 0 : 350)
  }
  const glide = (prev: number) => {
    const now = performance.now()
    const dt = Math.min(32, now - prev)
    const before = el.scrollLeft
    el.scrollLeft += v * dt
    v *= Math.pow(0.95, dt / 16) // rozamiento tipo iOS
    if (Math.abs(v) > 0.05 && el.scrollLeft !== before) requestAnimationFrame(() => glide(now))
    else settle()
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    if (reduced || performance.now() - last.t > 80) v = 0 // soltó parado: sin lanzamiento
    glide(performance.now())
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}
