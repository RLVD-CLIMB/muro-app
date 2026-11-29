# Diseño: contornos de presas, pantalla principal con lista y gestión de paredes

Complementa `docs/2026-11-26-diseno.md`. Donde se contradigan, manda este documento.

## Intención
- Al entrar, ver el muro activo y poder listar sus bloques.
- Que cada presa se marque con su contorno real, no con una elipse encima.
- Que RLVD (admin) pueda borrar muros y bloques y decidir qué pared está activa.

## Objetivos, no-objetivos y anti-objetivos
- **Objetivos:** tarea 12 del plan de fase 1 completa; al menos el 85 % de las presas con contorno válido sin retocar; presas que faltan añadidas con un toque.
- **No-objetivos:** detalle del bloque y ascensiones (tarea 13); perfil (tarea 14); editar un contorno punto a punto; mejorar el detector de cajas; rediseño visual (tarea 16).
- **Anti-objetivos:** que pasar a contornos rompa bloques existentes; que algo se borre sin una confirmación que diga qué se pierde; que alguien que no es admin pueda borrar.

## Restricciones
Las del plan de fase 1: coste 0 €, interfaz en español, permisos en la base de datos, repo público.

## Enfoques considerados

### Contornos
| Enfoque | A favor | En contra |
|---|---|---|
| **A. MobileSAM sobre las cajas del detector (elegido)** | Contornos buenos; ~45 MB; MIT | Descarga y cálculo en el dispositivo del admin |
| B. SlimSAM reducido | Menos de la mitad de peso | Contornos previsiblemente peores (no probado) |
| C. Separar por color (sin modelo) | Sin descarga | Presas pegadas del mismo color, blancas sobre el logo, oscuras sobre gris |

RLVD eligió probar A y dio por buena la calidad.

### Presas que el detector no ve
- **Tocar para añadir (elegido).**
- Segunda pasada del detector a media escala: descartada; recupera algún volumen, pero añade letras del logo, etiquetas y duplicados.

### Pantalla principal
Se ofreció una lista simple o la tarea 12 completa. RLVD eligió la tarea 12 completa.

## Resultado de la prueba (cara frontal, ordenador, juzgado a ojo)
- 240 cajas; contornos en unos 23 s con WebGPU, más 2–5 s de detección.
- Las 24 mayores: 23 bien y 1 falso positivo del detector (una letra del logo). Atornilladas sobre otras: 10 de 11 bien.
- Cara derecha (con un recorte rectangular): 34 de 35 presas bien en una muestra de 40; las otras 5 cajas eran etiquetas de número.
- Toque único: bien en el triángulo morado, un volumen gris, una pirámide y una presa larga. Tocar pared vacía da un contorno sin sentido.
- **Sin probar:** móvil (tiempo y memoria) y WASM.

## Diseño

### 1. Contornos
- **Cuándo:** al añadir un panel, tras detectar. Todo en un Web Worker, en el navegador del admin.
- **Modelo:** MobileSAM (`Acly/MobileSAM`: codificador y decodificador de una máscara), descargado de Hugging Face al usarlo, con la revisión fijada. WebGPU y, si no hay, WASM.
- **Recortes:** de 1024 px a resolución nativa, con solape; una caja mayor de 600 px usa un recorte propio reducido. Cada recorte se codifica una vez.
- **Máscara → polígono:** mayor mancha conectada, contorno exterior, simplificado a 48 puntos como máximo. Coordenadas en px de la foto del panel, como las elipses de hoy (`{type:'polygon', points}`; la base ya lo admite).
- **Reserva:** si la confianza es menor de 0,75 o el área está fuera de 0,3–1,3 veces la elipse de la caja, se guarda la elipse.
- **Si el modelo no se puede cargar, falla o se queda sin memoria:** se guardan las elipses, como hoy, y se avisa.
- **Progreso visible:** "Contornos: 3 de 14".

### 2. Editor de presas
- **Tocar para añadir:** en "Añadir presas", tocar donde no hay presa calcula su contorno. Si el resultado no es creíble (confianza baja, enorme o no contiene el punto), se añade el círculo de hoy. Botón **"Deshacer"** para la última acción.
- **"Ajustar contornos":** convierte las elipses de una pared ya guardada. Cambia solo la forma: cada presa **conserva su identificador**, así que los bloques no se tocan. Se revisa y se guarda con "Guardar".
- Una presa con contorno se puede mover, marcar como volumen y borrar. Los controles de ancho, alto y giro siguen solo para elipses.
- Disponible en la pared en preparación y en la activa; en una pared apagada se oculta.
- Una presa usada en algún bloque no se puede borrar; se mantiene el aviso actual.

### 3. Dibujo
- El rol **top** usa doble contorno; hoy ese segundo trazo solo funciona con elipses. Debe funcionar igual con polígonos, para no depender del color.
- Presa sobre presa: el toque ya elige la de menor área; no cambia.

### 4. Pantalla principal y lista (tarea 12)
Según la tarea 12 del plan: se abre en la pared activa con "Nuevo Bloque" y "Paredes Anteriores"; muro con el bloque actual en modo foco; cabecera con nombre, grado, estrellas y repeticiones; ‹ › y deslizar; lista con filtros (grado, estrellas, autor, hechos o no) y orden (recientes, populares, grado) guardados en la URL. El filtro de hechos o no solo se muestra con cuenta.
- Un botón **"Ver Bloques"** en la principal abre la lista.
- La lista muestra también tus borradores, marcados como "Borrador". Desde ahí se abren para editarlos o borrarlos (solo en la pared activa).
- Sin pared activa: "No hay ninguna pared activa". Al admin se le ofrece ir a Administración.
- **Paredes Anteriores** se adelanta desde la tarea 14, para que el botón funcione: carpetas de las paredes publicadas no activas; dentro, muro y bloques en solo consulta. El perfil se queda en la tarea 14.

### 5. Pared activa (slider)
- En Administración → "Paredes publicadas", cada pared tiene un **interruptor "Activa"**.
- Como mucho una activa. Encender una apaga la anterior. Apagar la activa deja el muro **sin pared activa**.
- Cada cambio pide confirmación y dice sus efectos: en una pared apagada no se crean ni editan bloques, no se apuntan repeticiones y no se corrigen presas.
- Una pared apagada pasa a Paredes Anteriores: sus bloques se ven, pero no se crean ni se editan. Al volver a encenderla, se pueden crear y editar otra vez.
- Publicar una pared en preparación sigue igual: queda activa.
- Cambia la regla anterior "nunca hay cero activas".

### 6. Borrar muros y bloques (solo admin)
- **Muro:** botón "Borrar muro" en cada pared publicada (el borrador ya se puede borrar). Elimina para siempre paneles, presas, fotos, bloques y repeticiones. La confirmación muestra cuántos bloques y repeticiones se pierden, **incluidos los borradores de otras personas**, y pide escribir el nombre del muro.
- **Bloque:** botón "Borrar bloque" en la cabecera del bloque de la principal y de Paredes Anteriores. Elimina también sus repeticiones. Un aviso con el nombre y cuántas repeticiones se pierden, y un botón para confirmar.
- Vale para paredes activas y anteriores.
- **El autor solo puede borrar sus propios borradores**, con un botón "Borrar borrador". Los bloques publicados solo los borra el admin.

### 7. Base de datos
Una migración con pruebas pgTAP:
- Funciones nuevas solo para admin: activar o desactivar una pared publicada, contar lo que se perdería al borrar una pared, borrar una pared y borrar un bloque.
- El recuento sale de la base de datos: las reglas de lectura ocultan al admin los borradores ajenos, así que la app no puede contarlos.
- **Saltarse las protecciones** (versión publicada no borrable, archivada de solo lectura): los triggers solo lo permiten si está puesta la marca que ponen estas funciones **y además** quien llama es admin. Para todo lo demás siguen igual.
- **Activar:** primero se apagan las demás y luego se enciende la elegida; el índice único existente impide dos activas.
- **Borrar un muro:** primero sus bloques (las presas usadas tienen borrado restringido) y después la versión, que arrastra paneles y presas. La función devuelve las rutas de las fotos antes de borrarlas; la app las elimina de Storage y reintenta si falla (el almacén es público: no deben quedar fotos sueltas).
- La regla de borrado de `problems` pasa a permitir solo al autor borrar sus borradores; el admin borra con su función. La de `problem_holds` se mantiene, porque editar un bloque borra y vuelve a insertar sus presas.
- El aviso "Aún no hay ninguna pared publicada" al guardar pasa a "No hay ninguna pared activa".

## Pruebas y verificación
- Test primero. Funciones puras: máscara → polígono, reparto en recortes, reglas de reserva, filtros.
- pgTAP: un miembro no puede activar, ni borrar nada salvo sus borradores; el admin sí, también en paredes archivadas; nunca quedan dos activas; borrar un muro activo y uno archivado no deja filas sueltas; la marca sin ser admin no salta nada.
- En el navegador integrado, con las fotos de `referencias/`.
- Lo que requiere la contraseña del admin y la prueba en el móvil, las hace RLVD.

## Orden propuesto
1. Contornos (worker, asistente de panel, dibujo).
2. Editor: tocar para añadir, deshacer y ajustar contornos.
3. Base de datos: activar y borrar.
4. Administración: interruptor y borrar muro.
5. Principal, lista, Paredes Anteriores y borrar bloque.

## Reparto de modelos
- **Opus:** solo decisiones y revisiones clave (Fable requiere créditos).
- **Sonnet:** programar y coordinar.
- **Haiku:** tareas mecánicas.

## Decidido por RLVD sobre dudas del diseño
- Cada autor puede borrar sus borradores.
- En una pared apagada no se apuntan repeticiones: todo es solo consulta.
- Borrar un bloque: aviso y botón.

## Decisiones propuestas por Claude (para que RLVD las revise)
1. Borrar un muro pide escribir su nombre.
2. Paredes Anteriores se adelanta a esta entrega.
3. Reactivar una pared antigua permite volver a crear y editar bloques en ella.
4. Las etiquetas de número que detecte se borran a mano.

## Queda a criterio de quien lo programe
Nombres de ficheros y funciones, márgenes y umbrales finos de los contornos, textos secundarios y distribución dentro de las pantallas actuales.
