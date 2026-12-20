import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { withReturn } from '../auth/LoginPage.tsx'
import { folderNameError, type Folder } from '../data/folders.ts'
import type { ProblemListItem } from '../data/problems.ts'
import { HeartIcon } from '../ui/CardIcons.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import type { Folders } from './useFolders.ts'

type Props = {
  problem: ProblemListItem
  folders: Folders
  /** Adonde volver si antes hay que entrar o unirse */
  returnPath: string
  /** En la ficha: solo el corazón */
  compact?: boolean
  className?: string
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo guardar')

/** «♡ Guardar» (o solo el corazón): en qué carpetas está el bloque. Los borradores no se guardan. */
export function SaveButton({ problem, folders, returnPath, compact, className = 'save' }: Props) {
  const { session, profile } = useAuth()
  const [open, setOpen] = useState(false)
  if (problem.is_draft) return null
  const label = compact ? { 'aria-label': 'Guardar', title: 'Guardar' } : {}
  if (!profile) {
    return (
      <Link className={className} to={withReturn(session ? '/unirse' : '/login', returnPath)} {...label}>
        {compact ? <HeartIcon /> : '♡ Guardar'}
      </Link>
    )
  }
  const saved = folders.folders?.some((f) => f.problemIds.includes(problem.id))
  return (
    <>
      <button type="button" className={className} aria-pressed={Boolean(saved)} onClick={() => setOpen(true)} {...label}>
        {compact ? <HeartIcon /> : <><span aria-hidden="true">{saved ? '♥' : '♡'}</span> Guardar</>}
      </button>
      {/* Al body: dentro de la tarjeta, la hoja se quedaba encerrada en ella */}
      {open && createPortal(<SaveSheet problem={problem} folders={folders} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

export function SaveSheet({ problem, folders, onClose }: { problem: ProblemListItem; folders: Folders; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const all = folders.folders
  const favorites = all?.find((f) => f.isFavorites) ?? null
  const own = all?.filter((f) => !f.isFavorites) ?? []

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(message(e))
    }
    setBusy(false)
  }

  function add(e: FormEvent) {
    e.preventDefault()
    const bad = folderNameError(name, own.map((f) => f.name))
      ?? (own.length >= 20 ? 'Has llegado al máximo de 20 carpetas' : null)
    if (bad) return setError(bad)
    void run(async () => {
      await folders.create(name, problem.id)
      setName('')
    })
  }

  const [adding, setAdding] = useState(false)
  const row = (folder: Folder | null, label: string) => {
    const inside = folder?.problemIds.includes(problem.id) ?? false
    const n = folder?.problemIds.length ?? 0
    return (
      <button key={!folder || folder.isFavorites ? 'favoritos' : folder.id} type="button" className="heart-row" aria-pressed={inside}
        aria-label={label} disabled={busy} onClick={() => run(() => folders.toggle(folder, problem.id))}>
        <HeartIcon /><span>{label}</span><small>{n} {n === 1 ? 'bloque' : 'bloques'}</small>
      </button>
    )
  }

  return (
    <Sheet title={`Guardar «${problem.name}»`} onClose={onClose}>
      <p className="sub">Toca el corazón para meterlo o sacarlo de cada carpeta.</p>
      {folders.failed && <p role="alert" className="error">No se pudieron cargar tus carpetas</p>}
      {!all && !folders.failed && <p className="muted" aria-busy="true">Cargando…</p>}
      {all && (
        <>
          {row(favorites, 'Favoritos')}
          {own.map((f) => row(f, f.name))}
          {adding ? (
            <form className="new-folder" onSubmit={add}>
              <input aria-label="Nombre de la carpeta" placeholder="Nombre de la carpeta" maxLength={40} value={name} autoFocus
                onChange={(e) => { setName(e.target.value); setError(null) }} />
              <button type="submit" className="secondary" disabled={busy}>Crear</button>
            </form>
          ) : (
            <button type="button" className="heart-row add" onClick={() => setAdding(true)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg><span>Carpeta nueva</span>
            </button>
          )}
        </>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" onClick={onClose}>Listo</button>
      </div>
    </Sheet>
  )
}
