import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { createFakeSupabase, fakeProfile, fakeSession } from '../test/fakeSupabase.ts'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('../data/supabase.ts', () => ({ get supabase() { return fake.current!.supabase } }))
const { AuthProvider } = await import('./AuthProvider.tsx')
const { Screens } = await import('../App.tsx')
const { InviteSheet } = await import('../profile/InviteSheet.tsx')

const TOKEN = 'a'.repeat(64)
const IKER = { from: 'Iker', site_id: null, site: null }
const LEIOA = { from: 'Iker', site_id: 's1', site: 'Roco Leioa' }
let answers: Record<string, unknown>
let requests: object[]
const calls = () => fake.current!.client.rpc.mock.calls.map((c) => c[0])
const Where = () => <output data-testid="ruta">{useLocation().pathname}</output>
const renderAt = (path: string) => render(<MemoryRouter initialEntries={[path]}><AuthProvider><Screens /><Where /></AuthProvider></MemoryRouter>)
const ruta = () => screen.getByTestId('ruta').textContent
const member = (over: object = {}) => { fake.current!.state.session = fakeSession(); fake.current!.state.profile = fakeProfile({ guides_seen: null, ...over }) }
const row = (over: object = {}) => ({ id: 'm1', user_id: 'u2', site_id: 's1', state: 'pendiente', created_at: '2026-12-24T10:00:00Z', seen_at: null, profiles: { display_name: 'Nerea' }, sites: { name: 'Roco Leioa' }, ...over })

beforeEach(() => {
  localStorage.clear()
  fake.current = createFakeSupabase()
  answers = { paid_accounts: false, code_required: true }
  requests = []
  fake.current.client.rpc.mockImplementation(async (fn: string) => fn in answers ? { data: answers[fn], error: null } : { data: null, error: { message: 'no', code: 'PGRST202' } })
  const chain = (data: () => unknown[]): Record<string, unknown> => {
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: data(), error: null }).then(ok) }
    for (const k of ['select', 'eq', 'order', 'in', 'range', 'gte', 'not', 'limit', 'delete', 'insert']) q[k] = () => chain(data)
    q.maybeSingle = async () => ({ data: null, error: null })
    return q
  }
  fake.current.client.from.mockImplementation(((table: string) => chain(() => (table === 'manage_requests' ? requests : []))) as never)
})

describe('el enlace de invitación', () => {
  test('sin cuenta: dice quién invita y el alta tiene dos pasos con el cobro apagado', async () => {
    answers.app_invite_info = IKER
    const user = userEvent.setup()
    renderAt(`/invitacion#${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'Iker te invita a Spraywall' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Crear mi cuenta' }))
    expect(await screen.findByText('Paso 1 de 2 · Tus datos')).toBeInTheDocument()
  })

  test('se puede mirar la app sin cuenta, y al crearla después el enlace sigue valiendo', async () => {
    answers.app_invite_info = IKER
    const user = userEvent.setup()
    const view = renderAt(`/invitacion#${TOKEN}`)
    await user.click(await screen.findByRole('link', { name: 'Ver la app sin cuenta' }))
    expect(ruta()).toBe('/')
    view.unmount()
    renderAt('/login?crear')
    expect(await screen.findByText('Paso 1 de 2 · Tus datos')).toBeInTheDocument()
  })

  test('con el enlace caducado también se puede mirar', async () => {
    answers.app_invite_info = null
    renderAt(`/invitacion#${TOKEN}`)
    expect(await screen.findByRole('link', { name: 'Ver la app sin cuenta' })).toHaveAttribute('href', '/')
  })

  test('con «Pedir código» encendido, cualquiera con cuenta ve el botón de invitar', async () => {
    member({ is_owner: false })
    renderAt('/perfil')
    expect(await screen.findByRole('button', { name: 'Invitar a la app' })).toBeInTheDocument()
  })

  test('a un rocódromo: dice cuál, y sin cuenta deja mirar la app pero avisa de sus paredes', async () => {
    answers.app_invite_info = LEIOA
    const user = userEvent.setup()
    renderAt(`/invitacion#${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'Iker te invita a Roco Leioa' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Crear mi cuenta' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ya tengo cuenta' })).toBeInTheDocument()
    expect(screen.getByText(/Sin cuenta puedes ver la app, pero no sus paredes privadas/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Ver la app sin cuenta' }))
    expect(ruta()).toBe('/')
    // Si luego crea la cuenta, entra en ese rocódromo
    expect(localStorage.getItem('invitacion-app')).toBe(TOKEN)
    expect(localStorage.getItem('sitio-actual')).toBeNull()
  })

  test('a un rocódromo, quien ya tiene cuenta entra en él', async () => {
    answers.app_invite_info = LEIOA
    answers.accept_app_invite = { id: 'u1' }
    member()
    const user = userEvent.setup()
    renderAt(`/invitacion#${TOKEN}`)
    await user.click(await screen.findByRole('button', { name: 'Entrar en Roco Leioa' }))
    await waitFor(() => expect(ruta()).toBe('/'))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('accept_app_invite', expect.objectContaining({ token: TOKEN }))
    expect(localStorage.getItem('sitio-actual')).toBe('s1')
    expect(localStorage.getItem('invitacion-app')).toBeNull()
  })

  test('con el cobro encendido son tres pasos', async () => {
    answers.app_invite_info = IKER
    answers.paid_accounts = true
    renderAt('/login?crear&volver=%2Finvitacion')
    expect(await screen.findByText('Paso 1 de 3 · Tus datos')).toBeInTheDocument()
  })

  test('un enlace que no vale se dice', async () => {
    answers.app_invite_info = null
    renderAt(`/invitacion#${TOKEN}`)
    expect(await screen.findByText(/Este enlace ya no vale/)).toBeInTheDocument()
    expect(localStorage.length).toBe(0)
  })

  test('con sesión y sin perfil (Google) se acepta con el nombre', async () => {
    answers.app_invite_info = IKER
    answers.accept_app_invite = { id: 'u1' }
    fake.current!.state.session = fakeSession()
    const user = userEvent.setup()
    renderAt(`/invitacion#${TOKEN}`)
    await user.type(await screen.findByLabelText('Tu nombre'), 'Ane')
    await user.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    await waitFor(() => expect(fake.current!.client.rpc).toHaveBeenCalledWith('accept_app_invite', { token: TOKEN, name: 'Ane' }))
  })

  test('quien ya tiene cuenta no lo gasta', async () => {
    answers.app_invite_info = IKER
    member()
    renderAt(`/invitacion#${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'Ya tienes cuenta' })).toBeInTheDocument()
  })
})

describe('elegir cuenta', () => {
  test('obligatoria con el cobro encendido; Administrador pide rocódromo', async () => {
    answers = { paid_accounts: true, managed_site_ids: ['s1'], choose_plan: null }
    member({ choose_plan: true })
    const chain = fake.current!.client.from.getMockImplementation()!
    fake.current!.client.from.mockImplementation(((t: string) => t === 'sites' ? { select: () => ({ order: async () => ({ data: [{ id: 's1', name: 'Roco Leioa', kind: 'rocodromo', status: 'aprobado' }, { id: 's2', name: 'Roco Erandio', kind: 'rocodromo', status: 'aprobado' }], error: null }) }) } : (chain as (t: string) => unknown)(t)) as never)
    const user = userEvent.setup()
    renderAt('/perfil')
    expect(await screen.findByRole('heading', { name: '¿Qué cuenta quieres?' })).toBeInTheDocument()
    expect(ruta()).toBe('/elegir-cuenta')
    expect(screen.getByRole('button', { name: /^Básica/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /^Administrador de sitio/ }))
    await user.click(screen.getByRole('button', { name: 'Seguir con Administrador de sitio' }))
    expect(await screen.findByRole('button', { name: /Roco Leioa.*Ya tiene administrador/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Roco Erandio.*Sin administrador/ }))
    expect(screen.getByText(/Todavía no lo lleva nadie/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    await waitFor(() => expect(fake.current!.client.rpc).toHaveBeenCalledWith('choose_plan', { plan: 'sitio', site: 's2' }))
  })

  test('con el cobro apagado no sale', async () => {
    member({ choose_plan: true })
    renderAt('/elegir-cuenta')
    await waitFor(() => expect(ruta()).toBe('/'))
  })
})

describe('el aviso al abrir', () => {
  test('con el cobro apagado ni se consultan las peticiones', async () => {
    member()
    requests = [row()]
    renderAt('/perfil')
    await waitFor(() => expect(calls()).toContain('paid_accounts'))
    await act(() => new Promise((r) => setTimeout(r, 600)))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fake.current!.client.from.mock.calls.map((c) => (c as unknown[])[0])).not.toContain('manage_requests')
  })

  test('quien lo lleva puede aceptar', async () => {
    answers.paid_accounts = true
    answers.answer_manage_request = null
    member()
    requests = [row()]
    const user = userEvent.setup()
    renderAt('/perfil')
    const sheet = await screen.findByRole('dialog', { name: 'Nerea quiere llevar Roco Leioa contigo' }, { timeout: 3000 })
    await user.click(within(sheet).getByRole('button', { name: 'Aceptar' }))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('answer_manage_request', { r: 'm1', accept: true })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  test('a quien lo pidió se le dice que sí, una vez', async () => {
    answers.paid_accounts = true
    answers.seen_manage_request = null
    member()
    requests = [row({ user_id: 'u1', state: 'aceptada' })]
    const user = userEvent.setup()
    renderAt('/perfil')
    const sheet = await screen.findByRole('dialog', { name: 'Ya llevas Roco Leioa' }, { timeout: 3000 })
    await user.click(within(sheet).getByRole('button', { name: 'Ahora no' }))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('seen_manage_request', { r: 'm1' })
  })

  test('mientras se espera y si dicen que no', async () => {
    answers.paid_accounts = true
    answers.managed_site_ids = ['s1']
    member()
    requests = [row({ user_id: 'u1' })]
    const view = renderAt('/mi-rocodromo/s1')
    expect(await screen.findByText('Tiene que aceptarla quien ya lo lleva')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retirar la solicitud' })).toBeInTheDocument()
    view.unmount()
    requests = [row({ user_id: 'u1', state: 'rechazada' })]
    answers.seen_manage_request = null
    renderAt('/mi-rocodromo/s1')
    expect(await screen.findByText('No te han aceptado')).toBeInTheDocument()
  })
})

describe('la hoja de invitar', () => {
  test('pide el enlace al abrirse y lo reparte', async () => {
    answers.create_app_invite = TOKEN
    answers.invite_sites = []
    const user = userEvent.setup()
    render(<InviteSheet onClose={() => {}} />)
    const link = `${location.origin}/invitacion#${TOKEN}`
    const wa = await screen.findByRole('link', { name: 'WhatsApp' })
    await waitFor(() => expect(wa).toHaveAttribute('href', `https://wa.me/?text=${encodeURIComponent(`¡Vente a escalar conmigo! 🧗\nEn Spraywall creas bloques, apuntas los que haces y te picas con tu gente.\nEntra aquí: ${link}`)}`))
    expect(calls().filter((c) => c === 'create_app_invite')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Gmail' }).getAttribute('href')).toContain('mail.google.com')
    expect(screen.getByRole('link', { name: 'Email' }).getAttribute('href')).toMatch(/^mailto:\?subject=/)
    await user.click(screen.getByRole('button', { name: 'Copiar' }))
    expect(await navigator.clipboard.readText()).toContain(link)
  })
  test('quien lleva un rocódromo elige antes a qué invita', async () => {
    answers.create_app_invite = TOKEN
    answers.invite_sites = [{ id: 's1', name: 'Roco Leioa' }, { id: 's2', name: 'Roco Erandio' }]
    const user = userEvent.setup()
    render(<InviteSheet onClose={() => {}} />)
    await user.click(await screen.findByRole('button', { name: /^Roco Leioa/ }))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('create_app_invite', { site: 's1' })
    const wa = await screen.findByRole('link', { name: 'WhatsApp' })
    await waitFor(() => expect(decodeURIComponent(wa.getAttribute('href') ?? '')).toContain('¡Vente a escalar a Roco Leioa! 🧗'))
    await user.click(screen.getByRole('button', { name: 'Elegir otra cosa' }))
    await user.click(await screen.findByRole('button', { name: /^La app/ }))
    expect(fake.current!.client.rpc).toHaveBeenLastCalledWith('create_app_invite', {})
  })

  test('el buscador filtra la lista de rocódromos sin mirar tildes', async () => {
    answers.invite_sites = [{ id: 's1', name: 'Roco Leioa' }, { id: 's2', name: 'Búnker Erandio' }]
    const user = userEvent.setup()
    render(<InviteSheet onClose={() => {}} />)
    const list = await screen.findByRole('list', { name: 'Rocódromos' })
    expect(within(list).getAllByRole('button')).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'Buscar rocódromo' }), 'bunker')
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(['Búnker Erandio'])
    await user.type(screen.getByRole('searchbox'), 'xx')
    expect(screen.getByText('Ningún rocódromo con ese nombre.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^La app/ })).toBeInTheDocument()
  })

  test('antes de elegir no se crea ningún enlace', async () => {
    answers.invite_sites = [{ id: 's1', name: 'Roco Leioa' }]
    render(<InviteSheet onClose={() => {}} />)
    await screen.findByRole('button', { name: /^Roco Leioa/ })
    expect(calls()).not.toContain('create_app_invite')
  })
})
