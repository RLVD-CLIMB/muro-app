import { useEffect, useMemo, useState } from 'react'
import { getPlan, listClientsSessionLogs, listPlanBlocks, type PlanDetail } from '../data/training.ts'
import { lastEnd, type BlockOf } from '../lib/assign.ts'
import { coachBoard, type BoardClient } from '../lib/coachBoard.ts'
import { planDays, phaseOf } from '../lib/training.ts'
import { plansFor, type TrainingData } from './TrainingPage.tsx'

const SEEN = 'entreno-visto'
// shortcut: los avisos quitados se guardan en este móvil; a la base si el entrenador usa varios aparatos.
const readSeen = () => new Set<string>(JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[])

/** El plan que un cliente sigue hoy (o el primero, si aún no ha empezado). */
export function currentPlan(data: TrainingData, id: string, today: string) {
  const plans = plansFor(data, id)
  return plans.filter((p) => p.start_date <= today).sort((a, b) => b.start_date.localeCompare(a.start_date))[0] ?? plans[0]
}

export const activeClients = (data: TrainingData, me: string) =>
  data.links.filter((l) => l.coach_id === me && l.status === 'activo').map((l) => l.client_id)

/** Planes y sesiones de todos los clientes, resumidos para «Hoy» y «Clientes». */
export function useCoachBoard(data: TrainingData, me: string, unread: string[], today: string) {
  const ids = activeClients(data, me)
  const planIds = [...new Set(ids.flatMap((id) => currentPlan(data, id, today)?.id ?? []))]
  const key = `${ids.join(',')}|${data.plans.map((p) => p.id).join(',')}`
  const [loaded, setLoaded] = useState<{ blocks: BlockOf[]; plans: Map<string, PlanDetail>; logs: Awaited<ReturnType<typeof listClientsSessionLogs>> }>()
  const [failed, setFailed] = useState(false)
  const [seen, setSeen] = useState(readSeen)

  useEffect(() => {
    let alive = true
    Promise.all([Promise.all(planIds.map(getPlan)), listClientsSessionLogs(ids), listPlanBlocks()])
      .then(([plans, logs, blocks]) => { if (alive) setLoaded({ blocks, plans: new Map(plans.flatMap((p) => (p ? [[p.plan.id, p]] : []))), logs }) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` resume clientes y planes
  }, [key])

  const clients = useMemo(() => ids.map((id): BoardClient & { phase?: string } => {
    const d = loaded?.plans.get(currentPlan(data, id, today)?.id ?? '')
    const logs = loaded?.logs.filter((l) => l.client_id === id) ?? []
    return {
      id, name: data.names.get(id) ?? 'Miembro', logs,
      days: d ? planDays(d.plan, d.blocks, d.sessions, logs.filter((l) => l.plan_id === d.plan.id)) : [],
      // Cuenta el último que tenga: con el siguiente ya puesto, no se le acaba
      plan: d && { id: d.plan.id, end: lastEnd(plansFor(data, id), loaded!.blocks)! },
      phase: d?.blocks[0] && phaseOf(d.blocks[0].goal),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [loaded, data, key, today])

  const dismiss = (ref: string) => {
    const next = new Set(seen).add(ref)
    localStorage.setItem(SEEN, JSON.stringify([...next].slice(-500)))
    setSeen(next)
  }
  return { ...coachBoard(clients, unread, today, seen), clients, ready: Boolean(loaded), failed, dismiss }
}

export type CoachBoard = ReturnType<typeof useCoachBoard>
export { initials } from '../lib/initials.ts'
