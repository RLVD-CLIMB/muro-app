import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { ProblemListItem } from '../data/problems.ts'
import type { Folders } from '../folders/useFolders.ts'

vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' }, session: {} }) }))
vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: () => 'blob:x' }))
const { ProblemList, withVariantsUnder } = await import('./ProblemList.tsx')

const p = { id: 'b1', name: 'Pan', version_id: 'v1', setter_grade: 4, consensus_grade: null, is_draft: false, roles: {}, setterName: 'Ana' } as unknown as ProblemListItem
const folders = { folders: [], failed: false, toggle: vi.fn(), create: vi.fn() } as unknown as Folders
const renderList = () => render(
  <MemoryRouter>
    <ProblemList problems={[p]} filtered={[p]} walls={[]} folders={folders} folder={null}
      onFolder={() => {}} onPick={() => {}} onDeleted={() => {}} />
  </MemoryRouter>,
)

beforeEach(() => localStorage.clear())

test('el interruptor cambia entre filas y cartas y lo recuerda', async () => {
  const user = userEvent.setup()
  const { unmount } = renderList()
  expect(screen.getByRole('list', { name: 'Bloques' })).toHaveClass('vista-filas')
  await user.click(screen.getByRole('button', { name: 'Ver como cartas' }))
  expect(screen.getByRole('list', { name: 'Bloques' })).toHaveClass('vista-cartas')
  unmount()
  renderList()
  expect(screen.getByRole('button', { name: 'Ver como cartas' })).toHaveAttribute('aria-pressed', 'true')
})

function longPress() {
  vi.useFakeTimers()
  fireEvent.pointerDown(screen.getByRole('button', { name: /Pan/ }), { clientX: 10, clientY: 10 })
  act(() => { vi.advanceTimersByTime(500) })
  vi.useRealTimers()
}

test('mantener pulsado abre las acciones, y Compartir copia el enlace si no hay menú de compartir', async () => {
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  renderList()
  longPress()
  const menu = screen.getByRole('dialog', { name: 'Acciones de Pan' })
  for (const a of ['¡Hecho!', 'Carpeta', 'Compartir', 'Parecidos', 'Ver ficha']) expect(within(menu).getByRole('button', { name: a })).toBeInTheDocument()
  fireEvent.click(within(menu).getByRole('button', { name: 'Compartir' }))
  expect(await screen.findByText('Enlace copiado')).toBeInTheDocument()
  expect(writeText).toHaveBeenCalledWith(`${location.origin}/bloques/b1`)
})

test('Carpeta abre la hoja de guardar en carpetas', () => {
  renderList()
  longPress()
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Acciones de Pan' })).getByRole('button', { name: 'Carpeta' }))
  expect(screen.getByRole('dialog', { name: 'Guardar «Pan»' })).toBeInTheDocument()
})

test('las variantes van justo debajo de su bloque principal; sin el principal en la lista, van solas', () => {
  const mk = (id: string, parent_id: string | null) => ({ id, parent_id }) as unknown as ProblemListItem
  const list = [mk('v1', 'a'), mk('b', null), mk('a', null), mk('v2', 'a'), mk('o', 'fuera')]
  expect(withVariantsUnder(list).map((x) => `${x.p.id}${x.variant ? '*' : ''}${x.count || ''}`)).toEqual(['b', 'a2', 'v1*', 'v2*', 'o'])
})
