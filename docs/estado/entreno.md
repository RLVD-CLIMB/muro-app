# Carril: Entreno

Rama `carril/entreno`, carpeta `../muro-entreno`. Actualizado: 2026-12-23. Antes se llamó `feat/entreno-a1`.

## Qué es
Entrenador y autoentrenados: planes → bloques → semana tipo (o semana retocada) → sesiones → ejercicios con prescripción. Calendario día/semana/mes, sesión con temporizador, marcas y tests máximos, cargas en % del último test, panel del entrenador con cumplimiento, comentarios y chat en vivo. Boulders del muro dentro de las sesiones.

## Estado
Publicado en `main` hasta `897e868` (2026-12-23): sesión con temporizador, «Hoy» del entrenador, grupos, cuestionarios del entrenador, adjuntos en el chat, estilo Cristal y figura 3D de los ejercicios (`personaje-3d.md`).

**Siete fallos arreglados (2026-12-23), con el commit «Entreno: siete fallos arreglados…». Sin probar en iPhone.**
1. «Mover sesiones» del entrenador abre el día saltado y la pasa a otro día (hoy y los seis siguientes). Usa `move_session`, migración `20270114120000_mover_sesion.sql`, aplicada en `muro-dev` el 2026-12-23. En `spraywall-pruebas` (versión `rediseno`) no está: allí el botón dirá «No se pudo mover la sesión».
2. Los bloques del muro y su grado se ven en la tarjeta del ejercicio, antes de empezar y mientras se escala.
3. Una molestia de los últimos 7 días sigue en la ficha del cliente aunque la última sesión fuera bien. `hurts()` (`coachBoard.ts`) reconoce también «me dolió» y no salta con «sin molestias».
4. «Invitar cliente» no enseña la lista de miembros: se busca desde 3 letras.
5. El cuestionario ya no pregunta altura ni importancia. Lo contestado antes se conserva sin usarse.
6. «Asignar el siguiente» lleva a Planes con el cliente y la fecha puestos (`?para=&desde=`): el plan elegido se copia para esa persona.
7. Una sesión hecha sin cobertura se guarda en el móvil, sale como hecha y se envía sola (`src/training/pendingSessions.ts`). La cola es la misma de «¡Hecho!», ahora común en `src/data/pendingQueue.ts`. Si el entrenador quitó esa sesión del plan entretanto, lo entrenado se guarda suelto.

Archivos del carril de la app tocados por el 7: `src/data/pendingAscents.ts`, `src/ui/OfflineBanner.tsx` y `public/privacidad.html`.

## Estado de los planes
- `2026-12-04-entrenamientos.md`: entregas 1–4 hechas y publicadas (roles, biblioteca, editor; sesión y temporizador; panel del entrenador y chat; enlace con el muro y consentimiento).
- `2026-12-10-entreno-a1.md`: entregas 1–9 en código y con sus migraciones aplicadas (colores, Hoy, Plan, Entrenando, mensaje sin leer, resumen de cliente, cuestionario, objetivos propios, avisos). La 9 (avisos al móvil) falta **configurarla en el servidor** (`docs/notificaciones.md`). Sin probar en iPhone.
- `2026-12-11-entreno-ia.md`: entregas 1–5 hechas; la 6 (chat con IA gratuita) y la 7 (aprendizaje anónimo entre usuarios) pendientes. Falta del cuestionario: máximos a vista/trabajados.

## Dónde está cada cosa
- Lógica pura con tests: `src/lib/training.ts` (tipos, fases verde/morada/gris, `planDays`, secciones, niveles, `timerSteps`, `SetDone`), `src/lib/onboarding.ts` (cuestionario de 7 pantallas, `assess`, `SWAPS`, `goalCheck`, `fatigue`, `withFirstTest`, `startPlan`), `src/lib/replan.ts` (`cutMonday`, `splitBlocks`, `remapDays`), `src/lib/marks.ts`.
- Interfaz: `src/training/*` (Timer, SessionRun, PlanEditor, ClientPanel, Chat, Onboarding, QuestionField…). Animaciones 2D en `src/training/anim/` (`engine.ts`, `catalog.ts` con reglas regex ordenadas, `ExerciseAnim.tsx`).
- Datos: `src/data/training.ts`. Base: migraciones `20261220*`–`20261226100000`, test `supabase/tests/200-entrenamientos`, `210-entreno-a1`, `220-escalada`.
- Planes: `docs/superpowers/plans/2026-12-04-entrenamientos.md`, `2026-12-10-entreno-a1.md`, `2026-12-11-entreno-ia.md`.

## Reglas ya implementadas
- El temporizador empieza con el mínimo del rango y añade una serie si la última repetición costó menos de 7 de esfuerzo. Esfuerzo por serie opcional entre series; obligatorio al terminar el ejercicio.
- Revisión mensual con reglas fijas (sin IA de pago): recalcula las 4 semanas siguientes. Aprende de: peso según la última sesión, opinión por ejercicio (molesta/gusta), qué funcionó y punto débil.
- Escalada con lugar: bloque, deportiva o largos con grado y pegues; cuenta para el cálculo. Se eligen los días de la semana y, al cambiarlos, se pregunta si se reestructura el plan.
- Un cliente con entrenador mueve días sueltos; reestructurar el plan lo hace su entrenador. Personalizar un plan de grupo saca a esa persona del grupo.
- El test de partida solo incluye los tests que faltan; los de los últimos 90 días no se repiten y corrigen las respuestas.

## Pendiente
1. **Probar en iPhone con cuenta real:** temporizador (sonido, vibración, pantalla encendida), miniaturas de vídeo, cuestionario.
2. **Avisos al móvil:** configurar según `docs/notificaciones.md`.
3. **Plan «Entreno + IA» (`2026-12-11-entreno-ia.md`):** entregas 1 a 5 hechas; falta decidir la parte de IA. Decisión del usuario: reglas propias antes que chat con IA; nada de IA de pago.
4. **Plan personal del usuario** (perfil en `muro-dev`): plan de 6 meses + «Tests de partida». Tras los tests (colgado 20 mm, half-crimp/abierta, dominadas máximas, 5RM) ajustar cargas de dedos; puede empezar en enero; la semana 15 (Semana Santa) está sin resolver. Escrituras con `npx supabase db query --yes -f archivo.sql` y el permiso del usuario.
5. **«Fuerza para corredores»:** plan de carrera propio propuesto; a la espera del OK del usuario.
6. **Detalles sueltos:** el test 5RM no existe como test (haría falta una migración). La pantalla solo se mantiene encendida mientras corre el tiempo (`Timer.tsx`): puede apagarse en los 5 s de preparación y en las series por repeticiones. El aviso «Planes que se acaban» no se quita solo al asignar el siguiente.
7. **Idea futura:** aprender de todos los usuarios; requiere el consentimiento anónimo (`profiles.training_consent_at`).

## Mejoras propuestas el 2026-12-23, sin aprobar
Con maqueta antes de programar, en este orden:
- **Sesión del cliente.** Final a pantalla completa como «¡Hecho!», con lo que has mejorado. Esfuerzo una vez por ejercicio (hoy se pregunta hasta 11 veces en 30 min). Marca rellenada con los kilos pedidos. Figura del ejercicio en la lista y en la sesión. «¿La pasas a hoy?» al saltarse una. Ver lo que hiciste al abrir una sesión acabada.
- **Editor del entrenador.** Añadir ejercicio con buscador, categorías y figura (hoy, una lista de más de 100). Solo los campos que necesita cada ejercicio (hoy, nueve siempre). Ver el plan como lo ve el cliente. Plantillas aparte de los planes de clientes. Una sola forma de asignar (hay cinco). Copiar una sesión a otro día y subir la carga cada semana sin retocarlas una a una.
- **Ficha, plan y cuestionario.** Quitar «Su calendario», los emojis (iconos de línea), «Horas por semana» y «Escalada» repetida. Llamar «fase» a la fase, no «bloque». Cuestionario de 33 preguntas a unas 15.
- **Consejos de la primera vez**, al final.

## Decisiones del usuario que no se revierten
- Diseño A1 cerrado; navegación B. Entreno simple y visual: «si es complicado, no lo quiero».
- Nada de IA de pago ni de recomendaciones de IA al entrenador. Texto de permiso de datos honesto (se rechazó uno opaco).
- No citar fuentes privadas ni nombres de personas en la app ni en el repo.
- Color de fase: Base verde, Fuerza morado, Descarga gris. El usuario fija el color de sus objetivos con un deslizador de tono.

## Cómo probar
Copia propia en esta carpeta (`dev-demo/`) con vista previa `entrenamientos` (puerto 5280), roles `?rol=cliente|solo|entrenador|admin|miembro|visitante`. Prototipos de diseño en el 5290. Nunca contra la base real sin OK.
