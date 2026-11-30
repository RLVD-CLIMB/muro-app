import { createCpuFallback } from './cpuFallback.ts'

test('si la gráfica falla a mitad, repite con el procesador y ya se queda en él', async () => {
  const reset = vi.fn()
  const run = createCpuFallback(reset)
  const job = vi.fn(async (cpuOnly: boolean) => {
    if (!cpuOnly) throw new Error('GPU')
    return 'ok'
  })
  expect(await run(job)).toBe('ok')
  expect(await run(job)).toBe('ok')
  expect(job.mock.calls).toEqual([[false], [true], [true]])
  expect(reset).toHaveBeenCalledTimes(1)
})

test('si también falla con el procesador, el error llega fuera', async () => {
  const run = createCpuFallback(() => {})
  await expect(run(async () => { throw new Error('sin memoria') })).rejects.toThrow('sin memoria')
})
