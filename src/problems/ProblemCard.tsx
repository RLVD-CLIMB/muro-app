import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** Deslizamiento mínimo (px): en horizontal cambia de bloque, en vertical abre o cierra. */
const SWIPE_PX = 50
const DRAG_PX = 25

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
  // Al abrirse deja de ocupar sitio: la pantalla guarda su alto cerrado para que el muro no salte
  useLayoutEffect(() => {
    if (!open) card.current?.parentElement?.style.setProperty('--card-closed', `${card.current.offsetHeight}px`)
  })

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

  return (
    <div ref={card} className={open ? 'pcard open' : 'pcard'}>
      <div
        className="card-head"
        onPointerDown={(e) => {
          dragged.current = false
          mouse.current = e.pointerType === 'mouse'
          from.current = { x: e.clientX, y: e.clientY }
        }}
        onClick={(e) => {
          // El resto de la cabecera, solo con ratón; los botones y enlaces hacen lo suyo
          if (!mouse.current || dragged.current || (e.target as Element).closest('button, a, summary, details')) return
          onOpen(!open)
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { from.current = null }}
      >
        <button type="button" className="grip" aria-expanded={open} aria-label={open ? 'Bajar la tarjeta' : 'Más opciones de bloques'}
          // Con el dedo, para abrir hay que arrastrar; con ratón o teclado (`detail` 0) basta pulsar.
          // Tras arrastrar llega también el clic: no debe deshacer el arrastre
          onClick={(e) => { if (!dragged.current && (open || mouse.current || e.detail === 0)) onOpen(!open); dragged.current = false }} />
        {head}
      </div>
      {open && <div className="card-more">{children}</div>}
    </div>
  )
}
