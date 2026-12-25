# Avisos en el móvil

Avisan de un mensaje de entreno o de una invitación. En iPhone hace falta iOS 16.4 o posterior y la app añadida a la pantalla de inicio.

El código está hecho; para activarlos hay que configurar el servidor una vez (dueño del proyecto):

1. Crear las claves: `npx web-push generate-vapid-keys`.
2. Aplicar las migraciones: `npm run db:push`.
3. Guardar los secretos en Supabase (la privada **nunca** en el repositorio):
   `npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=https://… AVISOS_SECRET=…`
   (`AVISOS_SECRET`: una cadena larga al azar).
4. Publicar la función: `npx supabase functions deploy avisar --no-verify-jwt`.
5. (Lo sustituye el plan `2026-12-25-avisos-movil.md` si se aprueba.) En el panel de Supabase, Database → Webhooks: dos avisos a la función `avisar`, con la cabecera `x-avisos-secret: <AVISOS_SECRET>`:
   - tabla `messages`, evento Insert;
   - tabla `coach_clients`, eventos Insert y Update.
6. En GitHub, Settings → Secrets and variables → Actions → Variables: `VITE_VAPID_PUBLIC_KEY` con la clave pública. Publicar la app.

Después, cada persona los activa en Perfil → «Avisos en el móvil».
