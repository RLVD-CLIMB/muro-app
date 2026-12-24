import { useState } from 'react'
import type { Member } from '../data/members.ts'
import { initials } from '../lib/initials.ts'
import { missingPlan, whatChanges, type Person } from '../lib/managers.ts'
import { planSummary, type Plan } from '../lib/plans.ts'
import { shortDay } from '../lib/today.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { Switch } from '../ui/Switch.tsx'
import { matchesSearch } from './userSearch.ts'

const list = new Intl.ListFormat('es')

/** Los datos de una persona que hacen falta para decir quién lleva un rocódromo */
export const personOf = (m: Member, plans: ReadonlyMap<string, Plan[]>): Person => ({ id: m.id, name: m.name, isAdmin: m.isAdmin, plans: plans.get(m.id) ?? [] })

type Props = {
  title: string
  members: readonly Member[]
  plans: ReadonlyMap<string, Plan[]>
  me: string
  /** Quién sale marcado al abrirla */
  current: readonly string[]
  /** Cómo sale el interruptor de la suscripción */
  activate: boolean
  /** Quien pidió el rocódromo y cómo se dice */
  asked?: { id: string; text: string }
  since?: ReadonlyMap<string, string>
  /** Ya lo lleva alguien: se dice quién empieza y quién lo deja */
  moving?: boolean
  busy: boolean
  error: string | null
  onClose: () => void
  /** `withPlan`: a quiénes hay que activarles la suscripción */
  onSave: (chosen: { ids: string[]; withPlan: string[]; activate: boolean }) => void
  onInvite?: () => void
}

/** Marcar a una o a varias personas para que lleven un rocódromo: marcar añade y desmarcar quita. Solo para el administrador principal. */
export function ManagersSheet({ title, members, plans, me, current, activate, asked, since, moving, busy, error, onClose, onSave, onInvite }: Props) {
  const [ids, setIds] = useState<readonly string[]>(current)
  const [withPlan, setWithPlan] = useState(activate)
  const [search, setSearch] = useState('')
  const people = members.filter((m) => !m.isGeneric)
  const ctx = { me }
  const pick = (some: readonly string[]) => some.flatMap((id) => people.filter((m) => m.id === id)).map((m) => personOf(m, plans))
  const missing = missingPlan(pick(ids))
  const added = ids.filter((id) => !current.includes(id)), removed = current.filter((id) => !ids.includes(id))
  const changed = added.length > 0 || removed.length > 0 || (missing.length > 0 && withPlan !== activate)

  const found = search.trim() ? people.filter((m) => matchesSearch(m, search)).map((m) => m.id) : null
  const usual = [me, ...(asked ? [asked.id] : []), ...people.filter((m) => plans.get(m.id)?.includes('sitio')).map((m) => m.id)]
  // Lo marcado siempre está a la vista, aunque no encaje con lo que se busca
  const shown = [...new Set([...current, ...(found ? [...ids.filter((id) => !found.includes(id)), ...found] : [...usual, ...ids])])].flatMap((id) => people.filter((m) => m.id === id))

  const detail = (m: Member) => {
    if (m.id === me) return 'Administrador principal'
    const from = since?.get(m.id)
    return [!from && m.id === asked?.id && asked.text, m.isAdmin ? 'Administrador' : planSummary(plans.get(m.id) ?? []), from && `desde el ${shortDay(from)}`].filter(Boolean).join(' · ')
  }
  const who = list.format(missing.map((p) => p.name))

  return (
    <Sheet title={title} onClose={() => { if (!busy) onClose() }}>
      <p className="sub">Marca a una o a varias personas.</p>
      <input type="search" className="buscar" aria-label="Buscar por nombre" placeholder={`Buscar entre ${people.length} personas`} value={search} onChange={(e) => setSearch(e.target.value)} />
      <ul className="rows ulist" aria-label="Personas">
        {shown.map((m) => (
          <li key={m.id}>
            <button type="button" className="sel" aria-pressed={ids.includes(m.id)} disabled={busy} onClick={() => setIds(ids.includes(m.id) ? ids.filter((x) => x !== m.id) : [...ids, m.id])}>
              <span className="av" aria-hidden="true">{m.id === me ? 'TÚ' : initials(m.name)}</span>
              <span><strong>{m.id === me ? 'Tú' : m.name}</strong><small>{detail(m)}</small></span>
            </button>
          </li>
        ))}
      </ul>
      {found?.length === 0 && <p className="muted resumen">Nadie con ese nombre.</p>}
      {missing.length > 0 && (
        <ul className="grupo estado">
          <Switch label={`Activar la suscripción de ${who}`} name={`Activar la suscripción de ${who}`} hint={`Sin la de Administrador de sitio no ${missing.length === 1 ? 'puede' : 'pueden'} gestionarlo`} on={withPlan} disabled={busy} onClick={() => setWithPlan(!withPlan)} />
        </ul>
      )}
      {ids.length === 0 ? <p role="status" className="muted resumen">Marca al menos a una persona.</p> : moving && (added.length > 0 || removed.length > 0) && (
        <p role="status" className="muted resumen">{whatChanges(pick(added), pick(removed), ctx).map((x, i) => <span key={x.verb}>{i > 0 && ' '}<b>{x.verb}</b> {x.who}</span>)}</p>
      )}
      {onInvite && !changed && <button type="button" className="secondary ancho invitar" disabled={busy} onClick={onInvite}>Invitar a alguien sin cuenta</button>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" disabled={busy || !changed || ids.length === 0} onClick={() => onSave({ ids: [...ids], withPlan: withPlan ? missing.map((p) => p.id) : [], activate: withPlan })}>Guardar</button>
        <button type="button" className="link" disabled={busy} onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}
