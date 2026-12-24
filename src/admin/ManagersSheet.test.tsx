import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Member } from '../data/members.ts'
import type { Plan } from '../lib/plans.ts'
import { ManagersSheet } from './ManagersSheet.tsx'

const member = (id: string, name: string, over: Partial<Member> = {}) => ({ id, name, isAdmin: false, isGeneric: false, isOwner: false, joinedAt: '2026-02-01T10:00:00Z', problems: 0, firstName: null, lastName: null, nickname: null, isCoach: false, isSelfCoached: false, ...over }) as Member
const members = [member('g', 'Antiguos', { isGeneric: true }), member('yo', 'Ana', { isAdmin: true, isOwner: true }), member('i', 'Iker'), member('j', 'Jon'), member('je', 'Jone'), member('n', 'Nerea')]
const plans = new Map<string, Plan[]>([['i', ['basica', 'sitio']], ['j', ['basica']], ['n', ['basica']]])
const onSave = vi.fn()
const onInvite = vi.fn()
const open = (over: Partial<Parameters<typeof ManagersSheet>[0]> = {}) => {
  render(<ManagersSheet title="Quién lo lleva" members={members} plans={plans} me="yo" current={['i']} activate asked={{ id: 'n', text: 'Lo pidió' }} since={new Map([['i', '2026-12-24T10:00:00Z']])}
    moving busy={false} error={null} onClose={() => {}} onSave={onSave} onInvite={onInvite} {...over} />)
  return userEvent.setup()
}
const names = () => within(screen.getByRole('list', { name: 'Personas' })).getAllByRole('button').map((b) => b.querySelector('strong')!.textContent)
const person = (name: string) => within(screen.getByRole('list', { name: 'Personas' })).getAllByRole('button').find((b) => b.querySelector('strong')!.textContent === name)!
const save = () => screen.getByRole('button', { name: 'Guardar' })

beforeEach(() => vi.clearAllMocks())

test('salen quien lo lleva, tú y quien lo pidió; al resto se le busca y los genéricos no están', async () => {
  const user = open()
  expect(names()).toEqual(['Iker', 'Tú', 'Nerea'])
  expect(person('Iker')).toHaveTextContent('Administrador de sitio · desde el 24 dic')
  expect(person('Tú')).toHaveTextContent('Administrador principal')
  expect(person('Nerea')).toHaveTextContent('Lo pidió · Básica')
  expect(person('Iker')).toHaveAttribute('aria-pressed', 'true')
  expect(save()).toBeDisabled()
  await user.type(screen.getByRole('searchbox'), 'jon')
  // Quien lo lleva sigue a la vista, para poder desmarcarlo
  expect(names()).toEqual(['Iker', 'Jon', 'Jone'])
  await user.clear(screen.getByRole('searchbox'))
  await user.type(screen.getByRole('searchbox'), 'zzz')
  expect(screen.getByText('Nadie con ese nombre.')).toBeInTheDocument()
  expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'Buscar entre 5 personas')
})

test('sumar a alguien sin la suscripción: se activa ahí mismo, salvo que se apague', async () => {
  const user = open()
  await user.type(screen.getByRole('searchbox'), 'jon')
  await user.click(person('Jon'))
  expect(screen.getByRole('switch', { name: 'Activar la suscripción de Jon' })).toBeChecked()
  expect(screen.getByRole('status')).toHaveTextContent('Se suma Jon.')
  await user.click(save())
  expect(onSave).toHaveBeenLastCalledWith({ ids: ['i', 'j'], withPlan: ['j'], activate: true })
  await user.click(screen.getByRole('switch'))
  await user.click(save())
  expect(onSave).toHaveBeenLastCalledWith({ ids: ['i', 'j'], withPlan: [], activate: false })
  // Al borrar la búsqueda, lo marcado no se esconde
  await user.clear(screen.getByRole('searchbox'))
  expect(names()).toEqual(['Iker', 'Tú', 'Nerea', 'Jon'])
})

test('pasárselo a otra persona es marcar a una y desmarcar a la otra; siempre queda alguien', async () => {
  const user = open()
  await user.click(person('Iker'))
  expect(save()).toBeDisabled()
  expect(screen.getByRole('status')).toHaveTextContent('Marca al menos a una persona.')
  await user.click(person('Nerea'))
  expect(screen.getByRole('status')).toHaveTextContent('Empieza Nerea. Lo deja Iker, que conserva su suscripción.')
  await user.click(save())
  expect(onSave).toHaveBeenCalledWith({ ids: ['n'], withPlan: ['n'], activate: true })
})

test('si a quien ya lo lleva le falta la suscripción, basta con encenderla', async () => {
  const user = open({ current: ['i', 'j'], activate: false })
  expect(screen.getByRole('switch', { name: 'Activar la suscripción de Jon' })).not.toBeChecked()
  expect(save()).toBeDisabled()
  await user.click(screen.getByRole('switch'))
  await user.click(save())
  expect(onSave).toHaveBeenCalledWith({ ids: ['i', 'j'], withPlan: ['j'], activate: true })
})

test('al aprobar no se cuenta qué cambia, ni se invita con un enlace', async () => {
  const user = open({ title: '¿Quién lo llevará?', current: ['yo'], since: undefined, moving: false, onInvite: undefined, asked: { id: 'n', text: 'Lo ha pedido' } })
  expect(names()).toEqual(['Tú', 'Nerea', 'Iker'])
  await user.click(person('Nerea'))
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.queryByRole('button', { name: /Invitar/ })).toBeNull()
  await user.click(person('Tú'))
  await user.click(person('Nerea'))
  expect(screen.getByRole('status')).toHaveTextContent('Marca al menos a una persona.')
})

test('desde la carpeta se puede invitar a quien no tiene cuenta', async () => {
  const user = open()
  await user.click(screen.getByRole('button', { name: 'Invitar a alguien sin cuenta' }))
  expect(onInvite).toHaveBeenCalled()
})
