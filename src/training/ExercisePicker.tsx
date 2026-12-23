import { useState } from 'react'
import { plain } from '../admin/userSearch.ts'
import type { Exercise } from '../data/training.ts'
import { EXERCISE_CATEGORIES, topExercises, type ExerciseCategory } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { Miniature } from './anim/Miniature.tsx'
import { EMPTY_EXERCISE, ExerciseForm } from './Library.tsx'

const HABITUAL = 'habituales'

/** Elegir un ejercicio para la sesión: con buscador, por categorías y, primero, los que más usa el entrenador. */
export function ExercisePicker({ me, exercises, habitual, busy, error, onPick, onCreated, onClose }: {
  me: string; exercises: Exercise[]
  /** Los de sus planes, uno por cada vez que salen */
  habitual: string[]
  busy: boolean; error?: string | null; onPick: (x: Exercise) => void; onCreated: (x: Exercise) => void; onClose: () => void
}) {
  const usual = topExercises(habitual).flatMap((id) => exercises.find((x) => x.id === id) ?? [])
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<string | null>(null) // null: lo primero que haya
  const [creating, setCreating] = useState(false)
  const name = search.trim()
  const on = name ? '' : tab ?? (usual.length ? HABITUAL : '')
  const shown = name ? exercises.filter((x) => plain(x.name).includes(plain(name)))
    : on === HABITUAL ? usual : exercises.filter((x) => !on || x.category === on)

  return (
    <>
      <Sheet title="Añadir ejercicio" full x onClose={onClose}>
        <label className="busca">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5" /></svg>
          <input type="search" aria-label="Buscar ejercicio" placeholder="Buscar ejercicio" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="scroll-chips" role="group" aria-label="Categoría">
          {[...(usual.length ? [[HABITUAL, 'Habituales']] : []), ['', 'Todos'], ...Object.entries(EXERCISE_CATEGORIES)].map(([k, label]) => (
            <button key={k} type="button" aria-pressed={on === k} onClick={() => { setSearch(''); setTab(k!) }}>{label}</button>
          ))}
        </div>
        {shown.length > 0 ? (
          <ul className="rows" aria-label="Ejercicios">
            {shown.map((x) => (
              <li key={x.id}>
                <button type="button" className="row" disabled={busy} onClick={() => onPick(x)}>
                  <Miniature name={x.name} category={x.category} />
                  <span className="row-txt"><b>{x.name}</b><small>{EXERCISE_CATEGORIES[x.category as ExerciseCategory]}{x.is_test && ' · test'}{x.owner_id === me && ' · tuyo'}</small></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty">
            <h2>{name ? 'No hay ninguno con ese nombre' : 'Aún no hay ninguno'}</h2>
            <p>Puedes crearlo tú. Quedará en tus ejercicios para otras veces.</p>
            <button type="button" className="big-button" onClick={() => setCreating(true)}>{name ? `Crear «${name}»` : 'Crear un ejercicio'}</button>
          </div>
        )}
      </Sheet>
      {creating && <ExerciseForm me={me} input={{ ...EMPTY_EXERCISE, name: name.slice(0, 60) }} onClose={() => setCreating(false)} onSaved={(x) => { setCreating(false); if (x) onCreated(x) }} />}
    </>
  )
}
