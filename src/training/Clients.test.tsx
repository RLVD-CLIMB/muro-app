import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { Clients } from './Clients.tsx'
import type { TrainingData } from './TrainingPage.tsx'

const calls: string[] = []
const api = vi.hoisted(() => ({
  listLinks: vi.fn(), endCoaching: vi.fn(), inviteClient: vi.fn(), addToGroup: vi.fn(), removeFromGroup: vi.fn(), createGroup: vi.fn(),
  getPlan: vi.fn(async () => null), listClientsSessionLogs: vi.fn(async () => []), listPlanBlocks: vi.fn(async () => []),
}))
vi.mock('../data/training.ts', () => api)
const forms = vi.hoisted(() => ({ listRequests: vi.fn(), sendRequest: vi.fn(), deleteRequest: vi.fn() }))
vi.mock('../data/questionnaires.ts', () => forms)
vi.mock('../data/chat.ts', () => ({ sendMessage: vi.fn() }))
vi.mock('../ui/ProfileButton.tsx', () => ({ ProfileButton: () => null }))
vi.mock('./AssignSheet.tsx', () => ({ AssignSheet: () => null }))
// El formulario es de Questionnaires.tsx: aquí solo lo que se le pide y lo que devuelve
vi.mock('./Questionnaires.tsx', () => ({ InviteForm: ({ changing, error, onInvite }: { changing?: string; error: string | null; onInvite: (f: unknown) => void }) => (
  <div role="dialog" aria-label="Formulario">
    <p>actual:{changing}</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={() => onInvite({ name: 'Nuevo', blocks: [] })}>Elegir</button>
    <button type="button" onClick={() => onInvite(null)}>Quitar</button>
  </div>
) }))

const link = (client_id: string, status = 'activo') => ({ coach_id: 'k', client_id, status, created_at: '' })
const data = (over: Partial<TrainingData> = {}) => ({
  links: [link('a'), link('b'), link('c'), link('e', 'invitado')],
  plans: [],
  groups: [{ id: 'g', coach_id: 'k', name: 'Martes', members: ['c'] }],
  names: new Map([['a', 'Íñigo'], ['b', 'Marta'], ['c', 'Ana'], ['e', 'Eva']]),
  levels: new Map(),
  ...over,
}) as unknown as TrainingData
const onChange = vi.fn(async () => {})
const Where = () => <output>{useLocation().search}</output>
const show = (view?: string, d = data()) => render(<MemoryRouter><Clients view={view} data={d} me="k" onChange={onChange} today="2027-01-06" /><Where /></MemoryRouter>)
const pending = { id: 'r1', name: 'Inicial', blocks: [], answered_at: null }

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  api.listLinks.mockResolvedValue([link('e', 'invitado')])
  api.endCoaching.mockImplementation(async (id: string) => { calls.push(`fin ${id}`) })
  forms.listRequests.mockResolvedValue([pending, { ...pending, id: 'r0', answered_at: '2027-01-01' }])
  forms.sendRequest.mockImplementation(async (_c: string, q: { name: string }) => { calls.push(`manda ${q.name}`) })
  forms.deleteRequest.mockImplementation(async (id: string) => { calls.push(`borra ${id}`) })
})

test('dos bloques con su número y sus nombres, y nada de la lista', () => {
  show()
  const solo = screen.getByRole('link', { name: /Individuales/ })
  expect(solo).toHaveAttribute('href', '/entreno?tab=clientes&ver=individuales')
  expect(solo).toHaveTextContent('2IndividualesÍñigo, Marta')
  const grupos = screen.getByRole('link', { name: /Grupos/ })
  expect(grupos).toHaveAttribute('href', '/entreno?tab=clientes&ver=grupos')
  expect(grupos).toHaveTextContent('1GruposMartes')
  expect(screen.queryByRole('list', { name: 'Clientes' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Seleccionar' })).toBeNull()
  expect(screen.queryByRole('link', { name: /Cuestionarios|Gestionar/ })).toBeNull()
})

test('buscar enseña a todos los que coinciden, sin mirar acentos', async () => {
  const user = userEvent.setup()
  show()
  await user.type(screen.getByRole('searchbox', { name: 'Buscar cliente' }), 'ini')
  expect(within(screen.getByRole('list', { name: 'Clientes' })).getByRole('button', { name: /Íñigo/ })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Individuales/ })).toBeNull()
  await user.clear(screen.getByRole('searchbox', { name: 'Buscar cliente' }))
  await user.type(screen.getByRole('searchbox', { name: 'Buscar cliente' }), 'an')
  expect(screen.getByRole('button', { name: /Ana/ })).toBeInTheDocument()
})

test('individuales: solo quien no tiene grupo', () => {
  show('individuales')
  expect(screen.getByRole('heading', { name: 'Individuales' })).toBeInTheDocument()
  const list = screen.getByRole('list', { name: 'Clientes' })
  expect(within(list).getAllByRole('button').map((b) => b.querySelector('strong')!.textContent)).toEqual(['Íñigo', 'Marta'])
  expect(screen.getByRole('button', { name: 'Seleccionar' })).toBeInTheDocument()
})

test('«+» abre invitar directamente', async () => {
  const user = userEvent.setup()
  show()
  await user.click(screen.getByRole('button', { name: 'Invitar cliente' }))
  expect(screen.getByRole('dialog', { name: 'Invitar cliente' })).toBeInTheDocument()
})

test('sin nadie, se ofrece invitar', async () => {
  const user = userEvent.setup()
  show(undefined, data({ links: [], groups: [] }))
  expect(screen.queryByRole('link', { name: /Individuales/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Invitar a un cliente' }))
  expect(screen.getByRole('dialog', { name: 'Invitar cliente' })).toBeInTheDocument()
})

test('cancelar una invitación: primero los cuestionarios sin contestar y después la relación', async () => {
  const user = userEvent.setup()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  show()
  await user.click(await screen.findByRole('button', { name: /Eva.*Cuestionario: Inicial/ }))
  await user.click(within(screen.getByRole('dialog', { name: 'Eva' })).getByRole('button', { name: 'Cancelar la invitación' }))
  await waitFor(() => expect(calls).toEqual(['borra r1', 'fin e']))
  expect(onChange).toHaveBeenCalled()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('si ya ha aceptado, no se cancela nada y se dice', async () => {
  const user = userEvent.setup()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  api.listLinks.mockResolvedValue([link('e')])
  show()
  await user.click(await screen.findByRole('button', { name: /Eva/ }))
  await user.click(screen.getByRole('button', { name: 'Cancelar la invitación' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Ya ha aceptado')
  expect(calls).toEqual([])
  expect(onChange).toHaveBeenCalled()
})

test('cambiar el cuestionario: se manda el nuevo, se borra el viejo y la fila lo enseña', async () => {
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: /Eva.*Cuestionario: Inicial/ }))
  await user.click(screen.getByRole('button', { name: 'Cambiar el cuestionario' }))
  expect(screen.getByText('actual:Inicial')).toBeInTheDocument()
  forms.listRequests.mockResolvedValueOnce([pending]).mockResolvedValue([{ ...pending, id: 'r2', name: 'Nuevo' }])
  await user.click(screen.getByRole('button', { name: 'Elegir' }))
  expect(await screen.findByRole('button', { name: /Eva.*Cuestionario: Nuevo/ })).toBeInTheDocument()
  expect(calls).toEqual(['manda Nuevo', 'borra r1'])
})

test('quitar el cuestionario: solo se borra', async () => {
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: /Eva.*Cuestionario: Inicial/ }))
  await user.click(screen.getByRole('button', { name: 'Cambiar el cuestionario' }))
  forms.listRequests.mockResolvedValueOnce([pending]).mockResolvedValue([])
  await user.click(screen.getByRole('button', { name: 'Quitar' }))
  expect(await screen.findByRole('button', { name: /Eva.*Sin cuestionario/ })).toBeInTheDocument()
  expect(calls).toEqual(['borra r1'])
})

test('mantener pulsada (botón derecho) abre las mismas opciones; si no se leen los cuestionarios, no se dice nada de ellos', async () => {
  const user = userEvent.setup()
  forms.listRequests.mockRejectedValue(new Error('no'))
  show()
  const row = screen.getByRole('button', { name: /Eva/ })
  await user.pointer({ keys: '[MouseRight]', target: row })
  expect(screen.getByRole('dialog', { name: 'Eva' })).toBeInTheDocument()
  expect(row).toHaveTextContent(/Falta que acepte$/)
})
