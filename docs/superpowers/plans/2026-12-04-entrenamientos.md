# Entrenamientos en Spraywall: plan

## Contexto
Hoy Spraywall sirve para crear, repetir y competir con bloques del muro. Se añade **Entreno**, con dos lados:
- **Entrenador/a:** prepara planes para un cliente o para un grupo, reutiliza ejercicios y planes enteros, sigue a cada cliente y chatea con él.
- **Entrenado/a** (o quien se entrena solo): ve el plan por mes, semana y día, hace la sesión con temporizador y apunta sus marcas, que quedan en un histórico por ejercicio.

El objetivo es tener muro, plan, registro y entrenador en una sola app, en vez de webs y apps sueltas.

## Lo que dicen la teoría y el mercado (en resumen)
- **Periodización en tres niveles.**
  - El plan o temporada dura de 4 semanas a 12 meses.
  - Los **bloques de entrenamiento** duran de 3 a 6 semanas, cada uno con un objetivo: base, fuerza, potencia, resistencia, resistencia de potencia o descarga.
  - Por debajo está la **semana**.
- **Modelos de periodización.**
  - Lineal: Anderson, «Rock Climber's Training Manual».
  - Por bloques: Issurin.
  - Ondulante: varias capacidades dentro de la misma semana; es la más usada con escaladores intermedios.
- **Más referencias:**
  - Hörst, «Training for Climbing».
  - MacLeod, «9 out of 10 climbers».
  - Eva López: MaxHangs e IntHangs.
  - Podcast TrainingBeta y los canales Lattice Training y Hooper's Beta.
- **Principios que la app debe permitir:**
  - sobrecarga progresiva;
  - descarga cada 3–4 semanas;
  - 48 h entre sesiones de dedos máximos;
  - un orden dentro de la sesión: calentamiento → dedos/potencia → fuerza → resistencia → acondicionamiento → estiramientos;
  - tests al empezar y al acabar cada bloque.
- **Apps asentadas:**
  - **TrainHeroic:** plantillas de plan que se asignan con una fecha de inicio al calendario de un atleta o de un equipo; el calendario de equipo se edita en un solo sitio; el entrenador tiene un feed de actividad.
  - **TrueCoach:** clientes uno a uno, gráficas por métrica y mensajes.
  - **Crimpd (Lattice):** ejercicios con progresiones, guía paso a paso con temporizador, registro con un toque y analíticas.
  - **Lattice:** evaluación inicial, plan a medida y reevaluación.

## Decisiones acordadas
| Tema | Decisión |
|---|---|
| Qué es | Plan con bloques de entrenamiento → semanas → sesiones → ejercicios, más el registro de lo hecho. No solo bloques del muro: también suspensiones, gimnasio y estiramientos. |
| Nombre | «Bloque de entrenamiento». En la interfaz siempre completo, para no confundirlo con un bloque del muro. |
| Roles | **Entrenador** y **Autoentrenamiento**, los dos concedidos por el admin. Puede haber varios entrenadores, y cada uno ve solo a sus clientes. Autoentrenamiento usa el mismo editor que un entrenador, pero solo para uno mismo. |
| Clientes | El entrenador invita y el cliente acepta. El cliente puede dejarlo cuando quiera. |
| Grupos | El entrenador crea grupos. Un plan asignado a un grupo es compartido: cada edición llega a todos. «Personalizar para X» copia el plan solo para esa persona. |
| Plazos | Un plan es una lista de bloques de entrenamiento de cualquier duración. El entrenador lo ve en una línea de tiempo por mes, semestre o año. El cliente lo ve por mes, semana y día. |
| Semanas | Cada bloque tiene una semana tipo que se repite N semanas, y se puede retocar una semana concreta. Los días son fijos, pero el cliente puede mover una sesión a otro día de esa semana; la app avisa si quedan dos sesiones de dedos seguidas. |
| Biblioteca | Una biblioteca base de la app y los ejercicios propios de cada entrenador. Cada ejercicio tiene foto subida y vídeo como enlace (YouTube, Instagram o Vimeo) con miniatura. Los vídeos propios hechos con motion graphics vendrán más adelante. |
| Carga | En kg o en % de un **test máximo**. Se recalcula sola con el último test del cliente. |
| Registro | Un resumen por ejercicio y día: la marca (kg, segundos, reps o grado), el esfuerzo (RPE 1–10) y una nota. Con eso se hace el histórico y la gráfica por ejercicio. |
| Tests máximos | Son ejercicios marcados como test. El cliente tiene una ficha con su evolución, y los tests sirven de base para las cargas en %. |
| Temporizador | Desde la primera vez que se hace una sesión. Lee la prescripción (trabajo, descanso, repeticiones, series) y avisa con sonido y vibración. |
| Muro | En una sesión de escalada, el entrenador pide bloques por grado o elige bloques concretos de la pared activa. Lo encadenado se guarda también como ascenso normal y cuenta en la comunidad. |
| Seguimiento | Panel por cliente con el cumplimiento, el esfuerzo, las marcas y el comentario de cada sesión, más un chat. Los mensajes ya llevan un campo de adjuntos (vacío por ahora), así que fotos y vídeos se podrán añadir sin cambiar el modelo. |
| Pestaña | **Entreno**, a la derecha de Comunidad y visible para todos. Quien no entrena ve una presentación de la función. |
| Datos para la IA futura | Todo se guarda estructurado: categorías, prescripción en campos, nivel, cumplimiento, esfuerzo y resultados. Hay una casilla aparte y sin marcar: «Acepto que Spraywall use mis entrenamientos de forma anónima para mejorar el diseño y el uso de la app y sus planes de entrenamiento». Se puede quitar en Perfil. |
| Varios rocódromos | Las tablas de entrenamiento cuelgan de personas, no de paredes. Un entrenador y sus clientes funcionarán igual cuando haya varios rocódromos. |

## Bocetos (estructura; el estilo es el iOS actual de la app)
```
CLIENTE · Mes                 CLIENTE · Semana              CLIENTE · Día (hoy)
┌───────────────────────┐     ┌───────────────────────┐     ┌───────────────────────┐
│ Diciembre      ‹  ›   │     │ Semana 2/4 · Fuerza   │     │ Mié 9 · Dedos + tirón │
│ ▬▬ Fuerza ▬▬▬▬▬▬▬▬▬▬  │     │ L  Dedos máx     ✓    │     │ Bloque Fuerza · S2    │
│ L M X J V S D         │     │ M  Descanso           │     │ ▸ Calentamiento 15'   │
│ ● · ● · ● · ·         │     │ X  Dedos + tirón  ◀   │     │ ▸ Suspensión 10" 85%  │
│ ✓ · ✓ · ○ · ·         │     │ J  Descanso           │     │   = +18 kg · 5 series │
│ ● · ● · ● · ·         │     │ V  4×4 bloques 6B     │     │ ▸ Dominadas lastre    │
│ ▬▬ Descarga ▬▬▬▬▬▬▬▬  │     │ S  Movilidad          │     │ ▸ Estiramientos       │
│ ● · · · ● · ·         │     │ D  Descanso           │     │ [ ▶ Empezar sesión ]  │
└───────────────────────┘     └───────────────────────┘     └───────────────────────┘
 ● toca  ✓ hecho  ○ pendiente   mantener pulsado = mover     abre temporizador y registro

SESIÓN · Temporizador          EJERCICIO · Histórico         ENTRENADOR · Clientes
┌───────────────────────┐     ┌───────────────────────┐     ┌───────────────────────┐
│ Suspensión 20mm  3/5  │     │ [foto]  ▶ vídeo       │     │ Clientes  Grupos  Bibl│
│        0:07           │     │ Suspensión 20 mm      │     │ Ana   ████▒ 4/5  💬2  │
│      ◯ COLGAR         │     │ kg ▲      •           │     │ Luis  ██▒▒▒ 2/5  ⚠ RPE│
│ siguiente: descanso 3"│     │    │   •  •           │     │ Grupo Martes (6) 80%  │
│ Marca: [+18] kg       │     │    │ •                │     │ Invitar miembro  +    │
│ RPE: 1 … 10  Nota:___ │     │    └──────── fecha    │     │ Actividad: Ana ✓ Dedos│
└───────────────────────┘     └───────────────────────┘     └───────────────────────┘

ENTRENADOR · Editor de plan (línea de tiempo: Mes | Semestre | Año)
┌──────────────────────────────────────────────────────────────┐
│ Plan «Temporada 2027» · Grupo Martes · empieza 12 ene        │
│ [Base 4s][Fuerza 4s][Potencia 3s][Descarga 1s][Res.Pot 4s] + │
│ Semana tipo de «Fuerza»:  L Dedos máx │ X Gimnasio │ V 4×4   │
│ Retocar semana: 1 2 3 [4]   ·  Personalizar para…  · Asignar │
└──────────────────────────────────────────────────────────────┘
```

## Modelo de datos (migración `20261220100000_entrenamientos.sql`)
- `profiles`: + `is_coach`, `is_self_coached`, `training_consent_at timestamptz`.
- `exercises`:
  - `owner_id`, que es null en la biblioteca base;
  - nombre, categoría (dedos, tirón, empuje, core, piernas, escalada, movilidad, calentamiento), descripción, `photo_path`, `video_url`;
  - `measure` (kg, segundos, reps, grado, libre) e `is_test`.
- `coach_clients`: coach, client y status (invitado, activo o terminado).
- `training_groups` y `training_group_members`.
- `plans`:
  - `owner_id` (el entrenador o uno mismo), nombre y `start_date`;
  - destino: `client_id` o `group_id`, o ninguno si es plantilla;
  - `parent_plan_id` para las personalizaciones.
- `plan_blocks`: plan, posición, nombre, objetivo y semanas.
- `plan_sessions`: bloque, `week` (null = semana tipo; n = retoque de la semana n), día de la semana, tipo, título y notas.
- `session_exercises`, la prescripción en campos:
  - posición y ejercicio;
  - series, reps, `load_kg` o `load_pct` + `test_exercise_id`;
  - trabajo, descanso, descanso entre series y RPE objetivo;
  - rango de grado o `problem_ids`;
  - notas.
- `session_logs`: cliente, sesión, semana, fecha real (sirve para mover la sesión), hecho, RPE y comentario.
- `exercise_logs`: cliente, ejercicio, `session_exercise`, fecha, valor (número o grado), RPE y nota. Los tests salen de aquí.
- `messages`: coach, client, sender, `session_log_id` opcional, cuerpo y `attachments jsonb default '[]'`.
- **RLS y RPCs:**
  - el entrenador lee y escribe datos de un cliente solo con un vínculo `activo`;
  - el cliente lee los planes asignados a él o a sus grupos;
  - los roles se cambian con `set_training_roles` (solo admin, SECURITY DEFINER);
  - las invitaciones van por `invite_client` y `respond_invite`;
  - la biblioteca base se siembra en la migración (~30 ejercicios);
  - se aplican los topes y las restricciones de texto de `20261213100000_endurecer.sql`.

## Código
- `src/lib/training.ts` es lógica pura con tests primero:
  - pasa un plan a días del calendario (semana tipo, retoques y sesiones movidas);
  - calcula la carga en % desde el último test;
  - genera los pasos del temporizador;
  - avisa de dos sesiones de dedos seguidas.
- `src/data/training.ts` es el acceso a Supabase. Lee las listas largas con `src/data/allRows.ts` y los ascensos con `src/data/ascents.ts`.
- En `src/training/*` van las pantallas: presentación, hoy/día, semana, mes, sesión + temporizador, ficha de ejercicio con gráfica, tests máximos, y del entrenador: clientes, grupos, biblioteca, editor de plan y chat. Se reutilizan `Sheet`, `MenuSelect`, la gráfica de `src/profile/Progress` y los estilos de `src/styles.css`.
- Se añade la pestaña en `src/ui/TabBar.tsx` y las rutas `/entreno/*`.
- En Admin → Usuarios se añaden los interruptores Entrenador y Autoentrenamiento.
- Para el chat: Realtime de Supabase con la sesión abierta; sin push.

## Entregas (cada una con tests, verificada en 5190 y con tu OK antes de la siguiente)
1. **Roles, biblioteca, editor de plan y asignación** (individual, grupo y personalizar), y las vistas del cliente por mes, semana y día, más la presentación para quien no entrena.
2. **Sesión del día:** temporizador, registro de marca y RPE, mover sesión, tests máximos, cargas en %, histórico y gráfica.
3. **Panel del entrenador:** cumplimiento, comentarios, chat y feed de actividad.
4. **Enlace con el muro** (bloques por grado o elegidos, y ascensos normales) y casilla de permiso de datos.

## Forma de trabajo
- Rama nueva `feat/entrenamientos` desde `feat/rediseno-recomendada`, en un **worktree aparte** (`../muro-entreno`), para no cambiar la rama de la carpeta que usa la sesión del detector.
- No se toca `entrenamiento/`, `src/lib/detect/` ni `docs/deteccion-presas.md`.
- Tests primero (Vitest y pgTAP `supabase/tests/170-entrenamientos.test.sql`, que cuenta solo filas del fixture).
- La migración se prueba en una transacción revertida. Nada de `db:push` sin tu OK.
- La demo (`dev-demo/fakeSupabase.ts`, ignorado por git) suma las tablas nuevas y los roles `?rol=entrenador` y `?rol=cliente`. `sembrar_copia.py` siembra un entrenador, un grupo, dos clientes y un plan.
- El estilo visual de cada pantalla nueva se elige con bocetos y, si dudas, comparándolos en vivo en 5190.

## Verificación
- `npm test`, `npx tsc -b`, `npm run lint` y `npm run build` en verde.
- pgTAP de entrenamientos: la migración, el fixture y los tests en una transacción revertida contra `muro-dev`. Cubre las RLS: un entrenador no ve a clientes ajenos, un cliente no ve planes ajenos y un visitante no ve nada.
- En 5190 (preview `muro-copia`), recorrer como entrenador: crear plan → asignar a grupo → personalizar. Como cliente: ver mes, semana y día → hacer la sesión con temporizador → apuntar la marca → ver la gráfica. Capturas a escala reducida.
- Al final, prueba en Safari o iPhone del temporizador (sonido, vibración y pantalla encendida) y de las miniaturas de vídeo.

## Fuera de alcance por ahora
Pagos o suscripciones, notificaciones push, fotos y vídeos en el chat, vídeos propios con motion graphics, entrenadores con IA y varios rocódromos (el modelo ya los permite).
