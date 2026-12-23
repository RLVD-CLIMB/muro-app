import type { ReactNode } from 'react'

type Props = { icon?: ReactNode; label: string; hint: string; name: string; on: boolean; disabled: boolean; onClick: () => void }

/** Fila con interruptor, dentro de una lista `.grupo` */
export function Switch({ icon, label, hint, name, on, disabled, onClick }: Props) {
  return (
    <li>
      <span className="switch-row">
        {icon}
        <span className="txt">{label}<small>{hint}</small></span>
        <button type="button" role="switch" className="switch" aria-checked={on} aria-label={name} disabled={disabled} onClick={onClick} />
      </span>
    </li>
  )
}
