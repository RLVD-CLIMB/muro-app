import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listExercises: vi.fn(async () => [{ id: 'e1', name: 'Dominadas', category: 'fuerza', measure: 'reps', is_test: false, owner_id: null, description: '', photo_path: null, video_url: null }] as unknown[]),
  saveExercise: vi.fn(async (..._a: unknown[]) => ({})), deleteExercise: vi.fn(), uploadExercisePhoto: vi.fn(),
}))
vi.mock('../data/training.ts', () => api)
const { Library } = await import('./Library.tsx')

beforeEach(() => vi.clearAllMocks())

it('cada ejercicio con su figura, y sin botón de crear abajo', async () => {
  render(<Library me="k" />)
  const row = await screen.findByRole('button', { name: /Dominadas/ })
  expect(row.querySelector('.ex-thumb.fig img')).not.toBeNull()
  expect(screen.queryByRole('button', { name: 'Crear un ejercicio propio' })).toBeNull()
})

it('con «adding» se abre vacío; al cancelar avisa y recarga', async () => {
  const onAdded = vi.fn()
  const { rerender } = render(<Library me="k" adding onAdded={onAdded} />)
  expect(screen.getByRole('dialog', { name: 'Nuevo ejercicio' })).toBeInTheDocument()
  expect(screen.getByLabelText('Nombre')).toHaveValue('')
  await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(onAdded).toHaveBeenCalledTimes(1)
  expect(api.listExercises).toHaveBeenCalledTimes(2)
  rerender(<Library me="k" adding={false} onAdded={onAdded} />)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('al guardar el nuevo también avisa', async () => {
  const onAdded = vi.fn()
  render(<Library me="k" adding onAdded={onAdded} />)
  await userEvent.type(screen.getByLabelText('Nombre'), 'Colgadas')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveExercise).toHaveBeenCalledWith(expect.objectContaining({ name: 'Colgadas' }), undefined)
  expect(onAdded).toHaveBeenCalled()
})
