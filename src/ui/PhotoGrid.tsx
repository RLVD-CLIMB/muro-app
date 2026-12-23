import type { ReactNode } from 'react'

export type GridPhoto = { id: string; src?: string; bad?: boolean }
type Props = {
  photos: GridPhoto[]
  /** Con su número en la esquina */
  numbered?: boolean
  /** Fila de miniaturas, cuatro por fila */
  small?: boolean
  onRemove?: (id: string) => void
  /** Elegir tocando la foto; con `check`, varias, con su marca */
  selected?: ReadonlySet<string>
  onSelect?: (id: string) => void
  check?: boolean
  label?: string
  children?: ReactNode
}

/** Cuadrícula de fotos cuadradas: las de una solicitud, para verlas, quitarlas o elegir alguna. */
export function PhotoGrid({ photos, numbered, small, onRemove, selected, onSelect, check, label, children }: Props) {
  return (
    <div className={small ? 'fotos tiras' : 'fotos'} role="group" aria-label={label}>
      {photos.map((p, i) => {
        const on = selected?.has(p.id) ?? false
        const image = <img src={p.src} alt={onSelect ? '' : `Foto ${i + 1}`} />
        return onSelect ? (
          <button key={p.id} type="button" className={on ? 'foto sel' : 'foto'} aria-pressed={on} aria-label={`Foto ${i + 1}`} onClick={() => onSelect(p.id)}>
            {image}
            {check && <span className={on ? 'v' : 'v no'} aria-hidden="true">{on && '✓'}</span>}
          </button>
        ) : (
          <div key={p.id} className={p.bad ? 'foto mala' : 'foto'}>
            {image}
            {numbered && <span className="n" aria-hidden="true">{i + 1}</span>}
            {onRemove && <button type="button" className="q" aria-label={`Quitar la foto ${i + 1}`} onClick={() => onRemove(p.id)}><span aria-hidden="true">×</span></button>}
          </div>
        )
      })}
      {children}
    </div>
  )
}
