import { BLOCKED_MESSAGE, triesMessage } from '../auth/tries.ts'
import { dbMessage } from './dbMessage.ts'
import { supabase } from './supabase.ts'

export type SiteKind = 'rocodromo' | 'calle'
export type Site = {
  id: string
  name: string
  kind: SiteKind
  is_private: boolean
  lat: number | null
  lng: number | null
  status: string
  group_id: string | null
}
export type SiteGroup = { id: string; name: string }
export type SiteChange = Partial<Omit<Site, 'id' | 'kind'>> & { kind?: SiteKind }

const fail = (error: unknown, message: string) => {
  if (error) throw new Error(message)
}

export async function listSites(): Promise<Site[]> {
  const { data, error } = await supabase.from('sites').select('id, name, kind, is_private, lat, lng, status, group_id').order('name')
  fail(error, 'No se pudieron cargar los sitios')
  return (data ?? []) as Site[]
}

export async function listGroups(): Promise<SiteGroup[]> {
  const { data, error } = await supabase.from('site_groups').select('id, name').order('name')
  fail(error, 'No se pudieron cargar los grupos')
  return data ?? []
}

export async function createSite(site: SiteChange & { name: string; kind: SiteKind; is_private: boolean }): Promise<void> {
  const { error } = await supabase.from('sites').insert({ ...site, name: site.name.trim() })
  fail(error, 'No se pudo crear el sitio')
}

export async function updateSite(id: string, change: SiteChange): Promise<void> {
  const { error } = await supabase.from('sites').update(change).eq('id', id)
  fail(error, 'No se pudo guardar el sitio')
}

export async function createGroup(name: string): Promise<string> {
  const { data, error } = await supabase.from('site_groups').insert({ name: name.trim() }).select('id').single()
  if (error || !data) throw new Error('No se pudo crear el grupo')
  return data.id
}

export async function renameGroup(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('site_groups').update({ name: name.trim() }).eq('id', id)
  fail(error, 'No se pudo cambiar el nombre')
}

export async function renameWall(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('wall_versions').update({ name: name.trim() }).eq('id', id)
  fail(error, 'No se pudo cambiar el nombre')
}

export type Code = { version_id: string; code: string }

/** Solo el admin los puede leer */
export async function listWallCodes(): Promise<Code[]> {
  const { data, error } = await supabase.from('wall_codes').select('version_id, code')
  fail(error, 'No se pudieron cargar los códigos')
  return data ?? []
}

export async function rotateWallCode(versionId: string): Promise<void> {
  const { error } = await supabase.rpc('rotate_wall_code', { v: versionId })
  fail(error, 'No se pudo cambiar el código')
}

/** Las paredes en las que esta persona entró con su código */
export async function listMyAccess(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from('wall_access').select('version_id').eq('user_id', userId)
  fail(error, 'No se pudieron cargar tus sitios')
  return (data ?? []).map((a) => a.version_id)
}

export type Redeemed = { wall_id: string; wall: string; site_id: string; site: string }

/** null: el código no es de ninguna pared */
/** «482 913»: se lee y se dicta mejor */
export const spacedCode = (code: string) => code.replace(/^(\d{3})(\d{3})$/, '$1 $2')

export async function redeemWallCode(code: string): Promise<Redeemed | null> {
  const { data, error } = await supabase.rpc('redeem_wall_code', { code })
  if (error) throw new Error(error.message.includes('Demasiados intentos') ? BLOCKED_MESSAGE : dbMessage(error, 'No se pudo comprobar el código'))
  return data as Redeemed | null
}

/** El error de un código que no vale, con el aviso de los intentos que quedan si ya van tres fallos */
export async function wrongCode(message: string): Promise<string> {
  const { data } = await supabase.rpc('code_tries_left')
  const warning = typeof data === 'number' ? triesMessage(data) : null
  return warning ? `${message}. ${warning}` : message
}

export async function leaveWalls(userId: string, versionIds: string[]): Promise<void> {
  const { error } = await supabase.from('wall_access').delete().eq('user_id', userId).in('version_id', versionIds)
  fail(error, 'No se pudo quitar')
}

/** Los sitios que esta persona marcó con el corazón */
export async function listFavoriteSites(): Promise<string[]> {
  const { data, error } = await supabase.from('favorite_sites').select('site_id')
  fail(error, 'No se pudieron cargar tus favoritos')
  return (data ?? []).map((f) => f.site_id)
}

export async function setFavoriteSite(siteId: string, on: boolean): Promise<void> {
  const { error } = on ? await supabase.from('favorite_sites').insert({ site_id: siteId }) : await supabase.from('favorite_sites').delete().eq('site_id', siteId)
  fail(error, 'No se pudo guardar el favorito')
}
