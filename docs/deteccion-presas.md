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

## Reglas generales
- Precisión antes que cobertura: el usuario prefiere añadir a mano unas pocas que borrar falsas.
- Antes de cambiar umbrales, medir con `dev-demo/diag.html` (`?img=…&thr=0.02&noseg=1`, cajas en `window.diag.kept`) y comprobar cuántas candidatas nuevas deja pasar la regla.
- En iPhone: el detector va en WebGPU (fp16), se libera antes de cargar MobileSAM y los contornos van por wasm; con los dos en WebGPU la pestaña se cierra por memoria.
