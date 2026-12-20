import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  listVersions: vi.fn(), listSites: vi.fn(), listBadgeDefs: vi.fn(), listMembers: vi.fn(), loadInviteCode: vi.fn(), rotateInviteCode: vi.fn(),
}))
vi.mock('../data/adminApi.ts', () => ({ listVersions: api.listVersions }))
vi.mock('../data/sites.ts', () => ({ listSites: api.listSites }))
vi.mock('../data/badges.ts', () => ({ listBadgeDefs: api.listBadgeDefs }))
vi.mock('../data/members.ts', () => ({ listMembers: api.listMembers }))
vi.mock('../data/profiles.ts', () => ({ loadInviteCode: api.loadInviteCode, rotateInviteCode: api.rotateInviteCode }))

const { AdminPage } = await import('./AdminPage.tsx')
const page = () => render(<MemoryRouter><AdminPage /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.listVersions.mockResolvedValue([
    { id: 'a', site_id: 's1', name: 'Test 3', published_at: '2026-11-30' },
    { id: 'b', site_id: 's1', name: 'Borrador 1', published_at: null },
  ])
  api.listSites.mockResolvedValue([{ id: 's1', name: 'Muro', status: 'aprobado' }, { id: 's2', name: 'Nuevo', status: 'pendiente' }])
  api.listMembers.mockResolvedValue(new Array(10).fill({}))
  api.listBadgeDefs.mockResolvedValue(new Array(6).fill({}))
  api.loadInviteCode.mockResolvedValue('K7M2Q9XB')
})

describe('AdminPage', () => {
  test('vuelve al perfil, no al muro', () => {
    page()
    expect(screen.getByRole('link', { name: 'Volver al perfil' })).toHaveAttribute('href', '/perfil')
    expect(screen.queryByText(/Volver al muro/)).not.toBeInTheDocument()
  })

  test('arriba lo pendiente, y los accesos con su contador', async () => {
    page()
    const porHacer = await screen.findByRole('region', { name: 'Por hacer' })
    expect(await within(porHacer).findByRole('link', { name: 'Revisar Nuevo' })).toHaveAttribute('href', '/admin/paredes/s2')
    expect(within(porHacer).getByRole('link', { name: 'Revisar Borrador 1' })).toHaveAttribute('href', '/admin/paredes/s1')
    const accesos = screen.getByRole('navigation', { name: 'Secciones de administración' })
    expect(await within(accesos).findByText('2 sitios · 2 paredes')).toBeInTheDocument()
    expect(within(accesos).getByText('10 personas')).toBeInTheDocument()
    expect(within(accesos).getByRole('link', { name: /Insignias/ })).toHaveAttribute('href', '/admin/insignias')
    expect(screen.queryByText('Pared actual')).not.toBeInTheDocument()
  })

  const abrir = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText('K7M2Q9XB')
    await user.click(screen.getByRole('button', { name: /Código de invitación/ }))
    return screen.getByRole('dialog', { name: 'Código de invitación' })
  }

  test('cambiar el código pide confirmación y enseña el nuevo', async () => {
    const user = userEvent.setup()
    api.rotateInviteCode.mockResolvedValue('NUEVO123')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    page()
    const hoja = await abrir(user)
    await user.click(within(hoja).getByRole('button', { name: 'Cambiar código' }))
    expect(await within(hoja).findByText('NUEVO123')).toBeInTheDocument()
    expect(within(hoja).getByRole('status')).toHaveTextContent('Código cambiado')
  })

  test('copiar el código lo deja en el portapapeles', async () => {
    const user = userEvent.setup()
    page()
    const hoja = await abrir(user)
    await user.click(within(hoja).getByRole('button', { name: 'Copiar código' }))
    expect(await navigator.clipboard.readText()).toBe('K7M2Q9XB')
    expect(within(hoja).getByRole('status')).toHaveTextContent('Código copiado')
  })

  test('si un dato falla, el resto de la portada se ve igual', async () => {
    api.listMembers.mockRejectedValue(new Error('x'))
    page()
    expect(await screen.findByText('K7M2Q9XB')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Usuarios/ })).toBeInTheDocument()
  })
})
