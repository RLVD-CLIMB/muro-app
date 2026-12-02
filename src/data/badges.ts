import { KINDS, type BadgeDef, type BadgeKind } from '../lib/badges.ts'
import { supabase } from './supabase.ts'

type Row = { id: string; name: string; icon: string; kind: string; target: number; grade: number | null }

const toDef = (r: Row): BadgeDef => ({
  id: r.id, name: r.name, icon: r.icon, kind: r.kind as BadgeKind, target: r.target, ...(r.grade === null ? {} : { grade: r.grade }),
})

/** Las insignias que ha creado el administrador */
export async function listBadgeDefs(): Promise<BadgeDef[]> {
  const { data, error } = await supabase.from('badge_defs').select('id, name, icon, kind, target, grade').order('created_at')
  if (error) throw new Error('No se pudieron leer las insignias')
  return (data as Row[]).map(toDef)
}

export async function createBadgeDef(def: Omit<BadgeDef, 'id'> & { name: string }): Promise<void> {
  const { error } = await supabase.from('badge_defs').insert({
    name: def.name, icon: def.icon, kind: def.kind, target: def.target, grade: KINDS[def.kind].needsGrade ? def.grade ?? 0 : null,
  })
  if (error) throw new Error('No se pudo crear la insignia')
}

export async function updateBadgeDef(id: string, def: Omit<BadgeDef, 'id'> & { name: string }): Promise<void> {
  const { data, error } = await supabase.from('badge_defs').update({
    name: def.name, icon: def.icon, kind: def.kind, target: def.target, grade: KINDS[def.kind].needsGrade ? def.grade ?? 0 : null,
  }).eq('id', id).select('id')
  if (error || !data?.length) throw new Error('No se pudo guardar la insignia')
}

export async function deleteBadgeDef(id: string): Promise<void> {
  const { error } = await supabase.from('badge_defs').delete().eq('id', id)
  if (error) throw new Error('No se pudo borrar la insignia')
}
