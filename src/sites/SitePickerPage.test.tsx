import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const basic = vi.hoisted(() => ({ value: true }))
const sites = vi.hoisted(() => ({
  listSites: vi.fn(async () => [
    { id: 's1', name: 'Muro del grupo', kind: 'rocodromo', is_private: true, lat: 43.4, lng: -3, status: 'aprobado', group_id: null },
    { id: 's2', name: 'Otro rocódromo', kind: 'rocodromo', is_private: true, lat: 43.001, lng: -3, status: 'aprobado', group_id: null },
  ]),
  listMyAccess: vi.fn(async () => ['v1']),
  redeemWallCode: vi.fn(async () => null as null | { site_id: string }),
  leaveWalls: vi.fn(async () => {}),
  wrongCode: vi.fn(async (message: string) => message),
}))
vi.mock('./qr.ts', async (original) => ({ ...await original<typeof import('./qr.ts')>(), codeFromPhoto: vi.fn(async () => '654321') }))
vi.mock('../data/sites.ts', () => sites)
vi.mock('../data/problems.ts', () => ({ listProblems: async () => [{}, {}] }))
vi.mock('../data/wallsApi.ts', () => ({ listPublishedWalls: async () => [{ id: 'v1', name: 'Mayo', is_active: true, site_id: 's1' }] }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }))
vi.mock('../auth/useBasic.ts', () => ({ useBasic: () => basic.value }))

const { SitePickerPage } = await import('./SitePickerPage.tsx')
const { MemoryRouter, Route, Routes } = await import('react-router')
const open = () => render(
  <MemoryRouter initialEntries={['/rocodromo']}>
    <Routes><Route path="/rocodromo" element={<SitePickerPage />} /><Route path="/" element={<p>Inicio</p>} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks(); basic.value = true; localStorage.clear() })

test('un sitio sin acceso pide su código; si no vale, lo dice', async () => {
  const user = userEvent.setup()
  open()
  await user.click(await screen.findByRole('button', { name: 'Todos' }))
  await user.click(screen.getByRole('button', { name: /Otro rocódromo/ }))
  await user.type(screen.getByLabelText('Código de la pared'), '123456')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(sites.redeemWallCode).toHaveBeenCalledWith('123456')
  expect(await screen.findByRole('alert')).toHaveTextContent('Ese código no es de ninguna pared')
})

test('con un código bueno va al inicio en ese sitio', async () => {
  const user = userEvent.setup()
  sites.redeemWallCode.mockResolvedValueOnce({ site_id: 's2' })
  open()
  await user.click(await screen.findByRole('button', { name: '🔒 Tengo un código' }))
  await user.type(screen.getByLabelText('Código de la pared'), '654321')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByText('Inicio')).toBeInTheDocument()
  expect(localStorage.getItem('sitio-actual')).toBe('s2')
})

test('una foto del QR del cartel entra sin escribir', async () => {
  const user = userEvent.setup()
  sites.redeemWallCode.mockResolvedValueOnce({ site_id: 's2' })
  open()
  await user.click(await screen.findByRole('button', { name: '🔒 Tengo un código' }))
  await user.upload(screen.getByLabelText('Foto del QR'), new File(['x'], 'qr.jpg', { type: 'image/jpeg' }))
  expect(sites.redeemWallCode).toHaveBeenCalledWith('654321')
  expect(await screen.findByText('Inicio')).toBeInTheDocument()
})

test('del QR solo vale el código de pared', async () => {
  const { codeFromQr } = await import('./qr.ts')
  expect(codeFromQr('https://app.test/rocodromo?codigo=123456')).toBe('123456')
  expect(codeFromQr('123456')).toBe('123456')
  expect(codeFromQr('https://otra.test/?id=123456')).toBeNull()
  expect(codeFromQr('1234567')).toBeNull()
})

test('sin Básica no se puede meter un código', async () => {
  const user = userEvent.setup()
  basic.value = false
  open()
  await user.click(await screen.findByRole('button', { name: '🔒 Tengo un código' }))
  expect(screen.queryByLabelText('Código de la pared')).not.toBeInTheDocument()
  expect(screen.getByText(/hace falta la Básica/)).toBeInTheDocument()
})
