# Entreno: la sesión del cliente (tanda 2)

Estado: **aprobado y programado el 2026-12-23 en `carril/entreno`. Falta publicarlo, con el visto bueno del usuario, y probarlo en iPhone.**

Maqueta: `dev-demo/maqueta-sesion/web2/` (fuera de git). Sus pantallas salen del CSS real más `nuevo.css`, que es lo único que hay que llevar a `src/cristal.css`. Los estados están en `estados.js` (`durante-a-*`, `acabar-*`, `uno-*`, `lista*`, `hoy-*`, `hecha`).

**Sin cambios en la base de datos.** Todo usa columnas que ya existen (`session_logs.rpe/comment`, `exercise_logs.value/rpe/note/sets_done`).

## Lo decidido
- Figura grande en el centro mientras no hay cuenta atrás; con cuenta atrás, solo el reloj.
- El esfuerzo se pregunta una vez, al acabar el ejercicio completo. Desaparece la pregunta tras cada serie.
- El final es **una sola pantalla**: visto, mejoras y semana arriba; «¿Qué tal la sesión entera?» y la caja de molestias abajo; «Guardar».
- Lista con figuras, sesión saltada, sesión hecha y «Lo que hiciste», como en la maqueta.

## Reglas que la maqueta no enseña
1. **Descanso y pregunta.** La hoja sale al empezar el último descanso y el reloj sigue corriendo encima. Al llegar a cero suena, pero no se pasa solo al siguiente ejercicio: se pasa al tocar el botón.
2. **Kilos ya puestos:** los que pide el plan (peso fijo, % del test o lo que sugiere el plan propio); si no pide, los de la última vez; si no hay, vacío. **En un test no se rellena nada**: sería inventar una marca. El número también se puede escribir. Paso: 2,5 kg; en dedos, 1 kg. En un test colgado sigue siendo obligatorio el canto.
3. **Series con rango (3–5):** «Fácil» ofrece «Hacer otra serie» hasta el máximo; con lo demás se pasa. Sustituye a la pregunta suelta que hay hoy.
4. **Esfuerzo de la sesión:** la media de los ejercicios, llevada a Fácil, Justo o Muy duro; en empate, el más duro.
5. **Mejoras.** En kilos, más que la última vez. En lo demás (segundos, repeticiones, grado), mejor que tu mejor marca. La primera vez no cuenta como mejora. Salen las dos mayores y arriba el total. Sin mejoras, el ejercicio principal: «igual que la última vez», o solo el dato si ha bajado.
6. **La × del final guarda la sesión como hecha**, porque ya está todo contestado. La flecha y el gesto de volver llevan al último ejercicio.
7. **Molestias.** El aviso al entrenador salta por palabras («me molesta», «dolor»…). Como la caja ahora pregunta por ellas, alguien puede contestar solo «el codo derecho»: `hurts()` reconocerá también codo, hombro, muñeca, rodilla, espalda, cuello, antebrazo, «el dedo» y tirón. «Sin molestias» y «ninguna» siguen sin avisar.
8. **Sesión saltada:** la más reciente de esta semana sin hacer ni a medias. Propone hoy si está libre; si no, el primer día libre que queda. Si es de dedos, no propone un día pegado a otro de dedos (48 h). Sin día posible, solo «Otro día». La × se recuerda en el móvil.
9. **Pantalla encendida** desde que se empieza el ejercicio hasta que acaba, también en la preparación y en las series por repeticiones (hoy solo mientras corre el tiempo).

## Entregas (cada una con sus pruebas primero)

### 1. Lógica
- `src/lib/session.ts` (nuevo, puro): `sessionEffort`, `kilosFor`, `sessionWins`, `missedSession`. Reutiliza `latestMark`, `loadFromTest`, `suggestLoad`, `fingersBackToBack` y `markText`.
- `src/lib/coachBoard.ts`: ampliar `hurts()`.
- Pruebas: una por regla de arriba, con los casos vacío, primera vez, empate y bajada.

### 2. Durante la sesión
- `Timer.tsx`: quitar la pregunta por serie y la de la serie extra; avisar al entrar en el último descanso; orden «nombre, escenario, serie, botones»; pantalla encendida.
- `anim/ExerciseAnim.tsx`: sacar la parte que pinta la figura para usarla también en la sesión. Solo hay una figura viva a la vez y se para cuando manda el reloj (batería). Sin WebGL, el monigote plano de siempre.
- `SessionRun.tsx`: hoja de fin de ejercicio con los kilos y «Luego». «Me molesta» y «No me gusta» pasan a «Apuntar más detalles».
- Los borradores y las sesiones a medias guardados con la versión anterior se tienen que seguir abriendo.

### 3. Final en una pantalla
- `SessionRun.tsx`: sustituye a «Sesión terminada», con las clases de «¡Hecho!» (`sheet full`, `done-ring`, `won`, `done-go`). Recibe la semana desde Hoy, Plan y Calendario.
- La caja crece al escribir (`field-sizing`, y altura por filas donde no exista).
- Sin cobertura se guarda como hoy (`pendingSessions`); lo recuerda la barra que ya hay.

### 4. Figuras en la lista
- 111 miniaturas WebP en `src/training/anim/figure/mini/` (no en `public/`, para que cada versión lleve las suyas), hechas con la figura real por un script del repo; se cargan solo las que se ven. Medir el peso antes de subirlas; tope, 600 KB en total.
- `SessionPreview.tsx`: miniatura en lugar del icono. Una prueba comprueba que cada figura del catálogo tiene la suya.

### 5. Hoy
- `Today.tsx`: tarjeta de sesión saltada (mueve con `move`, que ya existe) y «Ver lo que hiciste».
- `SessionPreview.tsx`: «Lo que hiciste» con series, kilos, esfuerzo y comentario; «Repetir la sesión» dentro. El esfuerzo se dice con palabras, no «7/10».

### 6. Entrenador y privacidad
- `ClientPanel.tsx`: por ejercicio, esfuerzo y kilos («Dominadas con lastre: justo · 12,5 kg»). Las sesiones antiguas siguen enseñando lo que tenían por serie.
- `public/privacidad.html`: decir que en el comentario puedes contar una molestia, que es un dato de salud y que lo ve tu entrenador.

### 7. Comprobar
- `npm test`, `npx tsc -b`, `npm run lint`, `npm run build`.
- Comparar cada pantalla con la maqueta, en claro y oscuro, a 320, 375 y 390, en la copia local (5280). No se enseña hasta que coincida.
- Una sesión completa de principio a fin como cliente, por libre y sin cobertura, y lo que ve el entrenador.
- **Publicar, solo con el visto bueno del usuario.** No hay nada que aplicar en la base real. Queda por probar en iPhone: figura en movimiento, teclado sobre la caja y pantalla encendida.

## Lo que se pierde
- El esfuerzo de cada serie deja de apuntarse. Se conserva el ya guardado, y el detalle por serie de los ejercicios con carácter de esfuerzo sigue en «Apuntar más detalles».

## Fuera de esta tanda
Editor del entrenador (tanda 3) y ficha, plan y cuestionario (tanda 4): cada una con su maqueta antes.
