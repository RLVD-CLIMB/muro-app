# Chat entrenador–cliente: plan

Estado: **aprobado el 2026-12-24.** Entrega 1 (tareas 1–5) programada en `carril/entreno`, sin publicar y sin sus dos migraciones aplicadas (la segunda, `chat_leido`, va después de la app). Las entregas 2–4 esperan a R2, a la prueba en iPhone y a los avisos.

> **Para quien lo programe:** usar `superpowers:executing-plans` (o `subagent-driven-development`) tarea a tarea. Los pasos llevan casillas `- [ ]`.

**Objetivo:** un chat como el WhatsApp de iPhone entre entrenador y cliente, con vídeos que se comentan en un segundo concreto.

**Cómo:** los mensajes siguen en Supabase y ganan respuesta, segundo, edición, borrado y reacción. Los archivos van a Cloudflare R2 a través de una función que comprueba quién eres. El móvil guarda lo que está por enviar, con sus archivos, y lo manda cuando puede.

**Tecnología:** Vite, React 19, TypeScript, Supabase (Postgres, Realtime, Edge Functions), Cloudflare R2, Vitest y pgTAP. Dos bibliotecas nuevas: `mediabunny` (reducir y recortar vídeo en el móvil; MPL-2.0, se carga solo al enviar un vídeo) y `aws4fetch` (firmar direcciones de R2; MIT, solo en la función).

**Diseño:** `../specs/2026-12-24-chat-entrenador-cliente-design.md` y la maqueta `dev-demo/maqueta-chat/`.

---

## En corto: lo que se aprueba

Cuatro entregas. Cada una se puede publicar sola y deja el chat funcionando.

1. **La conversación.** Aspecto nuevo, responder, reaccionar, editar, eliminar, leído, «escribiendo…» y envío sin cobertura. Pestaña «Mensajes» del entrenador. Fotos y vídeos siguen como hoy.
2. **Fotos y vídeos.** Recortar, reducir, decir de qué ejercicio es y enviarlo desde el ejercicio o el descanso. Se guardan en R2, 60 días.
3. **Analizar.** Vídeo con lista de comentarios por segundo, todos los vídeos por ejercicio y «Guardar».
4. **Voz y avisos en el móvil.**

**En la base real:** columnas nuevas en los mensajes, una tabla para contar lo que ocupa cada archivo y varias funciones. No se borra ni cambia ningún dato y la app publicada sigue funcionando. Se aplica antes que la app y con permiso.

**Lo que tienes que hacer tú:** activar R2 en Cloudflare antes de la entrega 2 (pide tarjeta) y configurar los avisos antes de la 4 (`docs/notificaciones.md`). Las llaves las pones tú; yo te guío.

**Lo más incierto:** reducir vídeo dentro de un iPhone. Se prueba en el tuyo al empezar la entrega 2, antes de construir el resto.

**Dos cosas que en la maqueta no saltan a la vista:**
- En «Hoy» desaparece la tarjeta con el último mensaje del entrenador. El aviso va en la pestaña «Chat».
- Se mantiene responder a una sesión apuntada desde la ficha del cliente («Sobre «Gimnasio» del 12 dic»). Se verá como una cita encima del mensaje.

---

## Límites para todas las tareas
- Textos en español, los de la maqueta tal cual. Iconos de línea; los emojis, solo en reacciones y mensajes.
- Toques de 44 px o más. Un control no mueve la pantalla. Nada cortado a 320, 375 y 390, en claro y oscuro. Con teclado y con lector de pantalla se puede hacer todo: el menú del mensaje también se abre con un botón al enfocarlo.
- Vídeo: 60 s como mucho, lado corto 720 px, 30 fotogramas/s, unos 2,5 Mbit/s y un fotograma clave cada 0,5 s. Foto: 1.600 px. Voz: 5 minutos.
- Topes: 8 GB en total y 1 GB por persona. Direcciones temporales: 24 h para ver y 15 min para subir.
- Reutilizar `Sheet`, `toast`, `motion.ts`, `Miniature`, `.conv-list`, `.seg` y `clean_text`. De `chat.css` solo pasa a `src/training/chat/chat.css` lo de la opción elegida.
- Repo público: ni llaves, ni número de cuenta de Cloudflare, ni nombres. La dirección de R2 va en la variable `VITE_R2_ORIGIN`.
- Pruebas primero. Cada tarea acaba con `npm test`, `npx tsc -b` y `npm run lint` en verde, y un commit en `carril/entreno` con la identidad `RLVD`.
- Se parte de `main` con los arreglos de la revisión del 23 de diciembre ya dentro: tocan la cola sin cobertura, la privacidad y las migraciones hasta `20270118100000`.
- Nada contra la base real, R2 ni publicación sin permiso del usuario en ese momento.

## Dónde es más fácil que falle
1. **El iPhone duerme la app.** Al volver, los mensajes de ese rato aparecen sin recargar. (Tarea 3)
2. **Cerrar la app a media subida.** El mensaje no se pierde ni llega dos veces. (Tarea 3)
3. **El móvil no sabe reducir ese vídeo.** Si dura 60 s o menos y pesa 60 MB o menos, va tal cual; si no: «Este móvil no puede recortar el vídeo. Recórtalo en Fotos y vuelve a elegirlo.» (Tarea 7)
4. **Dejan de entrenar juntos con algo por enviar.** Sale «No se ha enviado» y no se reintenta solo. (Tarea 3)
5. **Citar algo borrado o caducado.** La cita dice «Mensaje eliminado» o «Se borró a los 60 días», y tocarla no abre nada. (Tarea 2)

## Archivos

| Archivo | De qué se ocupa |
|---|---|
| `supabase/migrations/…_chat.sql`, `…_chat_archivos.sql` | Columnas, funciones y permisos |
| `supabase/functions/archivos/index.ts`, `rules.ts` | Direcciones de R2, guardar y limpiar. Las reglas, aparte y con pruebas |
| `src/lib/chat.ts` | Lógica pura: agrupar, resumir, caducidad, qué se puede hacer con cada mensaje |
| `src/data/chat.ts` | Leer, enviar, editar, reaccionar, leído y en vivo. Sale de `training.ts` |
| `src/data/outbox.ts` | Lo que está por enviar, con sus archivos |
| `src/data/chatMedia.ts` | Subir y ver archivos (R2 y los antiguos de Supabase) |
| `src/lib/media/compress.ts` | Recortar y reducir |
| `src/training/chat/*` | Pantallas: `Conversation`, `Bubble`, `Composer`, `MessageMenu`, `Conversations`, `SendPreview`, `VideoView`, `MediaGallery`, `VoiceNote`, `chat.css`. Sustituyen a `src/training/Chat.tsx` |

---

## Entrega 1 · La conversación

### Tarea 1: la base
**Archivos:** `supabase/migrations/<siguiente>_chat.sql`; prueba `supabase/tests/460-chat.test.sql`.

**Produce**
- `messages`: `reply_to uuid`, `at_second numeric(5,2)` (0 a 600, solo con `reply_to`), `edited_at`, `deleted_at`, `coach_reaction text`, `client_reaction text` (una de las seis). `reply_to` es una clave a `(id, coach_id, client_id)`: solo se cita dentro de la misma conversación. Un mensaje eliminado puede estar vacío.
- Se puede insertar `id`, `reply_to` y `at_second`. Cambiar, solo con las funciones.
- `edit_message(m uuid, new_body text)`: mío, sin archivos ni segundo, de hace menos de 15 minutos, con vínculo activo.
- `delete_message(m uuid)`: mío y con vínculo activo. Vacía texto, archivos y reacciones y pone `deleted_at`.
- `react_message(m uuid, emoji text)`: de los dos; `null` la quita.
- `message_reads`: cada uno ve también la del otro en sus conversaciones. Entra en `supabase_realtime`.
- «Escribiendo»: canal privado `escribiendo:<coach>:<client>`, permitido solo a esos dos con vínculo activo (política en `realtime.messages`).

- [ ] Escribir las pruebas y verlas fallar (`npm run test:db`): citar un mensaje de otra conversación da `23503`; `at_second` sin `reply_to`, `23514`; editar a los 16 minutos, el de otro o uno con foto, error; eliminar deja `body = ''` y `attachments = []`; reaccionar con «🙃», error; una tercera persona no lee, no reacciona y no ve lecturas; con el vínculo `terminado` se lee y no se escribe, edita ni reacciona; repetir un `id` da `23505`.
- [ ] Escribir la migración y pasarlas en una transacción que se deshace. Pasar también la `200` y la `280`.
- [ ] Commit.

### Tarea 2: la lógica
**Archivos:** `src/lib/chat.ts` y su prueba.

**Produce**
```ts
export type Attachment = { path: string; kind: 'image' | 'video' | 'audio'; w?: number; h?: number; seconds?: number; poster?: string; until?: string | null; peaks?: number[]; about?: { exercise_id?: string; name: string; detail?: string } }
export type Message = { id: string; coach_id: string; client_id: string; sender_id: string; session_log_id: string | null; body: string; attachments: Attachment[]; created_at: string; reply_to: string | null; at_second: number | null; edited_at: string | null; deleted_at: string | null; coach_reaction: string | null; client_reaction: string | null }
export type Row = { t: 'day'; at: string } | { t: 'unread'; n: number } | { t: 'msg'; m: Message; first: boolean; last: boolean }
export function rows(list: Message[], me: string, readAt: string | null): Row[]
export function expired(a: Attachment, now?: number): boolean
export function summary(m: Message): string
export function actionsFor(m: Message, me: string, readOnly: boolean, now?: number): ('reply' | 'analyse' | 'copy' | 'edit' | 'keep' | 'delete')[]
export function commentsOf(list: Message[], videoId: string): Message[]
```
- [ ] Pruebas, verlas fallar: un separador por día y uno solo de «sin leer», delante del primero del otro sin leer; se agrupan los del mismo autor a menos de 10 minutos; `summary` da «Vídeo», «3 fotos», «Nota de voz · 0:12», «Mensaje eliminado» y «En el vídeo: …»; un mensaje mío de hace 16 minutos no ofrece `edit`; en solo lectura quedan `analyse`, `copy` y `keep`; un vídeo caducado no ofrece `analyse` ni `keep`; los comentarios salen por segundo y sin los eliminados.
- [ ] Escribirla. `unreadMessages` no cuenta los eliminados.
- [ ] Commit.

### Tarea 3: leer y enviar
**Archivos:** `src/data/chat.ts`, `src/data/outbox.ts`, sus pruebas; `src/data/training.ts` pierde las funciones de mensajes; `dev-demo/fakeSupabase.ts`.

**Produce**
```ts
// chat.ts
export const PAGE = 50
export function listMessages(coach: string, client: string, before?: string): Promise<Message[]> // los últimos 50, o los 50 anteriores
export function watchChat(coach: string, client: string, on: { message(m: Message): void; read(at: string): void; typing(what: 'escribiendo' | 'grabando' | null): void; back(): void }): { typing(what: 'escribiendo' | 'grabando' | null): void; stop(): void }
export function editMessage(id: string, body: string): Promise<void>
export function deleteMessage(id: string): Promise<void>
export function reactMessage(id: string, emoji: string | null): Promise<void>
// outbox.ts
export type Outgoing = { id: string; coach_id: string; client_id: string; session_log_id: string | null; body: string; reply_to: string | null; at_second: number | null; files: { blob: Blob; poster?: Blob; meta: Omit<Attachment, 'path' | 'poster'> }[]; created_at: string; state: 'pendiente' | 'subiendo' | 'fallo'; progress?: number }
export function createOutbox(store: Store, deliver: (o: Outgoing, progress: (p: number) => void) => Promise<void>): { add(o: Outgoing): void; list(coach: string, client: string): Outgoing[]; retry(id: string): void; cancel(id: string): void; flush(): Promise<void>; subscribe(cb: () => void): () => void }
```
`Store` es una interfaz mínima (`all`, `put`, `delete`); en la app es IndexedDB y en las pruebas, un `Map`. Lo guardado es de cada cuenta.

- [ ] Pruebas, verlas fallar: sin conexión queda `pendiente` y sale al volver; un fallo de red a media subida vuelve a `pendiente`; `42501` pasa a `fallo` y `flush` no lo reintenta; `23505` cuenta como enviado; lo que estaba `subiendo` al cerrar se reintenta con el mismo `id` y vuelve a subir sus archivos; eliminar un mensaje con foto borra también el archivo; al volver la app a primer plano se llama a `back()` y la pantalla pide la última página; «escribiendo» se manda como mucho una vez cada 2 s y se apaga solo a los 4 s.
- [ ] Escribirlas. Hasta la entrega 2, `deliver` sube con el `uploadChatMedia` de hoy.
- [ ] Commit.

### Tarea 4: la pantalla
**Archivos:** `src/training/chat/{Conversation,Bubble,Composer,MessageMenu}.tsx`, `useMessageGestures.ts`, `chat.css`; se borra `src/training/Chat.tsx` y su prueba se muda.

**Produce:** `<Conversation coachId clientId me name subtitle readOnly reply onReplied sessionLabel onRead onBack onOpenProfile />`

- [ ] Pruebas, verlas fallar: ✓ «Enviado» y ✓✓ «Leído» según la lectura del otro; responder manda `reply_to`; editar enseña «Editado»; eliminar pide confirmación y deja «Eliminaste este mensaje»; reaccionar dos veces con lo mismo la quita; dos toques rápidos en enviar mandan uno; solo lectura sin barra y con su frase; al subir arriba del todo se cargan los 50 anteriores sin que salte lo que se está leyendo.
- [ ] Construirla desde la maqueta (barra suelta), con sus gestos: deslizar para responder, mantener pulsado 450 ms, y el deslizamiento vertical siempre es de la lista.
- [ ] Comparar con la maqueta (`pantallas.mjs`): 320 y 390, claro y oscuro, vacía, larga y solo lectura.
- [ ] Commit.

### Tarea 5: por dónde se entra
**Archivos:** `src/training/chat/Conversations.tsx`, `TrainingPage.tsx`, `ClientPanel.tsx`, `CoachHome.tsx`, `CoachPlans.tsx`, `src/ui/TabBar.tsx`.

- [ ] Pruebas, verlas fallar: `COACH_TABS` es Hoy, Clientes, Mensajes, Planes; `?tab=biblioteca` abre los ejercicios dentro de Planes; un último mensaje de 300 letras no ensancha la tarjeta (hoy se sale); con un entrenador «Chat» abre la conversación y con dos, la lista; quien ya no tiene entrenador conserva «Chat» si hay mensajes, en solo lectura; en «Hoy» desaparece la nota del entrenador y el aviso va en la pestaña.
- [ ] Construirlo, revisar la guía por pantallas (señala pestañas por `data-guia`) y comparar con la maqueta.
- [ ] Commit. **Se puede publicar la entrega 1.**

---

## Entrega 2 · Fotos y vídeos

### Tarea 6: probar en un iPhone de verdad
**Archivos:** una página suelta en `dev-demo/`, subida a la versión de pruebas con permiso del usuario (necesita https).

- [ ] Elegir un vídeo de 1 minuto grabado con el iPhone, recortarlo y reducirlo. Apuntar cuánto tarda, cuánto pesa y si conserva el sonido y el giro.
- [ ] **Vale si** un vídeo de 15 s tarda menos de 15 s y pesa menos de 8 MB. Si no, parar y contárselo al usuario con las alternativas: enviar sin reducir con un tope más corto, o recortar en Fotos.

### Tarea 7: reducir y subir
**Archivos:** `src/lib/media/compress.ts`, `src/data/chatMedia.ts`, sus pruebas; `package.json`.

**Produce**
```ts
export type Prepared = { blob: Blob; poster: Blob; w: number; h: number; seconds: number }
export class CannotConvert extends Error {}
export function targetSize(w: number, h: number): { width: number; height: number } // lado corto 720, pares, nunca agranda
export function prepareVideo(file: Blob, range: { from: number; to: number }, progress: (p: number) => void, signal: AbortSignal): Promise<Prepared>
export function uploadFile(message: { id: string; coach_id: string; client_id: string }, n: number, blob: Blob, kind: Attachment['kind'] | 'poster', progress: (p: number) => void): Promise<string> // la ruta
export function mediaUrls(paths: string[]): Promise<Record<string, string>> // R2 si empieza por v60/ o fijo/; si no, el almacén de antes
```
- [ ] Pruebas, verlas fallar: `targetSize(1080, 1920)` da 720 × 1280, `targetSize(480, 640)` no cambia; si no se puede convertir, 60 s y 60 MB van tal cual y 61 s da `CannotConvert` con su frase; cancelar corta la subida y borra lo guardado; una ruta antigua (`<coach>/<client>/a.jpg`) se sigue viendo.
- [ ] Escribirlo (`Conversion` de Mediabunny; el sonido se copia si ya es AAC). Los vídeos se reducen de uno en uno.
- [ ] Commit.

### Tarea 8: la función y R2
**Archivos:** `supabase/functions/archivos/{index,rules}.ts`, `rules.test.ts` (añadir `supabase/functions/**/*.test.ts` a las pruebas en `vite.config.ts`), `<siguiente>_chat_archivos.sql`, prueba `470-chat-archivos.test.sql`, `docs/almacen-r2.md`.

**Produce**
- Tabla `chat_files (path, message_id, coach_id, client_id, owner_id, bytes, kind, kept, created_at)`: solo la toca la función.
- Rutas: `v60/<coach>/<client>/<mensaje>/<n>.mp4` para vídeos y `fijo/…` para fotos, portadas, voz y vídeos guardados.
- `subir {message_id, coach_id, client_id, files: {n, kind, type, bytes}[]}` → direcciones para subir. Exige vínculo activo, tipo permitido y tamaño (vídeo 60 MB, foto 5, portada 1, voz 5), y firma el tipo y el tamaño exactos.
- `ver {paths}` → direcciones para ver, solo de carpetas donde está quien pregunta.
- `guardar {message_id, keep}` → cambia el vídeo de carpeta y actualiza `path` y `until` del mensaje. Quitarlo de guardados da 60 días nuevos. Lo puede usar cualquiera de los dos, también cuando ya no entrenan juntos.
- `limpiar {}` → borra lo que ya no es de nadie: mensajes eliminados, cuentas borradas y subidas sin mensaje de hace más de un día. La llama la app al eliminar un mensaje o una cuenta. Puede llamarla cualquiera con sesión: solo quita lo que sobra.

- [ ] Pruebas de `rules.ts`, verlas fallar: rutas con `..`, de otra pareja o de otro mensaje se rechazan; un tipo que no toca, también; con 8 GB ocupados responde «No queda sitio para más vídeos. Borra alguno guardado.»; los vídeos sin guardar de hace más de 61 días no cuentan.
- [ ] Prueba pgTAP: nadie con sesión lee ni escribe `chat_files`.
- [ ] Escribirla y escribir la guía de R2: almacén en la UE, privado, borrado a 60 días solo en `v60/`, permiso de origen solo para la dirección de la app, llave limitada a ese almacén, y aviso de gasto.
- [ ] Con R2 activado por el usuario, probar en un almacén de pruebas: subir más bytes de los firmados falla, otra persona no puede ver, y una dirección caducada no sirve.
- [ ] Commit.

### Tarea 9: antes de enviar, y desde el ejercicio
**Archivos:** `src/training/chat/SendPreview.tsx`, `ExerciseSheet.tsx`, `Timer.tsx`, `SessionRun.tsx`, `Composer.tsx`, `vite.csp.ts`, `.github/workflows/deploy-cloudflare.yml` (la variable), `public/privacidad.html`.

- [ ] Pruebas, verlas fallar: un vídeo de 78 s entra recortado a 1:00; desde la serie 2 de un ejercicio de 10 kg la etiqueta ya dice «Serie 2 · 10 kg»; 5 fotos dan 4 y su aviso; dos vídeos y una foto son tres mensajes; salir a enviar desde el descanso no para el contador ni pierde la sesión; quien se entrena solo no ve «Enviar a tu entrenador»; la CSP incluye `VITE_R2_ORIGIN` en `connect-src`, `img-src` y `media-src`.
- [ ] Construirlo y comparar con la maqueta.
- [ ] Privacidad: dónde se guardan, los 60 días, que cualquiera de los dos puede guardar un vídeo y que no es cifrado de extremo a extremo.
- [ ] Commit. **Se puede publicar la entrega 2.**

---

## Entrega 3 · Analizar

### Tarea 10: vídeo con lista
**Archivos:** `src/training/chat/VideoView.tsx`, `useVideo.ts` y su prueba.

- [ ] Pruebas, verlas fallar: enviar un comentario en 0:02 manda `reply_to` y `at_second = 2`; tocar un comentario pausa y va a ese segundo; los puntos de la barra están donde los comentarios; en solo lectura no hay campo; Escape y deslizar abajo cierran y devuelven el foco al vídeo del chat; si la dirección ha caducado, pide otra y sigue.
- [ ] Construirlo como la maqueta y comparar: 320, 390, vídeo vertical y horizontal, sin comentarios y con 20.
- [ ] Commit.

### Tarea 11: todos los vídeos y guardar
**Archivos:** `src/training/chat/MediaGallery.tsx`, `src/data/chat.ts`.

**Produce:** `listMedia(coach, client): Promise<Message[]>`, los mensajes con foto o vídeo de toda la conversación.
- [ ] Pruebas, verlas fallar: agrupa por ejercicio, el más reciente primero, y los que no tienen, en «Otros vídeos»; «Se borra en 3 días» solo desde los últimos 7; guardar quita el aviso para los dos.
- [ ] Construirlo, comparar y commit. **Se puede publicar la entrega 3.**

---

## Entrega 4 · Voz y avisos

### Tarea 12: notas de voz
**Archivos:** `src/training/chat/VoiceNote.tsx`, `useRecorder.ts`, `vite.csp.ts` (`microphone=(self)`).

- [ ] Pruebas, verlas fallar: menos de 1 s no se envía y explica cómo se usa; deslizar cancela; subir la deja fija; sin permiso de micrófono sale una frase que dice cómo darlo; a los 5 minutos para y espera; al sonar una, para la otra.
- [ ] Escribirlo: `audio/mp4` si el móvil sabe, y si no, `audio/webm`. Comprobar en iPhone que se oye lo grabado en Android.
- [ ] Commit.

### Tarea 13: avisos en el móvil
**Archivos:** `supabase/functions/avisar/index.ts` y `notice.ts` con su prueba, `public/sw.js`, `docs/notificaciones.md`.

- [ ] Pruebas de `notice(record)`, verlas fallar: «te ha escrito», «te ha enviado un vídeo», «te ha enviado una foto», «te ha enviado 3 fotos», «te ha enviado una nota de voz» y «ha comentado tu vídeo». Nunca lleva el texto.
- [ ] Tocar el aviso abre esa conversación.
- [ ] El usuario configura las claves con la guía. Probar con dos cuentas y el iPhone bloqueado.
- [ ] Commit. **Se puede publicar la entrega 4.**

---

## Al cerrar cada entrega
- [ ] `npm test`, `npx tsc -b`, `npm run lint`, `npm run build` y `npm run test:db`.
- [ ] Prueba en la copia local con dos sesiones abiertas, entrenador y cliente.
- [ ] Revisión del código con ojos nuevos (`code-review`); en la 2, además, de seguridad.
- [ ] Enseñárselo al usuario ya igual que la maqueta, o con la diferencia y su motivo.
- [ ] Con su permiso: ensayo de la migración, aplicarla, publicar y comprobar lo que sirve la web.
- [ ] Ficha `docs/estado/entreno.md`, privacidad y memoria al día.
