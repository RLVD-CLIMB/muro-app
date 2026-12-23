import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

const m = vi.hoisted(() => ({
  auth: { session: {}, loading: false, profileFailed: false, profile: { id: 'b', is_admin: false }, refreshProfile: async () => {} },
  listMySites: vi.fn(),
}))
vi.mock('./AuthProvider.tsx', () => ({ useAuth: () => m.auth }))
vi.mock('../data/siteAdmin.ts', () => ({ listMySites: m.listMySites }))
const { RequireSiteAdmin } = await import('./guards.tsx')

const open = (site: string) => render(
  <MemoryRouter initialEntries={[`/admin/paredes/${site}`]}>
    <Routes>
      <Route path="/admin/paredes/:siteId" element={<RequireSiteAdmin><p>Mi carpeta</p></RequireSiteAdmin>} />
      <Route path="/admin/paredes/cartel/:versionId" element={<RequireSiteAdmin><p>Mi cartel</p></RequireSiteAdmin>} />
      <Route path="/" element={<p>El muro</p>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => { m.auth.profile = { id: 'b', is_admin: false }; m.listMySites.mockResolvedValue([{ id: 's1', name: 'Mío', active: true }]) })

test('quien lleva el rocódromo entra en su carpeta', async () => {
  open('s1')
  expect(await screen.findByText('Mi carpeta')).toBeInTheDocument()
})
test('en la de otro, no', async () => {
  open('s2')
  expect(await screen.findByText('El muro')).toBeInTheDocument()
})
test('sin la suscripción o sin aprobar, tampoco', async () => {
  m.listMySites.mockResolvedValue([{ id: 's1', name: 'Mío', active: false }])
  open('s1')
  expect(await screen.findByText('El muro')).toBeInTheDocument()
})
test('el cartel se abre a quien lleve alguno', async () => {
  open('cartel/v1')
  expect(await screen.findByText('Mi cartel')).toBeInTheDocument()
})
test('el administrador general entra en todos sin preguntar', async () => {
  m.auth.profile = { id: 'a', is_admin: true }
  m.listMySites.mockClear()
  open('s2')
  expect(await screen.findByText('Mi carpeta')).toBeInTheDocument()
  expect(m.listMySites).not.toHaveBeenCalled()
})
test('sin conexión no echa a nadie: deja reintentar', async () => {
  m.listMySites.mockRejectedValueOnce(new Error('x'))
  open('s1')
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo comprobar')
  screen.getByRole('button', { name: 'Reintentar' }).click()
  expect(await screen.findByText('Mi carpeta')).toBeInTheDocument()
})
