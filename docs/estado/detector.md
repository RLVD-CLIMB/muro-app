# Carril: Detector de presas (reentrenamiento)

Rama `carril/detector`, carpeta `../muro-detector`. Actualizado: 2026-12-24. **La app se queda con el modelo del autor** (decisión del usuario) hasta tener uno claramente mejor.

## Qué es
La app detecta presas con YOLOv8n «freeclimbs» (modelo del autor, AGPL) en ONNX, y contornos con MobileSAM. Este carril intenta mejorar el modelo con paredes propias corregidas a mano. Detalle completo y tablas de medida: `docs/deteccion-presas.md` (sección «Reentrenar» y siguientes).

## Estado y conclusiones
- **La app sigue con el modelo del autor** (`MODEL_URL` en `src/lib/detect/config.ts`).
- Se entrenó en Colab (T4) con el cuaderno `entrenamiento/entrenar*.ipynb`, desde los pesos del autor. Candidato del 2026-12-10 (`modelos/2026-12-10/candidato-sgd-media-mix50.pt` en Drive): enseña a ignorar fichas numeradas y mezcla pesos con el autor (`mezclar_pesos.py`).
- **Medida a foto entera** (`medir_foto_entera.py`, 2560 px, umbral 0,25, IoU 0,5), la misma que hace el navegador. La medida por teselas de Colab **no es la de la app**: no usarla para decidir.
- 4 paredes nunca vistas, F1 medio: autor 0,925; candidato 0,940; mezcla 50 % 0,943; mezcla 75 % 0,944. Mejora real de 1,5–2 puntos, sobre todo por menos presas no halladas y menos falsas alarmas.
- **El ruido entre entrenamientos es de 2–4 puntos** (3 semillas): las diferencias menores de ~0,04 no se pueden atribuir a nada.
- Techo: más paredes, teselas de 1024 o más épocas no mueven la medida. Un `yolov8s` desde COCO no es concluyente y no cabe a 2560 en iPhone.
- **Criterio de etiquetado único:** un volumen es presa; las colchonetas del autoasegurador no; las fichas numeradas («TOP», «START») y las pinturas no se marcan.
- La corrección de imagen (`correccion.py`: balance de blancos + CLAHE) no ayudó en ninguna variante.
- Colab es ~13× más rápido que un Mac Intel i9 y da los mismos resultados dentro del ruido. El gasto de unidades de Colab es casi todo la máquina encendida sin hacer nada: desconectar al acabar.

## Pendiente
1. **Decidido (2026-12-23):** no se cambia el modelo, tampoco para el muro nuevo de finales de diciembre. Se sigue mejorando; no volver a proponer el cambio hasta tener uno claramente mejor que +1,5–2 puntos.
2. **Publicado el 2026-12-23 (`4def2e7`):** «Sugerir» ofrece presas de cualquier tamaño desde confianza 0,15 (las grandes, desde 0,10) como óvalos, y el contorno se calcula al tocar. Medida en `docs/deteccion-presas.md`, «Ajustes sin cambiar el modelo». **Falta que el usuario lo pruebe en iPhone, en la web publicada**: por la red local no hay WebGPU y la detección tarda minutos. Mirar allí: «Sugerir», tocar varias seguidas y «Añadir» tocando una presa (ahora va por procesador).
3. Cuando haya un modelo claramente mejor: exportar el candidato (o la mezcla elegida) a ONNX **a 2560 y fp16/fp32**, probarlo en el navegador (copia 5270) **y en iPhone** (memoria de WebGPU: ver `aprendizajes.md`), y recién entonces cambiar la URL del modelo y su commit fijado en `config.ts`. Pesos y código de Ultralytics son AGPL: el modelo nuevo también.
4. Presa crema de `panel1` en dos cajas anidadas (`test.fails` en `postprocess.test.ts`): **medido que no conviene arreglarlo**. La regla que lo corrige quita 1 falsa y pierde 3 presas en 18 paredes. Propuesto, sin aprobar: quitar el test.
5. «Fase 0» del aprendizaje continuo: el asistente guarda la detección cruda de cada panel en `panel_detections` (migración `20261216100000`, aplicada). Sirve de base para negativos duros. Solo recoge paredes dadas de alta desde entonces.
6. **Contornos más rápidos: publicados el 2026-12-24 (`6869481`).** El worker recuerda las últimas 6 zonas ya calculadas. Simulando iPhone, tocar una presa junto a otra pasa de ~5,5 s a ~0,3 s, en «Sugerir» y en «Añadir»; la primera de cada zona tarda lo mismo que antes. Los contornos de «Añadir» mejoran un poco (832 buenos de 995, antes 800). Medidas en `docs/deteccion-presas.md`, «Contornos más rápidos». **Falta la prueba en un iPhone real.**
7. **Fichas de travesía tomadas por presas:** el filtro sobre las detecciones está medido y **descartado** (quita 12 falsas de 183 sin perder presas; para quitar 51 pierde 50). En su lugar, **«Revisar dudosas»** (pedido por el usuario): publicado el 2026-12-24 (`c49a98f`); falta que lo pruebe. Detalle en `docs/deteccion-presas.md`.
8. **Revisión de permisos del administrador de sitio (2026-12-24):** hecha y probada contra `spraywall-pruebas`, siempre en transacción deshecha. El resultado se pasó al carril App, que es quien aplica cambios en esa parte de la base; está en las notas compartidas, `permisos-2026-12-24/`.
9. **Corregir presas en el móvil (publicado el 2026-12-24, `c49a98f`):** hecho el arreglo de la lupa y «el primer toque acerca» y el doble toque de ida y vuelta (detalle en `app.md`, aviso del carril Detector). Propuesto y sin empezar: barra abajo con Añadir, Deshacer, Dudosas y Más en vez del «+», «Añadir» apagado al entrar, mandos de la presa en una fila y pestañas ocultas mientras se edita. Falta que el usuario lo pruebe en iPhone.

## Cómo arrancar
- Esta carpeta tiene su propio `node_modules` (antes era un enlace al de `muro-app`, anticuado) y su `dev-demo/` (copiado de `../muro-rediseno`, con datos de prueba). Vista previa: `detector-copia`, puerto 5190.
- Datos: la copia de entrenamiento sin conexión (vista previa `muro-entreno`, puerto 5270; empieza vacía, como admin). **Apagar «Mejorar luz y color»** al subir fotos: el detector se entrena con la foto sin retocar. Las HEIC se pasan a JPEG (`sips -s format jpeg`).
- Exportar: pestaña morada → «Exportar para entrenar» → `dev-demo/entreno/<pared>/` → `python3 entrenamiento/preparar.py NOMBRE --datos dev-demo/entreno/<pared> [--examen]`.
- Colab lee de Drive `Claude/Spraywall` (zips, `correccion.py`, cuaderno). Pide permiso de Drive en cada máquina nueva: lo da el usuario. Paredes de examen: madera y pinturas se reservan, **no entrenar con ellas**.
- Fotos, zips y pesos nunca se suben a git (`entrenamiento/salida/` y `referencias/` están ignorados; los datos viven en la carpeta `../muro-app`).
