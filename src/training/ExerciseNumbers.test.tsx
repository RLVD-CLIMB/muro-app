import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Exercise, ExerciseLog, SessionExercise } from '../data/training.ts'

const api = vi.hoisted(() => ({ listWallProblems: vi.fn(async () => [{ id: 'w1', name: 'Arista', grade: 6 }]) }))
vi.mock('../data/training.ts', () => api)
const { ExerciseNumbers } = await import('./ExerciseNumbers.tsx')

const x = (id: string, name: string, category: string, measure: string, is_test = false): Exercise => ({ id, owner_id: null, name, category, description: '', photo_path: null,
  video_url: null, measure, is_test, evidence: '', min_level: null })
const press = x('b', 'Press banca', 'empuje', 'kg'), hang = x('s', 'Suspensión máxima 10"', 'dedos', 'kg'), test20 = x('t', 'Test máximo de dedos 20 mm', 'dedos', 'kg', true)
const row: SessionExercise = { id: 'e', session_id: 's', position: 0, exercise_id: 'b', section: 'principal', sets: 3, reps: 8, work_s: null, rest_s: null, set_rest_s: 120,
  load_kg: 40, load_pct: null, test_exercise_id: null, rpe_target: null, grade_min: null, grade_max: null, problem_ids: [], notes: '' }
const mark = { id: 'm', session_log_id: null, session_exercise_id: null, exercise_id: 't', date: '2026-12-01', value: 15, rpe: null, note: '' } as unknown as ExerciseLog
const weeks = [1, 2, 3, 4].map((n) => ({ n, own: false }))

function open(value: SessionExercise, exercise = press, more: Partial<Parameters<typeof ExerciseNumbers>[0]> = {}) {
  const onDone = vi.fn(async (..._a: unknown[]) => {})
  render(<ExerciseNumbers value={value} exercise={exercise} exercises={[press, hang, test20]} weeks={weeks} phase="Fuerza" person={null} onDone={onDone} {...more} />)
  return { onDone, user: userEvent.setup() }
}
const plus = (name: string) => within(screen.getByRole('group', { name })).getByRole('button', { name: `Más ${name}` })

test('sube con + y enseña el peso de cada semana de la fase', async () => {
  const { user, onDone } = open(row)
  expect(screen.queryByRole('list', { name: 'Semana a semana' })).toBeNull()
  await user.click(plus('cada semana'))
  expect(within(screen.getByRole('list', { name: 'Semana a semana' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Semana 140', 'Semana 242,5', 'Semana 345', 'Semana 447,5'])
  expect(screen.getByText('kg en cada semana de Fuerza')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Listo' }))
  expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ load_kg: 40, load_step: 2.5 }), 'cerrar')
})

test('una semana retocada no sigue la subida y se dice', async () => {
  const { user } = open(row, press, { weeks: weeks.map((w) => ({ ...w, own: w.n === 2 })) })
  await user.click(plus('cada semana'))
  expect(within(screen.getByRole('list', { name: 'Semana a semana' })).getAllByRole('listitem')[1]).toHaveTextContent('Semana 2•')
})

test('sin semanas que subir (semana retocada o fase de una) no se ofrece', () => {
  open(row, press, { weeks: null })
  expect(screen.queryByRole('group', { name: 'cada semana' })).toBeNull()
})

test('el número se puede escribir, con coma', async () => {
  const { user, onDone } = open(row)
  const kg = screen.getByRole('textbox', { name: 'peso' })
  await user.clear(kg)
  await user.type(kg, '42,5')
  await user.click(screen.getByRole('button', { name: 'Añadir otro' }))
  expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ load_kg: 42.5 }), 'otro')
})

test('en % de su test dice cuántos kilos le saldrán, o que aún no lo ha hecho', async () => {
  const pct = { ...row, exercise_id: 's', reps: null, work_s: 10, load_kg: null, load_pct: 85, test_exercise_id: 't' }
  open(pct, hang, { person: { name: 'Ainhoa', marks: [mark] } })
  expect(screen.getByText('Ainhoa hizo 15 kg: le saldrán 13 kg')).toBeInTheDocument()
})
test('sin test hecho, sin persona y en el plan propio', () => {
  const pct = { ...row, load_kg: null, load_pct: 85, test_exercise_id: 't' }
  const { rerender } = render(<ExerciseNumbers value={pct} exercise={hang} exercises={[hang, test20]} weeks={null} phase="" person={{ name: 'Ainhoa', marks: [] }} onDone={async () => {}} />)
  expect(screen.getByText('Ainhoa aún no ha hecho ese test')).toBeInTheDocument()
  rerender(<ExerciseNumbers value={pct} exercise={hang} exercises={[hang, test20]} weeks={null} phase="" person={null} onDone={async () => {}} />)
  expect(screen.getByText('A cada uno le saldrá según su test')).toBeInTheDocument()
  rerender(<ExerciseNumbers value={pct} exercise={hang} exercises={[hang, test20]} weeks={null} phase="" person={{ name: null, marks: [mark] }} onDone={async () => {}} />)
  expect(screen.getByText('Hiciste 15 kg: te saldrán 13 kg')).toBeInTheDocument()
})

test('pasar a % del test propone el test de su categoría', async () => {
  const { user, onDone } = open({ ...row, reps: null, work_s: 10, load_kg: 10 }, hang)
  await user.click(screen.getByRole('button', { name: '% de su test' }))
  await user.click(screen.getByRole('button', { name: 'Listo' }))
  expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ load_kg: null, load_pct: 80, test_exercise_id: 't' }), 'cerrar')
})

test('abrir y cerrar sin tocar nada devuelve lo mismo, aunque sea antiguo y raro', async () => {
  const old = { ...row, work_s: 20, load_kg: 0, sets_max: 2, notes: 'Despacio ' }
  const { user, onDone } = open(old)
  expect(screen.getByRole('group', { name: 'de trabajo' })).toBeInTheDocument() // los segundos guardados se ven
  await user.keyboard('{Escape}')
  expect(onDone.mock.calls[0]![0]).toBe(old)
})

test('«Más opciones»: se abre sola si ya hay algo puesto; tope, esfuerzo, parte, nota y sitio', async () => {
  const { user, onDone } = open(row)
  expect(screen.queryByRole('button', { name: /Series, hasta/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Más opciones' }))
  await user.click(screen.getByRole('button', { name: 'Series, hasta Sin tope' }))
  await user.click(plus('series, hasta'))
  await user.click(screen.getByRole('button', { name: 'Parte de la sesión Parte principal' }))
  await user.click(screen.getByRole('button', { name: 'Compensatorio' }))
  await user.click(screen.getByRole('button', { name: 'Nota Sin nota' }))
  await user.type(screen.getByRole('textbox', { name: 'Nota' }), 'Despacio')
  await user.click(screen.getByRole('button', { name: 'Subir' }))
  expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ sets_max: 5, section: 'compensatorio', notes: 'Despacio' }), 'subir')
})
test('con una nota puesta, «Más opciones» sale abierta', () => {
  open({ ...row, notes: 'Bajar en 3 segundos' })
  expect(screen.getByRole('button', { name: 'Nota Bajar en 3 segundos' })).toBeInTheDocument()
})

test('si no se puede guardar, la hoja sigue abierta con sus números y lo dice', async () => {
  const { user } = open(row, press, { onDone: async () => { throw new Error('No se pudo guardar') } })
  await user.click(plus('series'))
  await user.click(screen.getByRole('button', { name: 'Listo' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(screen.getByRole('textbox', { name: 'series' })).toHaveValue('4')
})
