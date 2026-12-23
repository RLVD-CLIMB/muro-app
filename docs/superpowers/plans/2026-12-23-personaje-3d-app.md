# Personaje 3D en Entreno: plan de migración

Estado (2026-12-23): **entregas 3 y 4 hechas y en la app de pruebas.** El usuario pidió ir directo ahí, con los ejercicios que faltaban incluidos, así que la prueba en iPhone (entrega 1) y la revisión de la ficha (entrega 2) se hacen sobre ella. Falta la 5 y subir el taller limpio. Lo que hay hoy: `docs/estado/personaje-3d.md`.

## Qué se consigue
En la ficha de un ejercicio (`ExerciseSheet`), donde hoy se mueve el monigote 2D, se mueve el personaje 3D y se puede girar con el dedo. No cambia nada más: ni base de datos, ni permisos, ni otras pantallas.

## Medido
| Qué | Hoy en el visor | En la app |
|---|---|---|
| Modelo | 4,75 MB | unos 0,55 MB (medidas en 16 y 8 bits, meshopt y gzip) |
| Un ejercicio | se calcula en vivo: 4,4 ms por fotograma de media y hasta 12 ms, en un Mac | datos ya calculados: de 3 a 17 KB en los 8 medidos |
| Los 111 | — | alrededor de 1 MB, y solo se baja el que se abre |
| Código | 250 KB con gzip | unos 200 KB (casi todo three.js), aparte y solo al abrir una ficha |

Sin medir: ningún iPhone. Es el mayor riesgo y por eso va primero.

## Decisiones que propone el plan
1. **Movimientos ya calculados.** `ejercicios.js`, `motor.js` y compañía se quedan como taller. Un guion los recorre a 30 fotogramas por segundo y guarda lo que sale. La app solo reproduce. Motivo: va más ligero en el móvil y no hay que reescribir 111 ejercicios, con el riesgo de estropear lo aprobado. Cambiar un ejercicio = tocar el taller y volver a generar.
2. **El monigote 2D se queda de reserva:** se ve mientras carga el 3D, si el móvil no puede con él, si falla la descarga y en los ejercicios que no reconozca.
3. **Se baja la primera vez que se abre una ficha** y queda guardado para usarlo sin conexión. No se baja al instalar la app: quien no usa Entreno no lo paga.
4. **El modelo, los movimientos y el taller van al repositorio, que es público.** Son unos 2 MB y cualquiera podría copiarlos. El taller está hoy solo en este ordenador; subirlo evita perderlo. Antes se limpian las rutas personales. No se suben `refs/`, capturas, vídeos ni `herramientas/`.

## Licencia
El cuerpo sale de MPFB. Sus recursos (malla, esqueleto) y lo que se exporta son CC0, sin condiciones ni cita obligatoria: [licencia de MPFB](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md). three.js y meshoptimizer son MIT. Cabeza, pelo, ropa y zapatillas son propios. Las proporciones del cuerpo se ajustaron mirando figuras de otra app: antes de llevarlo a la app principal se comparan lado a lado y, si aún recuerdan demasiado, se cambian las proporciones.

## Entregas
Cada una se enseña antes de empezar la siguiente. Rama: esta misma (parte del `main` publicado).

### 1. Prueba en iPhone, sin tocar la app
- `dev-demo/personaje-3d/hornea.mjs`: guarda por ejercicio los giros de los huesos, la posición de la cadera y de los dos trapecios, los músculos, la tela del pantalón y el material.
- `comprime.mjs`: modelo cuantizado y con meshopt.
- Página de prueba con ocho ejercicios: sentadilla, dominada, correr, lanzamiento, rodillo de gemelo, postura del niño, peso muerto y salto al cajón. Enseña los fotogramas por segundo.
- **Comprobar:** diferencia con el visor de 1 mm como mucho en huesos y material; el usuario la abre en su iPhone.
- **Sigue si** va a 30 por segundo o más y abrir y cerrar 20 fichas no recarga la página. Si no llega: menos triángulos en pelo y ropa, y menos resolución. Si aun así no llega, se para y se decide entre vídeos o seguir en 2D.

### 2. Maqueta de la ficha
- La ficha real con el 3D en su sitio, en claro y oscuro, a tamaño de móvil: cargando, en marcha, girado y sin 3D. Siguiendo `docs/identidad-visual.md`.
- **Sigue si** el usuario la aprueba.

### 3. En la app
- `package.json`: `three` (única dependencia nueva).
- `src/training/anim/figure3d.ts`: carga, reproduce y suelta la memoria al cerrar. Un solo lienzo a la vez, parado si no se ve.
- `src/training/anim/ExerciseAnim.tsx`: carga el 3D aparte con el 2D de reserva. Se mantienen el texto de ayuda y el contador de repeticiones. Con «reducir movimiento» se queda quieto.
- `src/training/anim/catalog.ts`: cada regla apunta a su ejercicio 3D. Los que ya reconoce la app tienen todos el suyo.
- `src/training/anim/3d/`: modelo y movimientos. Vite les pone un nombre único por versión.
- `public/sw.js`: guardar el modelo y los movimientos al usarlos. `precacheList` en `vite.config.ts`: dejar fuera el trozo de three.js.
- Girar en horizontal no debe impedir desplazar la hoja ni cerrarla.
- **Tests primero:** cada nombre de `LIBRARY` tiene un ejercicio 3D y su archivo existe; el lector devuelve la postura correcta en el primer fotograma, en el último y al repetir; si falla la carga, sale el 2D; al cerrar se suelta la memoria.
- **Comprobar:** `npm test`, `npx tsc -b`, `npm run lint`, `npm run build`; comparar con la maqueta pantalla a pantalla; sin conexión; consola sin errores de la política de seguridad.

### 4. Los 111 y el taller
- Generar todos y pasar `apoyos.js`, `manos.js` y la comparación con el visor.
- Taller limpio en `herramientas/personaje/`, con instrucciones para añadir un ejercicio.
- El usuario lo prueba en su iPhone sobre la copia local.

### 5. Publicar
Solo cuando el usuario lo pida. Unir a `main`, desplegar en Cloudflare y comprobarlo en la web servida. Sin migraciones de base de datos. Volver atrás es deshacer un commit: el 2D sigue ahí.

## Fuera de este plan
- Enseñar el personaje en otras pantallas, como la sesión en marcha.
- Elegir otro personaje o color.
