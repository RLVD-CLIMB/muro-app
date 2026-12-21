# Identidad visual y maquetas

Reglas para que cada pantalla nueva encaje en la app. Los valores mandan desde `src/styles.css` y `src/maquetas.css`; si cambian allí, se actualiza aquí.

## Antes de dibujar una maqueta
1. Mirar en la app real dos o tres pantallas vecinas de la que se va a hacer (copia local, móvil).
2. Reutilizar sus componentes (tabla de abajo). Un componente nuevo solo si ninguno sirve, y se dice.
3. Partir del CSS real, no de estilos inventados para la maqueta.
4. Comprobar la lista de abajo antes de enseñarla.

## Lista de comprobación
- **Colores:** solo variables (`--bg`, `--surface`, `--fill`, `--sep`, `--text`, `--muted`, `--accent`, `--on-accent`, `--error`, `--ok`). El naranja (`--accent`) es la acción principal. Probar oscuro y claro.
- **Letra:** la del sistema. `h1` 2.125rem/700; título de tarjeta u hoja 1.25rem/700; texto secundario `.muted`; encabezado de grupo `.grupo-titulo` (mayúsculas pequeñas).
- **Formas y separación:** radio `--radius` (18px); píldoras 999px; tarjetas con 16px de relleno; margen lateral de página 16px.
- **Toque:** zonas de 44px como mínimo; botón principal de 50px.
- **Textos:** español llano, frases cortas, el botón dice lo que hace.
- **Estados:** vacío, pocos datos y error se explican; nunca una zona en blanco.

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
