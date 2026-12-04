import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  listVersions: vi.fn(), wallDeletionSummary: vi.fn(), listBadgeDefs: vi.fn(), listMembers: vi.fn(), loadInviteCode: vi.fn(), rotateInviteCode: vi.fn(),
}))
vi.mock('../data/adminApi.ts', () => ({ listVersions: api.listVersions, wallDeletionSummary: api.wallDeletionSummary }))
vi.mock('../data/badges.ts', () => ({ listBadgeDefs: api.listBadgeDefs }))
vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: (p: { id: string }) => `/foto/${p.id}.jpg` }))
vi.mock('../data/members.ts', () => ({ listMembers: api.listMembers }))
vi.mock('../data/profiles.ts', () => ({ loadInviteCode: api.loadInviteCode, rotateInviteCode: api.rotateInviteCode }))

const { AdminPage } = await import('./AdminPage.tsx')
const page = () => render(<MemoryRouter><AdminPage /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.listVersions.mockResolvedValue([
    { id: 'a', name: 'Test 3', published_at: '2026-11-30', is_active: true, panels: [{ id: 'p1' }, { id: 'p2' }] },
    { id: 'b', name: 'Borrador 1', published_at: null, is_active: false, panels: [] },
    { id: 'c', name: 'Borrador 2', published_at: null, is_active: false, panels: [] },
  ])
  api.wallDeletionSummary.mockResolvedValue({ problems: 30, drafts: 0, ascents: 74 })
  api.listMembers.mockResolvedValue(new Array(10).fill({}))
  api.listBadgeDefs.mockResolvedValue(new Array(6).fill({}))
  api.loadInviteCode.mockResolvedValue('K7M2Q9XB')
})

describe('AdminPage', () => {
  test('vuelve al perfil, no al muro', () => {
    page()
    expect(screen.getByRole('link', { name: '← Volver al perfil' })).toHaveAttribute('href', '/perfil')
    expect(screen.queryByText(/Volver al muro/)).not.toBeInTheDocument()
  })

  test('muestra la pared actual, el código y las secciones con su contador', async () => {
    page()
    const actual = await screen.findByRole('region', { name: 'Pared actual' })
    expect(await within(actual).findByText('Test 3')).toBeInTheDocument()
    expect(within(actual).getByText('2 paneles · 30 bloques')).toBeInTheDocument()
    expect(actual.querySelectorAll('.admin-thumb img')).toHaveLength(2)
    expect(actual.querySelector('.admin-thumb img')).toHaveAttribute('src', '/foto/p1.jpg')
    expect(await screen.findByText('K7M2Q9XB')).toBeInTheDocument()
    const filas = screen.getByRole('list', { name: 'Secciones de administración' })
    expect(await within(filas).findByText('2 borradores')).toBeInTheDocument()
    expect(within(filas).getByText('10 miembros')).toBeInTheDocument()
    expect(within(filas).getByRole('link', { name: /Insignias/ })).toHaveAttribute('href', '/admin/insignias')
    expect(within(filas).getByText('6')).toBeInTheDocument()
  })

  test('renovar el código pide confirmación y enseña el nuevo', async () => {
    const user = userEvent.setup()
    api.rotateInviteCode.mockResolvedValue('NUEVO123')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    page()
    await user.click(await screen.findByRole('button', { name: 'Renovar código' }))
    expect(await screen.findByText('NUEVO123')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Código cambiado')
  })

  test('copiar el código lo deja en el portapapeles', async () => {
    const user = userEvent.setup()
    page()
    await user.click(await screen.findByRole('button', { name: 'Copiar código' }))
    expect(await navigator.clipboard.readText()).toBe('K7M2Q9XB')
    expect(screen.getByRole('status')).toHaveTextContent('Código copiado')
  })

  test('si un dato falla, el resto de la portada se ve igual', async () => {
    api.listMembers.mockRejectedValue(new Error('x'))
    page()
    expect(await screen.findByText('K7M2Q9XB')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Usuarios/ })).toBeInTheDocument()
  })
})
