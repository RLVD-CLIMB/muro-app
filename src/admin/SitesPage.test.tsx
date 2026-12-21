import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listVersions: vi.fn(async () => [{ id: 'v1', site_id: 's1', is_private: true, is_active: true, published_at: '2026-11-01', panels: [] }]),
  findOrphanPhotos: vi.fn(async () => [] as string[]),
  removeAllPhotos: vi.fn(async () => 0),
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
