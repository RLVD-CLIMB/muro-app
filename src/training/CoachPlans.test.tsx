import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import type { TrainingData } from './TrainingPage.tsx'

const block = (plan_id: string, weeks: number, position = 0) => ({ id: `b-${plan_id}-${position}`, plan_id, position, name: 'Base', goal: 'base', weeks, custom_weeks: [] })
const api = vi.hoisted(() => ({
  listPlanBlocks: vi.fn(async () => [] as unknown[]), listWeekKinds: vi.fn(async (..._a: unknown[]) => [] as unknown[]),
  copyPlan: vi.fn(async (..._a: unknown[]) => 'copia'), removeFromGroup: vi.fn(), deletePlan: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/training.ts', () => api)
const asked = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => true))
vi.mock('../ui/ask.ts', () => ({ ask: asked }))
vi.mock('./Library.tsx', () => ({ Library: (p: { adding?: boolean; onAdded?: () => void }) => <button type="button" onClick={p.onAdded}>{p.adding ? 'creando ejercicio' : 'biblioteca'}</button> }))
vi.mock('./Questionnaires.tsx', () => ({ CoachQuestionnaires: (p: { adding?: boolean }) => <p>{p.adding ? 'creando cuestionario' : 'cuestionarios'}</p> }))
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

function Donde() {
  const l = useLocation(), n = useNavigate()
  return <><output data-testid="donde">{l.pathname + l.search}</output><button type="button" onClick={() => void n(-1)}>vuelve</button></>
}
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
  // Asignar solo a quien le hace falta; arriba ya no hay «+»
  expect(screen.getAllByRole('button', { name: /^Asignar un plan a/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Asignar un plan a Dani', 'Asignar un plan a Iker'])
  expect(screen.queryByRole('button', { name: 'Asignar un plan' })).toBeNull()
})

it('tocar a quien tiene un plan enseña sus planes; desde ahí se abre o se le añade otro', async () => {
  abre()
  await userEvent.click(await screen.findByRole('button', { name: /^Iker/ }))
  let sheet = within(screen.getByRole('dialog', { name: 'Planes de Iker' }))
  expect(sheet.getAllByRole('listitem')).toHaveLength(1)
  await userEvent.click(sheet.getByRole('button', { name: /Aguantar más/ }))
  expect(donde()).toBe('/entreno/planes/p1')
  await userEvent.click(sheet.getByRole('button', { name: 'Añadir plan' }))
  expect(screen.queryByRole('dialog', { name: 'Planes de Iker' })).toBeNull()
  sheet = within(screen.getByRole('dialog', { name: 'Asignar un plan a Iker' }))
  expect(sheet.queryByRole('list', { name: 'Para quién' })).toBeNull()
})

it('en «Yo» también se añade; en quien ya no es cliente, no; sin plan, directo a asignar', async () => {
  abre(undefined, { data: { ...data, links: data.links.filter((l) => l.client_id !== 'ainhoa') } })
  await userEvent.click(await screen.findByRole('button', { name: /^Ainhoa/ }))
  expect(within(screen.getByRole('dialog', { name: 'Planes de Ainhoa' })).queryByRole('button', { name: 'Añadir plan' })).toBeNull()
  await userEvent.keyboard('{Escape}')
  await userEvent.click(screen.getByRole('button', { name: /^Yo/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Añadir plan' }))
  expect(screen.getByRole('dialog', { name: 'Asignar un plan a mí' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await userEvent.click(screen.getByRole('button', { name: /^DaniSin plan/ }))
  expect(screen.getByRole('dialog', { name: 'Asignar un plan a Dani' })).toBeInTheDocument()
})

it('las cuatro pestañas cambian sin llenar el historial', async () => {
  abre()
  const seg = within(screen.getByRole('group', { name: 'Qué planes' }))
  expect(seg.getAllByRole('button').map((b) => b.textContent)).toEqual(['Clientes', 'Plantillas', 'Ejercicios', 'Cuestionarios'])
  for (const [n, ver] of [['Plantillas', 'plantillas'], ['Ejercicios', 'ejercicios'], ['Cuestionarios', 'cuestionarios']] as const) {
    await userEvent.click(seg.getByRole('button', { name: n }))
    expect(donde()).toBe(`/entreno?tab=planes&ver=${ver}`)
  }
  await userEvent.click(screen.getByRole('button', { name: 'vuelve' }))
  expect(donde()).toBe('/entreno?tab=planes&ver=cuestionarios') // no había nada detrás
})

it('el «+» de la cabecera crea un ejercicio o un cuestionario', async () => {
  const { unmount } = abre('/entreno?tab=planes&ver=ejercicios', { view: 'ejercicios' })
  await userEvent.click(screen.getByRole('button', { name: 'Ejercicio nuevo' }))
  await userEvent.click(screen.getByRole('button', { name: 'creando ejercicio' }))
  expect(screen.getByRole('button', { name: 'biblioteca' })).toBeInTheDocument()
  unmount()
  abre('/entreno?tab=planes&ver=cuestionarios', { view: 'cuestionarios' })
  await userEvent.click(screen.getByRole('button', { name: 'Cuestionario nuevo' }))
  expect(screen.getByText('creando cuestionario')).toBeInTheDocument()
})

const plantillas = (p: Partial<Parameters<typeof CoachPlans>[0]> = {}) => abre('/entreno?tab=planes&ver=plantillas', { view: 'plantillas', ...p })

it('las plantillas: solo las tuyas, con su semana; al tocar una se abre', async () => {
  plantillas()
  const mia = await screen.findByRole('button', { name: /Dedos y tirón.*8 semanas · 2 días/ })
  expect([...mia.querySelectorAll('.mini7 i')].map((i) => i.getAttribute('data-tipo'))).toEqual(['dedos', null, 'gimnasio', null, null, null, null])
  expect(screen.queryByText('De la app')).toBeNull()
  expect(screen.queryByRole('button', { name: /En blanco/ })).toBeNull()
  expect(screen.queryByText('Borrador')).toBeNull()
  expect(screen.getByText('Mantén pulsada una plantilla para duplicarla o eliminarla.')).toBeInTheDocument()
  await userEvent.click(mia)
  expect(donde()).toBe('/entreno/planes/t1')
})

it('«+» ofrece «En blanco» la primera y las de la app; elegir crea un borrador tuyo', async () => {
  plantillas()
  await userEvent.click(await screen.findByRole('button', { name: 'Plantilla nueva' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Plantilla nueva' }))
  expect(sheet.getAllByRole('button')[0]).toHaveTextContent('En blanco')
  await userEvent.click(sheet.getByRole('button', { name: /Aguantar más/ }))
  await waitFor(() => expect(donde()).toBe('/entreno/planes/nueva'))
  expect(made).toHaveBeenCalledWith(expect.objectContaining({ name: 'Aguantar más' }), null, '2026-12-23', true)
})

it('si no se puede crear, lo dice en la hoja', async () => {
  made.mockRejectedValueOnce(new Error('no'))
  plantillas()
  await userEvent.click(await screen.findByRole('button', { name: 'Plantilla nueva' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Plantilla nueva' }))
  await userEvent.click(sheet.getByRole('button', { name: /En blanco/ }))
  expect(await sheet.findByRole('alert')).toHaveTextContent('No se pudo crear la plantilla')
})

it('sin plantillas lo explica y ofrece crear una; el borrador se ve', async () => {
  const { unmount } = plantillas({ data: { ...data, plans: [] } })
  expect(await screen.findByRole('heading', { name: 'Aún no tienes plantillas' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Crear una plantilla' }))
  expect(screen.getByRole('dialog', { name: 'Plantilla nueva' })).toBeInTheDocument()
  unmount()
  plantillas({ data: { ...data, plans: [plan('t2', 'A medias', '2026-12-21', { is_draft: true })] as never } })
  expect(await screen.findByRole('button', { name: /A mediasBorrador/ })).toBeInTheDocument()
})

it('mantener pulsada una plantilla: duplicar', async () => {
  plantillas()
  fireEvent.contextMenu(await screen.findByRole('button', { name: /Dedos y tirón.*2 días/ }))
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Dedos y tirón' })).getByRole('button', { name: 'Duplicar' }))
  await waitFor(() => expect(donde()).toBe('/entreno/planes/copia'))
  expect(api.copyPlan).toHaveBeenCalledWith('t1', {})
})

it('eliminar pide confirmación y se queda en Plantillas; con teclado, «Opciones de …»', async () => {
  plantillas()
  await userEvent.click(await screen.findByRole('button', { name: 'Opciones de Dedos y tirón' }))
  await userEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
  await waitFor(() => expect(api.deletePlan).toHaveBeenCalledWith('t1'))
  expect(asked).toHaveBeenCalled()
  expect(onChange).toHaveBeenCalled()
  expect(donde()).toBe('/entreno?tab=planes&ver=plantillas')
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
