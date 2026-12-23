import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { ProblemListItem } from '../data/problems.ts'

const auth = vi.hoisted(() => ({ session: null as object | null, profile: null as { id: string } | null }))
const f = vi.hoisted(() => ({
  listFolders: vi.fn(), createFavorites: vi.fn(), createFolder: vi.fn(), addToFolder: vi.fn(), removeFromFolder: vi.fn(),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../data/folders.ts', async (original) => ({ ...(await original<object>()), ...f }))
const { SaveButton } = await import('./SaveButton.tsx')
const { useFolders } = await import('./useFolders.ts')

const folder = (id: string, name: string, problemIds: string[] = [], isFavorites = false) => ({ id, name, problemIds, isFavorites })
function Probe() {
  return <SaveButton problem={{ id: 'a', is_draft: false } as ProblemListItem} folders={useFolders()} returnPath="/bloques/a" />
}

beforeEach(() => {
  vi.resetAllMocks()
  auth.session = {}
  auth.profile = { id: 'u1' }
  f.listFolders.mockResolvedValue([])
})

test('guardar en Favoritos la crea la primera vez, y desmarcar quita', async () => {
  const user = userEvent.setup()
  f.createFavorites.mockResolvedValue(folder('fav', 'Favoritos', [], true))
  render(<MemoryRouter><Probe /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  const box = await screen.findByRole('button', { name: 'Favoritos' })
  await user.click(box)
  expect(f.createFavorites).toHaveBeenCalled()
  expect(f.addToFolder).toHaveBeenCalledWith('fav', 'a')
  expect(box).toHaveAttribute('aria-pressed', 'true')
  await user.click(box)
  expect(f.removeFromFolder).toHaveBeenCalledWith('fav', 'a')
  expect(box).toHaveAttribute('aria-pressed', 'false')
})

test('carpeta nueva desde Guardar mete el bloque; un nombre repetido no llega a la base', async () => {
  const user = userEvent.setup()
  f.listFolders.mockResolvedValue([folder('x', 'Calentar')])
  f.createFolder.mockResolvedValue(folder('y', 'Proyectos'))
  render(<MemoryRouter><Probe /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  await user.click(await screen.findByRole('button', { name: 'Carpeta nueva' }))
  const input = screen.getByLabelText('Nombre de la carpeta')
  await user.type(input, 'calentar')
  await user.click(screen.getByRole('button', { name: 'Crear' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Ya tienes una carpeta con ese nombre')
  expect(f.createFolder).not.toHaveBeenCalled()
  await user.clear(input)
  await user.type(input, 'Proyectos')
  await user.click(screen.getByRole('button', { name: 'Crear' }))
  expect(f.createFolder).toHaveBeenCalledWith('Proyectos')
  expect(f.addToFolder).toHaveBeenCalledWith('y', 'a')
})

test('si guardar falla, la casilla vuelve atrás y lo dice', async () => {
  const user = userEvent.setup()
  f.listFolders.mockResolvedValue([folder('x', 'Calentar')])
  f.addToFolder.mockRejectedValueOnce(new Error('No se pudo guardar'))
  render(<MemoryRouter><Probe /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  const box = await screen.findByRole('button', { name: 'Calentar' })
  await user.click(box)
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(box).toHaveAttribute('aria-pressed', 'false')
})

test('sin cuenta, Guardar lleva a entrar y volver', () => {
  auth.session = null
  auth.profile = null
  render(<MemoryRouter><Probe /></MemoryRouter>)
  expect(screen.getByRole('link', { name: 'Guardar' })).toHaveAttribute('href', `/login?volver=${encodeURIComponent('/bloques/a')}`)
})
