import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation, useNavigate } from 'react-router'
import { BackLink } from './BackLink.tsx'
import { MotionRouter } from './MotionRouter.tsx'
import { steps, useUp } from './trail.ts'

const HOY = '/entreno?tab=resumen', CLIENTES = '/entreno?tab=clientes', PLANES = '/entreno?tab=planes', FICHA = '/entreno/clientes/a'

test('subir vuelve a la pantalla si está detrás; si no, la deja justo encima de Hoy', () => {
  expect(steps(['/', HOY, CLIENTES, FICHA], 3, CLIENTES)).toEqual({ back: 1 })
  // De una ficha a otra pestaña: atrás ya no pasa por la ficha
  expect(steps(['/', HOY, CLIENTES, FICHA], 3, PLANES)).toEqual({ back: 1, then: 'replace' })
  expect(steps(['/', HOY, CLIENTES, FICHA, FICHA], 4, PLANES)).toEqual({ back: 2, then: 'replace' })
  expect(steps(['/', HOY], 1, CLIENTES)).toEqual({ back: 0, then: 'push' })
  expect(steps(['/', HOY, CLIENTES], 2, PLANES)).toEqual({ back: 0, then: 'replace' })
  // Entre «Mi entreno» y «Mis clientes» no se amontonan los dos Hoy
  expect(steps(['/', '/entreno?tab=hoy', '/entreno?tab=marcas'], 2, HOY)).toEqual({ back: 1, then: 'replace' })
  // Quien entra por un enlace no tiene nada detrás; y fuera de Entreno no se busca Hoy
  expect(steps([FICHA], 0, CLIENTES)).toEqual({ back: 0, then: 'replace' })
  expect(steps(['/', HOY, '/perfil', '/perfil/x'], 3, '/perfil')).toEqual({ back: 1 })
  expect(steps(['/', HOY, '/admin/paredes'], 2, '/admin')).toEqual({ back: 0, then: 'replace' })
  // Lo de delante (después de volver atrás) no cuenta
  expect(steps(['/', HOY, CLIENTES, PLANES], 2, PLANES)).toEqual({ back: 0, then: 'replace' })
})

test('el muro vale con el bloque que hubiera abierto', () => {
  expect(steps(['/?bloque=x', HOY, CLIENTES], 2, '/')).toEqual({ back: 2 })
})

function App() {
  const { pathname, search } = useLocation(), navigate = useNavigate(), up = useUp()
  return <>
    <output>{pathname + search}</output>
    <button type="button" onClick={() => void navigate(FICHA)}>ficha</button>
    <button type="button" onClick={() => up(CLIENTES)}>clientes</button>
    <button type="button" onClick={() => up(PLANES)}>planes</button>
    <BackLink to={CLIENTES} label="Clientes" />
  </>
}
test('en el historial de verdad: la flecha y las pestañas no dejan pantallas viejas detrás', async () => {
  const user = userEvent.setup()
  history.replaceState(null, '', HOY)
  render(<MotionRouter basename="/"><App /></MotionRouter>)
  const at = () => (history.state as { idx: number }).idx
  const here = (x: string) => waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(x))
  const tap = (name: string) => user.click(screen.getByRole('button', { name }))
  await tap('clientes'); await here(CLIENTES)
  await tap('ficha'); await here(FICHA)
  expect(at()).toBe(2)
  await user.click(screen.getByRole('link', { name: 'Clientes' })); await here(CLIENTES)
  expect(at()).toBe(1)
  await tap('ficha'); await here(FICHA)
  await tap('planes'); await here(PLANES)
  expect(at()).toBe(1)
  act(() => history.back()); await here(HOY)
})
