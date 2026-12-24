import { useCallback, useEffect, useState } from 'react'
import { dropPlanRequests, listPlanRequests, paidAccounts, requestPlan, type PlanRequest } from '../data/subscriptions.ts'
import type { Plan } from '../lib/plans.ts'
import { useAuth } from './AuthProvider.tsx'

/** ¿Está el cobro encendido? Con `ask` en falso no se pregunta. `null` mientras no se sepa; si no se puede saber, apagado. */
export function usePaidOn(ask = true): boolean | null {
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    if (!ask) return
    let alive = true
    Promise.resolve().then(() => paidAccounts()).then((v) => { if (alive) setOn(Boolean(v)) }, () => { if (alive) setOn(false) })
    return () => { alive = false }
  }, [ask])
  return on
}

/** Las opciones de pago. `null` mientras el administrador principal no las active (o no se sepa): entonces no se enseña ninguna. */
export function usePaid(): { asked: ReadonlyMap<Plan, string>; want: (plan: Plan) => Promise<void>; drop: (plan: Plan) => Promise<void> } | null {
  const id = useAuth().profile?.id
  const [requests, setRequests] = useState<PlanRequest[] | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    paidAccounts().then((on) => (on ? listPlanRequests(id).catch(() => []) : null)).then((r) => { if (alive) setRequests(r) }, () => {})
    return () => { alive = false }
  }, [id])
  const want = useCallback(async (plan: Plan) => {
    await requestPlan(plan)
    setRequests((old) => [...(old ?? []), { userId: id!, plan, since: new Date().toISOString() }])
  }, [id])
  const drop = useCallback(async (plan: Plan) => {
    await dropPlanRequests(id!, plan)
    setRequests((old) => old && old.filter((r) => r.plan !== plan))
  }, [id])
  return requests && { asked: new Map(requests.map((r) => [r.plan, r.since])), want, drop }
}
