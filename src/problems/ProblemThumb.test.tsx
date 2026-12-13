import { render } from '@testing-library/react'
import type { WallData } from '../data/walls.ts'

vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: (p: { id: string }) => `blob:${p.id}` }))
vi.mock('./thumbImage.ts', () => ({ thumbUrl: () => new Promise(() => {}) }))
const { ProblemThumb } = await import('./ProblemThumb.tsx')

const panel = (id: string, created_at: string, offset_x: number) => ({
  id, created_at, offset_x, offset_y: 0, angle_deg: 0, width_px: 100, height_px: 100, px_per_step: 10, position: 0, outline: [], joint: null,
})
const wall = { version: { id: 'v' }, panels: [panel('a', '1970-01-01T00:00:00Z', 0), panel('b', '2026-12-20T00:00:00Z', 100)], holds: [] } as unknown as WallData

test('la miniatura de un bloque no dibuja los paneles añadidos después de crearlo', () => {
  const old = render(<ProblemThumb wall={wall} roles={{}} since="2026-12-01T00:00:00Z" />)
  expect(old.container.querySelectorAll('g[transform]')).toHaveLength(1)
  const recent = render(<ProblemThumb wall={wall} roles={{}} since="2026-12-25T00:00:00Z" />)
  expect(recent.container.querySelectorAll('g[transform]')).toHaveLength(2)
})
