import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'

type Option = { value: string; label: string }

const CLOSE_MS = 140
const ROW = 46
const MIN_WIDTH = 240

type Props = {
  label: string
  options: Option[]
  /** Los valores marcados */
  chosen: string[]
  /** Varias a la vez: el menú sigue abierto y nunca se queda sin ninguna */
  multiple?: boolean
  onChange: (values: string[]) => void
  /** Texto fijo del botón: sin él muestra lo elegido (con él sirve de menú de acciones) */
  text?: string
}

/**
 * Desplegable al estilo del menú de iOS. Flota por encima de todo (hojas y tarjetas no lo recortan),
 * se abre hacia donde quepa y se cierra tocando fuera, con el botón, con Escape o al desplazar.
 */
export function MenuSelect({ label, options, chosen, multiple, onChange, text: fixedText }: Props) {
  const [open, setOpenNow] = useState(false)
  // Al cerrar, el menú sigue un instante para su animación de salida
  const [closing, setClosing] = useState(false)
  const [place, setPlace] = useState<{ up: boolean; style: CSSProperties } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const shown = open && !closing

  const setOpen = (next: boolean) => {
    clearTimeout(timer.current)
    if (next) { setClosing(false); setOpenNow(true); return }
    setClosing(true)
    timer.current = window.setTimeout(() => { setOpenNow(false); setClosing(false) }, CLOSE_MS)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  // Sitio en pantalla: bajo el botón o, si no cabe, encima
  useLayoutEffect(() => {
    if (!open || !box.current) return
    const b = box.current.getBoundingClientRect()
    const below = innerHeight - b.bottom - 12, above = b.top - 12
    const need = Math.min(options.length * ROW + 8, innerHeight / 2)
    const up = below < need && above > below
    // Nunca más estrecho que un menú de iOS, aunque el botón lo sea
    const width = Math.min(Math.max(b.width, MIN_WIDTH), innerWidth - 16)
    setPlace({
      up,
      style: {
        left: Math.max(8, Math.min(b.left, innerWidth - width - 8)), width, maxHeight: Math.max(ROW * 3, Math.min(up ? above : below, innerHeight * 0.6)),
        ...(up ? { bottom: innerHeight - b.top + 4 } : { top: b.bottom + 4 }),
      },
    })
  }, [open, options.length])

  // Lo elegido, a la vista al abrir
  useLayoutEffect(() => {
    if (!shown || !place || !list.current) return
    const el = list.current.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (el) list.current.scrollTop = el.offsetTop - (list.current.clientHeight - el.offsetHeight) / 2
  }, [shown, place])

  useEffect(() => {
    if (!shown) return
    const inside = (t: EventTarget | null) => Boolean(box.current?.contains(t as Node) || list.current?.contains(t as Node))
    // Tocar fuera solo cierra el menú, como en iOS: ese toque no llega a lo de debajo (por ejemplo, el fondo de una hoja)
    const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault() }
    const out = (e: Event) => {
      if (inside(e.target)) return
      setOpen(false)
      if (e.type !== 'pointerdown') return
      document.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 500)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', out)
    document.addEventListener('scroll', out, true)
    document.addEventListener('keydown', esc)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', out)
      document.removeEventListener('scroll', out, true)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('resize', close)
    }
  })

  function pick(value: string) {
    if (!multiple) { setOpen(false); if (chosen[0] !== value) onChange([value]); return }
    const next = chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value]
    if (next.length) onChange(next)
  }

  const text = fixedText ?? (options.filter((o) => chosen.includes(o.value)).map((o) => o.label).join(', ') || 'Ninguna')
  return (
    <div className="menu-select" role="group" aria-label={label} ref={box}>
      <button type="button" className="select-button" aria-haspopup="true" aria-expanded={shown} aria-controls={open ? id : undefined}
        onClick={() => setOpen(!shown)}>
        <span>{text}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && createPortal(
        <div id={id} ref={list} role="group" aria-label={`Opciones de ${label}`}
          className={`select-options${place?.up ? ' up' : ''}${closing ? ' closing' : ''}`} style={place?.style}>
          {options.map((o) => (
            <button key={o.value} type="button" aria-pressed={chosen.includes(o.value)} onClick={() => pick(o.value)}>{o.label}</button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  )
}
