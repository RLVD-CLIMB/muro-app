import type { Plan } from '../lib/plans.ts'
import { allRows } from './allRows.ts'
import { supabase } from './supabase.ts'

export async function getPlans(userId: string): Promise<Plan[]> {
  const { data, error } = await supabase.from('subscriptions').select('plans').eq('user_id', userId).maybeSingle()
  if (error) throw new Error('No se pudo leer la suscripción')
  return (data?.plans ?? []) as Plan[]
}

/** Las de todos: solo las lee un administrador */
export async function listSubscriptions(): Promise<Map<string, Plan[]>> {
  const rows = await allRows((from, to) => supabase.from('subscriptions').select('user_id, plans').order('user_id').range(from, to))
  return new Map(rows.map((r) => [r.user_id, r.plans as Plan[]]))
}

export async function setSubscription(userId: string, plans: Plan[]): Promise<void> {
  const { error } = await supabase.rpc('set_subscription', { u: userId, new_plans: plans })
  if (error) throw new Error('No se pudo cambiar la suscripción')
}

/** A quiénes se les cobra (hoy, a nadie) */
export async function listCharged(): Promise<Set<string>> {
  const rows = await allRows((from, to) => supabase.from('subscriptions').select('user_id').eq('charge', true).order('user_id').range(from, to))
  return new Set(rows.map((r) => r.user_id))
}

export async function setCharge(userId: string, value: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_charge', { u: userId, value })
  if (error) throw new Error('No se pudo cambiar el cobro')
}

// ── Cuentas de pago: un solo interruptor del administrador principal. Apagado, no se ve nada de esto ──

export async function paidAccounts(): Promise<boolean> {
  const { data, error } = await supabase.rpc('paid_accounts')
  if (error) throw new Error('No se pudo comprobar')
  return data
}

export async function setPaidAccounts(value: boolean): Promise<void> {
  if ((await supabase.rpc('set_paid_accounts', { value })).error) throw new Error('No se pudo guardar')
}

export type PlanRequest = { userId: string; plan: Plan; since: string }

/** Los planes pedidos que aún no se han activado: los de una persona o, para el principal, los de todas */
export async function listPlanRequests(userId?: string): Promise<PlanRequest[]> {
  const all = supabase.from('plan_requests').select('user_id, plan, created_at').order('created_at')
  const { data, error } = await (userId ? all.eq('user_id', userId) : all)
  if (error) throw new Error('No se pudieron cargar los planes pedidos')
  return data.map((r) => ({ userId: r.user_id, plan: r.plan as Plan, since: r.created_at }))
}

/** «Quiero este plan». Pedirlo dos veces es lo mismo que una */
export async function requestPlan(plan: Plan): Promise<void> {
  const { error } = await supabase.from('plan_requests').insert({ plan })
  if (error && error.code !== '23505') throw new Error('No se pudo pedir. Vuelve a intentarlo')
}

/** Retira lo pedido: uno, o todo lo de esa persona */
export async function dropPlanRequests(userId: string, plan?: Plan): Promise<void> {
  const all = supabase.from('plan_requests').delete().eq('user_id', userId)
  const { error } = await (plan ? all.eq('plan', plan) : all)
  if (error) throw new Error('No se pudo quitar. Vuelve a intentarlo')
}
