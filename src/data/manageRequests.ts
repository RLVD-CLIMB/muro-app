import type { Plan } from '../lib/plans.ts'
import { supabase } from './supabase.ts'

export type ManageRequest = {
  id: string
  userId: string
  siteId: string
  state: 'pendiente' | 'aceptada' | 'rechazada'
  createdAt: string
  seenAt: string | null
  /** Quién lo pide y qué rocódromo */
  person: string
  site: string
}

/** Las propias, las de los sitios que se llevan y, para el principal, todas. Si no se pueden leer, ninguna */
export async function listManageRequests(): Promise<ManageRequest[]> {
  const { data, error } = await supabase.from('manage_requests')
    .select('id, user_id, site_id, state, created_at, seen_at, profiles!manage_requests_user_id_fkey(display_name), sites!manage_requests_site_id_fkey(name)')
    .order('created_at')
  if (error) return []
  return data.map((r) => ({
    id: r.id, userId: r.user_id, siteId: r.site_id, state: r.state as ManageRequest['state'], createdAt: r.created_at, seenAt: r.seen_at,
    person: r.profiles?.display_name ?? 'Alguien', site: r.sites?.name ?? 'un rocódromo',
  }))
}

/** Los rocódromos que ya lleva alguien además del principal */
export async function managedSiteIds(): Promise<Set<string>> {
  const { data, error } = await supabase.rpc('managed_site_ids')
  if (error) throw new Error('No se pudo comprobar quién los lleva')
  return new Set(data)
}

const fail = (error: { code?: string; message: string } | null, message: string) => {
  if (error) throw new Error(error.code === 'P0001' ? error.message : message)
}

export async function requestManagement(siteId: string): Promise<void> {
  fail((await supabase.rpc('request_site_management', { s: siteId })).error, 'No se pudo enviar. Vuelve a intentarlo')
}

export async function withdrawManageRequest(id: string): Promise<void> {
  fail((await supabase.rpc('withdraw_manage_request', { r: id })).error, 'No se pudo retirar. Vuelve a intentarlo')
}

export async function answerManageRequest(id: string, accept: boolean): Promise<void> {
  fail((await supabase.rpc('answer_manage_request', { r: id, accept })).error, 'No se pudo responder. Vuelve a intentarlo')
}

/** Ya se ha visto la respuesta. Si no se guarda, volverá a salir */
export async function seenManageRequest(id: string): Promise<void> {
  await supabase.rpc('seen_manage_request', { r: id })
}

/** La elección de quien acaba de crear la cuenta; `null`: se queda con la gratuita */
export async function choosePlan(plan: Plan | null, site?: string): Promise<void> {
  fail((await supabase.rpc('choose_plan', { plan, ...(site && { site }) })).error, 'No se pudo guardar. Vuelve a intentarlo')
}
