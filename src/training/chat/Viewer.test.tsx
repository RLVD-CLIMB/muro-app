import { fireEvent, render, screen } from '@testing-library/react'
import { Viewer } from './Viewer.tsx'

/** Lo que hay debajo (la sesión en marcha) también escucha el Escape. Devuelve si el navegador lo da por atendido */
function escape() {
  const below = vi.fn()
  addEventListener('keydown', below)
  const free = fireEvent.keyDown(screen.getByRole('dialog', { name: 'Vídeo' }), { key: 'Escape' })
  removeEventListener('keydown', below)
  return { below, handled: !free }
}

test('«atrás» cierra el visor y no llega a lo que hay debajo', () => {
  const close = vi.fn()
  render(<Viewer label="Vídeo" onClose={close}><button type="button">Cerrar</button></Viewer>)
  const { below, handled } = escape()
  expect(close).toHaveBeenCalledTimes(1)
  expect(below).not.toHaveBeenCalled()
  // Si no, Chrome vuelve a pedir el cierre, y se lo lleva lo de debajo
  expect(handled).toBe(true)
})

test('con una hoja encima, «atrás» es solo para la hoja', () => {
  const close = vi.fn()
  render(<Viewer label="Vídeo" onClose={close}><button type="button">Cerrar</button><div className="sheet" /></Viewer>)
  const { below, handled } = escape()
  expect(close).not.toHaveBeenCalled()
  expect(below).toHaveBeenCalledTimes(1)
  expect(handled).toBe(true)
})
