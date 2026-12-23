import { act, fireEvent, render, screen } from '@testing-library/react'

const auth = vi.hoisted(() => ({ profile: null as { id: string; guides_seen?: string[] } | null }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))
const api = vi.hoisted(() => ({ markSeen: vi.fn(async () => {}) }))
vi.mock('../data/guide.ts', () => ({
  seenSteps: (p: { guides_seen?: string[] }) => (p.guides_seen ? new Set(p.guides_seen) : null),
  markSeen: api.markSeen,
}))
const { Guide } = await import('./Guide.tsx')

/** Comunidad con los botones que se le pidan */
function Page({ mes = true, reto = true, reyes = true, extra = '' }) {
  return (
    <main>
      <button type="button">Antes</button>
      {mes && <div className="me-card" />}
      {reto && <div data-guia="reto" />}
      {reyes && <div className="king" />}
      {extra && <div className={extra} role={extra === 'sheet' || extra === 'session-run' ? 'dialog' : undefined} aria-busy={extra === 'carga' || undefined} />}
      <Guide screen="comunidad" />
    </main>
  )
}
const wait = (ms = 1000) => act(() => { vi.advanceTimersByTime(ms) })
const notice = () => screen.queryByRole('dialog', { name: /Tu mes|Ponte un reto|Los reyes/ })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.useFakeTimers()
  api.markSeen.mockClear()
  auth.profile = { id: 'u1', guides_seen: [] }
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

test('va botón a botón y al terminar guarda lo visto', () => {
  render(<Page />)
  expect(notice()).toBeNull()
  wait()
  expect(screen.getByRole('dialog', { name: 'Tu mes' })).toHaveAccessibleDescription(/Cada bloque da puntos/)
  expect(screen.getByText('1 de 3')).toBeInTheDocument()
  press('Siguiente')
  expect(screen.getByRole('dialog', { name: 'Ponte un reto' })).toBeInTheDocument()
  press('Siguiente')
  expect(screen.getByText('3 de 3')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Saltar' })).toBeNull()
  press('Entendido')
  expect(notice()).toBeNull()
  expect(api.markSeen).toHaveBeenCalledExactlyOnceWith(auth.profile, ['comunidad-mes', 'comunidad-reto', 'comunidad-reyes'])
  wait(15_000)
  expect(notice()).toBeNull()
})

test('«Saltar» da por vista la pantalla entera, también lo que no estaba', () => {
  render(<Page reyes={false} />)
  wait()
  press('Saltar')
  expect(notice()).toBeNull()
  expect(api.markSeen).toHaveBeenCalledWith(auth.profile, ['comunidad-mes', 'comunidad-reto', 'comunidad-reyes'])
})

test('lo que no está en la pantalla no sale, no cuenta y se queda para otro día', () => {
  render(<Page mes={false} />)
  wait()
  expect(screen.getByRole('dialog', { name: 'Ponte un reto' })).toBeInTheDocument()
  expect(screen.getByText('1 de 2')).toBeInTheDocument()
  press('Siguiente')
  press('Entendido')
  expect(api.markSeen).toHaveBeenCalledWith(auth.profile, ['comunidad-reto', 'comunidad-reyes'])
})

test('lo ya visto no se repite', () => {
  auth.profile!.guides_seen = ['comunidad-mes', 'comunidad-reto']
  render(<Page />)
  wait()
  expect(screen.getByRole('dialog', { name: 'Los reyes' })).toBeInTheDocument()
  expect(screen.getByText('1 de 1')).toBeInTheDocument()
})

test.each([
  ['sin cuenta', () => { auth.profile = null }],
  ['con un perfil de antes de la guía', () => { auth.profile = { id: 'u1' } }],
  ['sin conexión', () => { vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false) }],
])('no sale %s', (_name, prepare) => {
  prepare()
  render(<Page />)
  wait(5000)
  expect(notice()).toBeNull()
})

test.each(['sheet', 'intro', 'session-run', 'select-options', 'carga'])('espera mientras haya otra cosa abierta (%s) y sale después', (extra) => {
  const { rerender } = render(<Page extra={extra} />)
  wait(20_000)
  expect(notice()).toBeNull()
  rerender(<Page />)
  wait()
  expect(notice()).toBeInTheDocument()
})

test('si en diez segundos no aparece ningún botón, lo deja para otra visita', () => {
  const { rerender } = render(<Page mes={false} reto={false} reyes={false} />)
  wait(11_000)
  rerender(<Page />)
  wait(5000)
  expect(notice()).toBeNull()
})

test('espera a que la pantalla deje de cambiar', () => {
  const { rerender } = render(<Page reto={false} reyes={false} />)
  wait(500)
  rerender(<Page />)
  wait(400)
  expect(notice()).toBeNull()
  wait(600)
  expect(screen.getByText('1 de 3')).toBeInTheDocument()
})

test('Escape la salta, y el foco entra en el aviso y vuelve a donde estaba', () => {
  render(<Page />)
  screen.getByRole('button', { name: 'Antes' }).focus()
  wait()
  expect(notice()).toHaveFocus()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(notice()).toBeNull()
  expect(api.markSeen).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: 'Antes' })).toHaveFocus()
})

test('con el aviso abierto, el teclado no llega a la página de detrás', () => {
  const app = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }))
  const { unmount } = render(<Page />, { container: app })
  expect(app.inert).toBeFalsy()
  wait()
  expect(app.inert).toBe(true)
  press('Saltar')
  expect(app.inert).toBe(false)
  unmount()
  app.remove()
})

test('si el botón se mueve, la luz lo sigue', () => {
  render(<Page />)
  const card = document.querySelector('.me-card')!
  const at = (top: number) => vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, top, 300, 80))
  at(300)
  wait()
  expect(document.querySelector<HTMLElement>('.g-luz')!.style.top).toBe('295px')
  at(200)
  wait(300)
  expect(document.querySelector<HTMLElement>('.g-luz')!.style.top).toBe('195px')
})

test('en el muro, la luz deja aire alrededor del bloque entero; en Crear, es un cuadrado sobre las presas', () => {
  const put = (el: Element, x: number, y: number, w: number, h: number) => vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, w, h))
  const light = () => { const s = document.querySelector<HTMLElement>('.g-luz')!.style; return [s.left, s.top, s.width, s.height].map(parseFloat) }
  const { unmount } = render(<><div className="browser-wall"><i data-hold="a" /><i data-hold="b" /></div><Guide screen="muro" /></>)
  const [a, b] = document.querySelectorAll('[data-hold]')
  put(a!, 100, 200, 20, 20)
  put(b!, 160, 300, 40, 30)
  wait()
  expect(light()).toEqual([100 - 24 - 5, 200 - 24 - 5, 100 + 48 + 10, 130 + 48 + 10])
  unmount()

  render(<><div className="editor"><div className="wall-viewer" /></div><Guide screen="crear" /></>)
  put(document.querySelector('.wall-viewer')!, 0, 100, 400, 500)
  wait()
  expect(light()).toEqual([200 - 75 - 24 - 5, 350 - 75 + 8 - 5, 160, 160])
})

test.each([['lo que falta', 80, 48], ['hasta que su principio toca arriba, si es más alto que el hueco', 600, 288]])('si el aviso no deja ver el botón entero, la página sube %s', (_, height, moved) => {
  const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.matches('.g-nota') ? new DOMRect(0, 0, 358, 400) : new DOMRect(20, 300, 300, height)
  })
  render(<Page />)
  wait()
  // 768 de alto: bajo el principio del botón quedan 768 − 14 − 400 − 22 − 300 = 32
  expect(scroll).toHaveBeenCalledExactlyOnceWith(0, moved)
})

test('al cerrar, la página vuelve a donde estaba antes de abrirse', () => {
  let y = 120
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y)
  const back = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  Element.prototype.scrollIntoView = () => { y = 500 }
  render(<Page />)
  wait()
  press('Saltar')
  expect(back).toHaveBeenCalledExactlyOnceWith(0, 120)
  delete (Element.prototype as Partial<Element>).scrollIntoView
})

test('si no se puede guardar, no molesta: ya saldrá otra vez', () => {
  api.markSeen.mockRejectedValueOnce(new Error('No se pudo guardar'))
  render(<Page />)
  wait()
  press('Saltar')
  expect(screen.queryByRole('alert')).toBeNull()
})
