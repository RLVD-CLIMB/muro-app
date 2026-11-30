/**
 * Ejecuta el cálculo con la tarjeta gráfica y, si falla a mitad (pasa en algunos navegadores aunque
 * el modelo cargue bien), lo repite entero con el procesador. A partir de ahí ya no vuelve a la gráfica.
 */
export function createCpuFallback(reset: () => void) {
  let cpuOnly = false
  return async function run<T>(job: (cpuOnly: boolean) => Promise<T>): Promise<T> {
    if (cpuOnly) return job(true)
    try {
      return await job(false)
    } catch {
      cpuOnly = true
      reset()
      return job(true)
    }
  }
}
