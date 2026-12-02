# Detección de presas: qué se sabe y qué hacer en paredes difíciles

Resumen de lo aprendido con la primera pared real (dos paneles, ~470 presas, logo grande y travesías con fichas). Sirve de guía para paredes más complicadas.

## Cómo está montado
- Detector: YOLOv8n «freeclimbs» (ONNX, entrada fija 2560×2560, un solo tipo de objeto: «presa»). **No se reentrena aquí**: el modelo es el del autor; lo que se ajusta es lo que se hace con sus cajas.
- Contornos: MobileSAM, a partir de la caja (o del toque) de cada presa.
- Aceptación automática: confianza ≥ 0,25. Entre 0,10 y 0,25 solo se **sugiere** («Sugerir»): trazo cian punteado y solo entra si se toca.

## Qué falla y por qué
| Síntoma | Causa | Qué se hace |
|---|---|---|
| Presa grande y clara (blanca) no sale | El modelo duda con volúmenes grandes: confianza ~0,17 | «Sugerir» la ofrece (lado menor ≥ 140 px) |
| Presa larga y fina (regleta roja o blanca) no sale | Confianza 0,19–0,23 y lado menor ~80 px: el filtro de tamaño la dejaba fuera | También candidata si largo ≥ 300 y grosor ≥ 60 px |
| Una presa sugerida «partida en dos» | El detector da dos cajas de la misma presa, una dentro de la otra | De dos candidatas anidadas queda la de más puntuación |
| Fichas de travesía tomadas por presas | Cuadraditos planos de colores con un número: el modelo los ve como presa pequeña, con confianza alta | **Sin resolver en el código** (ver abajo) |
| Letras del logo | Cajas de confianza baja y muy finas | No se ofrecen: el grosor mínimo (60 px) y el tamaño las excluyen |

## Fichas de travesía (pendiente)
Son ~45–55 px, casi cuadradas, azules o moradas, con texto blanco. Una presa pequeña real mide parecido, así que el tamaño solo no las separa sin perder presas pequeñas de verdad. Ideas, de menor a mayor coste: (1) revisarlas a mano en el editor; (2) marcar como sospechosas las pequeñas con contorno casi rectangular y pedir confirmación; (3) reconocer el número con OCR.

### Medido en la pared de madera (2026-12-02, 4088×2415)
De 346 cajas del detector el admin borró 64: **63 son fichas** (papelitos planos con número, más el disco «TOP») y una era un falso positivo grande. Todas miden entre 14 y 61 px de lado, pero hay 93 presas pequeñas legítimas en el mismo rango.
Se probó separarlas con tamaño, aspecto, color dominante, desviación de luminancia y saturación: **ninguna sirve** (AUC 0,44–0,56 con 63 fichas frente a 93 presas pequeñas; una regla «pequeña y casi cuadrada» marca tantas presas buenas como fichas). Una regla simple en la app sería una moneda al aire.
Caminos que sí quedan: (1) usar las fichas borradas como **negativos duros** al reentrenar (Fase 1; ya hay 63 de esta pared), (2) un clasificador pequeño sobre recortes, (3) OCR del número. Se recomienda el (1).

## Reglas generales
- Precisión antes que cobertura: el usuario prefiere añadir a mano unas pocas que borrar falsas.
- Antes de cambiar umbrales, medir con `dev-demo/diag.html` (`?img=…&thr=0.02&noseg=1`, cajas en `window.diag.kept`) y comprobar cuántas candidatas nuevas deja pasar la regla.
- En iPhone: el detector va en WebGPU (fp16), se libera antes de cargar MobileSAM y los contornos van por wasm; con los dos en WebGPU la pestaña se cierra por memoria.

## Reentrenar el detector (tubería, 2026-12-02)
Para que cada pared corregida mejore el modelo. Archivos en `entrenamiento/`; las fotos y los `.zip` nunca se suben a git.
1. Corrige la pared en la app (Corregir presas) y guarda.
2. `python3 dev-demo/copia.py` (copia de solo lectura) y `python3 entrenamiento/preparar.py NOMBRE` → `entrenamiento/salida/NOMBRE.zip` (solo fotos de panel y polígonos).
3. Sube el `.zip` a Drive, `Spraywall-entrenamiento/`, carpeta en «Restringido».
4. Abre `entrenar.ipynb` en Colab (GPU), ejecútalo entero con tu cuenta. Afina desde los pesos del autor, mide **antes y después** y guarda en Drive los `.onnx` (1280 px, fp16 y fp32) y `resultado.json`.
5. Solo si el nuevo mejora, se cambia `config.ts` (modelo y tamaño de entrada) y se valida en el navegador con las fotos reales.

**Pared de examen:** una pared que el modelo no ha visto se empaqueta con `--examen`: no se entrena, solo mide. Cuando el modelo esté pulido, se vuelve a empaquetar sin `--examen` para que entre en el entrenamiento. Mezclarla desde el principio quitaría la única prueba honesta. Si la pared nueva es un panel extra de la versión actual, se aísla por nombre: `python3 entrenamiento/preparar.py NOMBRE --examen --paneles "Panel 3"` (sin `--paneles` iría toda la copia). Para que mida bien, el admin debe corregirla **entera** antes de exportar: las presas reales sin marcar contarían como fallos del modelo.

**Límites:** con 2 paneles (~470 presas) el modelo puede aprender demasiado de esta pared; la validación es por zona del mismo panel, así que sobreestima. El examen con una pared nueva es lo que cuenta. Pesos y código de Ultralytics son AGPL-3.0: el modelo nuevo también.

**Lo aún no hecho:** la app usa hoy el modelo del autor a 2560 px. Un modelo a 1280 px necesita que la detección trocee el panel en teselas de unos 2000 px de foto (misma escala que el entrenamiento) en lugar de reducirlo entero; eso se hará cuando haya un modelo que gane en el examen.

### Fase 0 del aprendizaje continuo (hecha en local, 2026-12-02)
Para aprender de los ajustes del admin hay que saber qué detectó el modelo. Al guardar un panel, el asistente guarda su detección cruda (presas aceptadas, candidatas, motor y tamaño de entrada) en `panel_detections` (migración `20261216100000_detecciones_panel.sql`, solo admin; test `180-detecciones.test.sql`). Comparada con `holds` da: acertadas, **añadidas a mano** (fallos) y **borradas** (falsos positivos: fichas, letras). Es la base de los «negativos duros» de la Fase 1.
**Estado:** el código y la migración están hechos y probados (la migración, en una transacción con rollback sobre `muro-dev`); la migración **no está aplicada** (requiere el OK del admin: `npm run db:push`) y después hay que regenerar `src/data/types.ts` con `npm run db:types`. Solo recoge detecciones de paredes dadas de alta desde ahora; la pared actual no tiene.
