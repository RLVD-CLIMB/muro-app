import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { useLeaveGuard } from './useLeaveGuard.tsx'

const onClose = vi.fn()
function Editor({ dirty, save }: { dirty: boolean; save?: () => Promise<boolean> }) {
  const guard = useLeaveGuard(dirty, save)
  return (
    <section {...guard.props}>
      <button type="button" onClick={() => guard.request(onClose)}>Cerrar</button>
      {guard.tabs}
      {guard.dialog}
      <output>{useLocation().pathname}</output>
    </section>
  )
}
const setup = (dirty: boolean, save?: () => Promise<boolean>) => {
  render(<MemoryRouter initialEntries={['/admin']}><Editor dirty={dirty} save={save} /></MemoryRouter>)
  return userEvent.setup()
}
const at = () => screen.getByRole('status').textContent
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => vi.clearAllMocks())

test('sin cambios, las pestañas y Cerrar salen sin preguntar', async () => {
  const user = setup(false)
  await user.click(button('Cerrar'))
  expect(onClose).toHaveBeenCalled()
  await user.click(screen.getByRole('link', { name: 'Comunidad' }))
  expect(at()).toBe('/comunidad')
})

test('con cambios pregunta; «Seguir editando» se queda y «Descartar» sale', async () => {
  const save = vi.fn(async () => true)
  const user = setup(true, save)
  await user.click(screen.getByRole('link', { name: 'Comunidad' }))
  expect(screen.getByRole('dialog', { name: '¿Qué hago con los cambios?' })).toBeInTheDocument()
  await user.click(button('Seguir editando'))
  expect(at()).toBe('/admin')
  await user.click(button('Cerrar'))
  await user.click(button('Descartar cambios'))
  expect(save).not.toHaveBeenCalled()
  expect(onClose).toHaveBeenCalled()
})

test('«Guardar cambios» guarda y sale; si falla, se queda y no sale', async () => {
  const save = vi.fn(async () => false)
  const user = setup(true, save)
  await user.click(screen.getByRole('link', { name: 'Comunidad' }))
  await user.click(button('Guardar cambios'))
  expect(save).toHaveBeenCalledTimes(1)
  expect(at()).toBe('/admin')
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo guardar')
  save.mockResolvedValue(true)
  await user.click(button('Guardar cambios'))
  expect(at()).toBe('/comunidad')
})

test('sin forma de guardar a medias, solo descartar o seguir', async () => {
  const user = setup(true)
  await user.click(button('Cerrar'))
  expect(screen.queryByRole('button', { name: 'Guardar cambios' })).not.toBeInTheDocument()
  expect(button('Descartar cambios')).toBeInTheDocument()
})

test('publicada bajo una subcarpeta, la pestaña lleva donde toca', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter basename="/muro-app/" initialEntries={['/muro-app/admin']}>
      <Editor dirty />
    </MemoryRouter>,
  )
  for (const [tab, path] of [['Comunidad', '/comunidad'], ['Bloques', '/']] as const) {
    await user.click(screen.getByRole('link', { name: tab }))
    await user.click(button('Descartar cambios'))
    expect(at()).toBe(path)
  }
})
