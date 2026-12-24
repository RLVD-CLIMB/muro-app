# Carril: Entreno

Rama `carril/entreno`, carpeta `../muro-entreno`. Actualizado: 2026-12-24. Antes se llamó `feat/entreno-a1`.

## Qué es
Entrenador y autoentrenados: planes → bloques → semana tipo (o semana retocada) → sesiones → ejercicios con prescripción. Calendario día/semana/mes, sesión con temporizador, marcas y tests máximos, cargas en % del último test, panel del entrenador con cumplimiento, comentarios y chat en vivo. Boulders del muro dentro de las sesiones.

## Estado
Publicado en `main` y en Cloudflare hasta `50e8b73` (2026-12-24, tarde), con la entrega 1 del chat; las tandas 2 y 3 de abajo, en `4355496` esa mañana. Antes, hasta `897e868` (2026-12-23): sesión con temporizador, «Hoy» del entrenador, grupos, cuestionarios del entrenador, adjuntos en el chat, estilo Cristal y figura 3D de los ejercicios (`personaje-3d.md`).

**Siete fallos arreglados (2026-12-23), con el commit «Entreno: siete fallos arreglados…». Sin probar en iPhone.**
1. «Mover sesiones» del entrenador abre el día saltado y la pasa a otro día (hoy y los seis siguientes). Usa `move_session`, migración `20270114120000_mover_sesion.sql`, aplicada en `muro-dev` el 2026-12-23. En `spraywall-pruebas` (versión `rediseno`) no está: allí el botón dirá «No se pudo mover la sesión».
2. Los bloques del muro y su grado se ven en la tarjeta del ejercicio, antes de empezar y mientras se escala.
3. Una molestia de los últimos 7 días sigue en la ficha del cliente aunque la última sesión fuera bien. `hurts()` (`coachBoard.ts`) reconoce también «me dolió» y no salta con «sin molestias».
4. «Invitar cliente» no enseña la lista de miembros: se busca desde 3 letras.
5. El cuestionario ya no pregunta altura ni importancia. Lo contestado antes se conserva sin usarse.
6. «Asignar el siguiente» lleva a Planes con el cliente y la fecha puestos (`?para=&desde=`): el plan elegido se copia para esa persona.
7. Una sesión hecha sin cobertura se guarda en el móvil, sale como hecha y se envía sola (`src/training/pendingSessions.ts`). La cola es la misma de «¡Hecho!», ahora común en `src/data/pendingQueue.ts`. Si el entrenador quitó esa sesión del plan entretanto, lo entrenado se guarda suelto.

Archivos del carril de la app tocados por el 7: `src/data/pendingAscents.ts`, `src/ui/OfflineBanner.tsx` y `public/privacidad.html`.

**Sesión del cliente (tanda 2): publicada el 2026-12-24.** Commits `31355b2`, `8138868`, `993849d` y el que lleva esta ficha. Sin cambios en la base de datos. Plan: `2026-12-23-sesion-del-cliente.md`.
- Durante: la figura 3D en grande mientras no hay cuenta atrás (`LiveFigure`; con el reloj en marcha no pinta nada, medido) y la pregunta una sola vez, sobre el último descanso, con los kilos ya puestos. No se pasa solo al siguiente ejercicio.
- Final en una pantalla: lo mejorado, la semana, la sesión entera y las molestias. La × guarda; la flecha vuelve al último ejercicio (`onBack` en `Sheet`).
- «Hoy»: aviso de la sesión saltada (se quita y se recuerda en el móvil, clave `spraywall-sin-hacer`) y «Ver lo que hiciste». El entrenador ve cada ejercicio con su esfuerzo y sus kilos.
- Miniaturas: 111 WebP en `src/training/anim/figure/mini/`, 267 KB, hechas con `scripts/miniaturas.mjs`. Un movimiento nuevo necesita la suya (hay prueba).
- La lógica está en `src/lib/session.ts`.
- Dos diferencias con la maqueta, a propósito: la «i» sigue en su sitio con el reloj en marcha (desde ahí se da por terminado un ejercicio), y si ningún día respeta las 48 h de dedos, el aviso solo ofrece «Otro día».

**Editor del entrenador (tanda 3): publicado el 2026-12-24.** Plan: `2026-12-23-editor-del-entrenador.md`.
- **Base:** migración `20270115140000_subida_por_semana.sql` (columna `session_exercises.load_step` y `copy_plan` que la copia). Aplicada en `muro-dev` el 2026-12-24; antes se ensayó deshaciéndola, con las pruebas `430`, `200` y `210` en verde. En la base de pruebas (versión `rediseno`) no está. Va **antes** que la app: sin ella, añadir un ejercicio o copiar una sesión falla. El número deja sitio a `20270116100000_guia.sql`, de `rediseno`.
- **Carga de la semana:** se calcula siempre con `inWeek` / `exercisesOf` (`src/lib/training.ts`). Retocar una semana copia el peso que tocaba, ya sin subida.
- **Sesión** (`SessionEditor.tsx`): se guarda sola y se ordena arrastrando (`useSortable.ts`). Buscador en `ExercisePicker.tsx`; números en `ExerciseNumbers.tsx` y `src/lib/numbers.ts`.
- **Planes** (`CoachPlans.tsx`): «De clientes» y «Plantillas». Una sola hoja para asignar (`AssignSheet.tsx`); siempre crea una copia.
- **Ver como el cliente** (`ClientView.tsx`): las pantallas del cliente, solo para mirar.
- Diferencias con la maqueta, a propósito: sin «+» delante de los kilos; en «De clientes», la fila abre el plan y «Asignar» es un botón aparte; en «Asignar» se desliza la lista y no la hoja.
- Sin probar en Safari ni en iPhone: arrastrar para ordenar y el teclado al escribir un número.

**Chat, entrega 1 «La conversación»: PUBLICADA el 2026-12-24 (`50e8b73`).**
- **Base, en dos migraciones, aplicadas en `muro-dev` el 2026-12-24 (al hacerlo no había ningún mensaje):**
  1. `20270119100000_chat.sql` (responder, segundo, editar, eliminar, reaccionar, «escribiendo…»), antes que la app. Solo añade.
  2. `20270119110000_chat_leido.sql` (ver hasta dónde ha leído el otro: ✓✓), después de publicarla: la versión anterior lee `message_reads` sin decir de quién y daría por sin leer mensajes ya leídos. A quien la tenga abierta le pasa hasta que recargue.
  - Ensayadas en la base de pruebas: `490-chat` 44/44, `200` 81/81, `280` 20/20; en la real, `490-chat` entera, deshecha.
  - `src/data/types.ts` se mantiene a mano: regenerarlo entero cambia tipos de otros carriles y rompe sus pruebas. Se añade solo lo nuevo.
- **Pantalla:** `src/training/chat/`. `Conversation.tsx` ocupa toda la pantalla; `useConversation.ts` junta lo guardado, lo que llega en vivo y lo que está por enviar; `Conversations.tsx` es la lista. La lógica pura está en `src/lib/chat.ts`.
- **Envío:** `src/data/outbox.ts` guarda el mensaje y sus archivos en el móvil (IndexedDB) y lo manda al volver la red. El identificador nace en el móvil: reenviar no duplica. La cola arranca al abrir la app (`OfflineBanner`), no al abrir el chat, y solo envía con la sesión de quien lo escribió (`OtherAccount`): la base firma con la sesión abierta.
- **Teclado y lector de pantalla:** cada mensaje tiene un botón «Opciones del mensaje» que solo se ve al enfocarlo, y lo que llega se dice en voz alta (`role="log"`).
- **Entradas:** pestaña «Mensajes» del entrenador; «Ejercicios» pasa a «Planes»; el cliente entra por «Chat». La pestaña cuenta personas, no mensajes.
- **Estilos:** `chat.css` se importa el último en `App.tsx`; importado desde el componente entraba antes que `styles.css` y perdía.
- Diferencias con la maqueta, a propósito: sin micrófono, «todos los vídeos», duración ni analizar (entregas 2 a 4); el aro de subida gira sin porcentaje.
- La demo entiende dos pestañas a la vez: `dev-demo/maqueta-chat/vivo.mjs` (los dos en vivo), `gestos.mjs` (con el dedo), `arreglos.mjs` (cola, carga fallida, teclado) y `r1`–`r6.mjs` (comparar con la maqueta).
- Sin probar en Safari ni en iPhone, ni con cuentas reales.

**Chat, entrega 2 «Fotos y vídeos en R2»: hecha el 2026-12-24, SIN PUBLICAR** (`38595a9` en adelante). R2 activado y los dos almacenes creados con sus reglas; faltan la llave y los secretos, que pone el usuario (`docs/almacen-r2.md`, pasos 4 y 5), y la prueba en su iPhone.
- **Quién decide:** la base (`20270122100000_chat_archivos.sql`): `reserve_chat_files` (quién sube, qué y cuánto: 1 GB por persona, 8 GB en total), `chat_files_to_see`, `chat_files_to_clean`, `forget_chat_files`. La función `supabase/functions/archivos/` solo firma direcciones y borra; sin sus tres secretos contesta «aún no están activados». Prueba `560-chat-archivos` 32/32, ensayada en la base de pruebas y deshecha. Lo apuntado no se borra ni se rebaja al repetir la reserva: si no, el tope se saltaba.
- **Limpieza:** no hay nada programado. La función borra lo que sobra en cada subida, cada vez que alguien abre un chat con archivos, al eliminar un mensaje y al borrar una cuenta.
- **Envío:** lo que lleva archivos sale de uno en uno (memoria del iPhone, y así llega en su orden); los textos no esperan. Un minuto sin avanzar cuenta como quedarse sin red.
- **Rutas:** `v60/…` son vídeos y los borra la regla de R2 a los 60 días; `fijo/…` son fotos y portadas. Lo enviado antes sigue en el almacén `chat-media` de Supabase y se ve igual.
- **En el móvil:** `src/lib/media/compress.ts` recorta y reduce (720p, sin datos ocultos). Una foto que no se puede reducir no se manda: llevaría dentro el lugar donde se hizo.
- **Pantallas:** `SendPreview.tsx` (recortar, comentar, decir de qué ejercicio es) y `SendVideo.tsx`: desde el descanso («Enviar la serie 2 a…») y desde la ficha de un ejercicio, sin salir de la sesión ni parar el contador. `SendProvider` vive en `TrainingPage`, por encima de la sesión, para que pasar de serie no pierda lo elegido.
- **«Atrás»:** `Viewer.tsx` atiende el Escape antes que nadie; si no, se cerraban a la vez la hoja, la vista previa y la sesión.
- Diferencias con la maqueta, a propósito: al mandar desde el entreno no se salta al chat (se avisa arriba, al salir y al llegar); el motivo de un fallo sale bajo el mensaje.
- **Orden al publicar:** almacén y secretos → migración → función → variable `VITE_R2_ORIGIN` en GitHub → app.
- Pruebas en la demo (`dev-demo/maqueta-chat/`): `vp1.mjs` (envío entero, sin sitio, sin red), `vp7.mjs` (75 segundos), `vp8.mjs` (tres vídeos a la vez), y `vp2.mjs`, `vp4.mjs` y `vp6.mjs` (comparar con la maqueta). La demo tiene un R2 de mentira.
- **Revisión final (2026-12-24):** cuatro fallos importantes y cuatro menores, arreglados. Queda uno: la última serie de un ejercicio no se puede mandar desde la sesión (no hay descanso después); se manda desde el chat o desde la ficha del ejercicio.
- **Sin probar:** contra un R2 de verdad, en Safari y en iPhone (también con cuatro vídeos seguidos y bloqueando el móvil a media reducción).

## Estado de los planes
- `2026-12-24-chat-entrenador-cliente.md`: **aprobado el 2026-12-24.** Entrega 1 publicada (arriba). Maqueta elegida: como WhatsApp, barra suelta, etiqueta en el vídeo y comentarios en lista. La segunda está hecha y espera a R2 y a una prueba en iPhone; la cuarta, los avisos configurados.
- `2026-12-04-entrenamientos.md`: entregas 1–4 hechas y publicadas (roles, biblioteca, editor; sesión y temporizador; panel del entrenador y chat; enlace con el muro y consentimiento).
- `2026-12-10-entreno-a1.md`: entregas 1–9 en código y con sus migraciones aplicadas (colores, Hoy, Plan, Entrenando, mensaje sin leer, resumen de cliente, cuestionario, objetivos propios, avisos). La 9 (avisos al móvil) falta **configurarla en el servidor** (`docs/notificaciones.md`). Sin probar en iPhone.
- `2026-12-11-entreno-ia.md`: entregas 1–5 hechas; la 6 (chat con IA gratuita) y la 7 (aprendizaje anónimo entre usuarios) pendientes. Falta del cuestionario: máximos a vista/trabajados.

## Dónde está cada cosa
- Lógica pura con tests: `src/lib/training.ts` (tipos, fases verde/morada/gris, `planDays`, secciones, niveles, `timerSteps`, `SetDone`), `src/lib/onboarding.ts` (cuestionario de 7 pantallas, `assess`, `SWAPS`, `goalCheck`, `fatigue`, `withFirstTest`, `startPlan`), `src/lib/replan.ts` (`cutMonday`, `splitBlocks`, `remapDays`), `src/lib/marks.ts`.
- Interfaz: `src/training/*` (Timer, SessionRun, PlanEditor, ClientPanel, chat/, Onboarding, QuestionField…). Animaciones 2D en `src/training/anim/` (`engine.ts`, `catalog.ts` con reglas regex ordenadas, `ExerciseAnim.tsx`).
- Datos: `src/data/training.ts`. Base: migraciones `20261220*`–`20261226100000`, test `supabase/tests/200-entrenamientos`, `210-entreno-a1`, `220-escalada`.
- Planes: `docs/superpowers/plans/2026-12-04-entrenamientos.md`, `2026-12-10-entreno-a1.md`, `2026-12-11-entreno-ia.md`.

## Reglas ya implementadas
- El temporizador empieza con el mínimo del rango y, si ha sido «Fácil», ofrece «Hacer otra serie» hasta el máximo. El esfuerzo se pregunta una vez, al acabar el ejercicio (el de cada serie ya no se apunta; el guardado se conserva).
- En kilos se mejora respecto a la última vez; en lo demás, respecto a la mejor marca. La primera vez no cuenta. En un test no se rellena la marca.
- Revisión mensual con reglas fijas (sin IA de pago): recalcula las 4 semanas siguientes. Aprende de: peso según la última sesión, opinión por ejercicio (molesta/gusta), qué funcionó y punto débil.
- Escalada con lugar: bloque, deportiva o largos con grado y pegues; cuenta para el cálculo. Se eligen los días de la semana y, al cambiarlos, se pregunta si se reestructura el plan.
- Un cliente con entrenador mueve días sueltos; reestructurar el plan lo hace su entrenador. Personalizar un plan de grupo saca a esa persona del grupo.
- El test de partida solo incluye los tests que faltan; los de los últimos 90 días no se repiten y corrigen las respuestas.

## Pendiente
1. **Probar en iPhone con cuenta real:** temporizador (sonido, vibración, pantalla encendida), figura en movimiento durante la sesión, teclado sobre la caja del final, miniaturas de vídeo, cuestionario.
2. **Avisos al móvil:** configurar según `docs/notificaciones.md`.
3. **Plan «Entreno + IA» (`2026-12-11-entreno-ia.md`):** entregas 1 a 5 hechas; falta decidir la parte de IA. Decisión del usuario: reglas propias antes que chat con IA; nada de IA de pago.
4. **Plan personal del usuario** (perfil en `muro-dev`): plan de 6 meses + «Tests de partida». Tras los tests (colgado 20 mm, half-crimp/abierta, dominadas máximas, 5RM) ajustar cargas de dedos; puede empezar en enero; la semana 15 (Semana Santa) está sin resolver. Escrituras con `npx supabase db query --yes -f archivo.sql` y el permiso del usuario.
5. **«Fuerza para corredores»:** plan de carrera propio propuesto; a la espera del OK del usuario.
6. **Detalles sueltos:** el test 5RM no existe como test (haría falta una migración).
7. **Idea futura:** aprender de todos los usuarios; requiere el consentimiento anónimo (`profiles.training_consent_at`).

## Mejoras propuestas el 2026-12-23, sin aprobar
Con maqueta antes de programar, en este orden:
- **Sesión del cliente.** Publicada (arriba).
- **Editor del entrenador.** Publicado (arriba).
- **Ficha, plan y cuestionario.** Quitar «Su calendario», los emojis (iconos de línea), «Horas por semana» y «Escalada» repetida. Llamar «fase» a la fase, no «bloque». Cuestionario de 33 preguntas a unas 15.
- **Consejos de la primera vez**, al final.

## Decisiones del usuario que no se revierten
- Diseño A1 cerrado; navegación B. Entreno simple y visual: «si es complicado, no lo quiero».
- Nada de IA de pago ni de recomendaciones de IA al entrenador. Texto de permiso de datos honesto (se rechazó uno opaco).
- No citar fuentes privadas ni nombres de personas en la app ni en el repo.
- Color de fase: Base verde, Fuerza morado, Descarga gris. El usuario fija el color de sus objetivos con un deslizador de tono.

## Cómo probar
- `npm run build` sin `.env.local` termina bien pero deja casi toda la app fuera del paquete: para mirar el resultado, dar valores de mentira a `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
Copia propia en esta carpeta (`dev-demo/`) con vista previa `entrenamientos` (puerto 5280), roles `?rol=cliente|solo|entrenador|admin|miembro|visitante`. Prototipos de diseño en el 5290. Nunca contra la base real sin OK.
