import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { Groups } from './Groups.tsx'
import type { TrainingData } from './TrainingPage.tsx'

const api = vi.hoisted(() => ({
  addToGroup: vi.fn(), removeFromGroup: vi.fn(), createGroup: vi.fn(), renameGroup: vi.fn(), deleteGroup: vi.fn(async () => {}),
  getPlan: vi.fn(async () => null), listClientsSessionLogs: vi.fn(async () => []), listPlanBlocks: vi.fn(async () => []),
}))
vi.mock('../data/training.ts', () => api)
vi.mock('../data/chat.ts', () => ({ sendMessage: vi.fn() }))

const link = (client_id: string) => ({ coach_id: 'k', client_id, status: 'activo', created_at: '' })
const start = {
  links: [link('a'), link('b')],
  plans: [{ id: 'p', owner_id: 'k', name: 'Fuerza', start_date: '2027-01-04', client_id: null, group_id: 'g' }],
  groups: [{ id: 'g', coach_id: 'k', name: 'Martes', members: ['a'] }, { id: 'v', coach_id: 'k', name: 'Vacío', members: [] }],
  names: new Map([['a', 'Íñigo'], ['b', 'Marta']]),
  levels: new Map(),
} as unknown as TrainingData
const Where = () => <output>{useLocation().search}</output>
function Page() {
  const [data, setData] = useState(start)
  return <><Groups data={data} me="k" onChange={async () => { if (api.deleteGroup.mock.calls.length) setData({ ...data, groups: [] }) }} /><Where /></>
}
const show = (search: string) => render(<MemoryRouter initialEntries={[`/entreno?tab=clientes&${search}`]}><Page /></MemoryRouter>)

beforeEach(() => vi.clearAllMocks())

test('tocar un grupo abre su pantalla; ya no hay fila «Sin grupo»', async () => {
  const user = userEvent.setup()
  show('ver=grupos')
  expect(screen.queryByText('Sin grupo')).toBeNull()
  await user.click(screen.getByRole('button', { name: /Martes/ }))
  expect(screen.getByRole('status')).toHaveTextContent('ver=grupo&id=g')
  expect(screen.getByRole('heading', { name: 'Martes' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('la pantalla del grupo: plan, miembros, selección y opciones', async () => {
  const user = userEvent.setup()
  show('ver=grupo&id=g')
  expect(screen.getByRole('link', { name: 'Fuerza' })).toHaveAttribute('href', '/entreno/planes/p')
  const list = screen.getByRole('list', { name: 'Clientes' })
  expect(within(list).getAllByRole('button').map((b) => b.querySelector('strong')!.textContent)).toEqual(['Íñigo'])
  expect(screen.getByRole('button', { name: 'Seleccionar' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Opciones del grupo' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Martes' }))
  expect(sheet.getByRole('textbox', { name: 'Nombre del grupo' })).toHaveValue('Martes')
  expect(sheet.getByRole('button', { name: 'Sacar a Íñigo de Martes' })).toBeInTheDocument()
  expect(sheet.getByRole('button', { name: 'Escribir a todo el grupo' })).toBeInTheDocument()
})

test('grupo vacío: se ofrece añadir', () => {
  show('ver=grupo&id=v')
  expect(screen.getByText('Aún no hay nadie en este grupo.')).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'Añadir a Vacío' })).toHaveTextContent('Añadir cliente')
})

test('borrar el grupo o pedir uno que no existe vuelve a Grupos', async () => {
  const user = userEvent.setup()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  show('ver=grupo&id=g')
  await user.click(screen.getByRole('button', { name: 'Opciones del grupo' }))
  await user.click(screen.getByRole('button', { name: 'Borrar grupo' }))
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ver=grupos'))
  expect(screen.getByRole('heading', { name: 'Grupos' })).toBeInTheDocument()
})
