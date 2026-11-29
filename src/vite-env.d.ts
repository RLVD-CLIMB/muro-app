/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
  /** 'true' cuando el SMTP propio está configurado y se puede enviar el email de recuperación */
  readonly VITE_PASSWORD_RESET_ENABLED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
