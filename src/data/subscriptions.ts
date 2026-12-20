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
