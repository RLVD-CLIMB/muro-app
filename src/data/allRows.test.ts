import { allRows } from './allRows.ts'

/** Una "tabla" de n filas que responde por rangos, como Supabase */
const table = (n: number) => vi.fn(async (from: number, to: number) => ({
  data: Array.from({ length: n }, (_, i) => i).slice(from, to + 1), error: null as unknown,
}))

test.each([[0, 1], [999, 1], [1000, 2], [2500, 3]])('con %i filas las trae todas, en %i peticiones', async (n, calls) => {
  const page = table(n)
  expect(await allRows(page)).toEqual(Array.from({ length: n }, (_, i) => i))
  expect(page).toHaveBeenCalledTimes(calls)
})

test('si falla una tanda posterior, rechaza en vez de dar media lista', async () => {
  const error = { message: 'x' }
  const page = table(2500).mockResolvedValueOnce({ data: Array(1000).fill(0), error: null })
    .mockResolvedValueOnce({ data: null as never, error })
  await expect(allRows(page)).rejects.toBe(error)
})
