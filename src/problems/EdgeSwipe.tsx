import { useRef } from 'react'

const MIN_PX = 48

/** Tiras estrechas en los bordes del muro: arrastrar hacia dentro cambia de bloque, como las flechas. */
export function EdgeSwipe({ onStep }: { onStep: (d: 1 | -1) => void }) {
  const from = useRef<number | null>(null)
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
  return <>{strip('left')}{strip('right')}</>
}
