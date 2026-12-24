import { dbMessage } from './dbMessage.ts'
import { getPlans } from './subscriptions.ts'
import { supabase } from './supabase.ts'

/** Un rocódromo que lleva esta persona; `active`: aprobado y con la suscripción, así que ya lo puede gestionar */
export type MySite = { id: string; name: string; active: boolean }
export type SitePerson = { id: string; name: string; walls: string[]; since: string }

export async function listMySites(userId: string): Promise<MySite[]> {
  const { data, error } = await supabase.from('site_admins').select('site_id').eq('user_id', userId)
  if (error) throw new Error('No se pudo comprobar tu rocódromo')
  if (data.length === 0) return []
  const [plans, sites] = await Promise.all([
    getPlans(userId),
    supabase.from('sites').select('id, name, status').in('id', data.map((d) => d.site_id)).order('name'),
  ])
  if (sites.error) throw new Error('No se pudo comprobar tu rocódromo')
  return (sites.data ?? []).map((s) => ({ id: s.id, name: s.name, active: s.status === 'aprobado' && plans.includes('sitio') }))
}

export async function listSitePeople(siteId: string): Promise<SitePerson[]> {
  const { data, error } = await supabase.rpc('site_people', { s: siteId })
  if (error) throw new Error('No se pudo cargar quién ha entrado')
  return (data ?? []).map(({ user_id, ...p }) => ({ id: user_id, ...p }))
}

export async function removeFromSite(siteId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_from_site', { s: siteId, u: userId })
  if (error) throw new Error('No se pudo quitar')
}

export async function renameSite(siteId: string, name: string): Promise<void> {
  const { error } = await supabase.rpc('rename_site', { s: siteId, name })
  if (error) throw new Error('No se pudo cambiar el nombre')
}

/** Quién lleva cada rocódromo: lo lee el administrador general */
export async function listSiteAdmins(): Promise<{ siteId: string; userId: string }[]> {
  const { data, error } = await supabase.from('site_admins').select('site_id, user_id').order('created_at')
  if (error) throw new Error('No se pudo cargar quién lleva cada rocódromo')
  return data.map((r) => ({ siteId: r.site_id, userId: r.user_id }))
}

/** Quién lleva un rocódromo y desde cuándo, de quien más tiempo lleva a quien menos */
export async function listAdminsOf(siteId: string): Promise<{ id: string; since: string }[]> {
  const { data, error } = await supabase.from('site_admins').select('user_id, created_at').eq('site_id', siteId).order('created_at')
  if (error) throw new Error('No se pudo cargar quién lo lleva')
  return data.map((r) => ({ id: r.user_id, since: r.created_at }))
}

/** Quién empieza, quién lo deja y a quién se le activa la suscripción «sitio», todo a la vez. Quien lo deja conserva la suya. */
export async function changeSiteAdmins(siteId: string, { added, removed, withPlan }: { added: string[]; removed: string[]; withPlan: string[] }): Promise<void> {
  const { error } = await supabase.rpc('change_site_admins', { s: siteId, added, removed, with_plan: withPlan })
  if (error) throw new Error(dbMessage(error, 'No se pudo guardar. Vuelve a intentarlo'))
}
