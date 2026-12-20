const rpc = vi.hoisted(() => vi.fn())
vi.mock('./supabase.ts', () => ({ supabase: { rpc } }))

const { guestWall } = await import('./guest.ts')

test('las presas que vienen de la base se convierten a las del muro', async () => {
  rpc.mockResolvedValue({ data: { site: 'S', problems: [], wall: { version: {}, panels: [], holds: [{ id: 'h', panel_id: 'p', kind: 'hold', shape: {} }] } }, error: null })
  expect((await guestWall('s'))!.wall.holds).toEqual([{ id: 'h', panelId: 'p', kind: 'hold', shape: {} }])
})

export {}
