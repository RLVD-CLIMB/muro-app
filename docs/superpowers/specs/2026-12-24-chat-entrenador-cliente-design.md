# Chat entrenador–cliente: diseño

Estado: **definición y maqueta elegidas por el usuario el 2026-12-24.** Plan aprobado ese mismo día (`../plans/2026-12-24-chat-entrenador-cliente.md`); entrega 1 programada, sin publicar.

**Para qué.** Hablar con el entrenador es casi tan importante como entrenar. Tiene que estar a un toque, ser directo y servir para mandar un vídeo de cómo se hace un ejercicio y recibir la corrección en el segundo exacto. Si es complicado, no vale.

**Maqueta:** `dev-demo/maqueta-chat/` (fuera de git), puerto 5320. La app tiene que quedar igual.

## Lo elegido

| Pieza | Elegido | Descartado |
|---|---|---|
| Conversación | Como el WhatsApp de iPhone, con los colores de la app | — |
| Barra de escribir | **Suelta**: +, campo, cámara y micrófono | Una sola barra; botón grande de grabar |
| Vídeo en el chat | **Etiqueta** con ejercicio, serie y kilos encima del vídeo | Ficha; tira de series |
| Analizar | **Lista**: vídeo arriba, comentarios debajo y campo siempre a la vista | Comentarios encima del vídeo; rueda |

1. Vídeos de 1 minuto como mucho, recortados antes de enviar.
2. «Leído» y «escribiendo…». Sin «en línea».
3. Los vídeos se borran a los 60 días, salvo los guardados. Textos, fotos y voz se quedan.
4. Escribir a un grupo: más adelante.
5. Aviso con el móvil bloqueado: «Ana te ha enviado un vídeo», sin el texto.

## Qué hace

**Entrar**
- Cliente: pestaña «Chat», «Enviar a tu entrenador» en cada ejercicio y «Enviar la serie 2 a …» en el descanso.
- Entrenador: pestaña «Mensajes» con todas las conversaciones. «Ejercicios» pasa a estar dentro de Planes.
- Quien tiene más de un entrenador ve primero la lista.

**Mensajes**
- Texto, hasta 4 fotos juntas, vídeo y nota de voz. Cada vídeo es su propio mensaje, para poder comentarlo.
- Deslizar para responder. Mantener pulsado: reaccionar (👍 💪 🔥 ❤️ 😂 👏), responder, analizar, copiar, editar (15 minutos, solo texto), guardar el vídeo y eliminar para los dos.
- Reloj = esperando. ✓ = enviado. ✓✓ en color = leído.
- Días separados, «3 mensajes sin leer» y botón para bajar.

**Sin cobertura.** El mensaje sale con su reloj y se envía solo al volver la conexión, también si se cerró la app. Si falla por otra cosa, «Reintentar».

**Vídeo**
- Cámara o galería → recortar → de qué ejercicio es (ya puesto si se viene del ejercicio) → comentario opcional → enviar.
- Se reduce en el móvil antes de subir y enseña cuánto lleva.
- Analizar: ¼×, ½×, 1×, fotograma a fotograma, puntos en la barra donde hay comentarios y campo «Comenta este momento». Cada comentario llega también al chat, con la miniatura y el segundo; tocarlo abre el vídeo ahí.
- Botón de arriba: todos los vídeos por ejercicio, y las fotos.
- Guardar: lo puede hacer cualquiera de los dos. A los 60 días queda la portada con «Se borró a los 60 días».

**Voz.** Mantener para grabar, subir para dejarlo fijo, deslizar para cancelar. Se oye a 1×, 1,5× y 2×. Hasta 5 minutos.

**Si dejan de entrenar juntos,** el chat se queda para leer: «Ya no entrenáis juntos. Solo se puede leer.»

## Dónde se guarda
- **Mensajes:** en la base de datos de siempre (Supabase), con sus reglas de quién ve qué.
- **Fotos, vídeos y voz:** en Cloudflare R2, almacén privado en la Unión Europea. La app no tiene la llave: una función de Supabase comprueba quién eres y da una dirección temporal para subir o ver ese archivo.
- **Los 60 días** los cumple el propio almacén: borra solo lo que está en la carpeta de vídeos sin guardar. Guardar un vídeo lo cambia de carpeta. Se borra como mucho un día después.
- **Tope:** 8 GB en total (gratis hasta 10) y 1 GB por persona. Al llegar se avisa y se puede seguir escribiendo.
- **Lo enviado antes** se queda donde está y se sigue viendo. No se muda ni caduca.

## Fuera
- Stickers, GIF, llamadas, documentos, ubicación y encuestas.
- Más adelante: dibujar sobre el vídeo, comparar dos y escribir a varios.

## Lo que una web no puede hacer en iPhone
- Vibrar, recibir desde «Compartir» de Fotos, contestar desde el aviso ni seguir subiendo con la app cerrada.
- El cifrado no es de extremo a extremo: quien administra la base podría leer los mensajes. La página de privacidad lo dirá.

## Formas de construirlo
- **Base en Supabase y archivos en R2 (elegida).** No se paga por ver los vídeos, y la base, las cuentas y los permisos no se tocan.
- Todo en Supabase: más simple, pero 1 GB gratis se llena pronto y ver vídeos gasta el tráfico del plan.
- Un servicio de chat ya hecho: cuota mensual y los mensajes en manos de otra empresa.
