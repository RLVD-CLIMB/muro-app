import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const basic = vi.hoisted(() => ({ value: true }))
const sites = vi.hoisted(() => ({
  listSites: vi.fn(async () => [
    { id: 's1', name: 'Muro del grupo', kind: 'rocodromo', is_private: true, lat: 43.4, lng: -3, status: 'aprobado', group_id: null },
    { id: 's2', name: 'Otro rocódromo', kind: 'rocodromo', is_private: true, lat: 43.001, lng: -3, status: 'aprobado', group_id: null },
  ]),
  listMyAccess: vi.fn(async () => ['v1']),
  listFavoriteSites: vi.fn(async () => [] as string[]),
  setFavoriteSite: vi.fn(async () => {}),
  redeemWallCode: vi.fn(async () => null as null | { site_id: string }),
  leaveWalls: vi.fn(async () => {}),
  wrongCode: vi.fn(async (message: string) => message),
}))
vi.mock('./qr.ts', async (original) => ({ ...await original<typeof import('./qr.ts')>(), codeFromPhoto: vi.fn(async () => '654321') }))
vi.mock('../data/sites.ts', () => sites)
vi.mock('../data/problems.ts', () => ({ listProblems: async () => [{}, {}] }))
vi.mock('../data/wallsApi.ts', () => ({ signPhotos: async () => {}, listPublishedWalls: async () => [{ id: 'v1', name: 'Mayo', is_active: true, site_id: 's1' }] }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }))
const listMySites = vi.hoisted(() => vi.fn(async () => [] as { id: string; name: string; active: boolean }[]))
vi.mock('../data/siteAdmin.ts', () => ({ listMySites }))
vi.mock('../auth/useBasic.ts', () => ({ useBasic: () => basic.value }))

const { SitePickerPage } = await import('./SitePickerPage.tsx')
const { MemoryRouter, Route, Routes } = await import('react-router')
const open = () => render(
  <MemoryRouter initialEntries={['/rocodromo']}>
    <Routes><Route path="/rocodromo" element={<SitePickerPage />} /><Route path="/" element={<p>Inicio</p>} /><Route path="/admin/paredes/:id" element={<p>Mi carpeta</p>} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks(); Element.prototype.scrollTo = vi.fn(); Element.prototype.scrollIntoView = vi.fn(); basic.value = true; localStorage.clear() })

test('un sitio privado sin abrir sale bloqueado y no deja entrar: avisa de dónde sacar el código', async () => {
  const user = userEvent.setup()
  open()
  await user.click(await screen.findByRole('button', { name: /^Otro rocódromo/ }))
  expect(screen.getByRole('dialog', { name: /Otro rocódromo te está esperando/ })).toHaveTextContent('cartel de su pared')
  expect(localStorage.getItem('sitio-actual')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Ya tengo el código' }))
  await user.type(screen.getByLabelText('Código de la pared'), '123456')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(sites.redeemWallCode).toHaveBeenCalledWith('123456')
  expect(await screen.findByRole('alert')).toHaveTextContent('Ese código no es de ninguna pared')
})

test('con un código bueno va al inicio en ese sitio', async () => {
  const user = userEvent.setup()
  sites.redeemWallCode.mockResolvedValueOnce({ site_id: 's2' })
  open()
  await user.click(await screen.findByRole('button', { name: /Tengo un código/ }))
  await user.type(screen.getByLabelText('Código de la pared'), '654321')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByText('Inicio')).toBeInTheDocument()
  expect(localStorage.getItem('sitio-actual')).toBe('s2')
})

test('una foto del QR del cartel entra sin escribir', async () => {
  const user = userEvent.setup()
  sites.redeemWallCode.mockResolvedValueOnce({ site_id: 's2' })
  open()
  await user.click(await screen.findByRole('button', { name: /Tengo un código/ }))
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

test('con la cuenta gratuita también se entra con el código', async () => {
  const user = userEvent.setup()
  basic.value = false
  sites.redeemWallCode.mockResolvedValueOnce({ site_id: 's2' })
  open()
  await user.click(await screen.findByRole('button', { name: /Tengo un código/ }))
  await user.type(screen.getByLabelText('Código de la pared'), '654321')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByText('Inicio')).toBeInTheDocument()
})

test('el corazón guarda un sitio como favorito y «Favoritos» enseña solo esos', async () => {
  const user = userEvent.setup()
  open()
  await user.click(await screen.findByRole('button', { name: /Marcar como favorito: Muro del grupo/ }))
  expect(sites.setFavoriteSite).toHaveBeenCalledWith('s1', true)
  await user.click(screen.getByRole('button', { name: '♥ Favoritos' }))
  const fichas = within(screen.getByRole('region', { name: 'Rocódromos' }))
  expect(fichas.getByRole('button', { name: /^Muro del grupo/ })).toBeInTheDocument()
  expect(fichas.queryByRole('button', { name: /^Otro rocódromo/ })).not.toBeInTheDocument()
})

test('cada sitio abierto cuenta sus paredes activas y sus bloques', async () => {
  open()
  expect(await screen.findByText('1 pared · 2 bloques')).toBeInTheDocument()
})

test('sin la Básica no hay favoritos: ni corazón ni botón', async () => {
  basic.value = false
  open()
  await screen.findByRole('button', { name: /^Muro del grupo/ })
  expect(screen.queryByRole('button', { name: /favorito/i })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '♥ Favoritos' })).not.toBeInTheDocument()
})

test('el rocódromo que llevas, aún sin paredes, no pide código: va a su carpeta', async () => {
  const user = userEvent.setup()
  listMySites.mockResolvedValueOnce([{ id: 's2', name: 'Otro rocódromo', active: true }])
  open()
  const mine = await screen.findByRole('button', { name: /^Otro rocódromo.*Aún sin paredes · Gestionar ›/ })
  await user.click(mine)
  expect(await screen.findByText('Mi carpeta')).toBeInTheDocument()
})
