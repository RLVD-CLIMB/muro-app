export {}

const mock = vi.hoisted(() => {
  const upload = vi.fn()
  const remove = vi.fn()
  const insertSingle = vi.fn()
  const selectOrder = vi.fn()
  const rpc = vi.fn()
  const deleteEq = vi.fn()
  const updateEq = vi.fn()
  const from = vi.fn((table: string) => ({
    table,
    insert: (row: unknown) => ({ select: () => ({ single: () => insertSingle(table, row) }) }),
    select: () => ({ eq: (_c: string, v: string) => ({ order: () => selectOrder(table, v) }), order: () => selectOrder(table) }),
    delete: () => ({ eq: (c: string, v: string) => deleteEq(table, c, v) }),
    update: (row: unknown) => ({ eq: (c: string, v: string) => updateEq(table, row, c, v) }),
  }))
  const storage = { from: vi.fn(() => ({ upload, remove })) }
  return { upload, remove, insertSingle, selectOrder, rpc, deleteEq, updateEq, client: { from, storage, rpc } }
})
vi.mock('./supabase.ts', () => ({ supabase: mock.client }))

const { addPanel, createVersion, publishVersion, deletePanel, updatePanelOffsets, setVersionActive, wallDeletionSummary, deleteWall, deleteVersion, orphanPhotos, leftBehindFiles, removeAllPhotos } = await import('./adminApi.ts')

const input = {
  versionId: 'v1',
  image: new Blob(['jpg'], { type: 'image/jpeg' }),
  name: 'Frontal',
  angleDeg: 30,
  gridCols: 10,
  gridRows: 12,
  pxPerStep: 154.6,
  widthPx: 3692,
  heightPx: 2688,
  outline: [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }],
  position: 2,
  offsetX: 1000,
  offsetY: 40,
}

beforeEach(() => {
  vi.clearAllMocks()
  mock.upload.mockResolvedValue({ data: {}, error: null })
  mock.remove.mockImplementation(async (paths: string[]) => ({ data: paths.map((name) => ({ name })), error: null }))
  mock.insertSingle.mockImplementation(async (_t: string, row: unknown) => ({ data: row, error: null }))
  mock.deleteEq.mockResolvedValue({ error: null })
  mock.rpc.mockResolvedValue({ data: null, error: null })
  mock.updateEq.mockResolvedValue({ error: null })
})

describe('addPanel', () => {
  test('sube la foto a wall-photos/{versión}/{panel}.jpg y da de alta el panel', async () => {
    const panel = await addPanel(input)
    const [path, blob, opts] = mock.upload.mock.calls[0]!
    expect(path).toMatch(/^v1\/[0-9a-f-]{36}\.jpg$/)
    expect(blob).toBe(input.image)
    expect(opts).toMatchObject({ contentType: 'image/jpeg', upsert: false })
    expect(mock.insertSingle).toHaveBeenCalledWith('panels', expect.objectContaining({
      id: path.slice(3, -4), version_id: 'v1', position: 2, name: 'Frontal', angle_deg: 30,
      image_path: path, width_px: 3692, height_px: 2688, grid_cols: 10, grid_rows: 12, px_per_step: 154.6,
      outline: input.outline, offset_x: 1000, offset_y: 40,
    }))
    expect(panel.image_path).toBe(path)
  })

  test('si falla el alta del panel, borra la foto subida', async () => {
    mock.insertSingle.mockResolvedValue({ data: null, error: { message: 'denied' } })
    await expect(addPanel(input)).rejects.toThrow('No se pudo guardar el panel')
    const path = mock.upload.mock.calls[0]![0]
    expect(mock.remove).toHaveBeenCalledWith([path])
  })

  test('si falla la subida, no da de alta nada', async () => {
    mock.upload.mockResolvedValue({ data: null, error: { message: 'too big' } })
    await expect(addPanel(input)).rejects.toThrow('No se pudo subir la foto')
    expect(mock.insertSingle).not.toHaveBeenCalled()
  })
})

describe('deletePanel', () => {
  test('borra el panel y su foto', async () => {
    await deletePanel({ id: 'p1', image_path: 'v1/p1.jpg' })
    expect(mock.deleteEq).toHaveBeenCalledWith('panels', 'id', 'p1')
    expect(mock.remove).toHaveBeenCalledWith(['v1/p1.jpg'])
  })

  test('dice si la foto se ha borrado o queda', async () => {
    const panel = { id: 'p1', image_path: 'v1/p1.jpg' }
    expect(await deletePanel(panel)).toEqual({ photosLeft: 0 })
    mock.remove.mockResolvedValueOnce({ data: [], error: null })
    expect(await deletePanel(panel)).toEqual({ photosLeft: 1 })
    mock.remove.mockResolvedValueOnce({ data: null, error: { message: 'x' } })
    expect(await deletePanel(panel)).toEqual({ photosLeft: 1 })
    mock.remove.mockRejectedValueOnce(new Error('red caída'))
    expect(await deletePanel(panel)).toEqual({ photosLeft: 1 })
  })
})

describe('createVersion y publishVersion', () => {
  test('crea un borrador con el nombre limpio', async () => {
    await createVersion('  Muro de mayo ', 's1')
    expect(mock.insertSingle).toHaveBeenCalledWith('wall_versions', { name: 'Muro de mayo', site_id: 's1', is_private: true })
  })

  test('publicar llama a publish_version', async () => {
    await publishVersion('v1')
    expect(mock.rpc).toHaveBeenCalledWith('publish_version', { v: 'v1', keep: false })
  })

  test('si publicar falla, da el motivo', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'La versión no tiene paneles' } })
    await expect(publishVersion('v1')).rejects.toThrow('La versión no tiene paneles')
    mock.rpc.mockResolvedValue({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } })
    await expect(publishVersion('v1')).rejects.toThrow('No se pudo publicar la pared')
  })
})

describe('updatePanelOffsets', () => {
  test('guarda la posición de cada panel', async () => {
    await updatePanelOffsets({ a: { offsetX: 0, offsetY: 0 }, b: { offsetX: 600, offsetY: 60 } })
    expect(mock.updateEq).toHaveBeenCalledWith('panels', { offset_x: 600, offset_y: 60 }, 'id', 'b')
    expect(mock.updateEq).toHaveBeenCalledTimes(2)
  })

  test('si alguno falla, lo dice', async () => {
    mock.updateEq.mockResolvedValueOnce({ error: { message: 'x' } })
    await expect(updatePanelOffsets({ a: { offsetX: 1, offsetY: 1 } })).rejects.toThrow('No se pudo guardar la posición')
  })
})

describe('setVersionActive', () => {
  test('llama a set_version_active con la versión y el estado', async () => {
    await setVersionActive('v1', true)
    expect(mock.rpc).toHaveBeenCalledWith('set_version_active', { v: 'v1', active: true, keep: false })
  })

  test('si falla, lo dice', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(setVersionActive('v1', false)).rejects.toThrow('No se pudo cambiar la pared activa')
  })
})

describe('wallDeletionSummary', () => {
  test('devuelve bloques, borradores y ascensiones de la pared', async () => {
    mock.rpc.mockResolvedValue({ data: { problems: 5, drafts: 2, ascents: 9 }, error: null })
    expect(await wallDeletionSummary('v1')).toEqual({ problems: 5, drafts: 2, ascents: 9 })
    expect(mock.rpc).toHaveBeenCalledWith('wall_deletion_summary', { v: 'v1' })
  })
})

describe('deleteWall', () => {
  test('borra el muro en la base y después sus fotos de Storage', async () => {
    mock.rpc.mockResolvedValue({ data: ['v1/a.jpg', 'v1/b.jpg'], error: null })
    const result = await deleteWall('v1')
    expect(mock.rpc).toHaveBeenCalledWith('delete_wall', { v: 'v1' })
    expect(mock.remove).toHaveBeenCalledWith(['v1/a.jpg', 'v1/b.jpg'])
    expect(result).toEqual({ photosLeft: 0 })
  })

  test('si la función falla, lanza el aviso', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(deleteWall('v1')).rejects.toThrow('No se pudo borrar el muro')
    expect(mock.remove).not.toHaveBeenCalled()
  })

  test('sin fotos no toca Storage', async () => {
    mock.rpc.mockResolvedValue({ data: [], error: null })
    expect(await deleteWall('v1')).toEqual({ photosLeft: 0 })
    expect(mock.remove).not.toHaveBeenCalled()
  })

  test('si Storage falla una vez y luego va bien, reintenta y no deja fotos', async () => {
    mock.rpc.mockResolvedValue({ data: ['v1/a.jpg'], error: null })
    mock.remove.mockResolvedValueOnce({ data: null, error: { message: 'timeout' } })
    expect(await deleteWall('v1')).toEqual({ photosLeft: 0 })
    expect(mock.remove).toHaveBeenCalledTimes(2)
  })

  test('si Storage falla dos veces, no lanza: devuelve las fotos que quedan', async () => {
    mock.rpc.mockResolvedValue({ data: ['v1/a.jpg', 'v1/b.jpg'], error: null })
    mock.remove.mockResolvedValue({ data: null, error: { message: 'timeout' } })
    expect(await deleteWall('v1')).toEqual({ photosLeft: 2 })
    expect(mock.remove).toHaveBeenCalledTimes(2)
  })

  test('si Storage no borra nada y no da error, reintenta y cuenta las fotos que quedan', async () => {
    mock.rpc.mockResolvedValue({ data: ['v1/a.jpg', 'v1/b.jpg'], error: null })
    mock.remove.mockResolvedValue({ data: [], error: null })
    expect(await deleteWall('v1')).toEqual({ photosLeft: 2 })
    expect(mock.remove).toHaveBeenCalledTimes(2)
  })

  test('reintenta una vez solo las fotos que faltan', async () => {
    mock.rpc.mockResolvedValue({ data: ['v1/a.jpg', 'v1/b.jpg'], error: null })
    mock.remove.mockResolvedValueOnce({ data: [{ name: 'v1/a.jpg' }], error: null })
    expect(await deleteWall('v1')).toEqual({ photosLeft: 0 })
    expect(mock.remove.mock.calls).toEqual([[['v1/a.jpg', 'v1/b.jpg']], [['v1/b.jpg']]])
  })

  test('si Storage lanza una excepción dos veces, tampoco lanza', async () => {
    mock.rpc.mockResolvedValue({ data: ['v1/a.jpg'], error: null })
    mock.remove.mockRejectedValue(new Error('red caída'))
    expect(await deleteWall('v1')).toEqual({ photosLeft: 1 })
  })
})

describe('deleteVersion', () => {
  const panelPaths = (...paths: string[]) =>
    mock.selectOrder.mockResolvedValue({ data: paths.map((image_path) => ({ image_path })), error: null })

  beforeEach(() => { panelPaths('v1/a.jpg', 'v1/b.jpg') })

  test('borra las filas como antes y después las fotos de sus paneles, sin RPC', async () => {
    mock.deleteEq.mockImplementation(async () => {
      expect(mock.remove).not.toHaveBeenCalled()
      return { error: null }
    })
    expect(await deleteVersion('v1')).toEqual({ photosLeft: 0 })
    expect(mock.selectOrder).toHaveBeenCalledWith('panels', 'v1')
    expect(mock.deleteEq).toHaveBeenCalledWith('wall_versions', 'id', 'v1')
    expect(mock.remove).toHaveBeenCalledWith(['v1/a.jpg', 'v1/b.jpg'])
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  test('si no se pueden leer sus paneles, no borra nada', async () => {
    mock.selectOrder.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(deleteVersion('v1')).rejects.toThrow('No se pudo borrar la pared')
    expect(mock.deleteEq).not.toHaveBeenCalled()
  })

  test('si falla el borrado de las filas, no toca las fotos', async () => {
    mock.deleteEq.mockResolvedValue({ error: { message: 'x' } })
    await expect(deleteVersion('v1')).rejects.toThrow('No se pudo borrar la pared')
    expect(mock.remove).not.toHaveBeenCalled()
  })

  test('sin paneles no toca Storage', async () => {
    panelPaths()
    expect(await deleteVersion('v1')).toEqual({ photosLeft: 0 })
    expect(mock.remove).not.toHaveBeenCalled()
  })

  test('reintenta una vez las fotos que faltan y cuenta las que quedan', async () => {
    mock.remove.mockResolvedValueOnce({ data: [{ name: 'v1/a.jpg' }], error: null })
    mock.remove.mockResolvedValueOnce({ data: [], error: null })
    expect(await deleteVersion('v1')).toEqual({ photosLeft: 1 })
    expect(mock.remove.mock.calls).toEqual([[['v1/a.jpg', 'v1/b.jpg']], [['v1/b.jpg']]])
  })
})

test('orphanPhotos: solo las fotos sin panel y con más de un día (una subida a medias no cuenta)', () => {
  const now = Date.parse('2026-12-04T12:00:00Z')
  const files = [
    { path: 'v1/a.jpg', createdAt: '2026-12-01T00:00:00Z' },
    { path: 'v1/b.jpg', createdAt: '2026-12-01T00:00:00Z' },
    { path: 'v2/c.jpg', createdAt: '2026-12-04T11:00:00Z' },
    { path: 'v2/d.jpg', createdAt: null },
  ]
  expect(orphanPhotos(files, new Set(['v1/a.jpg']), now)).toEqual(['v1/b.jpg'])
})

describe('lo que dejaron las cuentas borradas', () => {
  const file = { bucket: 'chat-media', path: 'x/y/a.jpg' }
  test('lo da la base, y se borra de su almacén', async () => {
    mock.rpc.mockResolvedValueOnce({ data: [file], error: null })
    expect(await leftBehindFiles()).toEqual([file])
    expect(await removeAllPhotos([file.path], file.bucket)).toBe(0)
    expect(mock.client.storage.from).toHaveBeenCalledWith('chat-media')
  })
  test('a otro administrador, o si la base aún no sabe hacerlo, le sale vacío; un fallo se dice', async () => {
    for (const code of ['42501', 'PGRST202']) {
      mock.rpc.mockResolvedValueOnce({ data: null, error: { code, message: 'x' } })
      expect(await leftBehindFiles()).toEqual([])
    }
    mock.rpc.mockResolvedValueOnce({ data: null, error: { code: '', message: 'Failed to fetch' } })
    await expect(leftBehindFiles()).rejects.toThrow('No se pudieron revisar las fotos')
  })
})
