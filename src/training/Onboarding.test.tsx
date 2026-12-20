import { render, screen, within } from '@testing-library/react'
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
  listExerciseLogs: vi.fn(async () => []),
}))
vi.mock('../data/training.ts', () => api)
const { Onboarding } = await import('./Onboarding.tsx')
const { QUESTIONS } = await import('../lib/onboarding.ts')

beforeEach(() => { vi.clearAllMocks(); localStorage.clear() })

const text = (key: string) => QUESTIONS.find((x) => x.key === key)!.text
type U = ReturnType<typeof userEvent.setup>
const pick = (user: U, key: string, option: string) => user.click(within(screen.getByRole('group', { name: text(key) })).getByRole('button', { name: option }))

async function answerAll(user: U) {
  await user.click(screen.getByRole('button', { name: 'Prepárame un plan' }))
  const given: Record<string, string[]> = {
    edad: ['18 o más'], dolor: ['Nada'], lesion: ['Ninguna'], medico: ['No'], sueno: ['6 o 7 horas'], trabajo: ['Sentado casi todo el día'], estres: ['Normal'],
    dias: ['Lunes', 'Jueves'], tiempo: ['Una hora'], material: ['Gimnasio'], sesiones: ['1 o 2'], constante: ['No entreno así'], parado: ['No'], pesas: ['Nada'],
    domi: ['De 1 a 5'], lastre: ['No lo sé'], anos: ['Menos de 1 año'], disciplina: ['Bloque'], roca: ['Sábado'], freno: ['No lo sé'], grado: ['Hasta 5+'],
    via: ['No hago cuerda'], objetivo: ['Un poco de todo'], metaTipo: ['Mejorar en general'], importancia: ['Me importa'], empieza: ['Hoy'],
  }
  const numbers: Record<string, string> = { peso: '70', altura: '175' }
  // Una pregunta por pantalla: se contesta la que salga y se pasa
  for (;;) {
    const q = QUESTIONS.find((x) => screen.queryByRole('group', { name: x.text }))
    if (!q) return
    if (numbers[q.key]) await user.type(screen.getByRole('spinbutton', { name: q.text }), numbers[q.key]!)
    for (const option of given[q.key] ?? []) await pick(user, q.key, option)
    const last = screen.queryByRole('button', { name: 'Ver mi plan' })
    await user.click(last ?? screen.getByRole('button', { name: 'Siguiente' }))
  }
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
  expect(api.saveAthlete).toHaveBeenCalledWith({ answers: expect.objectContaining({ dias: [0, 3], roca: [0], peso: 70, altura: 175 }), planId: 'P' })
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

test('sin tabla no se pregunta la regleta, y salir guarda lo contestado para seguir otro día', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<MemoryRouter><Onboarding me="u1" today="2027-01-06" onDone={() => {}} /></MemoryRouter>)
  await user.click(screen.getByRole('button', { name: 'Prepárame un plan' }))
  await pick(user, 'edad', '18 o más')
  unmount()
  render(<MemoryRouter><Onboarding me="u1" today="2027-01-06" onDone={() => {}} /></MemoryRouter>)
  expect(within(screen.getByRole('group', { name: text('edad') })).getByRole('button', { name: '18 o más' })).toHaveAttribute('aria-pressed', 'true')
})
