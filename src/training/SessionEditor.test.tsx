import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter, useNavigate } from 'react-router'
import type { Exercise, PlanDetail, SessionExercise } from '../data/training.ts'
import { choose, menuValue } from '../test/menu.ts'

type Row = Record<string, unknown>
const db = vi.hoisted(() => ({ now: {} as { sessions: Record<string, unknown>[]; exercises: Record<string, unknown>[] } }))
const api = vi.hoisted(() => {
  const put = (table: 'sessions' | 'exercises') => async (v: Record<string, unknown>, id?: string) => {
    const old = id ? db.now[table].find((r) => r.id === id) : undefined
    const row = { ...(table === 'exercises' && { notes: '', problem_ids: [] }), ...old, ...v, id: id ?? `n${db.now[table].length}` }
    db.now[table] = old ? db.now[table].map((r) => (r === old ? row : r)) : [...db.now[table], row]
    return row
  }
  const drop = (table: 'sessions' | 'exercises') => async (id: string) => { db.now[table] = db.now[table].filter((r) => r.id !== id) }
  return {
    saveSession: vi.fn(put('sessions')), saveSessionExercise: vi.fn(put('exercises')),
    deleteSession: vi.fn(drop('sessions')), deleteSessionExercise: vi.fn(drop('exercises')),
    listUsedExercises: vi.fn(async () => [] as string[]), listExerciseLogs: vi.fn(async (_id: string) => [] as unknown[]), listWallProblems: vi.fn(async () => []),
    saveBlock: vi.fn(), saveExercise: vi.fn(async (v: Row) => ({ ...v, id: 'propio', owner_id: 'k' })), uploadExercisePhoto: vi.fn(), exercisePhotoUrl: (p: string) => p,
    listExercises: vi.fn(), deleteExercise: vi.fn(),
  }
})
vi.mock('../data/training.ts', () => api)
const asked = vi.hoisted(() => vi.fn(async () => true))
vi.mock('../ui/ask.ts', () => ({ ask: asked, onAsk: () => () => {} }))
const { SessionEditor } = await import('./SessionEditor.tsx')

const ex = (id: string, name: string, category: string, measure: string): Exercise => ({ id, owner_id: null, name, category, description: '', photo_path: null,
  video_url: null, measure, is_test: false, evidence: '', min_level: null })
const exercises = [ex('b', 'Press banca', 'empuje', 'kg'), ex('p', 'Plancha', 'core', 'segundos'), ex('c', 'Calentamiento de dedos', 'calentamiento', 'libre')]
const row = (id: string, exercise_id: string, position: number, more: Partial<SessionExercise> = {}): SessionExercise => ({ id, session_id: 's1', position, exercise_id, section: 'principal', sets: 3, reps: 8,
  work_s: null, rest_s: null, set_rest_s: 120, load_kg: null, load_pct: null, test_exercise_id: null, rpe_target: null, grade_min: null, grade_max: null, problem_ids: [], notes: '', ...more })
const base: PlanDetail = {
  plan: { id: 'p', owner_id: 'k', name: 'Temporada', start_date: '2027-01-11', client_id: 'c', group_id: null, parent_plan_id: null, notes: '' },
  blocks: [{ id: 'b1', position: 0, name: 'Base', goal: 'base', weeks: 4, custom_weeks: [] }, { id: 'b2', position: 1, name: 'Fuerza', goal: 'fuerza', weeks: 3, custom_weeks: [] }],
  sessions: [{ id: 's1', block_id: 'b1', week: null, weekday: 2, position: 0, kind: 'gimnasio', title: 'Gimnasio', notes: '' }],
  exercises: [row('e1', 'c', 0, { section: 'calentamiento', sets: null, reps: null, set_rest_s: null, notes: 'A su ritmo' }), row('e2', 'b', 1, { load_kg: 40 }), row('e3', 'p', 2, { reps: null, work_s: 45, set_rest_s: 60 })],
}

function Screen({ start }: { start: PlanDetail }) {
  const [detail, setDetail] = useState(start)
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>gesto de volver</button>
      {!detail.sessions.some((s) => s.id === 's1') ? <p>El plan</p> : <SessionEditor detail={detail} block={detail.blocks[0]!} sessionId="s1" me="k" exercises={exercises} person={{ id: 'c', name: 'Ainhoa' }}
        onBack={() => {}} onExercise={() => {}} onChanged={async () => setDetail({ ...start, ...(db.now as unknown as Pick<PlanDetail, 'sessions' | 'exercises'>) })} />}
    </>
  )
}
function open(start: PlanDetail = base) {
  db.now = { sessions: [...start.sessions], exercises: [...start.exercises] } as unknown as typeof db.now
  render(<MemoryRouter><Screen start={start} /></MemoryRouter>)
  return userEvent.setup()
}
const names = () => within(screen.getByRole('list', { name: 'Ejercicios' })).getAllByRole('listitem').map((l) => l.querySelector('b')!.textContent)
const more = (sheet: HTMLElement, name: string) => within(within(sheet).getByRole('group', { name })).getByRole('button', { name: `Más ${name}` })
const pick = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name: 'Añadir ejercicio' }))
  return within(await screen.findByRole('dialog', { name: 'Añadir ejercicio' })).getByRole('button', { name: new RegExp(name) })
}

beforeEach(() => vi.clearAllMocks())

test('los ejercicios, en orden, con su parte y sus números', () => {
  open()
  expect(names()).toEqual(['Calentamiento de dedos', 'Press banca', 'Plancha'])
  const rows = within(screen.getByRole('list', { name: 'Ejercicios' })).getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent('CalentamientoCalentamiento de dedosA su ritmo')
  expect(rows[1]).toHaveTextContent('Parte principalPress banca3 × 8 · 40 kg · descanso 2′')
  expect(rows[2]!.textContent).toBe('Plancha3 series · 45″ · descanso 1′')
})

test('añadir press banca a una sesión vacía lo guarda con 3 × 8 y 2 min y abre sus números', async () => {
  const user = open({ ...base, exercises: [] })
  expect(screen.getByText('Esta sesión aún no tiene ejercicios.')).toBeInTheDocument()
  await user.click(await pick(user, 'Press banca'))
  expect(api.saveSessionExercise).toHaveBeenCalledWith({ session_id: 's1', exercise_id: 'b', position: 0, section: 'principal', sets: 3, reps: 8, set_rest_s: 120 })
  const sheet = await screen.findByRole('dialog', { name: 'Press banca' })
  expect(screen.queryByRole('dialog', { name: 'Añadir ejercicio' })).toBeNull()
  await user.click(within(sheet).getByRole('button', { name: 'Añadir otro' }))
  expect(await screen.findByRole('dialog', { name: 'Añadir ejercicio' })).toBeInTheDocument()
})

test('entra con los números de la última vez en el plan; en una semana retocada, sin subida', async () => {
  const user = open({ ...base, sessions: [{ ...base.sessions[0]!, week: 2 }, { ...base.sessions[0]!, id: 's2', block_id: 'b2' }],
    exercises: [row('e9', 'b', 0, { session_id: 's2', sets: 5, reps: 5, load_kg: 60, load_step: 2.5 })] })
  await user.click(await pick(user, 'Press banca'))
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ session_id: 's1', sets: 5, reps: 5, load_kg: 60, load_step: null }))
})

test('tocar dos veces el mismo ejercicio lo añade una vez', async () => {
  const user = open()
  const press = await pick(user, 'Press banca')
  fireEvent.click(press)
  fireEvent.click(press)
  await screen.findByRole('dialog', { name: 'Press banca' })
  expect(api.saveSessionExercise).toHaveBeenCalledTimes(1)
})

test('cerrar la hoja con Escape guarda solo lo cambiado; sin tocar nada, no guarda', async () => {
  const user = open()
  await user.click(screen.getByRole('button', { name: /Press banca.*40 kg/ }))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.saveSessionExercise).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /Press banca.*40 kg/ }))
  await user.click(more(screen.getByRole('dialog', { name: 'Press banca' }), 'peso'))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.saveSessionExercise).toHaveBeenCalledWith({ load_kg: 42.5 }, 'e2')
  expect(screen.getByRole('button', { name: /Press banca.*42,5 kg/ })).toBeInTheDocument()
})

test('el gesto de volver con la hoja abierta también guarda, y si falla la vuelve a abrir con sus números', async () => {
  const user = open()
  await user.click(screen.getByRole('button', { name: /Press banca.*40 kg/ }))
  await user.click(more(screen.getByRole('dialog', { name: 'Press banca' }), 'peso'))
  api.saveSessionExercise.mockRejectedValueOnce(new Error('No se pudo guardar'))
  fireEvent.click(screen.getByText('gesto de volver'))
  const again = await screen.findByRole('dialog', { name: 'Press banca' })
  expect(within(again).getByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(within(again).getByRole('textbox', { name: 'peso' })).toHaveValue('42,5')
  fireEvent.click(screen.getByText('gesto de volver'))
  await waitFor(() => expect(screen.getByRole('button', { name: /Press banca.*42,5 kg/ })).toBeInTheDocument())
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('quitar un ejercicio desde sus opciones', async () => {
  const user = open()
  await user.click(screen.getByRole('button', { name: /Plancha.*45/ }))
  await user.click(screen.getByRole('button', { name: 'Más opciones' }))
  await user.click(screen.getByRole('button', { name: 'Quitar de la sesión' }))
  await waitFor(() => expect(names()).toEqual(['Calentamiento de dedos', 'Press banca']))
  expect(api.deleteSessionExercise).toHaveBeenCalledWith('e3')
})

test('las flechas del teclado en el asa mueven el ejercicio y no pierden el sitio', async () => {
  const user = open()
  screen.getByRole('button', { name: 'Cambiar de sitio Plancha' }).focus()
  await user.keyboard('{ArrowUp}')
  await waitFor(() => expect(names()).toEqual(['Calentamiento de dedos', 'Plancha', 'Press banca']))
  expect(screen.getByRole('button', { name: 'Cambiar de sitio Plancha' })).toHaveFocus()
  expect(api.saveSessionExercise.mock.calls).toEqual([[{ position: 1, section: 'principal' }, 'e3'], [{ position: 2, section: 'principal' }, 'e2']])
})

test('cambiar el tipo cambia el título si no lo habías escrito', async () => {
  const user = open()
  await choose(user, 'Tipo', 'Movilidad')
  expect(api.saveSession).toHaveBeenLastCalledWith({ kind: 'movilidad', title: 'Movilidad' }, 's1')
  await user.click(screen.getByRole('button', { name: 'Más opciones de la sesión' }))
  const name = within(screen.getByRole('dialog', { name: 'Esta sesión' })).getByLabelText('Nombre')
  await user.clear(name)
  await user.type(name, 'Pesas')
  await user.click(screen.getByRole('button', { name: 'Listo' }))
  expect(api.saveSession).toHaveBeenLastCalledWith({ title: 'Pesas', notes: '', kind: 'movilidad' }, 's1')
  expect(await screen.findByRole('heading', { name: 'Pesas' })).toBeInTheDocument()
  await choose(user, 'Tipo', 'Gimnasio')
  expect(api.saveSession).toHaveBeenLastCalledWith({ kind: 'gimnasio' }, 's1')
  expect(screen.getByRole('heading', { name: 'Pesas' })).toBeInTheDocument()
})

test('cambiar de día la pone detrás de lo que haya', async () => {
  const user = open({ ...base, sessions: [...base.sessions, { ...base.sessions[0]!, id: 's2', weekday: 4, position: 0 }] })
  await choose(user, 'Día', 'Viernes')
  expect(api.saveSession).toHaveBeenCalledWith({ weekday: 4, position: 1 }, 's1')
  await waitFor(() => expect(menuValue('Día')).toBe('Viernes'))
})

test('un objetivo propio: con su nombre y su color', async () => {
  const user = open()
  await choose(user, 'Tipo', 'Objetivo propio…')
  const sheet = await screen.findByRole('dialog', { name: 'Esta sesión' })
  const name = within(sheet).getByLabelText('Nombre')
  await user.clear(name)
  await user.type(name, 'Placa')
  fireEvent.change(within(sheet).getByLabelText('Color'), { target: { value: '120' } })
  await user.click(within(sheet).getByRole('button', { name: 'Listo' }))
  expect(api.saveSession).toHaveBeenLastCalledWith({ title: 'Placa', notes: '', kind: 'color-120' }, 's1')
  await waitFor(() => expect(menuValue('Tipo')).toBe('Placa'))
})

test('copiar a otros días y a otra fase', async () => {
  const user = open()
  await user.click(screen.getByRole('button', { name: 'Copiar a otro día' }))
  const sheet = screen.getByRole('dialog', { name: 'Copiar «Gimnasio»' })
  expect(within(sheet).getByRole('button', { name: 'Elige un día' })).toBeDisabled()
  await user.click(within(sheet).getByRole('button', { name: 'Viernes' }))
  await user.click(within(sheet).getByRole('button', { name: 'Martes' }))
  await user.click(within(sheet).getByRole('button', { name: 'Fuerza' }))
  await user.click(within(sheet).getByRole('button', { name: 'Copiar al martes y al viernes' }))
  expect(await screen.findByText('Copiada al martes y al viernes de Fuerza')).toBeInTheDocument()
  expect(api.saveSession.mock.calls.map(([v]) => [v.block_id, v.week, v.weekday])).toEqual([['b2', null, 1], ['b2', null, 4]])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('un ejercicio creado desde el buscador queda añadido', async () => {
  const user = open()
  await user.click(screen.getByRole('button', { name: 'Añadir ejercicio' }))
  await user.type(await screen.findByRole('searchbox'), 'Remo raro')
  await user.click(screen.getByRole('button', { name: 'Crear «Remo raro»' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Nuevo ejercicio' })).getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ exercise_id: 'propio', position: 3 })))
})

test('si no se puede añadir, se dice en la misma hoja', async () => {
  const user = open()
  api.saveSessionExercise.mockRejectedValueOnce(new Error('No se pudo guardar'))
  await user.click(await pick(user, 'Plancha'))
  expect(await within(screen.getByRole('dialog', { name: 'Añadir ejercicio' })).findByRole('alert')).toHaveTextContent('No se pudo guardar')
})

test('borrar la sesión pide confirmación', async () => {
  const user = open()
  await user.click(screen.getByRole('button', { name: 'Más opciones de la sesión' }))
  await user.click(screen.getByRole('button', { name: 'Borrar sesión…' }))
  expect(asked).toHaveBeenCalledWith('¿Borrar «Gimnasio» y sus ejercicios?', 'Borrar sesión')
  expect(api.deleteSession).toHaveBeenCalledWith('s1')
  expect(await screen.findByText('El plan')).toBeInTheDocument()
})

test('arrepentirse de borrar la sesión no pierde lo escrito', async () => {
  const user = open()
  asked.mockResolvedValueOnce(false)
  await user.click(screen.getByRole('button', { name: 'Más opciones de la sesión' }))
  await user.type(screen.getByLabelText('Nota para quien la hace'), 'Sin prisa')
  await user.click(screen.getByRole('button', { name: 'Borrar sesión…' }))
  await user.click(screen.getByRole('button', { name: 'Listo' }))
  await waitFor(() => expect(api.saveSession).toHaveBeenCalledWith(expect.objectContaining({ notes: 'Sin prisa' }), 's1'))
  expect(api.deleteSession).not.toHaveBeenCalled()
})

test('un cambio mientras se guarda el anterior espera su turno', async () => {
  const user = open()
  const real = api.saveSession.getMockImplementation()!
  let go = () => {}
  api.saveSession.mockImplementationOnce(async (v, id) => { await new Promise<void>((r) => { go = r }); return real(v, id) })
  await choose(user, 'Tipo', 'Dedos')
  await choose(user, 'Día', 'Viernes')
  go()
  await waitFor(() => expect(api.saveSession).toHaveBeenCalledTimes(2))
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('✓ Guardado'))
  expect(db.now.sessions[0]).toMatchObject({ kind: 'dedos', weekday: 4 })
  expect(menuValue('Día')).toBe('Viernes')
})
