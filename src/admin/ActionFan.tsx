import { vibrate } from '../lib/sound.ts'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'

/** `label` es el nombre accesible; `short`, el texto que se ve bajo el círculo */
export type FanItem = { key: string; label: string; short: string; icon: ReactNode; run: () => void; pressed?: boolean; disabled?: boolean }

const LONG_MS = 350
/** Radios de los dos arcos (px) y cuántas opciones caben en el de dentro */
const INNER = { r: 92, n: 3 }
const OUTER_R = 194
const START = Math.PI / 10

/** Posición de la opción `k`: un cuarto de círculo de la izquierda hacia arriba, desde el botón */
function place(k: number, total: number): CSSProperties {
  const inner = k < INNER.n
  const i = inner ? k : k - INNER.n
  const n = inner ? Math.min(INNER.n, total) : total - INNER.n
  // De 18° a 90°: la fila de abajo queda por encima del botón y sus etiquetas no tocan el borde
  const t = n <= 1 ? Math.PI / 4 : START + (i / (n - 1)) * (Math.PI / 2 - START)
  const r = inner ? INNER.r : OUTER_R
  return { '--x': `${-r * Math.cos(t)}px`, '--y': `${-r * Math.sin(t)}px`, '--k': k } as CSSProperties
}

/**
 * Botón «+» con las acciones en arco, al alcance del pulgar. Un toque lo abre; también mantenerlo
 * pulsado, y entonces soltar el dedo sobre una opción la elige.
 */
export function ActionFan({ items, label }: { items: FanItem[]; label: string }) {
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const press = useRef<{ timer: number; long: boolean } | null>(null)

  const itemAt = (x: number, y: number) =>
    (document.elementFromPoint(x, y)?.closest('[data-fan-item]') as HTMLElement | null)?.dataset.fanItem ?? null

  function choose(key: string | null) {
    const item = items.find((i) => i.key === key && !i.disabled)
    if (!item) return false
    setOpen(false)
    item.run()
    return true
  }

  return (
    <div className={`fan${open ? ' open' : ''}`}>
      {open && <div className="fan-backdrop" onClick={() => setOpen(false)} />}
      <div className="fan-items" role="group" aria-label={label} inert={!open}>
        {items.map((it, k) => (
          <button key={it.key} type="button" data-fan-item={it.key} aria-label={it.label} aria-pressed={it.pressed}
            disabled={it.disabled} className={hover === it.key ? 'hover' : undefined} style={place(k, items.length)}
            onClick={() => choose(it.key)}>
            {it.icon}<small aria-hidden="true">{it.short}</small>
          </button>
        ))}
      </div>
      <button type="button" className="fan-main" aria-label={open ? 'Cerrar acciones' : label} aria-expanded={open}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId)
          press.current = { long: false, timer: window.setTimeout(() => { press.current!.long = true; vibrate(10); setOpen(true) }, LONG_MS) }
        }}
        onPointerMove={(e) => { if (press.current?.long) setHover(itemAt(e.clientX, e.clientY)) }}
        onPointerUp={(e) => {
          const p = press.current
          press.current = null
          setHover(null)
          if (!p) return
          clearTimeout(p.timer)
          // Pulsación larga: soltar sobre una opción la elige; si no, el arco sigue abierto
          if (p.long) choose(itemAt(e.clientX, e.clientY))
          else setOpen((o) => !o)
        }}
        onPointerCancel={() => { if (press.current) clearTimeout(press.current.timer); press.current = null; setHover(null) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o) } }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </div>
  )
}
