import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import type { ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import type { PublishedWall } from '../data/wallsApi.ts'
import { DraftList } from '../folders/DraftList.tsx'
import { FolderBar } from '../folders/FolderBar.tsx'
import type { Folders } from '../folders/useFolders.ts'
import { gradeLabel } from '../lib/grades.ts'
import { problemGrade, problemMeta } from './filters.ts'
import { ProblemActions, useLongPress } from './ProblemActions.tsx'
import { ProblemThumb } from './ProblemThumb.tsx'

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
  /** Los muros cargados, por pared, para las miniaturas */
  wallData?: ReadonlyMap<string, WallData>
  onSimilar?: (p: ProblemListItem) => void
}

type View = 'filas' | 'cartas'
const VIEW_KEY = 'lista-vista'

function Item({ p, wall, meta, cards, variant, onPick, onLong }: {
  p: ProblemListItem; wall: WallData | null; meta: string; cards: boolean; variant?: boolean
  onPick: () => void; onLong: (r: DOMRect) => void
}) {
  const press = useLongPress((el) => onLong(el.getBoundingClientRect()))
  const own = wall?.version.id === p.version_id ? wall : null
  return (
    <li className={variant ? 'variante' : undefined}>
      <button type="button" className="problem-item" onClick={onPick} {...press}>
        <span className="thumb-box">
          {own ? <ProblemThumb wall={own} roles={p.roles} since={p.created_at} /> : <span className="thumb" />}
          <b className="g">{gradeLabel(problemGrade(p))}</b>
        </span>
        <span className="info">
          <strong>{p.name}</strong>
          <span className="muted">{cards ? `${p.setterName}` : meta}</span>
        </span>
      </button>
    </li>
  )
}

/** Cada variante justo debajo de su bloque principal, si este también está en la lista; si no, va sola. */
export function withVariantsUnder(list: readonly ProblemListItem[]) {
  const ids = new Set(list.map((p) => p.id))
  const kids = new Map<string, ProblemListItem[]>()
  for (const p of list) if (p.parent_id && ids.has(p.parent_id)) kids.set(p.parent_id, [...(kids.get(p.parent_id) ?? []), p])
  return list.filter((p) => !(p.parent_id && ids.has(p.parent_id))).flatMap((p) => [
    { p, variant: false, count: kids.get(p.id)?.length ?? 0 },
    ...(kids.get(p.id) ?? []).map((k) => ({ p: k, variant: true, count: 0 })),
  ])
}

/** La lista de la tarjeta: tus carpetas y los bloques según los filtros. */
export function ProblemList({ problems, filtered, walls, folders, folder, onFolder, onPick, onDeleted, wallData = new Map(), onSimilar = () => {} }: Props) {
  const { profile } = useAuth()
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'cartas' ? 'cartas' : 'filas'))
  const [menu, setMenu] = useState<{ p: ProblemListItem; r: DOMRect } | null>(null)
  const wallOf = (p: ProblemListItem) => walls.find((w) => w.id === p.version_id)
  const emptyText = folder ? 'No hay bloques en esta carpeta'
    : problems.some((p) => !p.is_draft) ? 'Ningún bloque con esos filtros'
    : 'Aún no hay bloques en esta pared'
  const choose = (v: View) => { setView(v); localStorage.setItem(VIEW_KEY, v) }

  return (
    <div className="card-list">
      <div className="list-head">
        {profile && <FolderBar folders={folders} chosen={folder} onChoose={onFolder} />}
        <div className="view-switch" role="group" aria-label="Vista de la lista">
          <button type="button" aria-pressed={view === 'filas'} aria-label="Filas" onClick={() => choose('filas')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" /></svg>
          </button>
          <button type="button" aria-pressed={view === 'cartas'} aria-label="Cartas" onClick={() => choose('cartas')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z" /></svg>
          </button>
        </div>
      </div>
      {profile && folder === 'borradores' ? <DraftList userId={profile.id} onDeleted={onDeleted} /> : (
        <>
          {!filtered && <p className="muted" aria-busy="true">Cargando…</p>}
          {filtered?.length === 0 && <p className="muted">{emptyText}</p>}
          {filtered && filtered.length > 0 && (
            <ul className={`problem-list vista-${view}`} aria-label="Bloques">
              {withVariantsUnder(filtered).map(({ p, variant, count }) => {
                const w = wallOf(p)
                return (
                  <Item key={p.id} p={p} variant={variant} wall={wallData.get(p.version_id) ?? null} cards={view === 'cartas'}
                    meta={`${problemMeta(p)}${count ? ` · ${count === 1 ? '1 variante' : `${count} variantes`}` : ''}${w && !w.is_active ? ` · ${w.name}` : ''}`}
                    onPick={() => onPick(p)} onLong={(r) => setMenu({ p, r })} />
                )
              })}
            </ul>
          )}
          <p className="muted list-hint">Mantén pulsado un bloque para ver sus acciones</p>
        </>
      )}
      {menu && <ProblemActions problem={menu.p} wall={wallData.get(menu.p.version_id) ?? null} folders={folders} anchor={menu.r} onClose={() => setMenu(null)} onSimilar={onSimilar} />}
    </div>
  )
}
