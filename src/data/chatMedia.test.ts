vi.mock('./supabase.ts', () => ({ supabase: {} }))
import { prepareChatFile } from './chatMedia.ts'

const file = (name: string, type: string) => new File(['x'], name, { type })

test('lo que el almacén no admite se dice al elegirlo, no después de enviarlo', async () => {
  await expect(prepareChatFile(file('v.3gp', 'video/3gpp'))).rejects.toThrow('Ese tipo de vídeo no se puede enviar')
  // Una foto que este móvil no sabe abrir tampoco la abriría el otro
  await expect(prepareChatFile(file('a.heic', 'image/heic'))).rejects.toThrow('Este móvil no puede abrir esa foto')
  await expect(prepareChatFile(file('a.pdf', 'application/pdf'))).rejects.toThrow()
  expect((await prepareChatFile(file('v.mov', 'video/quicktime'))).meta.kind).toBe('video')
  expect((await prepareChatFile(file('a.png', 'image/png'))).blob.type).toBe('image/png')
})
