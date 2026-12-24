import { useMemo } from 'react'
import type { Plan } from '../data/training.ts'
import { addDays, mondayOf } from '../lib/training.ts'
import { useBackable } from '../ui/useBackable.ts'
import { useOwnScroll } from '../ui/useOwnScroll.ts'
import { MyPlan } from './MyPlan.tsx'

/** El plan (o una de sus sesiones) como lo ve quien lo sigue, sin poder tocar nada. */
export function ClientView({ plan, person, level, today, session, onBack }: {
  plan: Plan; level: string | null; today: string; session?: string; onBack: () => void
  /** `null` en una plantilla o un grupo: se ve sin marcas de nadie */
  person: { id: string; name: string | null } | null
}) {
  useOwnScroll()
  const plans = useMemo(() => [plan], [plan])
  const [day, setDay] = useBackable('dia')
  return (
    <main className="narrow training como">
      <div className="nav-top">
        <button type="button" className="back-nav" onClick={() => (day ? setDay(null) : onBack())}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{session ? 'Sesión' : 'Plan'}
        </button>
        <span className="titulo">Así lo ve {person?.name ?? 'el cliente'}</span>
      </div>
      {/* Sin persona no hay un «hoy»: el día antes de empezar enseña la primera semana */}
      <MyPlan plans={plans} clientId={person?.id ?? null} today={person ? today : addDays(mondayOf(plan.start_date), -1)} level={level} readOnly={{ session }} />
    </main>
  )
}
