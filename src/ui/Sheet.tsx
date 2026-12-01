import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  onClose: () => void
  children: ReactNode
}

/** Arrastre hacia abajo (px) a partir del cual la hoja se cierra. */
const CLOSE_PX = 80
/** El mismo movimiento que la ficha de la principal */
const SLIDE: KeyframeAnimationOptions = { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' }
const down = (px: number) => ({ transform: `translate3d(0, ${px}px, 0)` })

/** Ventana flotante que sube desde abajo (estilo hoja de iOS). Se cierra con Escape, tocando fuera o arrastrándola. */
export function Sheet({ title, onClose, children }: Props) {
  const titleId = useId()
  const sheet = useRef<HTMLDivElement>(null)
  const from = useRef<number | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // Si todo cabe, la hoja no se desplaza por dentro: si no, el texto se movería aparte de la hoja
  useEffect(() => {
    const el = sheet.current!
    const scrolls = el.scrollHeight > el.clientHeight
    el.style.touchAction = scrolls ? 'pan-y' : 'none'
    el.style.overflowY = scrolls ? 'auto' : 'hidden'
  })
  // Safari desplaza o rebota aunque se pida que no: mientras se arrastra, se le para
  useEffect(() => {
    const el = sheet.current!
    const stop = (e: TouchEvent) => { if (from.current !== null) e.preventDefault() }
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [])

  function move(dy: number) {
    sheet.current!.style.transform = dy > 0 ? `translate3d(0, ${dy}px, 0)` : ''
  }
  function onPointerDown(e: React.PointerEvent) {
    // En campos y botones el dedo es para ellos; si la hoja está desplazada, para desplazarla
    const busy = (e.target as Element).closest('input, select, textarea, button, a, label') || sheet.current!.scrollTop > 0
    from.current = busy ? null : e.clientY
    // El dedo sigue siendo de la hoja aunque se salga de ella
    if (from.current !== null) sheet.current!.setPointerCapture?.(e.pointerId)
  }
  function onPointerMove(e: React.PointerEvent) {
    if (from.current !== null) move(e.clientY - from.current)
  }
  function end(e: React.PointerEvent, cancelled = false) {
    if (from.current === null) return
    const dy = e.clientY - from.current
    from.current = null
    const el = sheet.current!
    const close = !cancelled && dy >= CLOSE_PX
    move(0)
    if (typeof el.animate !== 'function') {
      if (close) onClose()
      return
    }
    // Desde donde la deja el dedo: se va del todo y se cierra, o vuelve a su sitio
    const slide = el.animate([down(Math.max(0, dy)), down(close ? el.offsetHeight : 0)], SLIDE)
    slide.onfinish = () => {
      if (close) onClose()
      // Si no se ha podido cerrar (está guardando), vuelve a su sitio
      slide.cancel()
    }
  }

  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={sheet} className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}>
        <div className="sheet-grabber" aria-hidden="true" />
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  )
}
