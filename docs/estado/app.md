# Carril: App general (bloques, muro, administración, comunidad)

Rama `carril/app`, carpeta `../muro-app-general`. Actualizado: 2026-12-25.

El rediseño está **publicado** (`main`, `muro-dev` y Cloudflare). La rama `rediseno` (carpeta `../muro-rediseno`) sigue enlazada a la base de pruebas `spraywall-pruebas` y su vista previa es `https://rediseno.spraywall-3sg.pages.dev`: sirve para probar lo siguiente antes de publicarlo.

## Estado
La app principal lleva todo lo de abajo marcado como publicado (`7779f7e`, 2026-12-25). Migraciones de este carril aplicadas en `muro-dev` hasta `20270121120000_codigo_con_enlace.sql`; en la base de pruebas, de `20270120100000` a `20270121120000` solo se han ensayado, sin aplicar. GitHub Pages se quedó con la versión del 19 por decisión del usuario: allí ya no cargan ni las fotos ni los perfiles, aunque el aviso de mudanza sí sale. Se apaga el 2026-12-26.

## Publicado (2026-12-25, `7779f7e`): el código se pide también con un enlace
Migración `20270121120000_codigo_con_enlace.sql` (aplicada en `muro-dev`; en la base de pruebas solo ensayada) y pruebas en `350-pedir-codigo.test.sql`. Decisión del usuario: mientras «Pedir código» esté encendido, **ninguna alta entra sin el código**, tampoco con un enlace de invitación ni con Google.
- **Qué fallaba:** `accept_app_invite` y `accept_site_invite` creaban la cuenta sin mirar `code_required()`. Daba igual entrar con email o con Google.
- **Ahora** `join_group` y las dos funciones de los enlaces comparten `private.spend_invite_code`: gasta el código, cuenta los fallos y espera a los cinco por hora. Las de los enlaces reciben `code`; con un código erróneo devuelven vacío y el enlace no se pierde.
- **Quien ya tiene cuenta** acepta un enlace sin volver a poner el código.
- **El código es de un solo uso:** cambia con cada alta, así que cada persona invitada necesita el suyo.
- **Las versiones abiertas de antes** no pueden crear cuentas con enlace hasta cerrar y abrir la app.
- **Sin probar:** una entrada real con Google y en iPhone.

## Publicado (2026-12-24, `fad76d4`): invitar a la app desde el Perfil
Migración `20270120140000_invitar_a_la_app.sql` (aplicada en `muro-dev`) y prueba `530-invitar-a-la-app.test.sql`.
- **Icono de invitar** en la cabecera del Perfil (`InviteSheet.tsx`). Lo ven todos los que tienen cuenta, también con «Pedir código» encendido (publicado el 2026-12-25, `f13ad6b`; `20270121110000_invitar_todos.sql` aplicada en `muro-dev`). Quien abre el enlace puede «Ver la app sin cuenta»; el enlace se guarda para cuando cree la cuenta. El principal y quien lleva un rocódromo eligen antes si invitan a la app (sin ninguna pared) o a un rocódromo (con buscador y lista; con las paredes montadas al aceptar; sin cuenta se ve la app pero no sus paredes privadas, y quien ya la tiene también entra). Si quien invitó deja de llevarlo, el enlace muere. El enlace enseña una tarjeta con imagen (`public/tarjeta.jpg`, etiquetas `og:` de `index.html`), la misma para toda la app.
- **Enlace de una persona**, válido 7 días. En la base solo se guarda su huella, no el enlace.
- **Con el cobro apagado** toda cuenta nueva entra con la Básica, venga con enlace, con código o sin nada, y nadie elige.
- **Con el cobro encendido:** `profiles.choose_plan` y `/elegir-cuenta`, obligatoria hasta elegir; se retoma si se cierra la app.
- **Gestionar un rocódromo:** `manage_requests`, con `request_site_management`, `withdraw_manage_request`, `answer_manage_request` y `seen_manage_request`. Solo se pide con el cobro encendido. Contesta quien lleva ese sitio (`private.answers_for`) o el principal; ser administrador general a secas no basta, porque aceptar activa una suscripción.
- **El enlace se pide al abrir la hoja**: en iPhone, copiar y compartir fallan si hay una espera después del toque.
- **Enlaces:** WhatsApp, Email, Gmail (`googlegmail:///co` en iPhone, web en el resto) y «Más» (`navigator.share`, oculto si no existe).
- **Sin probar en iPhone**, sobre todo el botón de Gmail.

## Publicado (2026-12-24, `fad76d4`): quién lleva cada rocódromo y cuentas de pago
Migraciones `20270120120000_quien_lo_lleva.sql` y `20270120130000_cuentas_de_pago.sql`, aplicadas en `muro-dev`.
- **El administrador principal elige quién lleva cada rocódromo**, una o varias personas, al aprobar la solicitud y después en la carpeta del sitio (`ManagersSheet`): marcar suma, desmarcar quita. Siempre queda alguien. Quien lo deja conserva su suscripción.
- **De entrada** lo lleva el principal; quien lo pide, solo si ya es administrador (`is_admin` o plan `sitio`) y no ha dicho que no. La misma regla está en la base (`approve_site_request` sin `managers`) para las versiones de la app que sigan abiertas.
- **Para gestionarlo hace falta el plan `sitio`:** se activa en la misma hoja; si se deja apagado, la carpeta avisa. Un administrador no lo necesita.
- **`change_site_admins` recibe quién entra y quién sale**, no la lista entera: así no se borra a quien acepta un enlace mientras tanto. El enlace de invitación **suma**, no sustituye.
- **«Activar cuentas de pago»** (`/admin`, solo el principal, apagado): enciende a la vez «Quiero este plan» (Mi cuenta y aviso al pedir un rocódromo), los planes pedidos en «Por hacer» y todo lo de «Cobrar» en Usuarios. Apagado no se ve nada de eso. En la app, siempre a través de `usePaid()` (`null` = apagado); lo pedido está en `plan_requests` y se borra solo al activar el plan. **No hay pasarela de pago ni precios:** nadie paga nada dentro de la app.
- **Comparado con la maqueta** a 390 px (claro y oscuro) y 320 px: iguales las 11 pantallas, salvo el botón «Quiero este plan», que en la maqueta era «Entendido». Sin probar en iPhone.
- **Sin aviso** a quien empieza a llevar un rocódromo: lo ve al entrar en la app.

## Publicado (2026-12-24, `fad76d4`): pedir varios rocódromos
Maqueta aprobada por el usuario. Migración `20270120110000_varias_solicitudes.sql`, aplicada en `muro-dev`.
- **Quien tenga la Básica pide los que quiera** y cada solicitud va por su cuenta: `/mi-rocodromo` es la lista, `/nuevo` el formulario y `/:id` una solicitud (o el sitio que se lleva por invitación y al que le falta la suscripción). Topes: 20 al día por persona, 12 archivos por solicitud y 150 fotos al día.
- **Quién lo lleva:** ver el apartado de arriba. La pregunta «¿Lo llevas tú?» se mira al aprobar, no al enviar: apagarla vale también para las que ya esperan.
- **El interruptor** está en el Perfil del principal, bajo «Administración», y nace apagado.
- **Miniatura** de la lista dentro de la solicitud (`site_requests.thumb`, menos de 16.000 caracteres), para no descargar las fotos enteras. Es la primera foto enviada: si se cambia esa foto, la miniatura no cambia.
- **«Por hacer»** enseña tres y «Ver N más».
- **Comparada con la maqueta** a 390 px en claro y oscuro: iguales las 12 pantallas; en la lista solo cambia la nitidez de las miniaturas. Revisada también a 320 px. Sin probar en iPhone.
- **Sin aviso** cuando dos personas piden el mismo rocódromo: se ve al revisar.

## Publicado (2026-12-24, `fad76d4`): arreglos de la revisión del 23
Los tres primeros ya están publicados (`6333d01`, con `20270115150000_ascensiones_sin_cambios.sql` aplicada en `muro-dev`): abrir sin cobertura con el acceso caducado, cerrar sesión sin red y no mover ascensiones. El resto, publicado esa noche:
- **Sin cobertura:** lo que la base rechaza al enviarlo se guarda con su nombre hasta que la persona lo lee (`pendingQueue.ts`, `OfflineBanner`). Con la memoria llena, cede la copia de lectura.
- **Quien lleva un rocódromo** borra bloques de sus paredes y, desde el mapa, entra en su carpeta si aún no tiene paredes.
- **Hacer pública o privada** una pared publicada pregunta antes. «Personas» sale con cualquier pared privada publicada.
- **Hojas y foto ampliada** llevan el foco dentro y lo devuelven al cerrarse (`useFocusBack.ts`).
- **Al borrar una cuenta** (`20270120100000_cuentas_borradas.sql`) se va su sitio pendiente sin paredes, y «Borrar fotos sin usar» encuentra lo que dejó en `chat-media`, `exercise-photos` y `site-requests` (`left_behind_files()`, solo el principal).
- **Avisos de la base:** `dbMessage.ts` solo enseña los que escribimos nosotros; usarlo en vez de `error.message`.
- **Medidas a 320, 360 y 390 px, claro y oscuro:** etiquetas pequeñas por encima de 4,5 de contraste; estrellas de 44 px (41 a 320); la barra de Usuarios baja los dos botones juntos si no cabe.

## Publicado (2026-12-24): ensayo general, Android y limpieza
En la base real: `20270117100000_sustituir_pared.sql`, `20270117110000_bloque_de_pared_sustituida.sql` y `20270117120000_identificador_de_pared.sql` (el identificador de una pared lo pone la base, no quien la crea; pruebas en `480-ataques-administrador`). **Falta que alguien pruebe Crear en un Android de verdad.**
- **Cambio de muro.** «+ Pared nueva» copiaba el público/privado del **sitio**, no el de la pared activa: con la pared pública y el sitio privado, la nueva nacía privada y nadie la veía sin código. Ahora la nueva empieza como la activa, se avisa si cambia quién la ve, y entre privadas pasan los accesos y vale el cartel ya impreso (`private.replace_walls`). Ya no hace falta elegir «Público» antes.
- **Bloque marcado en la pared recién sustituida:** el mensaje dice que el muro ha cambiado.
- **Alta de un rocódromo:** «Montar la pared» retoma la pared vacía que quedó a medias en vez de crear otra; el cartel ya no dice que el código cambia; un muro recién estrenado ofrece «Crear uno»; un bloque de una pared antigua dice que es solo para consultar.
- **Probado:** los dos recorridos enteros en la copia local (490 presas detectadas con foto real) y en la base de pruebas (`450-cambio-de-muro`, `460-alta-completa`). Sin probar: entrar con contraseña y subir las fotos contra un servidor real.
- **Android:** ver «Rendimiento al marcar presas».
- **Limpieza:** 133 clases CSS y seis funciones sin uso, y el respaldo sin `my_profile()`. 71 pantallas comparadas antes y después: iguales.

## Tipos de cuenta: lo que decide qué puede hacer cada uno (publicado el 2026-12-24)
Decisión del usuario; sustituye a lo dicho antes sobre los socios. Los permisos dependen solo del tipo de cuenta: **un rocódromo no acepta a nadie ni da la Básica**, y el código de la pared solo abre la pared.
Mientras el cobro esté apagado, las cuentas sin código también nacen con la Básica.

| Cuenta | Puede | Dónde está |
|---|---|---|
| Sin cuenta | Poner o escanear el código; sale «Te falta la cuenta» y el código se guarda para después | `GuestMap`; `/rocodromo?codigo=` sin sesión enseña el mismo aviso |
| Gratuita | Entrar en una pared privada con su código y apuntar «¡Hecho!» en cualquiera que vea | `redeem_wall_code` ya no pide la Básica; `guard_plan` ya no mira las ascensiones |
| Básica | Además, crear bloques, salir en Comunidad y guardar favoritos | `guard_plan` en `problems`; campo calculado `ascents.unranked` |
| Administrador | Pedir su rocódromo, montar y gestionar sus paredes | Igual que antes |

- **Base:** `20270117130000_tipos_de_cuenta.sql`, aplicada en `muro-dev`; pruebas en `470-tipos-de-cuenta.test.sql`. Al publicarla, las 10 personas con cuenta tenían plan: a nadie le cambió nada.
- **`unranked`** es verdadero para quien no tiene la Básica o ha apagado «Salir en el ranking». Esas ascensiones no dan puntos, puesto ni corona ni salen en «Lo último»; sí cuentan como repetición y salen en la ficha del bloque. Al pasar a la Básica, lo ya apuntado cuenta.
- **Lo que ve la gratuita de los demás:** quién ha hecho los bloques de las paredes que ha abierto con código, no lo de otras.
- **El código escrito sin cuenta no se comprueba**: decir si vale serviría para probar códigos sin límite.
- **Con «Pedir código» encendido nadie puede abrir una cuenta gratuita** (el alta pide invitación, y la invitación da la Básica). Lo apaga el principal en Administración.
- Las tres maquetas de socios quedan descartadas.

## Publicado (2026-12-24): la guía por pantallas
Plan: `docs/superpowers/plans/2026-12-23-guia-por-pantallas.md`. **Falta que el usuario la pruebe en iPhone.**
- **Qué es:** la primera vez que alguien con cuenta entra en Bloques, Crear, Comunidad, Perfil, Entreno (como deportista y como entrenador) o la carpeta de su rocódromo, la app ilumina sus botones uno a uno. 22 avisos; textos y a qué apuntan, en `src/lib/guide.ts`.
- **Para añadir un aviso:** una entrada en `GUIDE` con un `id` nuevo y un `data-guia` en el botón. Quien ya vio los demás verá solo ese. No cambiar un `id`: volvería a salir a todos.
- **Cuándo sale** (`src/ui/Guide.tsx`): con la pantalla quieta, con cobertura y sin nada más abierto. Un botón que no está no se explica; su aviso espera a otra visita.
- **Lo visto** va en `profiles.guides_seen` (`20270116100000_guia.sql`). «Ver la guía otra vez», en Perfil, lo vacía.
- **Sustituye** a la hoja «Cómo crear un bloque».
- **Comparada con la maqueta:** a 390 px, 21 de 22 avisos iguales. El de «Lee el bloque» rodea el bloque entero, y la maqueta cortaba el pie de la salida. A 320 px la app sube la página para no tapar lo que explica, y la maqueta lo tapaba.
- **Pendiente menor:** en una pantalla de 320 × 568 con la letra al máximo, el aviso de «Prepárame un plan» tapa casi todo el botón. Sin probar en iPhone.

## Publicado (2026-12-23, tercera tanda): administrador de sitio
Plan: `docs/superpowers/plans/2026-12-23-administrador-de-sitio.md`. **Falta que el usuario lo pruebe con cuentas reales y en iPhone.**
- **Dos carriles separados:** llevar un rocódromo (`site_admins`) y tener la suscripción «Administrador de sitio» (`subscriptions.plans`). Para gestionar hacen falta los dos (`private.manages_site`, `manages_wall`, `manages_panel`, `manages_photo`); el administrador general puede siempre.
- **Pedirlo desde Perfil** (`/mi-rocodromo`, `src/sites/`): nombre, mapa y de 1 a 6 fotos, que se redibujan sin datos de la cámara (`requestPhoto.ts`) y van al bucket privado `site-requests`. El id nace en el móvil: reenviar no duplica.
- **Revisarlo** (`/admin/solicitudes/:id`, solo el principal): ampliar fotos, pedir otras marcando cuál y qué le pasa, rechazar con motivo, aprobar, y «Montar la pared con estas fotos», que abre el asistente de siempre.
- **Invitar con un enlace** (carpeta del sitio → «Quién lo lleva»): una persona, 7 días. En la base solo se guarda su huella (`site_invites`). `/llevar-rocodromo#…` crea la cuenta sin pedir el código del grupo.
- **Su carpeta** (`/admin/paredes/:id`): paredes, códigos y carteles, y «Personas» (nombre, paredes y desde cuándo; nunca grados ni email), con «Quitar».
- **Un sitio aprobado sin paredes publicadas** solo lo ven quien lo lleva y el administrador (`20270115130000`).
- **Pendiente menor:** no hay lista de enlaces pendientes para anularlos (caducan solos).

## Publicado (2026-12-23, segunda tanda)
- **«¡Hecho!» sin cobertura:** `src/data/pendingAscents.ts` lo guarda en el móvil (por cuenta) y lo envía al volver la red; el id nace en el móvil para que no se duplique. Avisa `OfflineBanner`.
- **«¡Hecho!» a pantalla completa** (maqueta 3): `AscentSheet.tsx` con `Sheet full`; intentos y nota obligatorios; al guardar enseña puntos, puesto y corona (`doneResult.ts`). `onSaved` se llama al guardar y `onClose` al cerrar.
- **Información del bloque por apartados** (maqueta 1): `ProblemDetailPage.tsx`, con «Guardar» junto a «¡Hecho!» y una fila por persona.
- **Tarjeta del bloque** (opción A): nivel grande sin recuadro, todo centrado, datos en una línea, flechas anchas (`.k-arrow`) y sin corazón. El nombre largo se corta con puntos suspensivos.
- **Fotos de paredes privadas:** el bucket `wall-photos` deja de ser público (`20270114100000`); la app pide enlaces firmados de 24 h (`signPhotos`).
- **Despedida del muro:** último día **opcional** (`wall_versions.ends_on`, `20270114090000`) en Paredes → ⋯; aviso en Comunidad dos semanas antes y dos después, página `/despedida/:id`. No apaga la pared.
- **Detalles de la revisión:** confirmaciones en hoja propia (`src/ui/ask.ts`; no usar `window.confirm`), datos internos del perfil ajeno cerrados (`20270114110000`, `my_profile()` y `client_levels()`), tamaños de letra y redondeos unificados, pestañas naranjas también en Entreno.
- **Figura 3D de Entreno** y 84 ejercicios nuevos: ver `personaje-3d.md`.
- **Probado por el usuario** el 2026-12-23, sin fallos.
- **Descartado por ahora:** novedades al abrir, «lo estoy probando», «¿qué hago hoy?», trucos por bloque y sesión en grupo.
- Sin hacer: el límite de intentos de contraseña sigue siendo el de Supabase (el gancho para uno propio es de planes superiores).

## Publicado (2026-12-19)
- Contraseña provisional del admin: sale `/restablecer` (dos campos) y al guardar se va al muro.
- Permiso de datos del entreno: banner la primera vez en Entreno; el interruptor sigue en Perfil. Migración `20261227100000` (`training_consent_asked_at`) **ya aplicada** en `muro-dev`.
- El entrenador también ve el banner; la política de privacidad explica el entreno (falta revisión legal).
- Audio del entreno en modo `ambient`: se mezcla con Spotify; con el iPhone en silencio no suena (decisión del usuario tras probar `playback`, que cortaba la música).
- Site URL de Supabase cambiada a la dirección de Cloudflare.

## Hecho en la última tanda (2026-12-13)
- **Descripción del bloque:** la caja del editor pasa de 2 a 6 filas.
- **Gestos:** se quitaron las tiras de borde. Se cambia de bloque arrastrando en la tarjeta de abajo (ya existía) o con las flechas. `overscroll-behavior-x: none` en `html` y `body`.
- **Ampliar pared:** en Admin → Paredes, la pared actual publicada tiene «Añadir caras» y «Colocar paneles». La base ya permitía insertar paneles en una versión activa.
- **Miniaturas:** `panels.created_at` (migración `20261226110000`); `ProblemThumb` recibe `since` y solo dibuja paneles anteriores a la creación del bloque. Los paneles actuales cuentan como originales.
- **Variantes (opción B):** `problems.parent_id`, RPC `set_problem_parent` (autor o admin; misma pared; una variante no tiene variantes). «Crear variante» en el detalle (`/bloques/nuevo?variante=ID` parte de las presas y el grado del padre). La lista agrupa las variantes bajo su padre (`withVariantsUnder`). Cada variante puntúa aparte. Al borrar un bloque con variantes se elige: dejarlas como bloques separados (lo que hace la base) o borrarlas también. Datos en `src/data/variants.ts`. Test de base `supabase/tests/230-variantes.test.sql`.

## Rendimiento al marcar presas (2026-12-13)
Medido en Chromium con la CPU 6 veces más lenta (el editor con 474 presas): cada toque tardaba ~550 ms (~100 ms a velocidad normal) y era casi todo React rehaciendo las ~470 presas, no el dibujo. Máscaras, `backdrop-filter`, `non-scaling-stroke`, foco y fotos **no** cambian nada en esa prueba (se apagaron uno a uno). Arreglo: `HoldShapeView` y `HoldItem` (en `WallViewer`) con `memo`. Resultado: ~160 ms (~33 ms normal), sin tareas largas. Medido contra el servidor de desarrollo, que exagera; sigue sin comprobarse en un Android real.
**Zoom y arrastre en el creador** (lo que vio el usuario): Chromium de escritorio no reproduce la lentitud (60 fps en todo), pero apagando piezas una a una, solo los 474 contornos grises de las presas sin marcar cambiaban el trabajo de capas y rasterizado (×4). El creador es la única pantalla que los dibuja todos (`showAllHolds`). Ahora van juntos en un `<path>` por panel (`NeutralHolds` en `HoldShape.tsx`): 1.561 → 21 nodos SVG, capas ~90 → ~19 ms, rasterizado ~16 → ~4 ms durante el gesto. Las presas marcadas, sugeridas, finas o arrastradas siguen siendo elementos propios.
**Android (2026-12-24, rama `rediseno`):** la lentitud se reproduce en el ordenador pintando sin tarjeta gráfica (receta en `aprendizajes.md`). La causa: el muro no tenía capa propia, así que cada fotograma de un gesto lo volvía a pintar entero, y cada toque repintaba las 474 presas grises. Las fotos grandes no eran. Arreglo: `.wall-content.moving` con `will-change` solo mientras se mueve y solo fuera de iPhone; las presas grises van por zonas de 500 px (`NeutralHolds`), y la máscara de cada presa marcada mide lo que ella.

| Crear, 412 px, CPU 4× | Antes | Ahora |
|---|---|---|
| Pellizco: trabajo de pintar | 99.600 ms | 3.610 ms |
| Pellizco: fotogramas tarde | 40 de 102 | 0 |
| Arrastre: trabajo de pintar | 86.214 ms | 4.621 ms |
| Seis toques | 13.955 ms | ~6.500 ms |

En Bloques, de 51.500 a ~11.000 ms; lo que queda es el difuminado de la cabecera y la tarjeta. Repetido al unir el primer toque que acerca y el doble toque: como mucho 1 fotograma tarde de unos 110 en cada gesto. **Falta confirmarlo en un Android de verdad.**

## Pendiente
- **26-12:** apagar GitHub Pages (Settings → Pages), quitar el aviso de mudanza (`src/ui/MudanzaAviso.tsx`) y `deploy.yml`.
- **Tipos de cuenta:** publicado; falta probar con un móvil un alta gratuita desde el cartel (hay que apagar antes «Pedir código»).
- **Probar en iPhone con cuentas reales:** gestos y cierre de la ficha, hojas, mapa, favoritos, sitios bloqueados, alta con código, pared pública/privada y gráfica de progreso.
- La política de privacidad no la ha revisado nadie con conocimientos legales; la app no comprueba la edad.
1. **Android:** arreglado y publicado según las medidas de arriba; falta que alguien lo pruebe en un Android de verdad.
2. **Insignias** «25 bloques» y «5 en un día» solo existen en la copia 5190; en la base real están las 4 de siempre.

## Auditoría del 2026-12-04: hallazgos medios (revisado 2026-12-13)
1. Límite global de códigos falsos: **cerrado** (2026-12-20). Se queda en 5 fallos por persona y 100 en total por hora (`20261218100000`). El usuario acepta que agotar el tope común bloquee las altas durante una hora. Desde `20270105100000` se avisa desde el tercer fallo y la hora cuenta desde el quinto; al entrar con contraseña, mismo aviso y bloqueo solo en el navegador (`src/auth/tries.ts`; en servidor pide el plan Teams).
2. `reset_password` solo para el principal: **resuelto** (`20261218110000`).
3. Mala conexión y «Unirse»: **resuelto** (`AuthProvider` conserva el perfil y marca `profileFailed`).
4. Miniaturas pesadas: **resuelto** (`thumbImage.ts`, copia de 1024 px). Falta medir en Android (punto 1).
- `20261226110000_paneles_fecha.sql` **aplicada** en `muro-dev` (comprobado con `migration list --remote`, 2026-12-13: local y remoto coinciden hasta `20261226130000`).

## Cómo arrancar y probar
`export PATH="$HOME/.local/node/bin:$PATH"`. `npm test`, `npx tsc -b`, `npm run lint`, `npm run build`. Base: `npm run test:db`. La carpeta está enlazada a `muro-dev` (`supabase link`).

## Decisiones del usuario que no se revierten
- Texto en español. Repo público sin datos personales.
- Variantes como bloques hijos (opción B), cada una puntúa aparte.
- Miniaturas conservan la pared de cuando se hizo el bloque.
- Gestos de borde fuera; solo tarjeta y flechas.

### Bloque «sitios, códigos y acceso» (2026-12-19, solo en la base de pruebas)
- Migraciones `20261229`–`20261231`: grupos y alta de sitios con revisión, varias paredes activas, código por pared privada (`redeem_wall_code`), cuentas Gratis (`open_account`) y visitantes que solo usan `guest_sample`.
- **Ojo al pasar a `muro-dev`:** van juntas con su código (la app publicada de hoy deja de enseñar bloques a visitantes). Cada pared nueva de un sitio privado pide su código también a quien ya estaba.
- Sin hacer: cartel con QR, leer el QR con la cámara, «Sitio actual» sincronizado entre dispositivos. Las fotos del Storage siguen accesibles a quien tenga su dirección.


## Bloque «comunidad, perfil y detalle» (2026-12-19, rama `rediseno`, en la vista previa)
- Comunidad en una pantalla, filtrada por el sitio actual; una sola fórmula de puntos (ranking, retos, insignias). Sin migraciones.
- Perfil nuevo («Salir en el ranking» vive aquí); detalle del bloque con menú «⋯», rey explicado y reglas como pastillas; `ui/BackLink`; borrar una ascensión se puede deshacer durante 6 s.
- Sin hacer de las fases 6–7: hojas que nacen de su botón, aviso «a un 5 del podio», recuento de votos del grado. Sin probar en iPhone.

### Datos de prueba e invitados (2026-12-20, rama `rediseno`)
- Sin cuenta, `/` enseña la pared del primer sitio (`guest_wall`, migración `20270101100000`, aplicada solo en pruebas). No pide ubicación.
- Sin sitio elegido, un sitio privado va antes que uno público (`siteWalls`).
- La ubicación de un sitio se guarda desde Administración → Paredes.
- Datos inventados en pruebas: `python3 dev-demo/sembrar_pruebas.py` genera el SQL (repetible; comprueba que la carpeta esté enlazada a `spraywall-pruebas`).
- 2026-12-20: sin cuenta, `/` es la misma pantalla de bloque (`HomePage guest`), con su ficha; `guest_wall` devuelve el bloque entero (`20270101110000`, solo en pruebas). Se ha quitado la geolocalización (botones y permiso): los sitios se eligen de la lista o el mapa; las coordenadas solo se ponen al crear el sitio.
- 2026-12-20: hechos los pendientes menores: aviso de podio en Comunidad, votos en «Grado de la gente», cartel imprimible con QR (`/admin/paredes/cartel/:id`, dependencia `qrcode-generator`; el QR abre `/rocodromo?codigo=`), zonas táctiles de 44 px y contraste en claro. Sin hacer: fase 8 (administrador de sitio y socios) y la animación de hojas que nacen de su botón.

## Repaso pestaña a pestaña contra las maquetas (2026-12-20, rama `rediseno`)
- Entrenador: pestaña «Hoy» nueva (`CoachHome.tsx`, cálculo en `lib/coachBoard.ts`), Clientes con filtros y selección, Grupos, ficha, Planes, editor de plan y Ejercicios. Los avisos quitados con ✓ se guardan solo en el móvil.
- Perfil: «Grado máximo» y «Bloques»; el lápiz de «Plan» sale también a quien además entrena.
- Quedan distintos a propósito: interruptor «Mi entreno / Mis clientes», sin precios ni cobro, y el cuestionario sigue por apartados (son unas 40 preguntas).

## Sin cuenta: elegir sitio en el mapa (2026-12-20, rama `rediseno`, en la vista previa)
- Quien entra sin cuenta y sin sitio elegido ve «¿Dónde escalamos hoy?» con el mapa y la lista de sitios públicos aprobados (`GuestMap.tsx`); al elegir uno ve su muestra de 6 bloques (`guest_site_wall`, migración `20270106100000`, aplicada solo a `spraywall-pruebas`). El sitio se recuerda en el móvil y el nombre arriba vuelve al mapa.
- Ya no se enseña el sitio del grupo sin cuenta, salvo que se marque público. `guest_wall` y `guest_sample` quedan sin uso en la app.
- «Atrás» cierra las hojas abiertas, y en una sesión de entreno a medias pregunta antes de salir.

## Sin cuenta: vistas previas y ventana de crear cuenta (2026-12-20)
- En Crear, Comunidad, Entreno y Perfil, quien no tiene cuenta ve una muestra de la pantalla (`src/auth/GuestPreview.tsx`, sin fotos ni datos reales) y el botón «Crear cuenta». Se activa con `<RequireMember preview="...">` en `routes.tsx`; el resto de rutas de miembros siguen mandando a `/login?volver=…`.
- «Crear cuenta» y «Ya tengo cuenta» abren una `Sheet` con X (`x`) encima de la misma pantalla, con el mismo flujo que `/login` (`AuthFlow` en `LoginPage.tsx`, con `embedded`). Al entrar se queda en esa pantalla.
- La ficha del bloque (`ProblemCard`) se abre arrastrando su cabecera y, abierta, se cierra arrastrando hacia abajo desde cualquier punto, siempre que lo que se desplaza por dentro (filtros, lista) esté arriba del todo al empezar; si no, ese arrastre solo sube la lista.

## Elegir sitio con cuenta: el mismo mapa que sin cuenta (2026-12-21)
- `/rocodromo` usa `src/problems/SitesMap.tsx`, el mismo «¿Dónde escalamos hoy?» que ve quien no tiene cuenta (`GuestMap`). Cambia el bloque naranja de abajo: «Tengo un código».
- Botón «♥ Favoritos» encima de las fichas (sin nada marcado salen todos los sitios); corazón arriba a la derecha de cada ficha. Tabla `favorite_sites` (migración `20270108100000`, aplicada solo a la base de pruebas; test en `supabase/tests/330-sitios-favoritos.test.sql`).
- Privados sin abrir: ficha y pin en gris; al tocarlos no entra, sale la hoja «te está esperando» con «Ya tengo el código».
- Cada ficha dice «N paredes · M bloques», contando solo las paredes activas.
- Fotos del muro en las fichas sin cuenta: migración `20270107100000` (`guest_site_photos`), también solo en pruebas.
- Pendiente: aplicar `20270107` y `20270108` a `muro-dev` junto con las demás cuando se pase a la app real. CSS viejo de `.site-card`/`.active-site` ya sin uso.
- Sin cuenta también se ven los sitios privados, bloqueados (RPC `guest_locked_sites`, migración `20270109100000`, solo en pruebas; solo nombre, tipo y lugar). Los favoritos (corazón y botón) son solo para la cuenta Básica.

## Paredes públicas y privadas dentro de un sitio (2026-12-21)
- La privacidad pasa de sitio a **pared**: `wall_versions.is_private` (migración `20270110100000`, aplicada solo en pruebas; las paredes heredan lo que era su sitio, las nuevas nacen privadas). Un sitio puede tener de las dos.
- Admin → sitio: el selector «Público / Privado» de arriba filtra qué paredes se ven; la privacidad de una pared se cambia en sus opciones (⋯ → «Hacer pública/privada»). Una pared nueva nace con lo que esté elegido arriba. `sites.is_private` queda solo como valor inicial al crear el sitio y para la etiqueta de un sitio sin paredes.
- Sin cuenta: un sitio sale bloqueado solo si tiene paredes privadas activas y ninguna pública; con alguna pública, enseña esa.
- Para la base real: tras las migraciones, `dev-demo/sitio-real.sql` (ignorado por git) pone al sitio del grupo su nombre real, lo deja privado y lo coloca en el mapa.
- `test_200_registro_y_chat` (adjuntos) falla en pruebas desde antes de esto: no es de esta tarea.

## Rediseño publicado en la app principal (2026-12-21)
- Las 17 migraciones de `20261228100000` a `20270110100000` se aplicaron a `muro-dev` (ensayo deshecho antes, sin apodos repetidos; 10 personas con Básica y acceso; bloques y ascensos intactos). El sitio del grupo quedó con su nombre real, privado y en el mapa. `main` es ahora el rediseño y está desplegado en Cloudflare.
- `test_200_registro_y_chat` estaba desfasado (decía que no se podían mandar adjuntos): actualizado y en verde en la base de pruebas.
- Siguen: apagar GitHub Pages y quitar `MudanzaAviso` el 2026-12-26; fase 8 (administrador de sitio y socios); probar en iPhone.
- Gráfica de «Mi progreso en detalle» (2026-12-21): siempre sale, con selector Semanal (por defecto, semanas desde el lunes), Mensual y Anual; sustituye a los chips de periodo. `periodProgress(climbs, today, unit)` en `src/lib/progress.ts`.

## Estilo Cristal, bloques reordenados y página de autor (publicado 2026-12-23)
- Elegidos por el usuario en maqueta: estilo A · Cristal, orden 1 de la pantalla de bloques y página de autor 2. Reglas en `docs/identidad-visual.md`; estilos en `src/cristal.css`.
- **Bloques:** cabecera en una línea, ficha con dos filas fijas (nombre → detalle, autor → su página, flechas junto a «¡Hecho!»). **Filtros** (`FilterPanel.tsx`): fuera, Grado, Hechos y Orden; en «Más filtros», Estrellas, Autor (texto, desde tres letras, `?creador=`), Pies, Compartir y Pared. Atajos, en su propia fila bajo Grado: «Mi nivel ±1», «Para calentar» y «Retos +1 +2». El filtro de repeticiones (`?rep=`) se quitó. El aviso de pies y manos sale encima de la ficha y se va a los 5 s.
- **Página de autor** (`/autor/:id`, `SetterPage.tsx`, solo con cuenta): bloques, repeticiones, nota media y actividad por semanas. No dice qué escala esa persona ni quién repite sus bloques.
- **Movimiento** entre pantallas y hojas con View Transitions; donde no existen, cambia sin animación.
- Publicado con «Pedir código» (encendido; lo cambia solo el administrador principal en Administración), los siete arreglos de la revisión y las migraciones `20270111100000`, `20270111110000` y `20270112100000`. Ensayadas antes en una transacción deshecha; perfiles, bloques, ascensiones y accesos quedaron idénticos, y pasan todos los tests de base.
- Falta: probar la app publicada en iPhone con una cuenta real.

## Aviso del carril Detector (publicado el 2026-12-24, `c49a98f`)
- `saveHolds` (`src/data/adminApi.ts`): `HoldInUseError` dice ahora qué presas están en bloques (`holdIds`), y el editor de presas las devuelve solas.
- **Elegir presas con el dedo** (`WallViewer.tsx` con `loupe`, `ProblemEditorPage.tsx`, `HoldEditor.tsx`, texto de la guía `crear-tocar`), aprobado por el usuario:
  - Con dos dedos no hay lupa ni marcas. Antes, el segundo dedo no cancelaba el temporizador del primero: la lupa saltaba al pellizcar y un dedo quieto marcaba una presa. La lupa espera 0,5 s (antes 0,3).
  - Un toque marca siempre. Que el primer toque acercara se publicó en `c49a98f` y se quitó el mismo día: al usuario le resultó redundante con el doble toque y contraintuitivo.
  - **Doble toque de ida y vuelta** (pedido por el usuario), también en el muro principal: acerca (×3 al elegir presas) y, ya ampliado, vuelve a la pared entera. En Crear la primera mitad marca al momento y se deshace (`onTapUndone`, en `touchend`: si el contorno tocado desaparece antes, ese evento no llega). En corregir presas (`onTap`) el toque espera 0,3 s a saber si viene otro.
  - Botones sobre el muro (`.wall-pill`): «Ver todo» cuando está ampliado, que sustituye a «Centrar» del «+», y «Deshacer» en Crear. La letra de salida y top mide la mitad con el muro ampliado.
  - El zoom arranca en `touchend` con `preventDefault`: `react-zoom-pan-pinch` borra cualquier animación en `touchend` y en el ratón de imitación que viene detrás. Las pruebas de toque deben mandar esa secuencia (`src/test/finger.ts`).
