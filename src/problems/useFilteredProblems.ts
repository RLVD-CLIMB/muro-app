import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { myAscentIds, type ProblemListItem } from '../data/problems.ts'
import { applyFilter, filterFromParams, type ProblemFilter } from './filters.ts'

const NONE: ReadonlySet<string> = new Set()

/**
 * Los bloques publicados según los filtros de la URL. Lo comparten la principal y la
 * lista para que recorran el mismo orden. `filtered` es null mientras faltan las
 * repeticiones propias que necesita el filtro de hechos.
 */
export function useFilteredProblems(problems: ProblemListItem[]): { filter: ProblemFilter; filtered: ProblemListItem[] | null } {
  const { profile, loading } = useAuth()
  const [params] = useSearchParams()
  const userId = profile?.id
  const [ascents, setAscents] = useState<{ userId: string; ids: ReadonlySet<string> } | null>(null)

  const filter = filterFromParams(params)
  // Sin cuenta no hay repeticiones propias: el filtro de hechos no se aplica
  if (!loading && !userId) delete filter.done
  // Un autor que no está entre los que ofrece la lista se ignora
  if (filter.setterId && !problems.some((p) => !p.is_draft && p.setterName && p.setter_id === filter.setterId)) {
    delete filter.setterId
  }

  useEffect(() => {
    if (!userId) return
    let alive = true
    myAscentIds(userId)
      .catch(() => new Set<string>())
      .then((ids) => { if (alive) setAscents({ userId, ids }) })
    return () => { alive = false }
  }, [userId])

  const mine = userId && ascents?.userId === userId ? ascents.ids : null
  const waiting = filter.done !== undefined && !mine
  return { filter, filtered: waiting ? null : applyFilter(problems, filter, mine ?? NONE) }
}
