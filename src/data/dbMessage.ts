/** Lo que se le dice a la persona: el aviso de la base si lo escribimos nosotros; si es técnico o no hay red, `fallback`. */
export const dbMessage = (error: { code?: string; message: string }, fallback: string) =>
  error.code === 'P0001' || (error.code === '42501' && !/^(permission denied|new row)/.test(error.message)) ? error.message : fallback
