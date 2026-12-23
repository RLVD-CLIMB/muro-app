import { useState, type FormEvent } from 'react'
import { folderNameError, type Folder } from '../data/folders.ts'
import type { Folders } from './useFolders.ts'
import { ask } from '../ui/ask.ts'

type Props = {
  folders: Folders
  /** Id de carpeta, «favoritos», «borradores» o null (todos) */
  chosen: string | null
  onChoose: (id: string | null) => void
}

/** «Todos · ♥ Favoritos · Borradores · propias», y renombrar o borrar la elegida. */
export function FolderBar({ folders, chosen, onChoose }: Props) {
  const own = folders.folders?.filter((f) => !f.isFavorites) ?? []
  const current: Folder | undefined = own.find((f) => f.id === chosen)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const editing = renaming && renaming.id === current?.id ? renaming : null

  const chip = (id: string | null, label: string) => (
    <button key={id ?? 'todos'} type="button" aria-pressed={chosen === id} onClick={() => { setError(null); onChoose(id) }}>
      {label}
    </button>
  )

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    const bad = folderNameError(editing.name, own.filter((f) => f.id !== editing.id).map((f) => f.name))
    if (bad) return setError(bad)
    try {
      await folders.rename(editing.id, editing.name)
      setRenaming(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar')
    }
  }

  async function remove(folder: Folder) {
    if (!await ask(`¿Borrar la carpeta «${folder.name}»? Sus bloques no se borran.`, 'Borrar carpeta')) return
    try {
      await folders.remove(folder.id)
      onChoose(null)
    } catch {
      setError('No se pudo borrar la carpeta')
    }
  }

  return (
    <>
      <div role="group" aria-label="Carpetas">
        <div className="seg tabs3">
          {chip(null, 'Todos')}
          {chip('favoritos', '♥ Favoritos')}
          {chip('borradores', 'Borradores')}
        </div>
        {own.length > 0 && (chosen === 'favoritos' || current) && <div className="chips">{own.map((f) => chip(f.id, f.name))}</div>}
      </div>
      {folders.failed && <p role="alert" className="error">No se pudieron cargar tus carpetas</p>}
      {current && !editing && (
        <div className="folder-actions">
          <button type="button" className="link" onClick={() => setRenaming({ id: current.id, name: current.name })}>Renombrar</button>
          <button type="button" className="link danger" onClick={() => remove(current)}>Borrar carpeta</button>
        </div>
      )}
      {editing && (
        <form className="new-folder" onSubmit={save}>
          <input aria-label="Nombre de la carpeta" maxLength={40} value={editing.name}
            onChange={(e) => { setRenaming({ ...editing, name: e.target.value }); setError(null) }} />
          <button type="submit" className="secondary">Guardar nombre</button>
        </form>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </>
  )
}
