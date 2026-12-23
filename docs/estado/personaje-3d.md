# Personaje 3D de Entreno

Actualizado: 2026-12-23. **En la app de pruebas** (rama `rediseno`, base `spraywall-pruebas`). Falta el visto bueno del usuario en su iPhone para llevarlo a la app principal. Plan: `docs/superpowers/plans/2026-12-23-personaje-3d-app.md`.

## Qué hay
- La ficha de un ejercicio enseña una figura 3D que se gira arrastrando de lado. Si el móvil no puede con ella o falla la descarga, sale el monigote 2D de siempre.
- 111 movimientos. La biblioteca base pasa de 57 a 141 ejercicios: los 84 que tenían figura y no estaban (migración `20270113100000_ejercicios_con_figura.sql`). **Aplicada solo en pruebas; en `muro-dev` no.**

## Dónde está
| Archivo | Qué hace |
|---|---|
| `src/training/anim/figure/personaje.bin` | Modelo: malla, huesos y músculos (0,7 MB) |
| `src/training/anim/figure/clips/<id>.bin` | Un movimiento ya calculado, con su material (de 3 a 34 KB; 1,4 MB en total) |
| `src/training/anim/figure/clip.ts` | Lee esos archivos y da la postura de cada instante. Sin three.js, con tests |
| `src/training/anim/figure/figure.ts` | Escena, cámara, giro y material. Un solo lienzo, que se reutiliza y se suelta al minuto de cerrar |
| `src/training/anim/figure/shaders.ts` | Sombreado plano y colores de la ropa |
| `src/training/anim/catalog.ts` | Nombre del ejercicio → texto de ayuda, animación 2D y figura 3D |

- three.js (153 KB con gzip) y el modelo se bajan al abrir la primera ficha y quedan guardados para usarlos sin conexión (`figura-v1` en `public/sw.js`).
- Un gesto de lado en una hoja ya no la arrastra (`src/ui/Sheet.tsx`): es para girar la figura.

## Añadir o cambiar un ejercicio
La app solo reproduce. Los movimientos se hacen en el taller (`dev-demo/personaje-3d/`, fuera de git): se toca `ejercicios.js`, se genera con `hornea.mjs` y se copia el `.bin`. Luego, una regla en `catalog.ts` (lo concreto antes que lo general) y una fila en `catalog.test.ts`, que avisa si falta el archivo o la figura no es la que toca. Si cambia el modelo, `empaqueta.mjs`.
El taller está solo en el ordenador del usuario, con copia en las notas compartidas. Subirlo limpio a `herramientas/personaje/` está pendiente.

## Decidido por el usuario (no reabrir)
Cuerpo atlético sin rasgos en la cara; cabeza A; ropa A «Bosque» con pantalón suelto que se mueve; camiseta teja de tirantes en todos; los 111 ejercicios aprobados.

## Pendiente
- Probar en iPhone: que vaya fluido (30 imágenes por segundo o más) y que abrir y cerrar 20 fichas no recargue la página.
- Antes de la app principal: comparar las proporciones del cuerpo con las figuras de otras apps que sirvieron de referencia, y mirar si en `muro-dev` hay ejercicios propios con el mismo nombre que los nuevos.

## Licencia
Cuerpo: MPFB, CC0 ([licencia](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md)). three.js: MIT. Cabeza, pelo, ropa, zapatillas, material y movimientos: propios.
