import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listProblems, type ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import { listPublishedWalls, loadVersion, type PublishedWall } from '../data/wallsApi.ts'

export type Browse = {
  /** Paredes publicadas, la activa primero; null mientras cargan */
  walls: PublishedWall[] | null
  /** Las marcadas en `?paredes=`; si no hay ninguna válida, la activa */
  selected: PublishedWall[]
  /** Los bloques de las marcadas; null mientras cargan */
  problems: ProblemListItem[] | null
  failed: boolean
  remove: (id: string) => void
}

export function useBrowse(wanted: string | null): Browse {
  const { profile } = useAuth()
  const userId = profile?.id
  const [walls, setWalls] = useState<PublishedWall[] | null>(null)
  const [loaded, setLoaded] = useState<{ key: string; problems: ProblemListItem[] } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    listPublishedWalls()
      .then((w) => { if (alive) setWalls(w) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [userId])

  const asked = new Set(wanted?.split(',') ?? [])
  const marked = walls?.filter((w) => asked.has(w.id)) ?? []
  const selected = marked.length ? marked : walls?.filter((w) => w.is_active) ?? []
  // userId: al entrar o salir cambian los borradores que se pueden ver
  const key = `${userId} ${selected.map((w) => w.id).join(',')}`

  useEffect(() => {
    if (!walls) return
    let alive = true
    Promise.all(selected.map((w) => listProblems(w.id)))
      .then((lists) => { if (alive) setLoaded({ key, problems: lists.flat() }) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
    // `selected` cambia en cada pintado: lo que decide cuándo pedir es la clave
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walls, key])

  const remove = useCallback((id: string) => {
    setLoaded((l) => l && { ...l, problems: l.problems.filter((p) => p.id !== id) })
  }, [])

  return { walls, selected, problems: loaded?.key === key ? loaded.problems : null, failed, remove }
}

/** El muro de una pared, cada una se pide una sola vez. */
export function useWallData(versionId: string | undefined): { wall: WallData | null; failed: boolean } {
  const [cache, setCache] = useState<ReadonlyMap<string, WallData>>(new Map())
  const [failedId, setFailedId] = useState<string>()
  const cached = versionId ? cache.get(versionId) : undefined
  const needed = versionId && !cached ? versionId : undefined

  useEffect(() => {
    if (!needed) return
    let alive = true
    loadVersion(needed)
      .then((w) => {
        if (!w) throw new Error('sin pared')
        if (alive) setCache((c) => new Map(c).set(needed, w))
      })
      .catch(() => { if (alive) setFailedId(needed) })
    return () => { alive = false }
  }, [needed])

  return { wall: cached ?? null, failed: versionId !== undefined && failedId === versionId }
}
