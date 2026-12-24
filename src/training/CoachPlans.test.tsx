import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { TrainingData } from './TrainingPage.tsx'

const block = (plan_id: string, weeks: number, position = 0) => ({ id: `b-${plan_id}-${position}`, plan_id, position, name: 'Base', goal: 'base', weeks, custom_weeks: [] })
const api = vi.hoisted(() => ({
  listPlanBlocks: vi.fn(async () => [] as unknown[]), listWeekKinds: vi.fn(async (..._a: unknown[]) => [] as unknown[]),
  copyPlan: vi.fn(async (..._a: unknown[]) => 'copia'), removeFromGroup: vi.fn(), deletePlan: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/training.ts', () => api)
const made = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => 'nueva'))
vi.mock('./createPlan.ts', () => ({ createFromSpec: made }))
vi.mock('../ui/ProfileButton.tsx', () => ({ ProfileButton: () => null }))
vi.mock('./TrainingPage.tsx', () => ({
  plansFor: (d: TrainingData, id: string) => d.plans.filter((p) => p.client_id === id || d.groups.some((g) => g.id === p.group_id && g.members.includes(id))),
}))
const { CoachPlans } = await import('./CoachPlans.tsx')

const plan = (id: string, name: string, start_date: string, to: object = {}) => ({ id, owner_id: 'k', name, start_date, client_id: null, group_id: null, parent_plan_id: null, notes: '', ...to })
const data = {
  links: ['ainhoa', 'dani', 'iker', 'lucia'].map((client_id) => ({ coach_id: 'k', client_id, status: 'activo' })),
  groups: [{ id: 'g1', coach_id: 'k', name: 'Martes', members: ['lucia'] }],
  plans: [plan('p2', 'Dedos más fuertes', '2026-12-21', { client_id: 'ainhoa' }), plan('t1', 'Dedos y tirón', '2026-12-21'), plan('p1', 'Aguantar más', '2026-11-30', { client_id: 'iker' }),
    plan('p3', 'Invierno', '2026-12-21', { group_id: 'g1' }), plan('p4', 'Mi invierno', '2026-12-21', { client_id: 'k' })],
  names: new Map([['dani', 'Dani'], ['iker', 'Iker'], ['ainhoa', 'Ainhoa'], ['lucia', 'Lucía'], ['k', 'Bruno']]), levels: new Map(),
} as unknown as TrainingData

function Donde() { const l = useLocation(); return <output data-testid="donde">{l.pathname + l.search}</output> }
const onChange = vi.fn(async () => {})
const abre = (en = '/entreno?tab=planes', p: Partial<Parameters<typeof CoachPlans>[0]> = {}) => render(
  <MemoryRouter initialEntries={[en]}><Routes><Route path="*" element={<><CoachPlans data={data} me="k" today="2026-12-23" onChange={onChange} {...p} /><Donde /></>} /></Routes></MemoryRouter>)
const donde = () => screen.getByTestId('donde').textContent
const filas = async () => within(await screen.findByRole('list', { name: 'Planes de clientes' })).getAllByRole('listitem').map((li) => li.querySelector('.who')!.textContent)

beforeEach(() => {
  vi.clearAllMocks()
  api.listPlanBlocks.mockResolvedValue([block('t1', 7), block('t1', 1, 1), block('p1', 4), block('p2', 8), block('p3', 7), block('p4', 9)])
  api.listWeekKinds.mockResolvedValue([{ block_id: 'b-t1-0', week: null, weekday: 0, kind: 'dedos' }, { block_id: 'b-t1-0', week: null, weekday: 2, kind: 'gimnasio' }, { block_id: 'b-t1-0', week: null, weekday: 2, kind: 'movilidad' }])
})

it('primero quien no tiene plan, luego el que antes acaba; el grupo, en una fila', async () => {
  abre()
  expect(await filas()).toEqual(['DaniSin plan', 'IkerSe acaba el 27 dic · Aguantar más', 'Grupo MartesHasta el 7 feb · Invierno', 'AinhoaHasta el 14 feb · Dedos más fuertes', 'YoHasta el 21 feb · Mi invierno'])
  // Asignar solo a quien le hace falta; tocar la fila abre su plan
  expect(screen.getAllByRole('button', { name: /^Asignar un plan a/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Asignar un plan a Dani', 'Asignar un plan a Iker'])
  await userEvent.click(screen.getByRole('button', { name: /^Iker/ }))
  expect(donde()).toBe('/entreno/planes/p1')
})

it('quien tiene varios planes elige cuál abrir', async () => {
  abre(undefined, { data: { ...data, plans: [...data.plans, plan('p5', 'Vuelta', '2026-12-28', { client_id: 'iker' })] as never } })
  api.listPlanBlocks.mockResolvedValue([block('p1', 4), block('p5', 4)])
  await userEvent.click(await screen.findByRole('button', { name: /^Iker/ }))
  const sheet = within(screen.getByRole('dialog', { name: 'Planes de Iker' }))
  expect(sheet.getAllByRole('listitem')).toHaveLength(2)
  await userEvent.click(sheet.getByRole('button', { name: /Vuelta/ }))
  expect(donde()).toBe('/entreno/planes/p5')
})

it('una plantilla enseña sus semanas y sus días con colores, y al tocarla se abre', async () => {
  abre('/entreno?tab=planes')
  await userEvent.click(await screen.findByRole('button', { name: 'Plantillas' }))
  expect(donde()).toBe('/entreno?tab=planes&ver=plantillas')
})

it('las plantillas: las tuyas se abren, las de la app se asignan y «En blanco» crea una', async () => {
  abre('/entreno?tab=planes&ver=plantillas', { view: 'plantillas' })
  const mia = await screen.findByRole('button', { name: /Dedos y tirón.*8 semanas · 2 días/ })
  expect([...mia.querySelectorAll('.mini7 i')].map((i) => i.getAttribute('data-tipo'))).toEqual(['dedos', null, 'gimnasio', null, null, null, null])
  await userEvent.click(screen.getByRole('button', { name: /Aguantar más/ }))
  expect(screen.getByRole('dialog', { name: 'Asignar «Aguantar más»' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await userEvent.click(screen.getByRole('button', { name: /En blanco/ }))
  await waitFor(() => expect(donde()).toBe('/entreno/planes/nueva'))
  expect(made).toHaveBeenCalledWith(expect.objectContaining({ name: 'Plan en blanco' }), null, '2026-12-23')
})

it('«Asignar el siguiente» abre la hoja con esa persona puesta, y al asignar se dice', async () => {
  abre('/entreno?tab=planes&para=iker', { person: 'iker' })
  expect(await screen.findByRole('dialog', { name: 'Asignar un plan a Iker' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Al acabar su plan' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a Iker' }))
  await waitFor(() => expect(api.copyPlan).toHaveBeenCalledWith('t1', { client: 'iker' }, '2026-12-28'))
  expect(await screen.findByText('✓ Asignado a Iker')).toBeInTheDocument()
  expect(onChange).toHaveBeenCalled()
  expect(donde()).toBe('/entreno?tab=planes') // al volver atrás no se abre otra vez
})

it('sin clientes invita a buscar el primero', async () => {
  abre(undefined, { data: { ...data, links: [], groups: [], plans: [] } })
  expect(await screen.findByRole('heading', { name: 'Aún no tienes clientes' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Invitar a un cliente' }))
  expect(donde()).toBe('/entreno?tab=clientes')
})
