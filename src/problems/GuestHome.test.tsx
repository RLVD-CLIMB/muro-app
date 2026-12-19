import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ guestSample: vi.fn() }))
vi.mock('../data/guest.ts', () => m)
vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: () => 'blob:x' }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: null, session: null }) }))
vi.mock('../wall/WallViewer.tsx', () => ({ WallViewer: (p: { roles: Record<string, string> }) => <div>Muro con {Object.keys(p.roles).length} presas marcadas</div> }))

const { GuestHome } = await import('./GuestHome.tsx')
const { MemoryRouter } = await import('react-router')

const here = () => Object.defineProperty(navigator, 'geolocation', {
  configurable: true,
  value: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 43, longitude: -3 } }) },
})
const problem = (id: string, name: string, roles: object) => ({ id, name, grade: 10, setter: 'Bea', roles })

async function open() {
  const user = userEvent.setup()
  here()
  render(<MemoryRouter><GuestHome /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Usar mi ubicación' }))
  return user
}

test('junto a un muro público se ven sus bloques y se pasa de uno a otro', async () => {
  m.guestSample.mockResolvedValue({ site: 'Parque', wall: {}, problems: [problem('a', 'Uno', { h1: 'start' }), problem('b', 'Dos', { h1: 'start', h2: 'top' })] })
  const user = await open()
  expect(await screen.findByText(/Uno/)).toBeInTheDocument()
  expect(m.guestSample).toHaveBeenCalledWith(43, -3)
  await user.click(screen.getByRole('button', { name: 'Bloque siguiente' }))
  expect(screen.getByText(/Dos/)).toBeInTheDocument()
  expect(screen.getByText('Muro con 2 presas marcadas')).toBeInTheDocument()
})

test('lejos de todo lo dice', async () => {
  m.guestSample.mockResolvedValue(null)
  await open()
  expect(await screen.findByRole('heading', { name: 'No estás junto a un muro' })).toBeInTheDocument()
})

test('sin permiso dice cómo darlo', async () => {
  const user = userEvent.setup()
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (_: unknown, no: (e: unknown) => void) => no({ code: 1 }) },
  })
  render(<MemoryRouter><GuestHome /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Usar mi ubicación' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Sitios web de Safari')
})
