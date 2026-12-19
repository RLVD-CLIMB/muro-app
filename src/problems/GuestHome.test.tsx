import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ guestWall: vi.fn() }))
vi.mock('../data/guest.ts', () => m)
vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: () => 'blob:x' }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: null, session: null }) }))
vi.mock('../wall/WallViewer.tsx', () => ({ WallViewer: (p: { roles: Record<string, string> }) => <div>Muro con {Object.keys(p.roles).length} presas marcadas</div> }))

const { GuestHome } = await import('./GuestHome.tsx')
const { MemoryRouter } = await import('react-router')

const problem = (id: string, name: string, roles: object) => ({ id, name, grade: 10, setter: 'Bea', roles })
const open = () => { render(<MemoryRouter><GuestHome /></MemoryRouter>) }

test('sin cuenta se ve la pared sin pedir nada, y se pasa de un bloque a otro', async () => {
  const user = userEvent.setup()
  m.guestWall.mockResolvedValue({ site: 'Sputnik', wall: {}, problems: [problem('a', 'Uno', { h1: 'start' }), problem('b', 'Dos', { h1: 'start', h2: 'top' })] })
  open()
  expect(await screen.findByText(/Uno/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Bloque siguiente' }))
  expect(screen.getByText(/Dos/)).toBeInTheDocument()
  expect(screen.getByText('Muro con 2 presas marcadas')).toBeInTheDocument()
})

test('sin pared publicada lo dice', async () => {
  m.guestWall.mockResolvedValue(null)
  open()
  expect(await screen.findByText('Todavía no hay ninguna pared publicada.')).toBeInTheDocument()
})
