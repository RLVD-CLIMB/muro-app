export {}

const mock = vi.hoisted(() => {
  const rpc = vi.fn()
  const single = vi.fn()
  const deleteSelect = vi.fn()
  const deleteEq = vi.fn((_c: string, _v: string) => ({ select: () => deleteSelect() }))
  const from = vi.fn(() => ({
    select: () => ({ eq: () => ({ maybeSingle: single }) }),
    delete: () => ({ eq: deleteEq }),
  }))
  return { rpc, single, deleteSelect, deleteEq, client: { rpc, from } }
})
vi.mock('./supabase.ts', () => ({ supabase: mock.client }))

const { saveProblem, loadProblem, deleteProblem, deleteDraft, ProblemSaveError } = await import('./problems.ts')

beforeEach(() => vi.clearAllMocks())

describe('saveProblem', () => {
  test('envía el bloque y sus presas a save_problem', async () => {
    mock.rpc.mockResolvedValue({ data: 'nuevo-id', error: null })
    const id = await saveProblem({
      name: 'Travesía', setterGrade: 11, description: '', feetRule: 'free',
      holds: [{ holdId: 'h1', role: 'start' }, { holdId: 'h2', role: 'top' }], draft: false,
    })
    expect(id).toBe('nuevo-id')
    expect(mock.rpc).toHaveBeenCalledWith('save_problem', {
      p_id: null, p_name: 'Travesía', p_setter_grade: 11, p_description: '', p_feet_rule: 'free',
      p_holds: [{ hold_id: 'h1', role: 'start' }, { hold_id: 'h2', role: 'top' }], p_draft: false,
    })
  })

  test('los motivos conocidos de la base se muestran tal cual', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'No hay ninguna pared activa' } })
    await expect(saveProblem({ name: 'X', setterGrade: 1, description: '', feetRule: 'marked', holds: [], draft: false }))
      .rejects.toThrow('No hay ninguna pared activa')
  })

  test('un error desconocido da un mensaje genérico', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'connection reset' } })
    await expect(saveProblem({ name: 'X', setterGrade: 1, description: '', feetRule: 'marked', holds: [], draft: false }))
      .rejects.toBeInstanceOf(ProblemSaveError)
  })
})

test('un borrador se envía con p_draft', async () => {
  mock.rpc.mockResolvedValue({ data: 'b', error: null })
  await saveProblem({ name: '', setterGrade: 4, description: '', feetRule: 'marked', holds: [], draft: true })
  expect(mock.rpc).toHaveBeenCalledWith('save_problem', expect.objectContaining({ p_draft: true }))
})

describe('loadProblem', () => {
  test('devuelve el bloque con sus roles por presa', async () => {
    mock.single.mockResolvedValue({
      data: { id: 'p', name: 'Uno', version_id: 'v1', setter_id: 'u', setter_grade: 10, description: '', feet_rule: 'marked',
        problem_holds: [{ hold_id: 'h1', role: 'start' }, { hold_id: 'h2', role: 'top' }] },
      error: null,
    })
    const p = await loadProblem('p')
    expect(p?.roles).toEqual({ h1: 'start', h2: 'top' })
    expect(p?.name).toBe('Uno')
  })

  test('si no existe, null', async () => {
    mock.single.mockResolvedValue({ data: null, error: null })
    expect(await loadProblem('x')).toBeNull()
  })
})

test('un bloque con ascensiones dice por qué no se puede guardar como borrador', async () => {
  mock.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Este bloque ya tiene ascensiones' } } as never)
  await expect(saveProblem({ id: 'pr1', name: 'X', setterGrade: 5, description: '', feetRule: 'marked', holds: [], draft: true }))
    .rejects.toThrow('Este bloque ya tiene ascensiones')
})

describe('deleteProblem', () => {
  test('borra el bloque con delete_problem (admin)', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: null })
    await deleteProblem('p1')
    expect(mock.rpc).toHaveBeenCalledWith('delete_problem', { p: 'p1' })
  })

  test('si falla, lo dice', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(deleteProblem('p1')).rejects.toThrow('No se pudo borrar el bloque')
  })
})

describe('deleteDraft', () => {
  test('borra la fila del borrador con delete directo', async () => {
    mock.deleteSelect.mockResolvedValue({ data: [{ id: 'd1' }], error: null })
    await deleteDraft('d1')
    expect(mock.deleteEq).toHaveBeenCalledWith('id', 'd1')
  })

  test('si no borra ninguna fila (no es suyo o no existe), lanza el aviso', async () => {
    mock.deleteSelect.mockResolvedValue({ data: [], error: null })
    await expect(deleteDraft('d1')).rejects.toThrow('No se pudo borrar el bloque')
  })

  test('si la base da error, lanza el aviso', async () => {
    mock.deleteSelect.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(deleteDraft('d1')).rejects.toThrow('No se pudo borrar el bloque')
  })
})
