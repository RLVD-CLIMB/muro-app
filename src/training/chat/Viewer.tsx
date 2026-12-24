import { useEffect, useRef, type ReactNode } from 'react'
import { useCloseWatcher } from '../../ui/useCloseWatcher.ts'

/** Pantalla completa sobre fondo oscuro: una foto, un vídeo o lo que se va a enviar. */
export function Viewer({ label, className, onClose, children }: { label: string; className?: string; onClose: () => void; children: ReactNode }) {
  useCloseWatcher(onClose)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current!.querySelector('button')!.focus({ preventScroll: true }) }, [])
  // También el gesto de volver, que manda un Escape a la ventana. Lo atiende solo lo de arriba: la hoja, si la hay, o esto.
  // Se mira antes que nadie: entre un aviso y otro la hoja ya se habría ido, y se cerrarían los dos
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (box.current!.querySelector('.sheet')) return
      e.stopPropagation()
      onClose()
    }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [onClose])
  return <div ref={box} className={className ? `w-visor ${className}` : 'w-visor'} role="dialog" aria-modal="true" aria-label={label}>{children}</div>
}
