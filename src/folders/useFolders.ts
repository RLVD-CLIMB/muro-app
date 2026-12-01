import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import * as api from '../data/folders.ts'
import type { Folder } from '../data/folders.ts'

export type Folders = {
  /** null sin cuenta o mientras cargan */
  folders: Folder[] | null
  failed: boolean
  /** Mete o saca el bloque; `folder` null es Favoritos cuando aún no existe */
  toggle: (folder: Folder | null, problemId: string) => Promise<void>
  /** Crea la carpeta y, si se da, mete el bloque */
  create: (name: string, problemId?: string) => Promise<void>
  rename: (id: string, name: string) => Promise<void>
  remove: (id: string) => Promise<void>
}

export function useFolders(): Folders {
  const { profile } = useAuth()
  const userId = profile?.id
  // Con su dueño: al cambiar de cuenta nunca se ven las del anterior
  const [state, setState] = useState<{ userId: string; folders: Folder[] | null }>()
  const mine = state && state.userId === userId ? state : undefined

  const load = useCallback(() => {
    if (!userId) return Promise.resolve()
    return api.listFolders().then(
      (folders) => setState({ userId, folders }),
      () => setState({ userId, folders: null }),
    )
  }, [userId])
  useEffect(() => { load() }, [load])

  const edit = (change: (f: Folder[]) => Folder[]) =>
    setState((s) => s && s.folders ? { ...s, folders: change(s.folders) } : s)
  const setProblems = (id: string, change: (ids: string[]) => string[]) =>
    edit((all) => all.map((f) => (f.id === id ? { ...f, problemIds: change(f.problemIds) } : f)))

  async function toggle(folder: Folder | null, problemId: string) {
    const target = folder ?? await api.createFavorites()
    if (!folder) edit((all) => [target, ...all.filter((f) => f.id !== target.id)])
    const inside = target.problemIds.includes(problemId)
    // Se ve al momento; si la base no lo acepta, se vuelve atrás
    const without = (ids: string[]) => ids.filter((x) => x !== problemId)
    const withIt = (ids: string[]) => [...without(ids), problemId]
    setProblems(target.id, inside ? without : withIt)
    try {
      await (inside ? api.removeFromFolder : api.addToFolder)(target.id, problemId)
    } catch (e) {
      setProblems(target.id, inside ? withIt : without)
      throw e
    }
  }

  async function create(name: string, problemId?: string) {
    const folder = await api.createFolder(name)
    if (problemId) await api.addToFolder(folder.id, problemId)
    await load()
  }
  async function rename(id: string, name: string) {
    await api.renameFolder(id, name)
    await load()
  }
  async function remove(id: string) {
    await api.deleteFolder(id)
    edit((all) => all.filter((f) => f.id !== id))
  }

  return { folders: mine?.folders ?? null, failed: Boolean(mine && !mine.folders), toggle, create, rename, remove }
}
