import { act, fireEvent, render, screen } from '@testing-library/react'
import { ActionFan } from './ActionFan.tsx'

function setup() {
  const run = vi.fn()
  const { container } = render(<ActionFan label="Acciones" items={[{ key: 'a', label: 'Ayuda', short: 'Ayuda', icon: null, run }]} />)
  return { run, fan: () => container.querySelector('.fan')!, main: () => screen.getByRole('button', { name: /Acciones|Cerrar acciones/ }) }
}

test('un toque abre y cierra el arco; tocar una opción la elige y cierra', () => {
  const { run, fan, main } = setup()
  fireEvent.pointerDown(main())
  fireEvent.pointerUp(main())
  expect(fan()).toHaveClass('open')
  fireEvent.click(screen.getByRole('button', { name: 'Ayuda' }))
  expect(run).toHaveBeenCalledOnce()
  expect(fan()).not.toHaveClass('open')
})

test('mantener pulsado abre el arco y soltar sobre una opción la elige', () => {
  vi.useFakeTimers()
  const { run, fan, main } = setup()
  document.elementFromPoint = () => screen.getByRole('button', { name: 'Ayuda' })
  fireEvent.pointerDown(main())
  act(() => { vi.advanceTimersByTime(400) })
  expect(fan()).toHaveClass('open')
  fireEvent.pointerUp(main(), { clientX: 5, clientY: 5 })
  expect(run).toHaveBeenCalledOnce()
  vi.useRealTimers()
})
