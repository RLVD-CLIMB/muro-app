import type { Challenge, GroupClimb, Period } from '../lib/community.ts'
import { allRows } from './allRows.ts'
import { supabase } from './supabase.ts'
import type { Json } from './types.ts'

type Row = {
  attempts: number | null;
  user_id: string
  problem_id: string
  climbed_on: string
  created_at: string
  /** Sin la Básica, o ha elegido no salir */
  unranked: boolean
  profiles: { display_name: string } | null
  problems: { setter_grade: number; consensus_grade: number | null; setter_id: string; no_sharing: boolean; version_id: string } | null
}

const SELECT = 'user_id, problem_id, climbed_on, created_at, attempts, unranked, '
  + 'profiles!ascents_user_id_fkey(display_name), '
  + 'problems!ascents_problem_id_fkey(setter_grade, consensus_grade, setter_id, no_sharing, version_id)'

/** Las ascensiones del grupo (solo miembros), de un periodo o de una persona. */
export async function listClimbs(filter: { from?: string; to?: string; userId?: string }): Promise<GroupClimb[]> {
  const rows = await allRows((first, last) => {
    let query = supabase.from('ascents').select(SELECT)
    if (filter.from) query = query.gte('climbed_on', filter.from)
    if (filter.to) query = query.lte('climbed_on', filter.to)
    if (filter.userId) query = query.eq('user_id', filter.userId)
    return query.order('id').range(first, last)
  })
  return (rows as unknown as Row[]).filter((r) => r.problems).map((r) => ({
    userId: r.user_id,
    name: r.profiles?.display_name ?? '',
    hidden: r.unranked,
    problemId: r.problem_id,
    versionId: r.problems!.version_id,
    climbedOn: r.climbed_on,
    createdAt: r.created_at,
    grade: r.problems!.consensus_grade ?? r.problems!.setter_grade,
    setterId: r.problems!.setter_id,
    noSharing: r.problems!.no_sharing,
    attempts: r.attempts,
  }))
}

/** Cuándo creé cada uno de mis bloques publicados */
export async function listMySets(userId: string): Promise<string[]> {
  const rows = await allRows((from, to) => supabase.from('problems').select('created_at')
    .eq('setter_id', userId).eq('is_draft', false).order('id').range(from, to))
  return rows.map((r) => r.created_at)
}

export type Challenges = Partial<Record<Period, Challenge>>

export async function savePreferences(userId: string, patch: { hide_ranking?: boolean; challenges?: Challenges }): Promise<void> {
  const { data, error } = await supabase.from('profiles')
    .update(patch as { hide_ranking?: boolean; challenges?: NonNullable<Json> }).eq('id', userId).select('id')
  if (error || !data?.length) throw new Error('No se pudo guardar')
}
