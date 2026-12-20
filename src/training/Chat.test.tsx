import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listMessages: vi.fn(), markRead: vi.fn(async () => {}), watchMessages: vi.fn(() => () => {}),
  sendMessage: vi.fn(async (..._a: unknown[]) => ({ id: 'n', coach_id: 'k', client_id: 'c', sender_id: 'k', session_log_id: null, body: '', attachments: [{ path: 'k/c/v.mp4', kind: 'video' }], created_at: '2027-01-06T12:00:00' })),
}))
vi.mock('../data/training.ts', () => api)
const media = vi.hoisted(() => ({
  uploadChatMedia: vi.fn(async (..._a: unknown[]) => ({ path: 'k/c/v.mp4', kind: 'video' })),
  chatMediaUrls: vi.fn(async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `https://x/${p}`]))),
}))
vi.mock('../data/chatMedia.ts', () => media)
const { Chat } = await import('./Chat.tsx')

test('cada mensaje con su hora, separados por día, y con fotos', async () => {
  api.listMessages.mockResolvedValue([
    { id: '1', coach_id: 'k', client_id: 'c', sender_id: 'c', session_log_id: null, body: 'Hola', created_at: '2026-01-05T09:05:00' },
    { id: '2', coach_id: 'k', client_id: 'c', sender_id: 'c', session_log_id: null, body: '', attachments: [{ path: 'k/c/a.jpg', kind: 'image' }], created_at: '2026-01-06T18:30:00' },
  ])
  render(<Chat coachId="k" clientId="c" me="k" title="Chat" />)
  const list = await screen.findByRole('list', { name: 'Mensajes' })
  await screen.findByRole('img', { name: 'Foto' })
  expect(list).toHaveTextContent('5 ene')
  expect(list).toHaveTextContent('6 ene')
  expect(within(list).getByText('09:05')).toBeInTheDocument()
  expect(within(list).getByText('18:30')).toBeInTheDocument()
})

test('adjuntar un vídeo lo sube y lo envía', async () => {
  api.listMessages.mockResolvedValue([])
  const user = userEvent.setup()
  render(<Chat coachId="k" clientId="c" me="k" title="Chat" />)
  const file = new File(['x'], 'v.mp4', { type: 'video/mp4' })
  await user.upload(await screen.findByLabelText('Adjuntar foto o vídeo'), file)
  expect(media.uploadChatMedia).toHaveBeenCalledWith('k', 'c', file)
  expect(api.sendMessage).toHaveBeenCalledWith('k', 'c', '', undefined, [{ path: 'k/c/v.mp4', kind: 'video' }])
})
