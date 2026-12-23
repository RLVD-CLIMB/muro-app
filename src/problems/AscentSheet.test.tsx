import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

const basic = vi.hoisted(() => ({ value: false }))
vi.mock('../auth/useBasic.ts', () => ({ useBasic: () => basic.value }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }))
const logAscent = vi.hoisted(() => vi.fn())
vi.mock('../data/ascents.ts', () => ({ logAscent }))
vi.mock('./doneResult.ts', () => ({ doneResult: async () => ({ points: 13, lines: [['🏆', 'Subes al 3.º del mes']] }) }))
const { AscentSheet } = await import('./AscentSheet.tsx')

const open = (isPrivate?: boolean) => render(<AscentSheet problemId="p1" grade={10} isPrivate={isPrivate} onClose={() => {}} onSaved={() => {}} />)

test('sin Básica se apunta en una pared pública', () => {
  open(false)
  expect(screen.getByRole('button', { name: 'Pon intentos y nota' })).toBeInTheDocument()
})

test('sin Básica, en una privada lo dice al abrir', () => {
  open(true)
  expect(screen.getByText(/hace falta la Básica/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Pon|Apuntar/ })).toBeNull()
})

async function log(onNext?: () => void) {
  const user = userEvent.setup()
  const onSaved = vi.fn(), onClose = vi.fn()
  render(<AscentSheet problemId="p1" name="Prueba" grade={10} onNext={onNext} onClose={onClose} onSaved={onSaved} />)
  await user.click(screen.getByRole('button', { name: 'Más intentos' }))
  await user.click(screen.getByRole('button', { name: '4 estrellas' }))
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
  return { user, onSaved, onClose }
}

test('al guardar enseña lo ganado, y de ahí al siguiente o al muro', async () => {
  const onNext = vi.fn()
  const { user, onSaved, onClose } = await log(onNext)
  expect(await screen.findByText('+13 pts')).toBeInTheDocument()
  expect(screen.getByText('Subes al 3.º del mes')).toBeInTheDocument()
  // Se da por hecho al guardar, no al cerrar: si se cierra la app, ya consta
  expect(onSaved).toHaveBeenCalledWith(10)
  await user.click(screen.getByRole('button', { name: 'Siguiente bloque' }))
  expect(onNext).toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Volver al muro' }))
  expect(onClose).toHaveBeenCalled()
})

test('sin cobertura dice que queda guardado en el móvil', async () => {
  logAscent.mockResolvedValueOnce(true)
  await log()
  expect(await screen.findByRole('dialog', { name: 'Guardado en el móvil' })).toHaveTextContent('Se enviará sola cuando vuelva la red')
})
