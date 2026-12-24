import type { CSSProperties } from 'react'
import { longDate } from './Calendar.tsx'
import { hueOf, PHASE_COLORS, phaseOf, type PlannedDay } from '../lib/training.ts'

/** Un dibujo por tipo de sesión; el color va en `[data-tipo]` en styles.css. */
const PATHS: Record<string, string> = {
  dedos: 'M8 12V5a1.5 1.5 0 0 1 3 0v5m0-6a1.5 1.5 0 0 1 3 0v6m0-5a1.5 1.5 0 0 1 3 0v7c0 4-2 7-6 7-3 0-4-2-6-5l-1-2c-.6-1.4 1.2-2.4 2.2-1.2L8 14',
  gimnasio: 'M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10',
  resistencia: 'M3 15c3 0 3-6 6-6s3 6 6 6 3-6 6-6',
  movilidad: 'M5 19c0-9 6-14 15-14 0 10-6 15-12 13M5 19c3-6 6-8 10-9',
  maximos: 'M13 3L5 14h6l-1 7 8-11h-6z',
  escalada: 'M3 19l6-11 4 7 3-4 5 8z',
  test: 'M4 20V4M4 20h16M8 16l3-5 3 3 5-7',
  otro: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7l5.6-.7z',
  hecho: 'M5 12l5 5 9-10',
}

export function KindIcon({ kind, size = 18 }: { kind: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[kind] ?? PATHS.otro} />
    </svg>
  )
}

/** El color de un tipo de sesión, para cualquier elemento que lo enseñe. */
/** De qué color y con qué icono sale un ejercicio según su categoría. */
export const KIND_OF: Record<string, string> = {
  calentamiento: 'movilidad', dedos: 'dedos', tiron: 'gimnasio', empuje: 'gimnasio', core: 'gimnasio', piernas: 'gimnasio', escalada: 'resistencia', movilidad: 'movilidad',
}

export const kindProps = (kind?: string) => ({
  'data-tipo': kind,
  style: kind && hueOf(kind) != null ? ({ '--h': hueOf(kind) } as CSSProperties) : undefined,
})

/** El color de una fase: el que se le haya elegido o el de su objetivo. `none`: el que sale sin fase. */
export const phaseProps = (block?: { goal: string; color?: number | null }, none?: 'gris') => ({
  'data-fase': !block ? none : block.color != null ? 'propio' : phaseOf(block.goal),
  style: block?.color != null ? ({ '--h': block.color } as CSSProperties) : undefined,
})

export function ColorPicker({ value, busy, onPick }: { value: number | null; busy: boolean; onPick: (hue: number) => void }) {
  return (
    <div className="swatches" role="group" aria-label="Color">
      <span aria-hidden="true">Color</span>
      {PHASE_COLORS.map(([name, hue]) => (
        <button key={name} type="button" aria-label={name} aria-pressed={value === hue} disabled={busy}
          data-fase="propio" style={{ '--h': hue } as CSSProperties} onClick={() => onPick(hue)} />
      ))}
    </div>
  )
}

export const allDone = (s: PlannedDay[]) => s.length > 0 && s.every((x) => x.done)

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/** Los siete días de una semana, de un vistazo. */
export function WeekRow({ label, days, on, today, onDay }: {
  label: string; days: string[]; on: (d: string) => PlannedDay[]; today: string; onDay: (d: string) => void
}) {
  return (
    <ul className="week-row" aria-label={label}>
      {days.map((d, i) => {
        const s = on(d)
        const done = allDone(s)
        return (
          <li key={d}>
            <small aria-hidden="true">{LETTERS[i]} {Number(d.slice(8))}</small>
            <button type="button" className={done ? 'done' : s.length ? '' : 'free'} {...kindProps(s[0]?.session.kind)}
              aria-current={d === today ? 'date' : undefined}
              aria-label={`${longDate(d)}: ${s.map((x) => x.session.title).join(', ') || 'Descanso'}${done ? ', hecho' : ''}`}
              onClick={() => onDay(d)}>
              {s.length ? <KindIcon kind={done ? 'hecho' : s[0]!.session.kind} /> : <i />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
