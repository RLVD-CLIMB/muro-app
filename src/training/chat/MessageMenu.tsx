import { useEffect, useLayoutEffect, useRef } from 'react'
import { REACTIONS } from '../../lib/chat.ts'
import { calm } from '../../ui/motion.ts'
import { useCloseWatcher } from '../../ui/useCloseWatcher.ts'
import { Ico, type IconName } from './pieces.tsx'

export type MenuItem = { icon: IconName; text: string; run: () => void; danger?: boolean }

/** Las opciones de un mensaje: la burbuja se queda donde estaba, con las reacciones encima y el menú debajo. */
export function MessageMenu({ bubble, mine, chosen, onReact, items, onClose }: {
  bubble: HTMLElement; mine: boolean; chosen: string | null
  /** Sin ella no se puede reaccionar */
  onReact?: (emoji: string) => void
  items: MenuItem[]; onClose: () => void
}) {
  const copy = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null)
  /** Al levantar el dedo que lo ha abierto llega un toque: solo cuenta lo que se pulsa después */
  const fresh = useRef(true)
  useCloseWatcher(onClose)
  useLayoutEffect(() => {
    const from = document.activeElement
    const c = copy.current!, b = box.current!, r = bubble.getBoundingClientRect(), clone = bubble.cloneNode(true) as HTMLElement
    clone.style.transform = ''
    c.style.width = `${r.width}px`
    c.replaceChildren(clone)
    // Si no cabe donde estaba, se mueve lo justo
    const above = onReact ? 62 : 0, below = items.length * 48 + 22, room = innerHeight - 24 - above - below
    const h = Math.min(r.height, room), y = Math.max(12 + above, Math.min(r.top, innerHeight - 12 - below - h))
    c.style.height = `${h}px`
    c.classList.toggle('corta', r.height > room)
    b.style.transform = `translate3d(0,${y - above}px,0)`
    b.style[mine ? 'right' : 'left'] = `${mine ? innerWidth - r.right : r.left}px`
    if (Math.abs(r.top - y) > 1 && !calm()) c.animate?.([{ transform: `translate3d(0,${r.top - y}px,0)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' })
    bubble.toggleAttribute('data-oculta', true)
    b.querySelector<HTMLElement>('.w-menu button')?.focus({ preventScroll: true })
    return () => {
      bubble.removeAttribute('data-oculta')
      if (from?.matches('.w-opciones')) (from as HTMLElement).focus({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se mide una vez, al abrir
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className="w-capa" role="dialog" aria-modal="true" aria-label="Opciones del mensaje" onContextMenu={(e) => e.preventDefault()}
      onPointerDown={() => { fresh.current = false }} onClickCapture={(e) => { if (fresh.current && e.detail) e.stopPropagation() }}
      onClick={(e) => { if (!(e.target as Element).closest('button')) onClose() }}>
      <div ref={box} className={`w-sobre ${mine ? 'mio' : 'suyo'}`}>
        {onReact && (
          <div className="w-emojis" role="group" aria-label="Reaccionar">
            {REACTIONS.map((e) => <button key={e} type="button" aria-label={`Reaccionar con ${e}`} aria-pressed={chosen === e} onClick={() => { onClose(); onReact(e) }}>{e}</button>)}
          </div>
        )}
        <div ref={copy} className="w-copia" aria-hidden="true" inert />
        <div className="w-menu" role="menu">
          {items.map((i) => <button key={i.text} type="button" role="menuitem" className={i.danger ? 'mal' : ''} onClick={() => { onClose(); i.run() }}>{i.text}<Ico n={i.icon} s={20} /></button>)}
        </div>
      </div>
    </div>
  )
}
