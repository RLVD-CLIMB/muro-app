# Favoritos y carpetas

Estado: aprobado con cambios el 2026-12-01. La fila de carpetas puede moverse según lo que se decida del modo aleatorio.

## Para qué
Que cada miembro guarde bloques y los agrupe como quiera (calentamiento, proyectos…).

## Objetivos y límites
- Solo miembros (con cuenta y dentro del grupo).
- Una carpeta «Favoritos» fija: no se borra ni se renombra, y no cuenta en el límite.
- Hasta 20 carpetas propias por usuario. Un bloque puede estar en varias.
- Una carpeta «Borradores» fija y automática: lista todos los borradores propios, de cualquier pared. Sustituye a la lista «Tus borradores». Tampoco cuenta en el límite.
- Privadas: solo las ve su dueño, tampoco el administrador.
- Fuera: compartir carpetas, ordenar a mano, intentos y flash.

## Maneras consideradas
- **A. Favoritos y carpetas en la misma ventana (elegida):** un botón, y se guarda sin crear nada antes.
- B. Solo carpetas: más simple, pero obliga a crear una antes de guardar.
- C. Un toque para favorito y otro botón para carpetas: más rápido, pero dos botones en poco sitio.

## Cómo se usa
**Guardar.** Botón ♡ «Guardar» en la mini barra del muro y en el detalle del bloque (♥ si está en alguna carpeta). Abre una hoja con una casilla por carpeta, «Favoritos» la primera, y «Carpeta nueva». Cada casilla guarda al marcarla; «Listo» cierra.

**Ver.** En la pestaña Bloques, una fila «Todos · ♥ Favoritos · Borradores · tus carpetas». Al elegir una:
- salen sus bloques de la pared que se está viendo, con los filtros de siempre;
- debajo, «De otras paredes», solo para consulta;
- al abrir uno, anterior y siguiente se mueven dentro de la carpeta;
- las carpetas propias se renombran o se borran ahí. Borrar una carpeta no borra bloques.

## Reglas
- Nombre de 1 a 40 caracteres (letras, números y símbolos), sin repetir entre las carpetas de un usuario. Mayúsculas y minúsculas cuentan como iguales, y «Favoritos» y «Borradores» están reservados.
- Los borradores no se meten a mano en carpetas: salen solos en «Borradores». Los de la pared activa se editan o borran; los de otras paredes son de consulta.
- Sin sesión, ♡ lleva a entrar (como «¡Hecho!»); la fila de carpetas no aparece.
- Si se borra un bloque, desaparece de todas las carpetas.
- Con 20 carpetas, «Carpeta nueva» avisa del límite.

## Datos
Dos tablas nuevas (carpetas y bloques de cada carpeta) en una migración. La base hace cumplir el dueño (RLS), el límite de 20 y que «Favoritos» no se toque. La aplica el administrador con `npm run db:push`, después de probarla en una transacción que se deshace. La maqueta (`dev-demo`) imita las tablas para probar la interfaz.

## Se deja a quien lo programe
Forma exacta de las tablas, cómo se crea «Favoritos» y los estilos.
