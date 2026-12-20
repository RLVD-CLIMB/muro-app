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
}))
vi.mock('./QrScanner.tsx', () => ({ QrScanner: (p: { onFound: (code: string) => void }) => <button type="button" onClick={() => p.onFound('654321')}>QR leído</button> }))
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

test('la cámara del campo escanea el cartel y entra sin escribir', async () => {
  const user = userEvent.setup()
  sites.redeemWallCode.mockResolvedValueOnce({ site_id: 's2' })
  open()
  await user.click(await screen.findByRole('button', { name: '🔒 Tengo un código' }))
  await user.click(screen.getByRole('button', { name: 'Escanear con la cámara' }))
  await user.click(screen.getByRole('button', { name: 'QR leído' }))
  expect(sites.redeemWallCode).toHaveBeenCalledWith('654321')
  expect(await screen.findByText('Inicio')).toBeInTheDocument()
})

test('del QR solo vale el código de pared', async () => {
  const { codeFromQr } = await vi.importActual<typeof import('./QrScanner.tsx')>('./QrScanner.tsx')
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
