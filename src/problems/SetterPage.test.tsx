import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { localToday } from '../lib/today.ts'

const m = vi.hoisted(() => ({ problems: [] as unknown[], listClimbs: vi.fn() }))
vi.mock('./useBrowse.ts', () => ({ useBrowse: () => ({ selected: [], problems: m.problems, failed: false }), useWallsData: () => ({ walls: new Map() }) }))
vi.mock('../data/community.ts', () => ({ listClimbs: m.listClimbs }))
vi.mock('../ui/TabBar.tsx', () => ({ TabBar: () => null }))
const { SetterPage } = await import('./SetterPage.tsx')

const problem = (id: string, name: string, setter_id = 'ana', more = {}) => ({
  id, name, setter_id, setterName: setter_id === 'ana' ? 'Ana' : 'Beto', version_id: 'v1', is_draft: false, created_at: '2026-01-01T00:00:00Z',
  repeats: 3, avg_stars: 4, setter_grade: 8, consensus_grade: null, roles: {}, ...more,
})
const show = () => render(<MemoryRouter initialEntries={['/autor/ana']}><Routes><Route path="/autor/:id" element={<SetterPage />} /></Routes></MemoryRouter>)

beforeEach(() => {
  m.problems = [problem('a', 'Travesía'), problem('b', 'Techo'), problem('c', 'Ajeno', 'beto'), problem('d', 'A medias', 'ana', { is_draft: true })]
  m.listClimbs.mockResolvedValue([])
})

test('enseña solo sus bloques publicados, con sus cifras y el paso al muro', async () => {
  show()
  expect(await screen.findByRole('heading', { level: 1, name: 'Ana' })).toBeInTheDocument()
  expect(within(screen.getByRole('list', { name: 'Sus bloques' })).getAllByRole('link').map((a) => a.querySelector('strong')!.textContent)).toEqual(['Travesía', 'Techo'])
  expect(screen.getByText('Repeticiones').nextSibling).toHaveTextContent('6')
  expect(screen.getByRole('link', { name: 'Ver sus bloques en el muro' })).toHaveAttribute('href', '/?autor=ana')
})

test('la actividad no dice qué escala esa persona ni quién repite sus bloques', async () => {
  const climb = (userId: string, problemId: string) => ({ userId, problemId, climbedOn: localToday(), grade: 8 })
  // Ana escala uno ajeno y uno suyo; otras dos personas repiten «Travesía»
  m.listClimbs.mockResolvedValue([climb('ana', 'c'), climb('ana', 'b'), climb('beto', 'a'), climb('carla', 'a')])
  show()
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Actividad' }))
  const rows = within(await screen.findByRole('list', { name: 'Actividad reciente' })).getAllByRole('listitem')
  await vi.waitFor(() => expect(rows[0]).toBeInTheDocument())
  const text = screen.getByRole('list', { name: 'Actividad reciente' }).textContent!
  expect(text).toContain('Suma 2 repeticiones')
  expect(text).not.toMatch(/Ajeno|Beto|carla|Suma 1/)
})

test('si no tiene bloques en la pared, no dice nada más de esa persona', () => {
  m.problems = [problem('c', 'Ajeno', 'beto')]
  show()
  expect(screen.getByText('No tiene bloques en esta pared')).toBeInTheDocument()
  expect(screen.queryByRole('heading')).not.toBeInTheDocument()
})
