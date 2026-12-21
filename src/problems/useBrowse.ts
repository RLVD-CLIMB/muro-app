import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { siteWalls } from '../data/currentSite.ts'
import { listProblems, type ProblemListItem } from '../data/problems.ts'
import type { GuestSample } from '../data/guest.ts'
import type { WallData } from '../data/walls.ts'
import { listPublishedWalls, loadVersion, type PublishedWall } from '../data/wallsApi.ts'

export type Browse = {
  /** Paredes publicadas del sitio actual, la activa primero; null mientras cargan */
  walls: PublishedWall[] | null
  /** Las marcadas en `?paredes=`; si no hay ninguna válida, la activa */
  selected: PublishedWall[]
  /** Los bloques de las marcadas; null mientras cargan */
  problems: ProblemListItem[] | null
  failed: boolean
  remove: (id: string) => void
}

/** Con `guest` (sin cuenta) no se pide nada: se recorre la muestra que ya ha llegado */
export function useBrowse(wanted: string | null, guest?: GuestSample): Browse {
  const { profile } = useAuth()
  const userId = profile?.id
  const [walls, setWalls] = useState<PublishedWall[] | null>(null)
  const [loaded, setLoaded] = useState<{ key: string; problems: ProblemListItem[] } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (guest) return
    let alive = true
    listPublishedWalls()
      .then((w) => { if (alive) setWalls(siteWalls(w)) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [userId, guest])

  const asked = new Set(wanted?.split(',') ?? [])
  const marked = walls?.filter((w) => asked.has(w.id)) ?? []
  const selected = marked.length ? marked : walls?.filter((w) => w.is_active) ?? []
  // userId: al entrar o salir cambian los borradores que se pueden ver
  const key = `${userId} ${selected.map((w) => w.id).join(',')}`

  useEffect(() => {
    if (!walls || guest) return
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

  if (guest) {
    const { id, name, site_id } = guest.wall.version
    const only = [{ id, name, site_id, is_active: true, is_private: false }]
    return { walls: only, selected: only, problems: guest.problems, failed: false, remove }
  }
  return { walls, selected, problems: loaded?.key === key ? loaded.problems : null, failed, remove }
}

/** Los muros de varias paredes; cada una se pide una sola vez. */
export function useWallsData(ids: readonly string[]): { walls: ReadonlyMap<string, WallData>; failed: ReadonlySet<string> } {
  const [walls, setWalls] = useState<ReadonlyMap<string, WallData>>(new Map())
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const needed = [...new Set(ids)].filter((id) => !walls.has(id) && !failed.has(id)).join(',')

  useEffect(() => {
    if (!needed) return
    let alive = true
    for (const id of needed.split(',')) {
      loadVersion(id)
        .then((w) => {
          if (!w) throw new Error('sin pared')
          if (alive) setWalls((c) => new Map(c).set(id, w))
        })
        .catch(() => { if (alive) setFailed((c) => new Set(c).add(id)) })
    }
    return () => { alive = false }
  }, [needed])

  return { walls, failed }
}

/** El muro de una pared */
export function useWallData(versionId: string | undefined): { wall: WallData | null; failed: boolean } {
  const { walls, failed } = useWallsData(versionId ? [versionId] : [])
  return { wall: (versionId && walls.get(versionId)) || null, failed: versionId !== undefined && failed.has(versionId) }
}
