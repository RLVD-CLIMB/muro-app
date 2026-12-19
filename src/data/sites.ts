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
