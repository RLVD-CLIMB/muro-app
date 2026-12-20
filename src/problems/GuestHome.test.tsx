import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ guestWall: vi.fn() }))
vi.mock('../data/guest.ts', () => m)
vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: () => 'blob:x', listPublishedWalls: vi.fn(), loadVersion: vi.fn() }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: null, session: null, loading: false }) }))
vi.mock('../wall/WallViewer.tsx', () => ({ WallViewer: (p: { roles: Record<string, string> }) => <div>Muro con {Object.keys(p.roles).length} presas marcadas</div> }))

const { GuestHome } = await import('./GuestHome.tsx')
const { MemoryRouter } = await import('react-router')

const problem = (id: string, name: string, roles: object) => ({
  id, name, roles, setterName: 'Bea', setter_id: 's', version_id: 'v', setter_grade: 10, consensus_grade: null, avg_stars: null, repeats: 0,
  feet_rule: 'free', no_sharing: false, is_draft: false, description: '', parent_id: null, created_at: id === 'a' ? '2026-02-01' : '2026-01-01',
})
const wall = { version: { id: 'v', name: 'P', site_id: 's' }, panels: [], holds: [] }
const open = () => { render(<MemoryRouter><GuestHome /></MemoryRouter>) }

test('sin cuenta es la misma pantalla, con su ficha, y se pasa de un bloque a otro', async () => {
  const user = userEvent.setup()
  m.guestWall.mockResolvedValue({ site: 'Sputnik', wall, problems: [problem('a', 'Uno', { h1: 'start' }), problem('b', 'Dos', { h1: 'start', h2: 'top' })] })
  open()
  expect(await screen.findByText(/Uno/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Bloque siguiente' }))
  expect(screen.getByText(/Dos/)).toBeInTheDocument()
  expect(screen.getByText('Muro con 2 presas marcadas')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Más opciones de bloques' }))
  expect(screen.getByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/login?crear=1')
  expect(screen.getByRole('list', { name: 'Bloques de muestra' }).children).toHaveLength(2)
  expect(screen.getByRole('link', { name: '¡Hecho!' })).toHaveAttribute('href', expect.stringMatching(/^\/login/))
  expect(screen.getByRole('link', { name: 'Información' })).toHaveAttribute('href', expect.stringMatching(/^\/login/))
})

test('sin pared publicada lo dice', async () => {
  m.guestWall.mockResolvedValue(null)
  open()
  expect(await screen.findByText('Todavía no hay ninguna pared publicada.')).toBeInTheDocument()
})
