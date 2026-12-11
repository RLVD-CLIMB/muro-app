import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  listExercises: vi.fn(async () => [{ id: 'cal', owner_id: null, name: 'Calentamiento general' }, { id: 'plancha', owner_id: null, name: 'Plancha' }]),
  savePlan: vi.fn(async (..._a: unknown[]) => ({ id: 'P' })),
  saveBlock: vi.fn(async (..._a: unknown[]) => ({ id: 'B' })),
  saveSession: vi.fn(async (..._a: unknown[]) => ({ id: 'S' })),
  saveSessionExercise: vi.fn(async (..._a: unknown[]) => ({})),
  deletePlan: vi.fn(async (..._a: unknown[]) => {}),
  setClimbLevel: vi.fn(async (..._a: unknown[]) => {}),
  saveAthlete: vi.fn(async (..._a: unknown[]) => {}),
  getAthlete: vi.fn(async () => null),
}))
vi.mock('../data/training.ts', () => api)
const { Onboarding } = await import('./Onboarding.tsx')

beforeEach(() => vi.clearAllMocks())

async function answerAll(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Prepárame un plan' }))
  const pick = async (...names: string[]) => { for (const name of names) await user.click(screen.getByRole('button', { name })) }
  await pick('18 o más', 'Menos de 1 año', 'No entreno así', 'Hasta 5+', 'No hago cuerda', 'Bloque', 'Nada', 'Ninguna', 'De 1 a 5', 'No lo sé', 'Un poco de todo')
  await pick('Lunes', 'Jueves', 'Siguiente', 'Sábado', 'Siguiente', 'Una hora', '6 o 7 horas', 'Gimnasio', 'Siguiente')
  await user.click(screen.getByRole('button', { name: 'No, solo mejorar' }))
}

test('las preguntas dan un plan; se guardan el plan, el nivel y las respuestas', async () => {
  const user = userEvent.setup()
  const done = vi.fn()
  render(<MemoryRouter><Onboarding me="u1" today="2027-01-06" onDone={done} /></MemoryRouter>)
  await answerAll(user)
  expect(screen.getByRole('heading', { name: 'Nivel principiante · 2 días por semana' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Me vale, empezar' }))
  await vi.waitFor(() => expect(done).toHaveBeenCalled())
  expect(api.savePlan).toHaveBeenCalledWith({ name: 'Mi plan', start_date: '2027-01-04', client_id: 'u1', group_id: null })
  expect(api.saveSessionExercise).toHaveBeenCalled()
  expect(api.setClimbLevel).toHaveBeenCalledWith('u1', 'principiante')
  expect(api.saveAthlete).toHaveBeenCalledWith({ answers: expect.objectContaining({ dias: [0, 3], roca: [0] }), planId: 'P' })
})

test('si algo falla al crear el plan, no queda a medias', async () => {
  const user = userEvent.setup()
  api.saveSession.mockRejectedValueOnce(new Error('red'))
  render(<MemoryRouter><Onboarding me="u1" today="2027-01-06" onDone={() => {}} /></MemoryRouter>)
  await answerAll(user)
  await user.click(screen.getByRole('button', { name: 'Me vale, empezar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo crear el plan')
  expect(api.deletePlan).toHaveBeenCalledWith('P')
})
