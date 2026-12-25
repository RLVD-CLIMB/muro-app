# Avisos en la pantalla de bloqueo

Estado: **pendiente de aprobar.** Es la parte «avisos» de la tarea 13 de `2026-12-24-chat-entrenador-cliente.md`, sin voz.

**Meta:** cuando un cliente escribe, a su entrenador le sale un aviso en el móvil bloqueado, y al tocarlo se abre esa conversación. Vale igual en el otro sentido. Al administrador principal le sale también cuando alguien pide un rocódromo.

**Ya está hecho y sin configurar:** el interruptor de Perfil → «Avisos», la tabla de aparatos (`push_subscriptions`), el código del aviso en `public/sw.js` y la función `avisar`. En la base real no hay función publicada, claves ni disparador (comprobado el 2026-12-25).

**Límites:** en iPhone, iOS 16.4 o posterior y la app añadida a la pantalla de inicio. Cada persona enciende sus avisos con un toque; no se pueden encender por ella. El aviso no lleva el texto del mensaje.

## Tareas
1. **Publicar lo que llega con la app abierta** (rama `ajustes/chat-abierto`): chat y solicitudes de rocódromo, con su marca en el botón del perfil y en Administración. Cambio en la base: `20270121120000_solicitudes_en_vivo.sql`, que solo añade; va antes que la app.
2. **Tocar el aviso abre la conversación.** Hoy abre Entreno. `avisar` manda la dirección (`entreno/clientes/<id>?ver=chat` o `entreno?tab=entrenador&con=<id>`) y `sw.js` solo acepta direcciones de la propia app. La parte pura pasa a `supabase/functions/avisar/notice.ts`, con prueba: a quién, qué texto («te ha escrito», «te ha enviado un vídeo», «te ha enviado una foto») y qué dirección. Una solicitud nueva, o con las fotos cambiadas: «Ana ha pedido añadir un rocódromo», y abre `admin/solicitudes/<id>`.
3. **Disparador en la base** (migración nueva, solo añade): `pg_net` y un trigger al insertar en `messages` al invitar en `coach_clients` y al quedar pendiente una de `site_requests`. La contraseña sale de Vault, no del repositorio. Si el aviso falla o falta configuración, el mensaje se guarda igual. pgTAP: con y sin configuración, y que nadie más pueda llamarlo.
4. **Claves.** Un guion crea las claves y las guarda en Supabase sin enseñarlas. **Lo ejecuta el usuario.**
5. **Con su permiso:** copia, ensayo y aplicación de la migración, publicar la función, poner la clave pública en GitHub y publicar la app.
6. **Prueba en su iPhone:** Perfil → «Avisos», bloquear el móvil y que otra cuenta le escriba y pida un rocódromo.

**Fuera:** silenciar por persona, horario sin avisos y número en el icono de la app.
