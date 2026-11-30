import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listProblems, type ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import { loadVersion } from '../data/wallsApi.ts'

export type WallProblems =
  | { state: 'cargando' }
  | { state: 'error' }
  | { state: 'sin-pared' }
  | { state: 'listo'; wall: WallData; problems: ProblemListItem[] }

/** Carga una pared (la activa si no se indica) y sus bloques. */
export function useWallProblems(versionId?: string): { data: WallProblems; remove: (id: string) => void } {
  const { profile } = useAuth()
  const userId = profile?.id
  const [data, setData] = useState<WallProblems>({ state: 'cargando' })

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const wall = await loadVersion(versionId)
        const problems = wall ? await listProblems(wall.version.id) : []
        if (alive) setData(wall ? { state: 'listo', wall, problems } : { state: 'sin-pared' })
      } catch {
        if (alive) setData({ state: 'error' })
      }
    })()
    return () => { alive = false }
    // userId: al entrar o salir cambian los borradores que se pueden ver
  }, [versionId, userId])

  const remove = useCallback((id: string) => {
    setData((d) => (d.state === 'listo' ? { ...d, problems: d.problems.filter((p) => p.id !== id) } : d))
  }, [])

  return { data, remove }
}
