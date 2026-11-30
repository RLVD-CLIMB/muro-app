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

const LOADING: WallProblems = { state: 'cargando' }

/** Carga una pared (la activa si no se indica) y sus bloques. */
export function useWallProblems(versionId?: string): { data: WallProblems; remove: (id: string) => void } {
  const { profile } = useAuth()
  const userId = profile?.id
  const [loaded, setLoaded] = useState<{ versionId?: string; data: WallProblems }>({ versionId, data: LOADING })
  // Al cambiar de pared, lo de la anterior no se enseña mientras llega lo nuevo
  const data = loaded.versionId === versionId ? loaded.data : LOADING

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const wall = await loadVersion(versionId)
        const problems = wall ? await listProblems(wall.version.id) : []
        if (alive) setLoaded({ versionId, data: wall ? { state: 'listo', wall, problems } : { state: 'sin-pared' } })
      } catch {
        if (alive) setLoaded({ versionId, data: { state: 'error' } })
      }
    })()
    return () => { alive = false }
    // userId: al entrar o salir cambian los borradores que se pueden ver
  }, [versionId, userId])

  const remove = useCallback((id: string) => {
    setLoaded((l) => (l.data.state === 'listo'
      ? { ...l, data: { ...l.data, problems: l.data.problems.filter((p) => p.id !== id) } }
      : l))
  }, [])

  return { data, remove }
}
