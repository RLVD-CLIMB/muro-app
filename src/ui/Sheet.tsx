import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { leave } from './motion.ts'

type Props = {
  title: string
  onClose: () => void
  children: ReactNode
  /** Con X arriba a la derecha para cerrarla */
  x?: boolean
  /** A pantalla completa */
  full?: boolean
  /** Con flecha arriba a la izquierda. Entonces todos los gestos de salir vuelven atrás, y `onClose` es solo la X */
  onBack?: () => void
  /** Qué dice la flecha a quien no la ve */
  backLabel?: string
}

/** Arrastre hacia abajo (px) a partir del cual la hoja se cierra. */
const CLOSE_PX = 80
/** El mismo movimiento que la ficha de la principal */
const SLIDE: KeyframeAnimationOptions = { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' }
const down = (px: number) => ({ transform: `translate3d(0, ${px}px, 0)` })

// El último toque en un botón: de ahí nace la hoja que abra. Safari no le da el foco, así que hay que apuntarlo
let tapped: { x: number; y: number; at: number } | null = null
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest?.('button, a, [role="button"]')
  if (!b) return
  const r = b.getBoundingClientRect()
  tapped = { x: r.left + r.width / 2, y: r.top + r.height / 2, at: Date.now() }
}, true)

/** Ventana flotante que sube desde abajo (estilo hoja de iOS). Se cierra con Escape, tocando fuera o arrastrándola. */
export function Sheet({ title, onClose, children, x, full, onBack, backLabel }: Props) {
  const leaveBy = onBack ?? onClose
  const titleId = useId()
  const sheet = useRef<HTMLDivElement>(null)
  const from = useRef<number | null>(null)
  /** Dónde empezó el dedo de lado, hasta saber si el gesto es de la hoja */
  const side = useRef<number | null>(null)
  // Crece desde el botón que la ha abierto; si no ha habido botón (o no quiere movimiento), sube desde abajo
  useLayoutEffect(() => {
    const el = sheet.current!
    if (!tapped || Date.now() - tapped.at > 1000 || typeof el.animate !== 'function') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    el.style.animation = 'none'
    const r = el.getBoundingClientRect()
    el.style.transformOrigin = `${tapped.x - r.left}px ${tapped.y - r.top}px`
    const born = el.animate([{ transform: 'scale(0.15)', opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], { duration: SLIDE.duration, easing: SLIDE.easing })
    // En desarrollo React lo ejecuta dos veces: sin cancelar, la segunda mediría la hoja ya encogida
    return () => born?.cancel?.()
  }, [])
  // Se vaya como se vaya, sale con el mismo movimiento
  useLayoutEffect(() => {
    const backdrop = sheet.current!.parentElement!
    return () => leave(backdrop)
  }, [])
  useEffect(() => {
    // Con una hoja sobre otra, solo la de arriba
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && [...document.querySelectorAll('.sheet')].at(-1) === sheet.current) leaveBy() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leaveBy])
  // Android: el «atrás» (botón o gesto) cierra la hoja en vez de salir de la pantalla
  const close = useRef(leaveBy)
  useEffect(() => { close.current = leaveBy })
  useEffect(() => {
    const Ctor = (window as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy: () => void } }).CloseWatcher
    if (!Ctor) return
    const w = new Ctor()
    w.onclose = () => close.current()
    return () => w.destroy()
  }, [])
  // Si todo cabe, la hoja no se desplaza por dentro: si no, el texto se movería aparte de la hoja
  useEffect(() => {
    const el = sheet.current!
    const scrolls = el.scrollHeight > el.clientHeight
    el.style.touchAction = scrolls ? 'pan-y' : 'none'
    el.style.overflowY = scrolls ? 'auto' : 'hidden'
  })
  // Safari desplaza o rebota aunque se pida que no: mientras se arrastra, se le para, salvo hacia arriba si la hoja tiene más que enseñar
  useEffect(() => {
    const el = sheet.current!
    const stop = (e: TouchEvent) => {
      if (from.current === null) return
      const scrollsUp = el.scrollHeight > el.clientHeight && e.touches[0]!.clientY < from.current
      if (!scrollsUp) e.preventDefault()
    }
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
    side.current = e.clientX
    // El dedo sigue siendo de la hoja aunque se salga de ella
    if (from.current !== null) sheet.current!.setPointerCapture?.(e.pointerId)
  }
  function onPointerMove(e: React.PointerEvent) {
    if (from.current === null) return
    const dy = e.clientY - from.current
    if (side.current !== null) {
      // Un gesto de lado no mueve la hoja: gira la figura 3D
      const dx = Math.abs(e.clientX - side.current)
      if (dx > 6 && dx > Math.abs(dy)) { from.current = null; return }
      if (Math.abs(dy) > 6) side.current = null
    }
    move(dy)
  }
  function end(e: React.PointerEvent, cancelled = false) {
    if (from.current === null) return
    const dy = e.clientY - from.current
    from.current = null
    const el = sheet.current!
    const close = !cancelled && dy >= CLOSE_PX
    move(0)
    if (typeof el.animate !== 'function') {
      if (close) leaveBy()
      return
    }
    // Desde donde la deja el dedo: se va del todo y se cierra, o vuelve a su sitio
    const slide = el.animate([down(Math.max(0, dy)), down(close ? el.offsetHeight : 0)], SLIDE)
    slide.onfinish = () => {
      if (close) leaveBy()
      // Si no se ha podido cerrar (está guardando), vuelve a su sitio
      slide.cancel()
    }
  }

  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) leaveBy() }}>
      <div ref={sheet} className={full ? 'sheet full' : 'sheet'} role="dialog" aria-modal="true" aria-labelledby={titleId}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}>
        <div className="sheet-grabber" aria-hidden="true" />
        {x && <button type="button" className="sheet-x icon-btn" aria-label="Cerrar" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
        {onBack && <button type="button" className="sheet-x izq icon-btn" aria-label={backLabel ?? 'Volver'} onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>}
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  )
}
