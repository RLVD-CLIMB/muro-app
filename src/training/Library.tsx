import { useEffect, useState, type FormEvent } from 'react'
import { deleteExercise, listExercises, saveExercise, uploadExercisePhoto, type Exercise, type ExerciseInput } from '../data/training.ts'
import { EXERCISE_CATEGORIES, MEASURES, type ExerciseCategory } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { ExerciseSheet } from './ExerciseSheet.tsx'
import { KIND_OF, KindIcon, kindProps } from './kinds.tsx'
import { ask } from '../ui/ask.ts'

const MAX_PHOTO = 5 * 1024 * 1024
export const EMPTY_EXERCISE: ExerciseInput = { name: '', category: 'dedos', description: '', photo_path: null, video_url: null, measure: 'kg', is_test: false }

/** Biblioteca: la base de la app y los ejercicios propios. */
export function Library({ me, adding, onAdded }: { me: string; /** El «+» está en la cabecera de quien la pone */ adding?: boolean; onAdded?: () => void }) {
  const [list, setList] = useState<Exercise[]>()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [open, setOpen] = useState<Exercise | null>(null)
  const [editing, setEditing] = useState<{ id?: string; input: ExerciseInput } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = () => listExercises().then(setList).catch(() => setError('No se pudo cargar la biblioteca'))
  useEffect(() => { load() }, [])

  const q = search.trim().toLowerCase()
  const shown = list?.filter((x) => (!category || x.category === category) && (!q || x.name.toLowerCase().includes(q))) ?? []

  return (
    <section className="library" aria-label="Biblioteca">
      {error && <p role="alert" className="error">{error}</p>}
      <input type="search" aria-label="Buscar ejercicios" placeholder="Buscar ejercicio" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="scroll-chips" role="group" aria-label="Categoría">
        <button type="button" aria-pressed={!category} onClick={() => setCategory(null)}>Todos</button>
        {Object.entries(EXERCISE_CATEGORIES).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={category === k} onClick={() => setCategory(category === k ? null : k)}>{label}</button>
        ))}
      </div>
      {!list && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      <ul className="rows" aria-label="Ejercicios">
        {shown.map((x) => (
          <li key={x.id}>
            <button type="button" className="row" onClick={() => setOpen(x)}>
              <span className="ex-thumb" {...kindProps(KIND_OF[x.category])} aria-hidden="true"><KindIcon kind={KIND_OF[x.category] ?? 'otro'} size={24} /></span>
              <span><b>{x.name}</b><small>{EXERCISE_CATEGORIES[x.category as ExerciseCategory]}{x.is_test && ' · test'}{x.owner_id === me ? ' · tuyo' : ''}</small></span>
              <span className="chevron" aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="ghost" onClick={() => setEditing({ input: EMPTY_EXERCISE })}>Crear un ejercicio propio</button>
      {open && (
        <ExerciseSheet exercise={open} onClose={() => setOpen(null)}
          onEdit={open.owner_id === me ? () => { setEditing({ id: open.id, input: open }); setOpen(null) } : undefined} />
      )}
      {editing && <ExerciseForm me={me} {...editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </section>
  )
}

/** Crear o cambiar un ejercicio propio. `onSaved` recibe el guardado; nada, si se ha borrado. */
export function ExerciseForm({ me, id, input, onClose, onSaved }: {
  me: string; id?: string; input: ExerciseInput; onClose: () => void; onSaved: (x?: Exercise) => void
}) {
  const [v, setV] = useState<ExerciseInput>({ ...EMPTY_EXERCISE, ...input })
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<ExerciseInput>) => setV((old) => ({ ...old, ...patch }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!v.name.trim()) return setError('Ponle nombre')
    if (v.video_url?.trim() && !/^https:\/\/\S+$/.test(v.video_url.trim())) return setError('El vídeo tiene que ser un enlace https://')
    if (photo && photo.size > MAX_PHOTO) return setError('La foto ocupa más de 5 MB')
    setBusy(true)
    setError(null)
    try {
      const { name, category, description, video_url, measure, is_test } = v
      const photo_path = photo ? await uploadExercisePhoto(me, photo) : v.photo_path
      onSaved(await saveExercise({ name, category, description, video_url, measure, is_test, photo_path }, id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar')
      setBusy(false)
    }
  }
  async function remove() {
    if (!id || !await ask(`¿Borrar «${v.name}»?`, 'Borrar ejercicio')) return
    setBusy(true)
    try {
      await deleteExercise(id)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar')
      setBusy(false)
    }
  }

  return (
    <Sheet title={id ? 'Editar ejercicio' : 'Nuevo ejercicio'} onClose={onClose}>
      <form className="sheet-form" onSubmit={submit}>
        <label>Nombre<input maxLength={60} value={v.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>Categoría
          <MenuSelect label="Categoría" chosen={[v.category]} options={Object.entries(EXERCISE_CATEGORIES).map(([value, label]) => ({ value, label }))}
            onChange={([c]) => set({ category: c! })} />
        </label>
        <label>Se mide en
          <MenuSelect label="Se mide en" chosen={[v.measure]} options={Object.entries(MEASURES).map(([value, label]) => ({ value, label }))}
            onChange={([m]) => set({ measure: m! })} />
        </label>
        <label className="hide-row">
          <span>Test máximos</span>
          <button type="button" role="switch" className="switch" aria-checked={v.is_test} aria-label="Test máximos" onClick={() => set({ is_test: !v.is_test })} />
        </label>
        <label>Explicación<textarea rows={4} maxLength={2000} value={v.description} onChange={(e) => set({ description: e.target.value })} /></label>
        <label>Vídeo (enlace de YouTube, Instagram, Vimeo…)
          <input type="url" inputMode="url" placeholder="https://" value={v.video_url ?? ''} onChange={(e) => set({ video_url: e.target.value })} />
        </label>
        <label>Foto{v.photo_path && !photo && ' (ya tiene una; elige otra para cambiarla)'}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" disabled={busy}>Guardar</button>
        {id && <button type="button" className="secondary danger" disabled={busy} onClick={remove}>Borrar</button>}
        <button type="button" className="link" disabled={busy} onClick={onClose}>Cancelar</button>
      </form>
    </Sheet>
  )
}
