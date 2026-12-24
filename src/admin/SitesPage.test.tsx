import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listVersions: vi.fn(async () => [{ id: 'v1', site_id: 's1', is_private: true, is_active: true, published_at: '2026-11-01', panels: [] }]),
  findOrphanPhotos: vi.fn(async () => [] as string[]),
  leftBehindFiles: vi.fn(async () => [] as { bucket: string; path: string }[]),
  removeAllPhotos: vi.fn(async (_paths: string[], _bucket?: string) => 0),
}))
const sites = vi.hoisted(() => ({
  listSites: vi.fn(async () => [
    { id: 's1', name: 'Muro del grupo', kind: 'rocodromo', is_private: true, lat: null, lng: null, status: 'aprobado', group_id: null },
    { id: 's2', name: 'Parque', kind: 'calle', is_private: false, lat: 43, lng: -3, status: 'pendiente', group_id: 'g1' },
  ]),
  listGroups: vi.fn(async () => [{ id: 'g1', name: 'Calle' }]),
  renameGroup: vi.fn(async () => {}),
}))
vi.mock('../data/adminApi.ts', () => api)
vi.mock('../data/sites.ts', () => sites)

const { SitesPage } = await import('./SitesPage.tsx')
const { MemoryRouter } = await import('react-router')
const open = (path = '/admin/paredes') => render(<MemoryRouter initialEntries={[path]}><SitesPage /></MemoryRouter>)

beforeEach(() => vi.clearAllMocks())

test('arriba salen las carpetas y los sitios sueltos; los del grupo, al buscar', async () => {
  const user = userEvent.setup()
  open()
  expect(await screen.findByRole('link', { name: /Calle.*1 sitio/ })).toHaveAttribute('href', '/admin/paredes?grupo=g1')
  expect(screen.getByRole('link', { name: /Muro del grupo.*1 pared activa.*Privado/ })).toHaveAttribute('href', '/admin/paredes/s1')
  expect(screen.queryByRole('link', { name: /Parque/ })).not.toBeInTheDocument()
  await user.type(screen.getByRole('searchbox'), 'párque')
  expect(screen.getByRole('link', { name: /Parque.*En revisión/ })).toBeInTheDocument()
})

test('dentro de una carpeta salen sus sitios y se crea otro en ella', async () => {
  open('/admin/paredes?grupo=g1')
  expect(await screen.findByRole('link', { name: /Parque/ })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '+ Sitio nuevo en Calle' })).toHaveAttribute('href', '/admin/paredes/nuevo?grupo=g1')
})

test('borrar fotos sin usar pide confirmación', async () => {
  const user = userEvent.setup()
  api.findOrphanPhotos.mockResolvedValueOnce(['v9/a.jpg', 'v9/b.jpg'])
  vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
  open()
  await user.click(await screen.findByRole('button', { name: 'Borrar fotos sin usar' }))
  expect(api.removeAllPhotos).toHaveBeenCalledWith(['v9/a.jpg', 'v9/b.jpg'])
  expect(await screen.findByRole('alert')).toHaveTextContent('2 fotos borradas.')
})

test('también borra lo que dejaron las cuentas borradas, cada cosa de su almacén', async () => {
  const user = userEvent.setup()
  api.findOrphanPhotos.mockResolvedValueOnce(['v9/a.jpg'])
  api.leftBehindFiles.mockResolvedValueOnce([{ bucket: 'chat-media', path: 'x/y/1.jpg' }, { bucket: 'site-requests', path: 'x/r/2.jpg' }, { bucket: 'chat-media', path: 'x/y/3.mp4' }])
  api.removeAllPhotos.mockResolvedValueOnce(0).mockResolvedValueOnce(1)
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
  open()
  await user.click(await screen.findByRole('button', { name: 'Borrar fotos sin usar' }))
  expect(confirm.mock.calls.at(-1)![0]).toBe('¿Borrar 1 foto sin pared y 3 archivos de cuentas borradas?')
  expect(api.removeAllPhotos.mock.calls).toEqual([[['v9/a.jpg']], [['x/y/1.jpg', 'x/y/3.mp4'], 'chat-media'], [['x/r/2.jpg'], 'site-requests']])
  expect(await screen.findByRole('alert')).toHaveTextContent('3 archivos borrados; 1 no se pudo eliminar.')
})
