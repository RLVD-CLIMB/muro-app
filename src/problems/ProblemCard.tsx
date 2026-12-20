import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** Deslizamiento mínimo (px): en horizontal cambia de bloque, en vertical abre o cierra. */
const SWIPE_PX = 50
const DRAG_PX = 25
/** Se mueve entera con `transform`, que el móvil anima sin recalcular nada: va fluida */
const SLIDE: KeyframeAnimationOptions = { duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
const down = (px: number) => ({ transform: `translate3d(0, ${px}px, 0)` })

/** Sin esa función (o si se pide menos movimiento), abrir y cerrar son instantáneos. */
const canAnimate = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

type Props = {
  open: boolean
  onOpen: (open: boolean) => void
  onStep: (step: 1 | -1) => void
  head: ReactNode
  children: ReactNode
}

/** La tarjeta de abajo: cerrada enseña el bloque; hacia arriba, lo demás. */
export function ProblemCard({ open, onOpen, onStep, head, children }: Props) {
  const from = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)
  /** Con ratón arrastrar es incómodo: un clic basta. Con el dedo hay que arrastrar */
  const mouse = useRef(false)
  const card = useRef<HTMLDivElement>(null)
  // Al cerrar, lo de dentro sigue pintado hasta que la ficha termina de bajar
  const [wasOpen, setWasOpen] = useState(open)
  const [closing, setClosing] = useState(false)
  if (wasOpen !== open) {
    setWasOpen(open)
    setClosing(!open && canAnimate())
  }
  const shown = open || closing
  const height = useRef(0)
  const [last, setLast] = useState(children)
  if (open && last !== children) setLast(children)

  /** La animación de crecer en marcha: mientras dura, la altura medida no es la de verdad */
  const growing = useRef<Animation | null>(null)

  // Abierta, cada vez que cambia de alto (abrir, filtros, lista) se desliza desde donde estaba
  useLayoutEffect(() => {
    const el = card.current!
    // Al abrirse deja de ocupar sitio: la pantalla guarda su alto cerrado para que el muro no salte
    if (!shown) el.parentElement?.style.setProperty('--card-closed', `${el.offsetHeight}px`)
    if (closing || growing.current) return
    const before = height.current
    height.current = el.offsetHeight
    // Cerrada está en el flujo: animarla movería el muro, que volvería a pintar y a animar (temblaba)
    if (!open || !before || before === height.current || !canAnimate()) return
    const grow = el.animate([down(height.current - before), down(0)], SLIDE)
    growing.current = grow
    grow.onfinish = () => { growing.current = null }
  })

  useLayoutEffect(() => {
    if (!closing) return
    const el = card.current!
    growing.current?.cancel()
    growing.current = null
    const closed = el.querySelector<HTMLElement>('.card-head')!.offsetHeight
    const slide = el.animate([down(0), down(el.offsetHeight - closed)], { ...SLIDE, fill: 'forwards' })
    slide.onfinish = () => {
      height.current = closed
      // No se cancela aquí: la ficha volvería un instante a su alto abierto antes de repintarse.
      // La suelta la limpieza de este efecto, ya con la ficha cerrada
      setClosing(false)
    }
    return () => slide.cancel()
  }, [closing])

  // Abierta, un arrastre hacia abajo desde cualquier punto la cierra, pero solo si lo que se desplaza por dentro
  // (filtros, lista) estaba arriba del todo al empezar: si no, ese arrastre sube la lista y hace falta otro para cerrar
  const onOpenRef = useRef(onOpen)
  useEffect(() => { onOpenRef.current = onOpen })
  useEffect(() => {
    const el = card.current!
    let t: { x: number; y: number; atTop: boolean; closing: boolean } | null = null
    const scroller = (from: Element) => {
      for (let n: Element | null = from; n && n !== el.parentElement; n = n.parentElement) {
        if (n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n
        if (n === el) break
      }
      return null
    }
    const start = (e: TouchEvent) => {
      const target = e.target as Element
      // La cabecera y los botones de abajo ya los atiende el gesto de arriba
      if (!el.classList.contains('open') || !target.closest('.card-more') || target.closest('.card-buttons')) { t = null; return }
      const s = scroller(target)
      t = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY, atTop: !s || s.scrollTop <= 0, closing: false }
    }
    const move = (e: TouchEvent) => {
      if (!t || !t.atTop) return
      const dy = e.touches[0]!.clientY - t.y
      const dx = e.touches[0]!.clientX - t.x
      if (dy > 0 && dy > Math.abs(dx)) {
        t.closing = dy >= DRAG_PX
        if (e.cancelable) e.preventDefault()
      }
    }
    const end = () => {
      if (t?.closing) { dragged.current = true; onOpenRef.current(false) }
      t = null
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', () => { t = null })
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end) }
  }, [])

  function onPointerUp(e: React.PointerEvent) {
    const start = from.current
    from.current = null
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dy) >= DRAG_PX && Math.abs(dy) > Math.abs(dx)) {
      dragged.current = true
      onOpen(dy < 0)
    } else if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      dragged.current = true
      // Como pasar página: hacia la izquierda, el siguiente
      onStep(dx < 0 ? 1 : -1)
    }
  }

  function onPointerDown(e: React.PointerEvent) {
    dragged.current = false
    mouse.current = e.pointerType === 'mouse'
    // Filtros y lista se desplazan por dentro: ahí un arrastre no es de la ficha
    const target = e.target as Element
    from.current = target.closest('.card-more') && !target.closest('.card-buttons') ? null : { x: e.clientX, y: e.clientY }
  }

  return (
    <div ref={card} className={shown ? 'pcard open' : 'pcard'}
      onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { from.current = null }}>
      <div
        className="card-head"
        onClick={(e) => {
          // El resto de la cabecera, solo con ratón; los botones y enlaces hacen lo suyo
          if (!mouse.current || dragged.current || (e.target as Element).closest('button, a, summary, details')) return
          onOpen(!open)
        }}
      >
        <button type="button" className="grip" aria-expanded={open} aria-label={open ? 'Bajar la tarjeta' : 'Más opciones de bloques'}
          // Con el dedo, para abrir hay que arrastrar; con ratón o teclado (`detail` 0) basta pulsar.
          // Tras arrastrar llega también el clic: no debe deshacer el arrastre
          onClick={(e) => { if (!dragged.current && (open || mouse.current || e.detail === 0)) onOpen(!open); dragged.current = false }} />
        {head}
      </div>
      {shown && <div className="card-more">{open ? children : last}</div>}
    </div>
  )
}
