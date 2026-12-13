import { useEffect, useRef } from 'react'

const MIN_PX = 48

/** Tiras estrechas en los bordes del muro: arrastrar hacia dentro cambia de bloque, como las flechas. */
export function EdgeSwipe({ onStep }: { onStep: (d: 1 | -1) => void }) {
  const from = useRef<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  // touchstart no pasivo: en el borde evita (donde el sistema lo permite) el gesto de volver atrás
  useEffect(() => {
    const strips = root.current?.querySelectorAll('.edge-swipe') ?? []
    const stop = (e: Event) => { if (e.cancelable) e.preventDefault() }
    strips.forEach((s) => s.addEventListener('touchstart', stop, { passive: false }))
    return () => strips.forEach((s) => s.removeEventListener('touchstart', stop))
  }, [])
  const strip = (side: 'left' | 'right') => (
    <div className={`edge-swipe ${side}`} aria-hidden="true"
      onPointerDown={(e) => { from.current = e.clientX; e.currentTarget.setPointerCapture?.(e.pointerId) }}
      onPointerCancel={() => { from.current = null }}
      onPointerUp={(e) => {
        const dx = from.current === null ? 0 : e.clientX - from.current
        from.current = null
        // Desde el borde izquierdo hacia la derecha va al anterior; desde el derecho hacia la izquierda, al siguiente
        if (side === 'left' ? dx >= MIN_PX : dx <= -MIN_PX) onStep(side === 'left' ? -1 : 1)
      }} />
  )
  return <div ref={root} className="edge-swipes">{strip('left')}{strip('right')}</div>
}
