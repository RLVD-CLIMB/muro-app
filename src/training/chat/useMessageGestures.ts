import { useRef, type MouseEvent, type PointerEvent } from 'react'
import { EDGE_PX } from '../../ui/useSwipeBack.ts'

const HOLD_MS = 450
/** Hasta aquí la burbuja sigue al dedo; pasado el punto cuesta más, y soltarla responde */
const PULL = 64
const part = (el: Element) => { const row = el.closest<HTMLElement>('[data-id]'); return row && { row, id: row.dataset.id!, bubble: row.querySelector<HTMLElement>('.w-mueve')! } }

/** Deslizar una burbuja a la derecha la contesta; mantenerla pulsada (o el botón derecho) abre su menú. */
export function useMessageGestures(openMenu: (bubble: HTMLElement, id: string) => void, reply: (id: string) => void, readOnly: boolean) {
  const g = useRef<{ x: number; y: number; id: string; bubble: HTMLElement; row: HTMLElement; timer: number; moving: boolean; edge: boolean; at: number; speed: number; when: number } | null>(null)
  /** El toque que viene detrás de un gesto no pulsa lo que haya debajo */
  const swallow = useRef(false)

  const release = (done: boolean) => {
    const d = g.current
    g.current = null
    if (!d) return
    clearTimeout(d.timer)
    if (!d.moving) return
    d.bubble.style.transition = 'transform 380ms var(--spring-vivo, ease-out)'
    d.bubble.style.transform = ''
    d.row.classList.remove('tirando', 'listo')
    setTimeout(() => { d.bubble.style.transition = '' }, 400)
    if (done && (d.at > 58 || (d.at > 20 && d.speed > 0.5))) reply(d.id)
  }
  return {
    onPointerDown(e: PointerEvent) {
      const t = e.target as Element, p = part(t)
      swallow.current = false
      if (e.button || !p || t.closest('.w-reintenta, .w-anillo')) return
      g.current = {
        ...p, x: e.clientX, y: e.clientY, moving: false, edge: e.clientX <= EDGE_PX, at: 0, speed: 0, when: performance.now(),
        timer: window.setTimeout(() => { swallow.current = true; g.current = null; openMenu(p.bubble, p.id) }, HOLD_MS),
      }
    },
    onPointerMove(e: PointerEvent) {
      const d = g.current
      if (!d) return
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      if (!d.moving) {
        if (Math.hypot(dx, dy) < 9) return
        clearTimeout(d.timer)
        // En vertical manda la lista, y desde el borde, el gesto de volver del móvil
        if (readOnly || d.edge || dx < Math.abs(dy) * 1.3) { g.current = null; return }
        d.moving = true
        swallow.current = true
        d.x = e.clientX
        d.row.classList.add('tirando')
        d.row.setPointerCapture(e.pointerId)
        return
      }
      const x = Math.max(0, dx), at = x < PULL ? x : PULL + (x - PULL) * 0.22, now = performance.now()
      d.speed = (at - d.at) / Math.max(1, now - d.when)
      d.when = now
      d.at = at
      d.bubble.style.transition = 'none'
      d.bubble.style.transform = `translate3d(${at}px,0,0)`
      d.row.classList.toggle('listo', at > 58)
    },
    onPointerUp: () => release(true),
    onPointerCancel: () => release(false),
    onClickCapture(e: MouseEvent) {
      if (!swallow.current) return
      e.preventDefault()
      e.stopPropagation()
      swallow.current = false
    },
    onContextMenu(e: MouseEvent) {
      const p = part(e.target as Element)
      e.preventDefault()
      if (!p || swallow.current) return
      clearTimeout(g.current?.timer)
      g.current = null
      openMenu(p.bubble, p.id)
    },
  }
}
