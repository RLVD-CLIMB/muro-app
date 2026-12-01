/**
 * Supabase devuelve como máximo 1.000 filas por consulta: las listas que crecen se piden por tandas.
 * shortcut: si el proyecto bajara ese máximo, habría que bajar PAGE_SIZE o se cortaría antes.
 */
export const PAGE_SIZE = 1000

/** `page` debe ordenar por algo único, para que las tandas no se solapen. */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE_SIZE) return rows
  }
}
