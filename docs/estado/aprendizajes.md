# Aprendizajes de todo el proyecto (resumen, 2026-12-13)

Lo que costó descubrir y no debe repetirse. Cada línea es un hecho comprobado, no una opinión.

## Método de trabajo
- **Antes de código:** investigar, proponer decisiones en tabla, bocetos y, si hay dudas de estilo, prototipos navegables para elegir. Plan escrito en `docs/superpowers/plans/` y aprobado por el usuario antes de programar. Premisa del usuario: «si es complicado, no lo quiero».
- **Entregas pequeñas** con tests primero (Vitest para lógica pura en `src/lib/*`; pgTAP contando solo filas del fixture), verificadas en el navegador y en la copia local.
- **Publicar solo con el OK del usuario.** Repo público: sin nombres, emails ni direcciones de red.
- **Ahorro de tokens:** trabajar en línea; subagentes solo si compensan. Sonnet por defecto, Haiku para lo mecánico, Opus solo para decisiones difíciles tras haber probado Sonnet.

## Pruebas
- La copia local (`muro-copia`, puerto 5190) es el sitio para probar flujos que escriben. `npm run dev` (5173) usa la base real: el 2026-12-02 se publicó una pared de examen desde ahí y la web real cambió de pared activa.
- El navegador integrado no reproduce los fallos de Safari ni de Android. Para imagen, canvas, modelos o rendimiento, pide prueba en el móvil. La lentitud de Android sí se puede reproducir en el ordenador (ver «Rendimiento y limpieza»).
- Módulos que mockean `../data/problems.ts` rompen si importas funciones nuevas de ahí: ponlas en un archivo propio (por eso existe `src/data/variants.ts`) y mockéalo en el test.
- `file://` no ejecuta scripts en el navegador integrado: sirve con `python3 -m http.server`.
- En macOS, `sed -i ''`. `tsc` estricto pide `!` al indexar arrays.

## Base de datos
- Los triggers `guard_*` se ejecutan para varias tablas: un `old.columna` que solo existe en una tabla da error en las demás aunque vaya en un `and` con `tg_table_name`. Anida los `if` (error real del 2026-12-13 con `parent_id`, detectado por `test:db` ya aplicado).
- Los permisos de columnas de `problems` son estrictos (`grant update (…)`): una columna nueva que el cliente deba cambiar necesita una RPC `security definer` (ejemplo: `set_problem_parent`).
- `delete_problem` salta el guard con `muro.admin_delete`; los cambios que no son borrado (por ejemplo, un `on delete set null` que actualiza a otra fila) pasan por el guard y fallan en paredes archivadas si no se prevén.
- Una versión publicada y activa admite insertar paneles y presas; solo las archivadas son de solo lectura.
- `supabase db query` contra la base real pide `--read-only` o `--yes`; `migration repair` también pide `--yes`. En modo agente hay que pedir permiso al usuario para cada uno.

## Detección en iPhone
- Contornos con MobileSAM: el codificador en WebGPU cuelga iOS (pantalla en blanco). Se libera el detector antes y los contornos van por wasm en iOS. La detección con la entrada fija de 2560 px es la que más memoria consume.
- Safari: un panel más estrecho que el recorte del modelo falló solo allí; comprobar siempre en Safari lo que toque imagen.

## Gestos
- Un arrastre desde el borde de la pantalla choca con el gesto de volver atrás del sistema (iPhone: borde izquierdo; Android: derecho). `overscroll-behavior-x: none` evita el de Chrome, pero el del sistema operativo no se puede bloquear desde una web. Por eso el cambio de bloque se hace arrastrando en la tarjeta de abajo y con las flechas.

## Miniaturas
- Cada miniatura de bloque solo dibuja los paneles que existían cuando se creó (columna `panels.created_at`). Así ampliar una pared no cambia las miniaturas viejas.

## Audio en iPhone (2026-12-19)
- Una web no puede mezclar con la música de otra app y a la vez sonar con el interruptor de silencio puesto. `navigator.audioSession.type`: `ambient` (y `transient`) mezclan y obedecen al silencio; `playback` ignora el silencio pero corta Spotify. Decidido: `ambient`. No reabrirlo salvo que se haga app nativa. `navigator.vibrate` no existe en iOS.

## Acceso y correos (Supabase)
- La plantilla de recuperar contraseña compone el enlace con la **Site URL**: tiene que ir **sin barra final**. Con barra salía `//restablecer` y la app abría el muro.
- `/recover` responde 200 aunque el email no exista: para saber si se envió, mirar `auth.users.recovery_sent_at`.
- La Site URL vigente se lee sin entrar al panel: `GET /auth/v1/verify?token=invalid&type=recovery` redirige a ella (tarda unos segundos tras guardar).

## Publicar
- Dos workflows manuales desde `main` (`deploy-cloudflare.yml`, `deploy.yml`); GitHub Pages rechaza otras ramas. Cloudflare redirige `*.html` a la ruta sin extensión: comprobar con `curl -L`.
- `supabase db push` necesita `--remote` (sin él intenta una base local) y conviene antes `--dry-run` para ver que solo sube lo tuyo.

## Privacidad
- El permiso de uso anónimo se guarda con dos fechas (`training_consent_at`, `training_consent_asked_at`); cualquier análisis futuro debe filtrar por la primera y excluir dolores, lesiones, peso, altura, edad, comentarios y mensajes (es lo que promete `public/privacidad.html`). Los planes de un entrenador sin permiso quedan fuera.
- Un archivo de pruebas existente no se sobrescribe: mirar si existe antes de crear `X.test.tsx` (pasó con `Timer.test.tsx`; se vio porque bajó el recuento).

## Rediseño (2026-12-19 a 2026-12-21)
- Maqueta primero y app idéntica a ella: las reglas están en `docs/identidad-visual.md`. Entregar pantallas distintas a lo pactado obligó a rehacer y redesplegar varias veces.
- Una función que solo aparece «cuando haya datos» parece rota: la gráfica de progreso exigía tres meses y nadie los tenía. Con pocos datos se enseña igual o se explica.
- Ensayo antes de tocar la base real: todas las migraciones pendientes y el SQL de datos dentro de `begin; … rollback;`, y comprobar que no quedó nada. Antes, buscar datos que rompan un índice único (apodos repetidos).
- Para aplicar a `muro-dev` desde una rama que no está enlazada a ella: copiar `supabase/` (con `config.jsonc` y `templates/`) y el `.temp` de la carpeta enlazada a una carpeta temporal, y usar la CLI ya instalada en `node_modules/.bin` (`db push --linked --dry-run` primero). `npx` sin instalar falla por falta de sesión.
- `scripts/test-db.mjs` corre cada fichero por separado; juntarlos en una consulta choca por funciones auxiliares repetidas.
- Lo publicado se comprueba en el código que sirve la web, no solo con el estado del workflow (puede quedarse en cola varios minutos).

## Publicar por pasos y cerrar datos (2026-12-23)
- Lo que añade a la base va antes que la app; lo que cierra o quita, después. Mientras tanto la app entiende los dos modos (`PGRST202` = la función aún no existe).
- Al cerrar un almacén público, los enlaces fijos siguen vivos en la red de reparto hasta que caduca su copia (una hora). Probar con `?v=<número>`.
- Comprobar permisos por tipo de persona en una transacción deshecha: `set_config('request.jwt.claims', …)` + `set local role authenticated`.
- `select('*')` sobre una tabla con permisos por columna falla entero: las versiones antiguas de la app dejan de cargar el perfil.
- Al ofrecer una publicación, decir ya qué cambia en la base real y qué deja de funcionar: así basta un solo permiso.

## Pantallas (2026-12-23)
- Maqueta dibujada con el CSS real sobre una captura de la app: construirla después es casi copiar, y coincide a la primera.
- Nombres de clase comunes (`.steps`, `.stepper`) chocan entre pantallas: buscar antes de crear.
- Si un botón se muda de pantalla, sus pruebas se mudan con él.
- Un elemento con brillo propio lleva el brillo como hijo suyo, no en el fondo de la pantalla: así se mueven juntos.

## Publicar con varios carriles a la vez (2026-12-23)
- Mirar `lista` otra vez justo antes de `aplica`: en diez minutos otro carril aplicó su migración y subió a `main`. El aviso «Remote migration versions not found» es buena señal: no se ha aplicado nada; se hace `git rebase origin/main` y se repite. Nunca `migration repair`.
- Tras un conflicto a mitad de un rebase, las pruebas no valen: se repiten con el árbol completo.
- Antes de comparar con la maqueta, recorrer el camino entero en la copia local con un guion (pedir, revisar, aprobar, entrar): sacó dos fallos que las pruebas sueltas no veían.
- Lo que promete un texto de la pantalla («no lo ve nadie más») se comprueba en la base.

## Figura 3D (2026-12-23)
- El móvil solo reproduce movimientos ya calculados. Calcularlos en vivo costaba hasta 12 ms por fotograma en un ordenador.
- Medir no basta: con todas las medidas en verde había manos lejos de su apoyo y cuerpos flotando. Mirar fotogramas seguidos y medir también lo que falta para tocar.
- El arrastre lateral es para girar la figura; la hoja solo se arrastra en vertical.

## Rendimiento y limpieza (2026-12-24)
- Para ver en el ordenador la lentitud de un Android: Chromium con `--use-angle=swiftshader` (pinta sin tarjeta gráfica), CPU 4 veces más lenta y densidad 2,6. Con tarjeta gráfica todo va a 60 fps y no se ve nada.
- Mover un elemento con `transform` sin capa propia lo repinta entero en cada fotograma. `will-change` solo mientras se mueve: fijo, se ve borroso al ampliar.
- Una clase puede formarse por partes (`role-${r}`): buscar el nombre entero no la encuentra. Antes de borrar estilos, mirar los prefijos y leer la lista a mano.
- Dos ramas abiertas pueden coger el mismo número de migración, y la segunda se saltaría sin avisar. Mirar `git ls-tree` de todas las ramas antes de numerar.
- Los recorridos enteros con un guion (crear, publicar, sustituir, entrar como cada persona) sacaron seis fallos que no veía ninguna prueba suelta.
