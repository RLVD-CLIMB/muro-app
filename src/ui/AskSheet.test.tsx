import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ask } from './ask.ts'
import { AskSheet } from './AskSheet.tsx'
import { Sheet } from './Sheet.tsx'

const open = (text: string, yes: string) => { let r!: Promise<boolean>; act(() => { r = ask(text, yes) }); return r }

test('pregunta con el estilo de la app y devuelve la respuesta', async () => {
  const user = userEvent.setup()
  render(<AskSheet />)
  let answer = open('¿Borrar el grupo Martes? Sus planes también se borran.', 'Borrar grupo')
  expect(screen.getByRole('dialog', { name: '¿Borrar el grupo Martes?' })).toHaveTextContent('Sus planes también se borran.')
  await user.click(screen.getByRole('button', { name: 'Borrar grupo' }))
  expect(await answer).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  answer = open('Se sustituyen todas.', 'Sustituir')
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(await answer).toBe(false)
})

test('sobre otra hoja, Escape solo cierra la pregunta', async () => {
  const close = vi.fn()
  render(<><Sheet title="Debajo" onClose={close}>x</Sheet><AskSheet /></>)
  const answer = open('¿Seguro?', 'Sí')
  await userEvent.keyboard('{Escape}')
  expect(await answer).toBe(false)
  expect(close).not.toHaveBeenCalled()
})
