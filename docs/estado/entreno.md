# Carril: Entreno

Rama `carril/entreno`, carpeta `../muro-entreno`. Actualizado: 2026-12-13 (revisado al arrancar la sesión única del carril). Antes se llamó `feat/entreno-a1`.

## Qué es
Entrenador y autoentrenados: planes → bloques → semana tipo (o semana retocada) → sesiones → ejercicios con prescripción. Calendario día/semana/mes, sesión con temporizador, marcas y tests máximos, cargas en % del último test, panel del entrenador con cumplimiento, comentarios y chat en vivo. Boulders del muro dentro de las sesiones.

## Estado
Todo publicado en `main`; último commit de lógica `834c63c` (canto obligatorio en los tests de colgado, biblioteca sin 20 mm, subida de canto si no se aguantan 10 s). Migraciones de Entreno hasta `20261226100000_canto_del_test.sql` (la columna ya existía en la base y se marcó como aplicada con `migration repair`). Comprobado el 2026-12-13 con `migration list --remote`: **todas** las migraciones locales, hasta `20261226130000` (las de otros carriles incluidas), están aplicadas en `muro-dev`. La rama `carril/entreno` coincide con `origin/main`, sin cambios sin commitear.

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
5. **Animaciones:** 2D publicado (monigote «Volumen»). 3D: figura hecha con Blender + MPFB (camino B, malla por anillos, 0,68 MB) pero **nada integrado**. Trampa: el rig queda ~0,795 m por debajo de la malla, hay que alinearlo; hornear shape keys antes del rig; el alfa se pierde al exportar. Plan para animar: probar UNA animación gratuita retargeteada (sentadilla) antes de seguir; descartados TRELLIS.2, SAM 3D Objects, UniRig, Meshy y MoveKit (de pago). Un plan de carrera propio «Fuerza para corredores» está propuesto y a la espera del OK del usuario.
   - Pregunta abierta del usuario: cómo igualar el aspecto de las animaciones a Strava. Opciones: IA de imagen (LoRA + ControlNet sobre el render 3D; probar una pose en Colab) o ilustradora + esqueleto 2D. Con 3 capturas (frente, perfil y espalda en la misma pose) se podría medir la silueta. No publicar una copia exacta. Sin respuesta todavía.
7. **Detalles sueltos:** el test 5RM no existe como test (haría falta una migración); la altura del cuestionario solo se guarda, no se usa.
6. **Idea futura:** aprender de todos los usuarios; requiere el consentimiento anónimo (`profiles.training_consent_at`).

## Decisiones del usuario que no se revierten
- Diseño A1 cerrado; navegación B. Entreno simple y visual: «si es complicado, no lo quiero».
- Nada de IA de pago ni de recomendaciones de IA al entrenador. Texto de permiso de datos honesto (se rechazó uno opaco).
- No citar fuentes privadas ni nombres de personas en la app ni en el repo.
- Color de fase: Base verde, Fuerza morado, Descarga gris. El usuario fija el color de sus objetivos con un deslizador de tono.

## Cómo probar
Copia propia en esta carpeta (`dev-demo/`) con vista previa `entrenamientos` (puerto 5280), roles `?rol=admin|miembro|cliente`. Prototipos de diseño en el 5290. Nunca contra la base real sin OK.
