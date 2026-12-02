import { useAuth } from '../auth/AuthProvider.tsx'
import type { ProblemListItem } from '../data/problems.ts'
import type { PublishedWall } from '../data/wallsApi.ts'
import { DraftList } from '../folders/DraftList.tsx'
import { FolderBar } from '../folders/FolderBar.tsx'
import type { Folders } from '../folders/useFolders.ts'
import { gradeLabel } from '../lib/grades.ts'
import { problemGrade, problemMeta } from './filters.ts'

type Props = {
  /** Ya reducidos a la carpeta elegida */
  problems: ProblemListItem[]
  /** null mientras cargan */
  filtered: ProblemListItem[] | null
  walls: PublishedWall[]
  folders: Folders
  folder: string | null
  onFolder: (id: string | null) => void
  onPick: (p: ProblemListItem) => void
  onDeleted: (id: string) => void
}

/** La lista de la tarjeta: tus carpetas y los bloques según los filtros. */
export function ProblemList({ problems, filtered, walls, folders, folder, onFolder, onPick, onDeleted }: Props) {
  const { profile } = useAuth()
  const wallOf = (p: ProblemListItem) => walls.find((w) => w.id === p.version_id)
  const emptyText = folder ? 'No hay bloques en esta carpeta'
    : problems.some((p) => !p.is_draft) ? 'Ningún bloque con esos filtros'
    : 'Aún no hay bloques en esta pared'

  return (
    <div className="card-list">
      {profile && <FolderBar folders={folders} chosen={folder} onChoose={onFolder} />}
      {profile && folder === 'borradores' ? <DraftList userId={profile.id} onDeleted={onDeleted} /> : (
        <>
          {!filtered && <p className="muted" aria-busy="true">Cargando…</p>}
          {filtered?.length === 0 && <p className="muted">{emptyText}</p>}
          {filtered && filtered.length > 0 && (
            <ul className="problem-list" aria-label="Bloques">
              {filtered.map((p) => {
                const wall = wallOf(p)
                return (
                  <li key={p.id}>
                    <button type="button" className="problem-item" onClick={() => onPick(p)}>
                      <b className="g">{gradeLabel(problemGrade(p))}</b>
                      <span className="info">
                        <strong>{p.name}</strong>
                        <span className="muted">{problemMeta(p)}{wall && !wall.is_active && ` · ${wall.name}`}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
