import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'

/** A esta distancia (px) de arriba o de la barra de abajo, la página se desliza sola. */
const EDGE_TOP = 90, EDGE_BOTTOM = 150

/** Ordenar una lista arrastrando cada fila por su asa. Solo avisa al soltar. */
export function useSortable(onDrop: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; height: number } | null>(null)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const grab = (from: number) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || stop.current) return
    const handle = e.currentTarget
    const rows = [...handle.closest('li')!.parentElement!.children].map((li) => {
      const box = li.getBoundingClientRect()
      return { middle: box.top + window.scrollY + box.height / 2, height: box.height }
    })
    const start = e.clientY + window.scrollY
    let y = e.clientY, to = from, frame = 0
    const place = () => {
      const dy = y + window.scrollY - start
      const at = rows[from]!.middle + dy
      to = from
      while (to < rows.length - 1 && at > rows[to + 1]!.middle) to++
      while (to > 0 && at < rows[to - 1]!.middle) to--
      setDrag({ from, to, dy, height: rows[from]!.height })
    }
    const slide = () => {
      const by = y < EDGE_TOP ? -8 : y > window.innerHeight - EDGE_BOTTOM ? 8 : 0
      if (by) { window.scrollBy(0, by); place() }
      frame = requestAnimationFrame(slide)
    }
    const off = new AbortController()
    stop.current = () => { off.abort(); cancelAnimationFrame(frame); stop.current = null; setDrag(null) }
    const end = (drop: boolean) => () => { stop.current?.(); if (drop && to !== from) onDrop(from, to) }
    handle.setPointerCapture(e.pointerId)
    handle.addEventListener('pointermove', (m: globalThis.PointerEvent) => { y = m.clientY; place() }, off)
    handle.addEventListener('pointerup', end(true), off)
    handle.addEventListener('pointercancel', end(false), off)
    place()
    frame = requestAnimationFrame(slide)
  }
  /** Dónde se pinta cada fila mientras se arrastra: la cogida sigue al dedo y las demás le hacen sitio. */
  const styleOf = (i: number): CSSProperties | undefined => {
    if (!drag) return undefined
    const { from, to, dy, height } = drag
    if (i === from) return { transform: `translateY(${dy}px)`, zIndex: 2, transition: 'none' }
    const by = from < i && i <= to ? -height : to <= i && i < from ? height : 0
    return { transform: `translateY(${by}px)` }
  }
  return { held: drag?.from ?? null, grab, styleOf }
}
