import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { choose } from '../test/menu.ts'
import { ourTemplate, problemWith, tidy } from '../lib/questionnaire.ts'
import { QUESTIONS } from '../lib/onboarding.ts'

const api = vi.hoisted(() => ({
  listQuestionnaires: vi.fn(async () => [] as unknown[]), saveQuestionnaire: vi.fn(async (..._a: unknown[]) => {}),
  deleteQuestionnaire: vi.fn(), listRequests: vi.fn(async () => [] as unknown[]), sendRequest: vi.fn(async (..._a: unknown[]) => {}),
  answerRequest: vi.fn(async (..._a: unknown[]) => {}), deleteRequest: vi.fn(),
  listFolders: vi.fn(async () => [] as string[]), addFolder: vi.fn(async (..._a: unknown[]) => {}), removeFolder: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/questionnaires.ts', () => api)
const { CoachQuestionnaires, ClientQuestionnaires, InviteForm, PendingQuestionnaires } = await import('./Questionnaires.tsx')

const blocks = [{ title: 'Salud', questions: [
  { id: 'q1', text: '¿Algo te duele?', type: 'una', options: ['No', 'Sí'] },
  { id: 'q2', text: 'Cuéntalo', type: 'texto' },
] }]

beforeEach(() => vi.clearAllMocks())

test('nuestra plantilla trae todas las preguntas, por bloques', () => {
  const t = ourTemplate()
  expect(t[0]!.title).toBe('Tu cuerpo')
  expect(t.flatMap((b) => b.questions)).toHaveLength(QUESTIONS.length)
  expect(problemWith('Copia', t)).toBeNull()
  expect(tidy([{ title: '', questions: [{ id: 'x', text: ' ', type: 'texto' }] }])).toEqual([])
  expect(problemWith('A', [{ title: '', questions: [{ id: 'x', text: 'P', type: 'una', options: ['solo'] }] }])).toMatch(/dos opciones/)
})

test('crear en un bloque, en blanco, con un bloque y una pregunta de opciones', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter><CoachQuestionnaires /></MemoryRouter>)
  const starter = await screen.findByRole('region', { name: 'Iniciación' })
  await user.click(within(starter).getByRole('button', { name: '+ Crear nuevo cuestionario' }))
  await user.click(screen.getByRole('button', { name: 'En blanco' }))
  await user.type(screen.getByLabelText('Nombre del cuestionario'), 'Iniciación')
  await user.type(screen.getByLabelText('Nombre del bloque 1'), 'Salud')
  await user.type(screen.getByLabelText('Pregunta'), '¿Te duele algo?')
  await choose(user, 'Tipo de respuesta', 'Elegir una')
  await user.type(screen.getByLabelText('Opciones, una por línea'), 'No{Enter}Sí')
  await user.click(screen.getByRole('button', { name: '+ Añadir pregunta' }))
  expect(screen.getAllByLabelText('Pregunta')).toHaveLength(2)
  await user.click(screen.getAllByRole('button', { name: 'Quitar pregunta' })[1]!)
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveQuestionnaire).toHaveBeenCalledWith({ name: 'Iniciación', folder: 'Iniciación', blocks: [{ title: 'Salud', questions: [
    expect.objectContaining({ text: '¿Te duele algo?', type: 'una', options: ['No', 'Sí'] })] }] }, undefined)
})

test('desde la ficha: pedir uno y ver las respuestas', async () => {
  const user = userEvent.setup()
  api.listQuestionnaires.mockResolvedValue([{ id: 'n', name: 'Alto nivel', blocks }])
  api.listRequests.mockResolvedValue([{ id: 'r', coach_id: 'k', client_id: 'c', name: 'Entrada', blocks, answers: { q1: 1, q2: 'El codo' }, sent_at: '2027-01-02T10:00:00', answered_at: '2027-01-03T10:00:00' }])
  render(<MemoryRouter><ClientQuestionnaires clientId="c" name="Irene" /></MemoryRouter>)
  await user.click(await screen.findByText('Entrada'))
  const card = screen.getByRole('group', { name: 'Entrada' })
  expect(within(card).getByText('Sí')).toBeInTheDocument()
  expect(within(card).getByText('El codo')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Pedir un cuestionario' }))
  await user.click(screen.getByRole('button', { name: /Alto nivel/ }))
  expect(api.sendRequest).toHaveBeenCalledWith('c', expect.objectContaining({ id: 'n' }))
})

test('el cliente lo contesta, una pregunta por pantalla, sabiendo que su entrenador lo verá', async () => {
  const user = userEvent.setup()
  api.listRequests.mockResolvedValue([{ id: 'r', coach_id: 'k', client_id: 'c', name: 'Entrada', blocks, answers: null, sent_at: '2027-01-02T10:00:00', answered_at: null }])
  render(<PendingQuestionnaires me="c" names={new Map([['k', 'Paco']])} />)
  await user.click(await screen.findByRole('button', { name: 'Contestar' }))
  const sheet = screen.getByRole('dialog', { name: 'Entrada' })
  expect(sheet).toHaveTextContent('Paco verá lo que contestes')
  expect(sheet).toHaveTextContent('1 de 2 · Salud')
  expect(within(sheet).getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  await user.click(within(sheet).getByRole('button', { name: 'No' }))
  await user.click(within(sheet).getByRole('button', { name: 'Siguiente' }))
  await user.type(within(sheet).getByRole('textbox', { name: 'Cuéntalo' }), 'Nada')
  await user.click(within(sheet).getByRole('button', { name: 'Enviar respuestas' }))
  expect(api.answerRequest).toHaveBeenCalledWith('r', { q1: 0, q2: 'Nada' })
})

test('bloques propios: se crean y salen con su botón', async () => {
  const user = userEvent.setup()
  api.listQuestionnaires.mockResolvedValue([])
  render(<MemoryRouter><CoachQuestionnaires /></MemoryRouter>)
  const input = await screen.findByLabelText('Bloque nuevo')
  api.listFolders.mockResolvedValue(['Competición'])
  await user.type(input, ' Competición ')
  await user.click(screen.getByRole('button', { name: 'Crear bloque' }))
  expect(api.addFolder).toHaveBeenCalledWith('Competición')
  const made = await screen.findByRole('region', { name: 'Competición' })
  await user.click(within(made).getByRole('button', { name: 'Quitar bloque' }))
  expect(api.removeFolder).toHaveBeenCalledWith('Competición')
})

test('al invitar: elegir uno, crear uno a medida o ninguno', async () => {
  const user = userEvent.setup()
  api.listQuestionnaires.mockResolvedValue([{ id: 'n', name: 'Entrada', folder: 'Tecnificación', blocks }])
  const onInvite = vi.fn()
  render(<InviteForm name="Irene" busy={false} error={null} onInvite={onInvite} onClose={() => {}} />)
  await user.click(await screen.findByRole('button', { name: /Entrada/ }))
  expect(onInvite).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Entrada' }))
  await user.click(screen.getByRole('button', { name: 'Invitar sin cuestionario' }))
  expect(onInvite).toHaveBeenLastCalledWith(null)
  await user.click(screen.getByRole('button', { name: 'Crear uno nuevo' }))
  await user.click(screen.getByRole('button', { name: 'Usar el nuestro de plantilla' }))
  await user.type(screen.getByLabelText('Nombre del cuestionario'), 'Para Irene')
  await user.click(screen.getByRole('button', { name: 'Guardar e invitar' }))
  expect(api.saveQuestionnaire).toHaveBeenCalledWith(expect.objectContaining({ name: 'Para Irene', folder: '' }), undefined)
  expect(onInvite).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Para Irene' }))
})
