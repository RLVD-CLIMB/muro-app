import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

const m = vi.hoisted(() => ({ version: {} as Record<string, unknown> }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'yo' }, session: {} }) }))
vi.mock('../data/wallsApi.ts', () => ({ loadVersion: async () => ({ version: m.version, panels: [], holds: [] }), panelImageUrl: () => 'x' }))
const p = (id: string, name: string) => ({ id, name, avg_stars: 4, repeats: 1, setter_id: 'ana', setterName: 'Ana', setter_grade: 5, consensus_grade: null, is_draft: false, created_at: '2026-12-01', roles: {} })
vi.mock('../data/problems.ts', () => ({ listProblems: async () => [p('a', 'Techo'), p('b', 'Placa')] }))
vi.mock('../data/community.ts', () => ({ listClimbs: async () => [
  { userId: 'yo', name: 'Yo', problemId: 'a', versionId: 'w', attempts: 1, hidden: false },
  { userId: 'yo', name: 'Yo', problemId: 'z', versionId: 'otra', attempts: 1, hidden: false },
] }))
const { FarewellPage } = await import('./FarewellPage.tsx')
const open = (today: string) => render(<MemoryRouter initialEntries={['/despedida/w']}><Routes><Route path="/despedida/:id" element={<FarewellPage today={today} />} /></Routes></MemoryRouter>)

test('antes del último día: lo que me falta de esa pared y mi resumen', async () => {
  m.version = { id: 'w', name: 'Enero', is_active: true, ends_on: '2026-12-28' }
  open('2026-12-23')
  expect(await screen.findByText('Quedan 5 días')).toBeInTheDocument()
  const left = screen.getByRole('list', { name: 'Bloques que te faltan' })
  expect(within(left).getAllByRole('listitem')).toHaveLength(1)
  expect(left).toHaveTextContent('Placa')
  expect(screen.getByText('de 2').parentElement).toHaveTextContent('1 de 2')
  expect(screen.getByRole('list', { name: 'Los protagonistas' })).toHaveTextContent('TúMás bloques hechos1')
})

test('pasado el día queda solo el resumen; sin fecha no hay despedida', async () => {
  m.version = { id: 'w', name: 'Enero', is_active: false, ends_on: '2026-12-20' }
  const { unmount } = open('2026-12-23')
  expect(await screen.findByText('Su último día fue el 20 de diciembre')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Tu última oportunidad' })).toBeNull()
  unmount()
  m.version = { id: 'w', name: 'Enero', is_active: true, ends_on: null }
  open('2026-12-23')
  expect(await screen.findByText('Esta pared no tiene fecha de despedida')).toBeInTheDocument()
})
