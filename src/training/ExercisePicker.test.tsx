import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Exercise } from '../data/training.ts'

const api = vi.hoisted(() => ({
  saveExercise: vi.fn(async (input: Record<string, unknown>) => ({ ...input, id: 'nuevo', owner_id: 'k' })),
  listExercises: vi.fn(), deleteExercise: vi.fn(), uploadExercisePhoto: vi.fn(), exercisePhotoUrl: (p: string) => p,
}))
vi.mock('../data/training.ts', () => api)
const { ExercisePicker } = await import('./ExercisePicker.tsx')

const x = (id: string, name: string, category: string, extra: Partial<Exercise> = {}): Exercise => ({ id, owner_id: null, name, category, description: '', photo_path: null,
  video_url: null, measure: 'kg', is_test: false, evidence: '', min_level: null, ...extra })
const exercises = [x('b', 'Press banca', 'empuje'), x('d', 'Dominadas', 'tiron'), x('t', 'Test máximo de dominada', 'tiron', { is_test: true }), x('m', 'Movilidad de hombros', 'movilidad')]

function open(habitual: string[] = []) {
  const p = { onPick: vi.fn(), onCreated: vi.fn(), onClose: vi.fn() }
  render(<ExercisePicker me="k" exercises={exercises} habitual={habitual} busy={false} {...p} />)
  return p
}
const names = () => within(screen.getByRole('list', { name: 'Ejercicios' })).getAllByRole('button').map((b) => b.querySelector('b')!.textContent)

test('empieza en Habituales, del más usado al menos; sin ninguno, en Todos y sin ese botón', () => {
  open(['m', 'b'])
  expect(screen.getByRole('button', { name: 'Habituales' })).toHaveAttribute('aria-pressed', 'true')
  expect(names()).toEqual(['Movilidad de hombros', 'Press banca'])
})
test('sin habituales empieza en Todos', () => {
  open()
  expect(screen.queryByRole('button', { name: 'Habituales' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
  expect(names()).toHaveLength(4)
})

test('al escribir se busca en todos, sin importar tildes, mayúsculas ni la categoría marcada', async () => {
  const user = userEvent.setup()
  const { onPick } = open(['b'])
  await user.click(screen.getByRole('button', { name: 'Tirón' }))
  expect(names()).toEqual(['Dominadas', 'Test máximo de dominada'])
  await user.type(screen.getByRole('searchbox', { name: 'Buscar ejercicio' }), 'MAXIMO')
  expect(names()).toEqual(['Test máximo de dominada'])
  await user.clear(screen.getByRole('searchbox'))
  await user.type(screen.getByRole('searchbox'), 'movil')
  await user.click(screen.getByRole('button', { name: /Movilidad de hombros/ }))
  expect(onPick).toHaveBeenCalledWith(exercises[3])
})

test('si no existe, se crea con el nombre ya puesto y queda elegido', async () => {
  const user = userEvent.setup()
  const { onCreated } = open(['b'])
  await user.type(screen.getByRole('searchbox'), 'Remo en anillas')
  await user.click(screen.getByRole('button', { name: 'Crear «Remo en anillas»' }))
  const form = screen.getByRole('dialog', { name: 'Nuevo ejercicio' })
  expect(within(form).getByLabelText('Nombre')).toHaveValue('Remo en anillas')
  await user.click(within(form).getByRole('button', { name: 'Guardar' }))
  expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: 'nuevo', name: 'Remo en anillas' }))
})
