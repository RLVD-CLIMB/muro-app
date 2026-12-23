# Identidad visual y maquetas

Reglas para que cada pantalla nueva encaje en la app. Los valores mandan desde `src/styles.css`, `src/maquetas.css` y `src/cristal.css` (la última en cargarse: el estilo actual); si cambian allí, se actualiza aquí.

## Antes de dibujar una maqueta
1. Mirar en la app real dos o tres pantallas vecinas de la que se va a hacer (copia local, móvil).
2. Reutilizar sus componentes (tabla de abajo). Un componente nuevo solo si ninguno sirve, y se dice.
3. Partir del CSS real, no de estilos inventados para la maqueta.
4. Comprobar la lista de abajo antes de enseñarla.

## Lista de comprobación
- **Colores:** solo variables (`--bg`, `--surface`, `--fill`, `--sep`, `--text`, `--muted`, `--accent`, `--on-accent`, `--error`, `--ok`). El naranja (`--accent`) es la acción principal. Probar oscuro y claro.
- **Letra:** la del sistema. `h1` 2.125rem/700; título de tarjeta u hoja 1.25rem/700; texto secundario `.muted`; encabezado de grupo `.grupo-titulo` (mayúsculas pequeñas).
- **Formas y separación:** radio `--radius` (24px); botones principales, segmentos e iconos en píldora (999px); tarjetas con 16px de relleno; margen lateral de página 16px.
- **Toque:** zonas de 44px como mínimo; botón principal de 50px.
- **Textos:** español llano, frases cortas, el botón dice lo que hace.
- **Estados:** vacío, pocos datos y error se explican; nunca una zona en blanco.

## Estilo Cristal (elegido el 2026-12-23)
- **Brillo de las esquinas en todas las pantallas:** naranja arriba a la derecha y rosa abajo a la izquierda (`--brillo`, capa fija en `body::before`). Nada lo tapa: el difuminado sobre las pestañas lleva el mismo brillo. En el iPhone la web empieza debajo de la barra de la hora y esa franja la pinta iOS con el color de `body`: el brillo de arriba es redondo y vale cero en el borde. Ninguna pantalla pinta un segundo brillo propio.
- **Tarjetas de cristal:** fondo `--glass`, borde fino `--edge`. Una tarjeta nueva se añade a la lista de `src/cristal.css`; dentro de otra tarjeta no repite el cristal. Si marca su estado con `box-shadow`, va en la segunda lista (solo cambia el fondo).
- **Movimiento** (`src/ui/motion.ts`, `MotionRouter.tsx`): entrar empuja desde la derecha, volver deshace, las pestañas funden, un bloque se abre desde su muro y las hojas nacen del botón y vuelven a él. Con «reducir movimiento» no se anima nada.
- **Cabecera de Bloques en una sola línea:** app, rocódromo (píldora que se toca) y perfil. Nunca uno debajo de otro. El nombre de la app, grande (24 px); el rocódromo, pequeño (13 px).
- **Avisos cortos:** encima de la ficha, sin taparla, y se funden solos a los 5 s (`.globo`).
- **Lo que se desplaza dentro de una ficha** se funde con el borde: nunca una tarjeta cortada con esquinas rectas.
- **Pies en el muro:** amarillo con rayas cortas (2,4 px y hueco de 2), del mismo grosor que las manos: hasta el pie más pequeño se tiene que ver discontinuo.
- **Comentario del autor:** tarjeta propia en el bloque, justo debajo de «¡Hecho!».
- **Tarjeta del bloque:** nivel grande (34 px, 800) sin recuadro; nivel, nombre y datos juntos y centrados; los datos en una sola línea y el nombre largo con puntos suspensivos. Flechas de 88 × 56 px (64 en móviles estrechos) a los lados de «¡Hecho!».
- **Información del bloque:** «Guardar» junto a «¡Hecho!»; cifras centradas en su recuadro con el icono en la etiqueta (`.figures`); una persona por fila.
- **«¡Hecho!»:** pantalla completa (`Sheet full`), círculo a media altura con su brillo y sin moverse al guardar. El botón dice qué falta.
- **A la primera** se escribe siempre «Flash» con `BoltIcon`.
- **Lo que se filtra no mueve la pantalla:** la ficha y el contador miden lo mismo haya o no bloques.
- **Personas:** ninguna pantalla lista a todos los usuarios ni enseña qué grado escala alguien. A la página de un autor se llega tocando su nombre.

## Componentes
| Para | Usar |
|---|---|
| Elegir entre 2–3 vistas | `.seg` |
| Filtros rápidos con desplazamiento | `.quick` |
| Bloque de contenido | `.card` |
| Lista de ajustes o enlaces | `.grupo` + `.rowlink`, `.menu` |
| Cifras resumen | `.tiles` |
| Acciones o confirmación | `Sheet` |
| Volver | `.nav-top` + `.back-nav` |
| Elegir sitio en mapa | `src/problems/SitesMap.tsx` |

## De la maqueta a la app
1. La app tiene que quedar **igual** que la maqueta aprobada: textos, orden, medidas, colores, iconos y funciones.
2. Al terminar, capturar cada pantalla y pestaña (con sus estados) al mismo tamaño que la maqueta y compararlas una a una.
3. Corregir y volver a comparar. **No se enseña al usuario hasta que coincidan.**
4. Si algo no se puede hacer igual, decirlo con la diferencia y el motivo, antes de dar nada por hecho.
