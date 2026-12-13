import { supabase } from './supabase.ts'

export type Variant = { id: string; name: string; setter_grade: number; setter_id: string }

/** Variantes de un bloque (los bloques que cuelgan de él) */
export async function listVariants(parent: string): Promise<Variant[]> {
  const { data, error } = await supabase.from('problems').select('id, name, setter_grade, setter_id')
    .eq('parent_id', parent).order('created_at')
  if (error) throw error
  return data
}

export async function problemName(id: string): Promise<string | null> {
  const { data, error } = await supabase.from('problems').select('name').eq('id', id).maybeSingle()
  if (error) throw error
  return data?.name ?? null
}

/** Cuelga un bloque de otro de su pared (null lo desliga). La base valida quién puede y que no haya anidados. */
export async function setProblemParent(id: string, parent: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_problem_parent', { p: id, new_parent: parent as string })
  if (error) throw new Error('No se pudo enlazar la variante')
}
