import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SiteMap from './SiteMap.tsx'

test('centrar pone «Estás aquí» y, si no hay permiso, dice qué hacer', async () => {
  const user = userEvent.setup()
  const get = vi.fn()
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: { getCurrentPosition: get } }))
  render(<SiteMap locate />)
  get.mockImplementationOnce((ok) => ok({ coords: { latitude: 43.36, longitude: -2.99 } }))
  await user.click(screen.getByRole('button', { name: /Centrar/ }))
  expect(screen.getByTitle('Estás aquí')).toBeInTheDocument()
  get.mockImplementationOnce((_ok, fail) => fail({ code: 1 }))
  await user.click(screen.getByRole('button', { name: /Centrar/ }))
  expect(screen.getByRole('alert')).toHaveTextContent('Ajustes')
  vi.unstubAllGlobals()
})
