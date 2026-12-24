import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { TrainingData } from './TrainingPage.tsx'

const block = (plan_id: string, weeks: number) => ({ id: `b-${plan_id}`, plan_id, position: 0, name: 'Base', goal: 'base', weeks, custom_weeks: [] })
const api = vi.hoisted(() => ({
  listPlanBlocks: vi.fn(async () => [] as unknown[]),
  listWeekKinds: vi.fn(async (..._a: unknown[]) => [] as unknown[]),
  copyPlan: vi.fn(async (..._a: unknown[]) => 'copia'),
  removeFromGroup: vi.fn(async (..._a: unknown[]) => {}),
  deletePlan: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/training.ts', () => api)
const made = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => 'de-paso'))
vi.mock('./createPlan.ts', () => ({ createFromSpec: made }))
vi.mock('./TrainingPage.tsx', () => ({
  plansFor: (d: TrainingData, id: string) => d.plans.filter((p) => p.client_id === id || d.groups.some((g) => g.id === p.group_id && g.members.includes(id))),
}))
const { AssignSheet } = await import('./AssignSheet.tsx')

const plan = (id: string, name: string, start_date: string, to: object = {}) => ({ id, owner_id: 'k', name, start_date, client_id: null, group_id: null, parent_plan_id: null, notes: '', ...to })
const link = (client_id: string) => ({ coach_id: 'k', client_id, status: 'activo' })
const data = {
  links: ['dani', 'iker', 'ainhoa', 'lucia'].map(link),
  groups: [{ id: 'g1', coach_id: 'k', name: 'Martes', members: ['lucia'] }],
  plans: [plan('t1', 'Dedos y tirón', '2026-12-21'), plan('p1', 'Aguantar más', '2026-11-30', { client_id: 'iker' }),
    plan('p2', 'Dedos', '2026-12-21', { client_id: 'ainhoa' }), plan('p3', 'Invierno', '2026-12-21', { group_id: 'g1' })],
  names: new Map([['dani', 'Dani'], ['iker', 'Iker'], ['ainhoa', 'Ainhoa'], ['lucia', 'Lucía'], ['k', 'Bruno']]), levels: new Map(),
} as unknown as TrainingData

const onClose = vi.fn(), onAssigned = vi.fn(async (_to: string) => {})
const abre = (p: Partial<Parameters<typeof AssignSheet>[0]> = {}) => render(
  <MemoryRouter><AssignSheet data={data} me="k" today="2026-12-23" source={{ plan: 't1' }} onClose={onClose} onAssigned={onAssigned} {...p} /></MemoryRouter>)
const persona = (n: RegExp | string) => screen.findByRole('button', { name: n })
const cuando = () => within(screen.getByRole('group', { name: 'Empieza' }))

beforeEach(() => {
  vi.clearAllMocks()
  api.listPlanBlocks.mockResolvedValue([block('t1', 8), block('p1', 4), block('p2', 8), block('p3', 8)])
  api.listWeekKinds.mockResolvedValue([{ block_id: 'b-t1', week: null, weekday: 0, kind: 'dedos' }, { block_id: 'b-t1', week: null, weekday: 2, kind: 'gimnasio' }, { block_id: 'b-t1', week: 1, weekday: 5, kind: 'movilidad' }])
  api.copyPlan.mockResolvedValue('copia')
})

it('a Dani y a Iker: cada uno su copia, con su fecha', async () => {
  abre()
  expect(screen.getByRole('dialog', { name: 'Asignar «Dedos y tirón»' })).toBeInTheDocument()
  await userEvent.click(await persona(/^Dani.*Sin plan/))
  expect(cuando().getByRole('button', { name: 'Lun 28 dic' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(await persona(/^Ainhoa.*Con plan hasta el 14 feb/))
  expect(cuando().getByRole('button', { name: 'Al acabar su plan' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a 2 personas' }))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(api.copyPlan.mock.calls).toEqual([['t1', { client: 'dani' }, '2026-12-28'], ['t1', { client: 'ainhoa' }, '2027-02-15']])
  expect(onAssigned).toHaveBeenCalledWith('a 2 personas')
  expect(api.deletePlan).not.toHaveBeenCalled()
})

it('quien no tiene plan va primero, «Yo» al final', async () => {
  abre()
  const list = within(await screen.findByRole('list', { name: 'Para quién' }))
  expect(list.getAllByRole('button').map((b) => b.querySelector('strong')!.textContent)).toEqual(['Dani', 'Iker', 'Ainhoa', 'Lucía', 'Grupo Martes', 'Yo'])
})

it('si falla la segunda, dice con quién no se pudo, y al reintentar solo va esa', async () => {
  api.copyPlan.mockResolvedValueOnce('copia').mockRejectedValueOnce(new Error('sin red'))
  abre()
  await userEvent.click(await persona(/^Dani/))
  await userEvent.click(await persona(/^Iker/))
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a 2 personas' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo con Iker')
  expect(onClose).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a Iker' }))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(api.copyPlan).toHaveBeenCalledTimes(3)
  expect(api.copyPlan).toHaveBeenLastCalledWith('t1', { client: 'iker' }, '2026-12-28')
})

it('a quien está en un grupo le avisa y lo saca después de copiar', async () => {
  abre()
  await userEvent.click(await persona(/^Lucía/))
  expect(screen.queryByText(/saldrá/)).toBeNull() // al acabar el plan del grupo no hace falta sacarla
  await userEvent.click(cuando().getByRole('button', { name: 'Lun 28 dic' }))
  expect(screen.getByRole('status')).toHaveTextContent('Lucía saldrá hoy de Grupo Martes y empezará el 28 dic.')
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a Lucía' }))
  await waitFor(() => expect(api.removeFromGroup).toHaveBeenCalledWith('g1', 'lucia'))
  expect(api.copyPlan.mock.invocationCallOrder[0]).toBeLessThan(api.removeFromGroup.mock.invocationCallOrder[0]!)
})

it('si no se puede sacar del grupo, deshace la copia: no se queda con dos planes', async () => {
  api.removeFromGroup.mockRejectedValueOnce(new Error('no'))
  abre()
  await userEvent.click(await persona(/^Lucía/))
  await userEvent.click(cuando().getByRole('button', { name: 'Lun 28 dic' }))
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a Lucía' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo con Lucía')
  expect(api.deletePlan).toHaveBeenCalledWith('copia')
})

it('avisa de que Ainhoa tendría dos planes hasta el 14 feb', async () => {
  abre()
  await userEvent.click(await persona(/^Ainhoa/))
  await userEvent.click(cuando().getByRole('button', { name: 'Lun 28 dic' }))
  expect(screen.getByRole('status')).toHaveTextContent('Ainhoa tendría dos planes hasta el 14 feb.')
  expect(screen.getByRole('button', { name: 'Asignar a Ainhoa' })).toBeEnabled()
})

it('otra fecha se lleva al lunes de esa semana', async () => {
  abre()
  await userEvent.click(await persona(/^Dani/))
  fireEvent.change(screen.getByLabelText('Otra fecha'), { target: { value: '2027-01-07' } })
  expect(cuando().getByText('Lun 4 ene')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a Dani' }))
  await waitFor(() => expect(api.copyPlan).toHaveBeenCalledWith('t1', { client: 'dani' }, '2027-01-04'))
})

it('con la persona puesta pregunta el plan: las tuyas con su semana y las de la app, que se crean, se copian y se borra la de paso', async () => {
  abre({ source: undefined, people: ['dani'] })
  expect(screen.getByRole('dialog', { name: 'Asignar un plan a Dani' })).toBeInTheDocument()
  const mia = await persona(/Dedos y tirón.*8 semanas · 2 días/)
  expect(mia).toHaveAttribute('aria-pressed', 'true')
  expect([...mia.querySelectorAll('.mini7 i')].map((i) => i.getAttribute('data-tipo'))).toEqual(['dedos', null, 'gimnasio', null, null, null, null])
  await userEvent.click(await persona(/Aguantar más/))
  expect(cuando().queryByRole('button', { name: 'Al acabar su plan' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a Dani' }))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(made).toHaveBeenCalledWith(expect.objectContaining({ name: 'Aguantar más' }), null, '2026-12-23')
  expect(api.copyPlan).toHaveBeenCalledWith('de-paso', { client: 'dani' }, '2026-12-28')
  expect(api.deletePlan).toHaveBeenCalledWith('de-paso')
})

it('sin clientes ofrece invitar o usarlo yo', async () => {
  abre({ data: { ...data, links: [], groups: [] } })
  expect(await persona('Invitar a un cliente')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Usarlo yo' }))
  await waitFor(() => expect(api.copyPlan).toHaveBeenCalledWith('t1', { client: 'k' }, '2026-12-28'))
  expect(onAssigned).toHaveBeenCalledWith('a mí')
})

it('a un grupo y a alguien de ese grupo a la vez: sale del grupo, aunque el grupo aún no tuviera plan', async () => {
  abre({ data: { ...data, plans: data.plans.filter((p) => p.group_id !== 'g1') } })
  await userEvent.click(await persona(/^Grupo Martes/))
  await userEvent.click(await persona(/^Lucía/))
  expect(screen.getByText(/Lucía saldrá hoy de Grupo Martes/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Asignar a los 2' }))
  await waitFor(() => expect(api.removeFromGroup).toHaveBeenCalledWith('g1', 'lucia'))
})

it('una plantilla a medias se distingue entre las que se pueden asignar', async () => {
  abre({ source: undefined, people: ['dani'], data: { ...data, plans: data.plans.map((p) => (p.id === 't1' ? { ...p, is_draft: true } : p)) } })
  expect(await persona(/Dedos y tirónBorrador/)).toBeInTheDocument()
})
