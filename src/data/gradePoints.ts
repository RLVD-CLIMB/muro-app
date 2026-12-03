import type { GradePoints } from '../lib/league.ts'
import { supabase } from './supabase.ts'

/** Los puntos de la liga por grado, tal como los guardó el administrador */
export async function listGradePoints(): Promise<GradePoints> {
  const { data, error } = await supabase.from('grade_points').select('grade, points')
  if (error) throw new Error('No se pudieron leer los puntos de la liga')
  return Object.fromEntries(data.map((r) => [r.grade, r.points]))
}

export async function saveGradePoints(table: GradePoints): Promise<void> {
  const rows = Object.entries(table).map(([grade, points]) => ({ grade: Number(grade), points }))
  const { error } = await supabase.from('grade_points').upsert(rows)
  if (error) throw new Error('No se pudieron guardar los puntos')
}
