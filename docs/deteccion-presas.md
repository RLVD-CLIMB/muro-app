# Detección de presas: qué se sabe y qué hacer en paredes difíciles

Resumen de lo aprendido con la primera pared real (dos paneles, ~470 presas, logo grande y travesías con fichas). Sirve de guía para paredes más complicadas.

## Cómo está montado
- Detector: YOLOv8n «freeclimbs» (ONNX, entrada fija 2560×2560, un solo tipo de objeto: «presa»). **No se reentrena aquí**: el modelo es el del autor; lo que se ajusta es lo que se hace con sus cajas.
- Contornos: MobileSAM, a partir de la caja (o del toque) de cada presa.
- Aceptación automática: confianza ≥ 0,25. Por debajo solo se **sugiere** («Sugerir»): óvalo cian punteado que solo entra si se toca, y entonces se calcula su contorno. Desde 0,15, de cualquier tamaño; entre 0,10 y 0,15, solo las grandes o largas.

## Qué falla y por qué
| Síntoma | Causa | Qué se hace |
|---|---|---|
| Presa grande y clara (blanca) no sale | El modelo duda con volúmenes grandes: confianza ~0,17 | «Sugerir» la ofrece (lado menor ≥ 140 px) |
| Presa larga y fina (regleta roja o blanca) no sale | Confianza 0,19–0,23 y lado menor ~80 px: el filtro de tamaño la dejaba fuera | También candidata si largo ≥ 300 y grosor ≥ 60 px |
| Una presa sugerida «partida en dos» | El detector da dos cajas de la misma presa, una dentro de la otra | De dos candidatas anidadas queda la de más puntuación |
| Fichas de travesía tomadas por presas | Cuadraditos planos de colores con un número: el modelo los ve como presa pequeña, con confianza alta | **Sin resolver en el código** (ver abajo) |
| Letras del logo | Cajas de confianza baja y muy finas | Por debajo de 0,15 no se ofrecen (grosor mínimo de 60 px y tamaño); por encima pueden salir como sugerencia |

## Fichas de travesía (pendiente)
**2026-12-24:** el camino (2), un clasificador sobre las detecciones, está medido y descartado; ver «Filtro de fichas sobre las detecciones» al final.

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
1. Da de alta y corrige la pared en la **copia de entrenamiento** (preview `muro-entreno`, puerto 5270): empieza vacía, como admin, y no tiene conexión con la base real. Las fotos HEIC se pasan antes a JPEG (`sips -s format jpeg`) en `referencias/entrenamiento/`.
2. Pestaña morada → «Exportar para entrenar»: deja cada pared en `dev-demo/entreno/<pared>/`. Luego `python3 entrenamiento/preparar.py NOMBRE --datos dev-demo/entreno/<pared> [--examen]` → `entrenamiento/salida/NOMBRE.zip` (solo fotos de panel y polígonos). Una pared ya guardada en la base real también vale: `python3 dev-demo/copia.py` y `preparar.py` sin `--datos`.
3. Sube los `.zip` y `entrenamiento/correccion.py` a Drive, `Claude/Spraywall/`, carpeta en «Restringido».
4. Abre `entrenar.ipynb` en Colab (GPU), ejecútalo entero con tu cuenta. Afina desde los pesos del autor, mide **antes y después** y mide **cada pared examen por separado** y da el veredicto (gana solo si en todas tiene más precisión y no menos recall); guarda en Drive los `.onnx` (2560 px, fp16 y fp32) y `resultado.json`.
5. Solo si el nuevo mejora, se cambia `config.ts` (modelo y tamaño de entrada) y se valida en el navegador con las fotos reales.

**Pared de examen:** una pared que el modelo no ha visto se empaqueta con `--examen`: no se entrena, solo mide. Cuando el modelo esté pulido, se vuelve a empaquetar sin `--examen` para que entre en el entrenamiento. Mezclarla desde el principio quitaría la única prueba honesta. Si la pared nueva es un panel extra de la versión actual, se aísla por nombre: `python3 entrenamiento/preparar.py NOMBRE --examen --paneles "Panel 3"` (sin `--paneles` iría toda la copia). Para que mida bien, el admin debe corregirla **entera** antes de exportar: las presas reales sin marcar contarían como fallos del modelo.

**Límites:** con 2 paneles (~470 presas) el modelo puede aprender demasiado de esta pared; la validación es por zona del mismo panel, así que sobreestima. El examen con una pared nueva es lo que cuenta. Pesos y código de Ultralytics son AGPL-3.0: el modelo nuevo también.

**Corregir la imagen antes del detector (experimento, 2026-12-04):** `entrenamiento/correccion.py` (balance de blancos «mundo gris» + CLAHE en la luminancia, sobre el panel ya a 2560). El cuaderno mide cuatro variantes por pared examen: autor, autor con foto corregida, nuevo, y nuevo entrenado y medido con fotos corregidas. Medido en local con el modelo del autor (`dev-demo/diag.html`, umbral 0,25, acierto con IoU ≥ 0,5): madera P 0,807→0,813 y R 0,979→0,969; pared nueva P 0,661→0,659 y R 0,967→0,959. Corregir solo al detectar no ayuda en fotos bien iluminadas; queda por ver si ayuda entrenando con ellas.

**Primer reentrenamiento con paredes nuevas (2026-12-04):** entrenan `muro-2026-11`, `kilter` (Kilterboard, 2 fotos) y `spraywall-ninos` (3 fotos); examen `examen-cuerdas`, `examen-madera` y `examen-pared-nueva`. Copia de entrenamiento sin conexión: preview `muro-entreno` (5270). Resultado por pared (precisión/recall, teselas): cuerdas autor 0,845/0,855 → nuevo 0,890/0,873; pared nueva 0,759/0,911 → 0,811/0,903; madera 0,876/0,876 → 0,813/0,872. **No gana** (madera empeora) y la corrección de imagen no ayuda en ninguna variante. En la madera, a panel entero como la app: autor 67 falsas y 6 perdidas, nuevo 72 y 14. Las falsas nuevas son sobre todo **volúmenes** (el nuevo los marca como presa porque en `spraywall-ninos` se marcaron los triangulares, y en la madera no) y trozos de volúmenes; las perdidas, regletas largas y finas y alguna presa grande. En la copia, «Importar paredes anteriores» (pestaña morada) carga en borrador las paredes de `dev-demo/entreno/_import/` (madera, pared nueva y 2026-11, sacadas de sus zips) para re-etiquetarlas. Al subir fotos nuevas a la copia, **apagar «Mejorar luz y color»**: el detector se entrena con la foto sin retocar. Lección: hace falta un **criterio único de etiquetado** (¿un volumen es presa?) en todas las paredes antes de volver a entrenar.

**Segundo reentrenamiento (2026-12-04, volúmenes marcados):** criterio fijado: **un volumen es presa; las colchonetas del autoasegurador no**. Se añadieron 7 volúmenes (madera 2, pared nueva 2, 2026-11 3). Mismo cuaderno y paredes, en T4. Precisión/recall: cuerdas autor 0,845/0,855 → nuevo 0,881/0,864; pared nueva 0,759/0,897 → 0,790/0,904; madera 0,874/0,867 → 0,821/0,887. **Gana en cuerdas y pared nueva; en madera sigue perdiendo precisión**, aunque ya encuentra más presas que el autor. La corrección de imagen sigue sin decidir nada. Modelos en Drive `modelos/2026-12-04` (la vuelta anterior, en `modelos/2026-12-04-sin-volumenes`). A panel entero, en la madera (umbral 0,25, IoU 0,5): autor 69 falsas y 10 perdidas; nuevo 63 falsas y 23 perdidas. En los dos, **casi todas las falsas son fichas numeradas** (números, «TOP», «START»), más algún trozo de volumen. Las perdidas del nuevo son sobre todo presas de poco contraste con la madera (grises, beis), presas en sombra y regletas finas. Siguiente: fotos de entrenamiento con fichas sin marcar y más paredes de madera.

**Pared con pinturas (2026-12-09):** fotos de otro rocódromo (capturas de pantalla de ~1200 px) con triángulos, letras y una figura pintados. Sin etiquetar nada, entre las 40 cajas más grandes que marca cada modelo: el del autor da unas 3 falsas (con confianza ≤0,46); el nuevo, unas 17, con confianza de hasta 0,83: triángulos blancos y negros, letras de la banda roja y una puerta oscura. Es la consecuencia de entrenar con «un volumen es presa»: el nuevo confunde lo pintado con volúmenes. Conclusión: esa pared entra a entrenar **sin marcar las pinturas**, como ejemplo negativo. Prueba: `dev-demo/diag-lote.html?imgs=…` (dos modelos, varias fotos).

**Colab frente a Mac y ruido entre entrenamientos (2026-12-09, medido):**
- **Ruido:** la misma configuración con 3 semillas en Colab (T4) varía 2–4 puntos entre vueltas (precisión madera 0,780–0,821; recall pared nueva 0,868–0,908). Misma semilla = mismo resultado. El entrenamiento del 2026-12-04 con las mismas fotos difirió hasta 0,04 del de hoy. **Las diferencias menores de ~0,04 no se pueden atribuir a nada.** Robusto en las 3 semillas: precisión mayor que el autor en cuerdas y pared nueva, menor en madera; los recalls caen dentro del ruido.
- **Mac (Intel i9, 32 GB, solo CPU; Python 3.12 + torch 2.2.2 + ultralytics 8.4.226):** 61 s por época, 40 épocas = 40,6 min, frente a ~5 s por época en la T4 (≈13× más lento). Resultado semilla 0 en el Mac: cuerdas 0,869/0,880, madera 0,789/0,873, pared nueva 0,787/0,889: dentro del rango de las semillas de Colab (como mucho 0,008 fuera). La medición del modelo del autor da lo mismo en Mac y Colab (diferencia máxima 0,005).
- **Coste Colab:** el entrenamiento puro son unos 4–5 min por modelo; casi todo el gasto de unidades es la máquina conectada sin hacer nada (desconectar al acabar). `dev-demo` y el entorno del Mac están en el scratchpad de la sesión, no en el repo.

**Corrección importante: la medida de Colab no es la de la app (2026-12-09).** Las tablas anteriores de «precisión/recall» de Colab se calculan por teselas con Ultralytics, que da la precisión y el recall en el umbral de máximo F1 de cada modelo, no en el 0,25 que usa la app. Con una medida única a foto entera, como la app (`entrenamiento/medir_foto_entera.py`; reproduce exactamente el navegador: autor en la madera, 348 cajas, 69 falsas, 10 perdidas), el modelo del autor **no pierde contra ninguno de los nuestros** en las tres paredes de examen:

| Modelo | Cuerdas F1 / AP50 | Madera F1 / AP50 | Pared nueva F1 / AP50 |
|---|---|---|---|
| Autor | 0,916 / 0,940 | 0,876 / 0,959 | 0,778 / 0,767 |
| 2026-12-04 sin volúmenes | 0,859 / 0,935 | 0,858 / 0,925 | 0,788 / 0,797 |
| 2026-12-04 con volúmenes | 0,861 / 0,921 | 0,863 / 0,941 | 0,773 / 0,726 |
| 2026-12-09 semilla 0 (Colab) | 0,859 / 0,928 | 0,856 / 0,931 | 0,770 / 0,744 |
| 2026-12-09 semilla 0 (Mac) | 0,886 / 0,929 | 0,843 / 0,925 | 0,785 / 0,750 |

(F1 a umbral 0,25; AP50 sin umbral.) En cuerdas el nuevo da más falsas (31–44 frente a 13): detecta las colchonetas. En la madera pierde recall (0,88–0,94 frente a 0,965). Las conclusiones «gana en cuerdas y pared nueva» de arriba **no se sostienen** con esta medida. Para decidir se usa la medida a foto entera, y la de teselas solo para parar el entrenamiento.

**Tamaño de entrada:** se entrena con teselas de 640 a la escala de la app (lado mayor del panel en 2560) y se exporta a 2560 como el del autor, así que la app solo cambiaría la URL del modelo (`config.ts`), sin trocear.

### Fase 0 del aprendizaje continuo (hecha en local, 2026-12-02)
Para aprender de los ajustes del admin hay que saber qué detectó el modelo. Al guardar un panel, el asistente guarda su detección cruda (presas aceptadas, candidatas, motor y tamaño de entrada) en `panel_detections` (migración `20261216100000_detecciones_panel.sql`, solo admin; test `180-detecciones.test.sql`). Comparada con `holds` da: acertadas, **añadidas a mano** (fallos) y **borradas** (falsos positivos: fichas, letras). Es la base de los «negativos duros» de la Fase 1.
**Estado:** el código y la migración están hechos y probados (la migración, en una transacción con rollback sobre `muro-dev`); la migración ya está aplicada y `src/data/types.ts` la incluye. Solo recoge detecciones de paredes dadas de alta desde ahora; la pared actual no tiene.

## Fase A (2026-12-09): 7 configuraciones × 3 semillas, medidas a foto entera

F1 medio (± semiamplitud entre semillas) a umbral 0,25, con `entrenamiento/medir_foto_entera.py`:

| Configuración | Cuerdas | Madera | Pared nueva |
|---|---|---|---|
| **Autor** | **0,916** | 0,876 | 0,778 |
| base (todo) | 0,869 ± 0,008 | 0,851 ± 0,005 | 0,778 ± 0,011 |
| sin Kilter | 0,885 ± 0,016 | 0,843 ± 0,011 | 0,775 ± 0,010 |
| sin spraywall-niños | 0,872 ± 0,019 | 0,839 ± 0,010 | 0,782 ± 0,007 |
| sin muro-2026-11 | 0,847 ± 0,013 | 0,875 ± 0,005 | 0,783 ± 0,026 |
| congelar 20 capas | 0,875 ± 0,007 | 0,861 ± 0,006 | 0,784 ± 0,004 |
| sin congelar | 0,858 ± 0,016 | 0,826 ± 0,005 | 0,791 ± 0,012 |
| lr0 bajo | = base (idéntico) | | |

Lecciones: **`lr0` no tiene efecto** (con `optimizer='auto'` Ultralytics lo ignora y elige AdamW), así que «lr bajo» repite «base». Ningún modelo nuestro supera al autor en cuerdas (+0,03 a +0,07 de margen sobre el ruido ≈ 0,01–0,02); en madera solo «sin muro-2026-11» lo iguala. Quitar una pared de las tres no mejora de forma clara. Congelar más (20 capas) es lo más parecido al autor y lo menos malo. Pendiente: fijar `optimizer='SGD'` para que `lr0` valga y probar valores bajos.

## Mezcla de pesos autor + afinado (2026-12-09)

`entrenamiento/mezclar_pesos.py modelo.pt etiqueta` interpola los pesos del autor con los de un modelo afinado al 25, 50 y 75 % y deja `soup_<etiqueta>_aNN.pt`; se miden con `medir_foto_entera.py`. F1 a foto entera, una sola semilla (0), modelos de Colab:

| Mezcla | Cuerdas | Madera | Pared nueva |
|---|---|---|---|
| Autor | 0,916 | 0,876 | 0,778 |
| base afinado solo | 0,869 | 0,851 | 0,778 |
| autor + base 25 % | 0,917 | 0,882 | 0,785 |
| autor + base 50 % | 0,917 | 0,875 | 0,797 |
| autor + base 75 % | 0,901 | 0,880 | 0,787 |
| autor + congelar-20 25 % | 0,919 | 0,878 | 0,776 |
| autor + congelar-20 50 % | 0,911 | 0,873 | 0,787 |
| autor + congelar-20 75 % | 0,912 | 0,869 | 0,792 |

La mezcla **recupera el nivel del autor** donde el afinado perdía (cuerdas 0,87→0,92) y sube algo en pared nueva (hasta +0,02), pero las diferencias con el autor están dentro del ruido (1–2 puntos): todavía no es una mejora demostrada. Pendiente: repetir con las otras semillas y con la fase B. (Un primer intento con un fallo del script —modificaba los pesos al mezclar— se descartó.)

**Mezclas con 3 semillas (2026-12-09)** — F1 medio (mín–máx entre semillas) a foto entera; autor 0,916 / 0,876 / 0,778:

| Mezcla | Cuerdas | Madera | Pared nueva |
|---|---|---|---|
| base 25 % | 0,916 (0,909–0,923) | 0,878 | 0,785 |
| base 50 % | 0,911 (0,899–0,917) | 0,874 | 0,795 (0,793–0,797) |
| base 75 % | 0,899 | 0,870 | 0,791 |
| congelar-20 25 % | 0,924 (0,919–0,928) | 0,879 | 0,777 |
| congelar-20 50 % | 0,912 | 0,876 | 0,784 |
| congelar-20 75 % | 0,907 | 0,869 | 0,785 |

Tendencia estable entre semillas: más peso nuestro → baja cuerdas y sube pared nueva. **El 50 % no es el mejor en todo**; ninguna mezcla supera al autor en las tres paredes más allá de ~0,02 (la mejor en cada pared: congelar-20 25 % en cuerdas +0,008, base 50 % en pared nueva +0,017). El examen (≈590 presas) no permite afirmar mejora; sí que **no empeora**.

### Fase B (2026-12-10): 3 paredes nuevas en el entrenamiento

Se añaden gris (392 presas), volúmenes (718) y pintada (372). La azul (407) es examen nuevo. 3 semillas, medida a foto entera, umbral 0,25. Media de F1 por pared:

| Modelo | cuerdas | madera | pared-nueva | azul | media | AP50 media |
|---|---|---|---|---|---|---|
| Autor | 0,916 | 0,876 | 0,778 | 0,972 | 0,885 | 0,915 |
| Fase A sin mezclar | 0,869 | 0,851 | 0,778 | 0,913 | 0,853 | 0,890 |
| Fase B sin mezclar | 0,859 | 0,867 | 0,777 | 0,943 | 0,862 | 0,901 |
| Fase B mezcla 25 % | 0,914 | 0,880 | 0,784 | 0,974 | 0,888 | 0,924 |
| Fase B mezcla 50 % | 0,901 | 0,887 | 0,788 | 0,971 | 0,887 | 0,923 |

- Los datos nuevos mejoran nuestro modelo sin mezclar (recall medio 0,899 → 0,938; en la azul 0,871 → 0,977).
- La mejor mezcla empata con el autor: las diferencias de F1 (≤0,006) son del tamaño del ruido entre semillas. No se cambia el modelo de la app.
- Posible sesgo: las etiquetas de la azul partieron de detecciones de ambos modelos y luego se corrigieron a mano.

### Corrección del examen `pared-nueva` (2026-12-10)

De las 62 falsas alarmas del autor, 52 caían en las paredes de al lado, que no estaban etiquetadas. Se puntúa solo la cara central (se descarta toda detección con el centro fuera, como `boxesToShapes`). Ninguna presa etiquetada queda fuera.

| Modelo | pared-nueva F1 | media F1 de las 4 |
|---|---|---|
| Autor | 0,937 (antes 0,778) | 0,925 |
| Fase B sin mezclar | 0,935 | 0,901 |
| Fase B mezcla 25 % | 0,943 | 0,928 |
| Fase B mezcla 50 % | 0,947 | 0,926 |
| Fase A mezcla 50 % | 0,953 | 0,926 |

Conclusión sin cambios: las mezclas empatan con el autor en la media.

### Falsas alarmas en `examen-madera` (2026-12-10, revisadas a ojo)

De las 69 del autor, unas 61 son fichas de bloque y rótulos (TOP, START, FINISH, cintas), 3 son pared vacía o una tubería y 5 son dudosas (trozos de presa o volumen). El etiquetado del examen está bien; las fichas son el fallo principal. Nuestras mezclas dan casi las mismas (≈59 al 50 %).

### Enseñar a ignorar las fichas (noche del 2026-12-10)

Datos solo para estos entrenamientos (las etiquetas originales no cambian):
- **L:** 191 presas reales que faltaban en las paredes de entrenamiento (elegidas a ojo entre detecciones del autor).
- **F:** unas 600 fichas falsas pegadas sin etiqueta (rótulos y cintas sintéticos, más 11 recortes reales de paredes de entrenamiento).

21 entrenamientos en Colab desde el modelo del autor, 3 semillas por variante, cada uno mezclado con el autor al 25/50/75 %. F1 a foto entera, umbral 0,25 (media de 3 semillas):

| Modelo (mezcla 50 %) | cuerdas | madera | pared-nueva | azul | media |
|---|---|---|---|---|---|
| Autor | 0,916 | 0,876 | 0,937 | 0,972 | 0,925 |
| L | 0,906 | 0,884 | 0,950 | 0,973 | 0,928 |
| F | 0,902 | 0,906 | 0,954 | 0,974 | 0,934 |
| LF | 0,905 | 0,908 | 0,959 | 0,973 | **0,936** |
| LF con SGD, lr0 0,002 | 0,915 | 0,894 | 0,949 | 0,975 | 0,933 |
| LF con 20 capas congeladas | 0,914 | 0,878 | 0,950 | 0,974 | 0,929 |
| LF con SGD, lr0 0,005 | 0,907 | 0,896 | 0,951 | 0,973 | 0,931 |
| LF con SGD, 120 épocas | 0,907 | 0,899 | 0,954 | 0,973 | 0,933 |
| **Candidato:** media de pesos de las 3 semillas SGD | 0,919 | 0,894 | 0,949 | 0,974 | 0,934 |

Sobre las 996 presas de los 4 exámenes:

| | encontradas | perdidas | falsas alarmas |
|---|---|---|---|
| Autor | 961 | 35 | 112 |
| Candidato | 953 | 43 | 85 |

- La mejora viene de las fichas. Más épocas, más paso o más capas congeladas no aportan.
- El candidato iguala o mejora el F1 del autor en las 4 paredes: gana en madera (+0,018) y pared-nueva (+0,012); cuerdas y azul son empate. A cambio pierde 8 presas más y da 27 falsas alarmas menos.
- Cautelas: las fichas falsas se diseñaron mirando los fallos del examen de madera, y el candidato se eligió entre muchas variantes probadas en las mismas 4 paredes. La ventaja real puede ser menor. Confirmar con una pared que no se haya usado.
- La app sigue con el modelo del autor. Antes de cambiarlo: exportar a ONNX y probar en Safari/iPhone.
- Pesos y scripts: Drive `Claude/Spraywall/modelos/2026-12-10/` (`candidato-sgd-media-mix50.pt`, `scripts/`).

### Confirmación con 4 paredes nuevas (2026-12-10)

Fotos que ninguna variante había visto, premarcadas con la unión de autor y candidato y corregidas a mano (870 presas). Zips `entrenamiento/salida/*-examen2.zip`.

| Pared | F1 autor | F1 candidato | falsas (autor → cand.) | perdidas (autor → cand.) |
|---|---|---|---|---|
| pinturas | 0,890 | 0,919 | 30 → 21 | 1 → 1 |
| volúmenes | 0,954 | 0,966 | 6 → 4 | 10 → 8 |
| cintas | 0,985 | 0,995 | 5 → 1 | 1 → 1 |
| números | 0,936 | 0,945 | 34 → 25 | 15 → 16 |
| **total** | media 0,941 | media 0,956 | **75 → 51** | **27 → 26** |

El candidato (`candidato-sgd-media-mix50.pt`) gana en las 4 sin perder presas. La variante sin SGD (media de LF al 50 %) saca media 0,959 y solo 39 falsas, pero pierde 33 presas: se descarta.

Siguiente: exportar a ONNX (fp16 y fp32, 2560), probar en la copia y en iPhone, y cambiar `MODEL_BASE` solo con el OK del usuario.

### Ronda con fotos autoetiquetadas (2026-12-10): no mejora

Se añadieron al entrenamiento 10 fotos nuevas etiquetadas solas (3228 presas: las que ven los dos modelos o una con confianza ≥0,6; las dudosas, tapadas en gris). 8 entrenamientos, medidos en las 8 paredes de examen (1866 presas):

| Modelo | F1 medio | presas perdidas | falsas alarmas |
|---|---|---|---|
| Autor | 0,933 | 62 | 187 |
| Candidato | **0,945** | 69 | **136** |
| Autoetiquetado, SGD, mezcla 50 % | 0,941 | 64 | 158 |
| Autoetiquetado, mezcla 50 % (la mejor de la ronda) | 0,942 | 59 | 162 |

Ninguna mezcla nueva supera al candidato: se mantiene. El candidato mejora el F1 del autor en las 8 paredes; a cambio, pierde 7 presas más y da 51 falsas alarmas menos. Pesos de la ronda: Drive `modelos/2026-12-10/pseudo/`.

### Entrenar con 6 paredes de examen, reservando madera y pinturas (2026-12-11)

Receta del candidato (SGD, 3 semillas promediadas) añadiendo cuerdas, pared-nueva (solo la cara central), azul, cintas, números y volúmenes. Medido solo en las 2 paredes no usadas (415 presas). Orden `ordenes/06_reserva2.py`; pesos en Drive `modelos/2026-12-11/`.

| Modelo | F1 madera | F1 pinturas | perdidas | falsas |
|---|---|---|---|---|
| Autor | 0,876 | 0,890 | 11 | 99 |
| Candidato | 0,894 | 0,919 | 13 | 75 |
| Nuevo, mezcla 50 % | 0,897 | 0,916 | 10 | 77 |
| Nuevo, mezcla 75 % | **0,914** | 0,912 | **10** | **67** |

La mezcla al 50 % (la comparación fijada de antemano) empata con el candidato. La del 75 % mejora madera 2 puntos y baja pinturas 0,7; se eligió después de ver los datos y son solo 2 paredes: confirmarla con las paredes nuevas antes de sustituir al candidato. Madera y pinturas quedan como paredes fijas para comparar rondas futuras.

### Examen con 4 paredes nuevas (2026-12-11)

Fotos 30, 32, 38 y 40 de Descargas (1160 presas), premarcadas con la unión de los tres modelos y corregidas a mano. Ningún modelo las había visto. Zips `entrenamiento/salida/foto-NN-examen-3.zip`; medidas en Drive `modelos/2026-12-11/medidas_examen3.json`. La 46 y la 36 no se corrigieron y no cuentan.

| Modelo | F1 medio | perdidas | falsas |
|---|---|---|---|
| Autor | 0,960 | 46 | 35 |
| Candidato (2026-12-10) | 0,964 | 45 | 28 |
| Nuevo, mezcla 50 % | 0,968 | 36 | 33 |
| Nuevo, mezcla 75 % | 0,962 | 34 | 40 |

Las diferencias son de 1 a 3 presas por pared: la medida está cerca del techo. La mezcla al 75 % no repite su ventaja en madera; la del 50 % empata con el candidato (menos perdidas, algo más de falsas). **No hay un ganador claro entre candidato y nuevo; ambos igualan o superan al autor.** Cautela: el premarcado salió de estos mismos modelos, lo que favorece a todos por igual.

## Ronda final con paredes difíciles corregidas a mano (2026-12-12)

Entrenó con todas las paredes corregidas (incluidas las del examen 3 y 4 «difíciles» elegidas por el mayor desacuerdo entre modelos: 27, 24, 26, 22), receta LF + SGD, 3 semillas, mezcla con el autor. Se midió en las dos paredes reservadas (madera y pinturas), a escala de la app (F1, falsos negativos, falsos positivos):

| Modelo | madera | pinturas | media F1 |
|---|---|---|---|
| autor | .876 (10/69) | .890 (1/30) | .883 |
| candidato (2026-12-10) | .894 (12/54) | .919 (1/21) | .907 |
| nuevo_mix50 (2026-12-11) | .897 (9/55) | .916 (1/22) | .907 |
| final_mix25 | .882 | .906 | .894 |
| final_mix50 | .894 (10/56) | .899 (1/27) | .897 |
| final_mix75 | .909 (9/47) | .902 (2/25) | .906 |
| final_mix100 | .917 (12/38) | .883 (5/27) | .900 |

Conclusión: los modelos finales no superan al candidato anterior; todos mejoran al autor en ~2 puntos F1, sobre todo por menos falsos positivos. Más paredes corregidas ya no suben la medida (techo). El modelo de la app sigue siendo el del autor. Pendiente: exportar el candidato a ONNX y probarlo en iPhone antes de cambiar `MODEL_BASE`.

## Comparación en 4 paredes no vistas, mitad de la foto 27 y límites (2026-12-12)

Medida a foto entera (2560, conf .25, IoU .5). Datos en Drive `modelos/2026-12-11/final/medidas_examen4.json` y `modelos/2026-12-12/{mitad27,limites}/medidas.json`.

- **4 paredes nunca vistas (madera, pinturas, 36, 46), F1 medio:** autor .925; candidato .940; nuevo_mix50 .943; final_mix75 .944. Empate entre los nuestros (≤ .004), +1,5–2 puntos sobre el autor, sobre todo por menos presas no halladas (36: 36 → 15; 46: 38 → 19).
- **Mitad derecha de la foto 27 (dos texturas, nunca vista):** autor .757 (60 no halladas); entrenado sin la 27 (A) .848–.862; con su mitad izquierda (B) .847–.873. Las presas de dos texturas se aprenden con las demás paredes; la mitad izquierda no añade una mejora distinguible del ruido. Entrenar más fuerte (mix100) sube las falsas (15 → ~30).
- **Límites (misma receta B):** teselas de 1024: .921 (mix75) / .914 (mix100), sin mejora sobre 640 (.924 / .923). yolov8s desde COCO, 1 semilla: .861 de media; mejor en madera (.933, 21 falsas) pero peor en las demás (pinturas .69 con 102 falsas). No concluyente (no parte del modelo del autor), y una `s` no cabe a 2560 en el iPhone.
- Conclusión: techo ~.94 de F1 medio en estas paredes con la `n` del autor; más datos de la misma clase o más resolución de tesela no lo mueven. La medida solo evalúa cajas, no contornos.

## Ajustes sin cambiar el modelo (2026-12-23)

Modelo del autor en el navegador (WebGPU, foto entera a 2560, IoU 0,5) sobre las 18 paredes corregidas que no son de entrenamiento original (exámenes 1–3 y «difíciles», 5511 presas). Reproduce las medidas anteriores (madera: 68 falsas y 10 perdidas). `pared-nueva` se recorta aquí de forma aproximada: su cifra no es comparable con la de arriba.

| Ajuste | F1 medio | falsas | perdidas |
|---|---|---|---|
| **Hoy** (umbral 0,25, NMS 0,45) | 0,913 | 325 | 480 |
| Umbral 0,20 / 0,30 | 0,911 / 0,910 | 382 / 296 | 435 / 527 |
| NMS 0,40 / 0,50 | 0,913 / 0,912 | 319 / 330 | 485 / 475 |
| Quitar cajas anidadas (≥80 % dentro de otra) | 0,902 | 297 | 621 |
| Quitar anidadas solo si son de tamaño parecido (arregla la presa crema) | 0,912 | 324 | 483 |
| Segunda pasada con la foto en espejo | 0,913 | 350 | 461 |
| Espejo + ampliar por zonas (1,6×) | 0,914 | 335 | 477 |

- **Ningún ajuste automático mejora**: todo queda dentro de ±0,002 o empeora. Los umbrales actuales están bien puestos. Las cajas anidadas suelen ser presas de verdad encima de un volumen: no quitarlas.
- De las 480 perdidas: 201 el modelo no las ve, 222 las ve con confianza 0,05–0,25, 37 son cajas mal ajustadas y 20 las quita la supresión. 287 de las 480 están en las fotos 24, 26 y 27.

**«Sugerir» está desaprovechado.** Con el filtro de tamaño (≥140 px o larga y fina) en 17 paredes (sin `pared-nueva`) ofrece 14 cajas y 5 son presas perdidas. Mismo cálculo, sin segunda pasada, quitando el filtro de tamaño:

| Regla | ofrece | son presas | acierto | por pared |
|---|---|---|---|---|
| Hoy | 14 | 5 | 36 % | ~1 |
| Confianza ≥0,20 | 61 | 33 | 54 % | ~4 |
| Confianza ≥0,15 | 153 | 70 | 46 % | ~9 |
| Confianza ≥0,10 | 286 | 107 | 37 % | ~17 |

**Hecho (2026-12-23):** confianza ≥0,15, y se conservan las grandes desde 0,10: ofrece 164 y 73 son presas (45 %).
- Las sugerencias salen como óvalos, sin pasar por MobileSAM (3 contornos tardaban ~15 s en iPhone). El contorno se calcula al tocar una, sin bloquear: se pueden tocar varias seguidas. Si no sale, se queda el óvalo y se avisa.
- En `muro-2026-11` ofrece 20 y solo 1 es presa: ahí el modelo pierde 6 presas en total y casi no hay nada que recuperar. «Sugerir» ayuda en las paredes donde el modelo falla más.
- iPhone: el worker recargaba MobileSAM entero en cada petición con procesador; ahora lo reutiliza (en un Mac simulando iPhone: 9 s el primer contorno, 5 s los siguientes). «Añadir» tocando una presa iba por WebGPU también en iPhone, justo lo que cierra la pestaña; ahora va por procesador (~10 s). Sin probar en un iPhone real.

## Contornos más rápidos (2026-12-24)
Casi todo lo que tarda un contorno es la codificación de MobileSAM de su zona (1024×1024 px de la foto); sacar después la máscara de una presa es casi inmediato. Antes se repetía en cada toque.
- El worker recuerda las últimas **6 zonas** (4 MB cada una) de cada foto (`rememberCrops` en `segmentCore.ts`). `segmentHolds.ts` le dice qué foto es con un número por `Blob`, así que el editor baja la foto de cada panel **una sola vez** y reutiliza el mismo `Blob`. Si se vuelve a bajar, cuenta como otra foto.
- «Añadir» recortaba 700 px centrados en el toque, y nunca coincidía con nada. Ahora usa la zona de la rejilla que le toca, la misma que las sugerencias (`cropFor` con el punto: siempre cae en la rejilla). Si la presa se sale de la zona, segundo intento con 1400 px centrados, como antes.

| En un Mac simulando iPhone (todo por procesador), 8 presas vecinas | Antes | Ahora |
|---|---|---|
| «Sugerir»: contorno al tocar | 5,5 s cada una | 5,5 s la primera de cada zona, 0,3 s las demás |
| «Añadir» tocando una presa | 5,5 s cada una | 5,3 s la primera de cada zona, 0,3 s las demás |

Una foto de 1762×3993 tiene hasta 18 zonas. La primera petición suma además la carga del modelo. **Sin probar en un iPhone real.**

**«Añadir» no empeora, mejora algo.** 995 presas de 19 paredes corregidas, tocando en su centro y comparando con el contorno corregido (IoU):

| | Antes (700 px centrados) | Ahora (zona de la rejilla) |
|---|---|---|
| Contorno bueno (IoU ≥0,7) | 800 (80,4 %) | 832 (83,6 %) |
| No sale (se pone un círculo) | 137 | 103 |
| Muy malo (IoU <0,3) | 25 | 25 |
| IoU medio | 0,772 | 0,819 |

De las 22 fotos, sube en 16, queda igual en 4 y baja en 2 (una presa en cada una). Cautela: los contornos corregidos salieron en su mayoría de MobileSAM con esta misma rejilla, así que la comparación la favorece un poco.

## Filtro de fichas sobre las detecciones (2026-12-24): descartado
Prueba de un clasificador pequeño que decide, para cada caja aceptada (confianza ≥0,25), si es presa o no, sin tocar el detector. Regresión logística sobre los 256 rasgos que MobileSAM ya calcula de la zona (media dentro de la máscara y, en una variante, también alrededor), más tamaño y forma. 24 paredes corregidas, dejando fuera cada vez la pared que se evalúa; **madera y pinturas nunca entran en el entrenamiento**. 8301 presas y 183 falsas.

Ojo con las etiquetas: en `muro-2026-11`, `examen-pared-nueva` y `spraywall-ninos` las «falsas» son presas de verdad de la cara vecina, sin marcar. Se quitaron como ejemplos de falsa. Las otras falsas son fichas numeradas, discos de grado, «TOP», letras de logos, pintadas, chapas de seguro, tornillos y manchas de magnesio.

| Presas buenas que se pierden | Falsas que quita (de 183) | En madera (de 38) |
|---|---|---|
| 0 | 12 | 0 |
| 2 | 21 | 1 |
| 5 | 23 | 1 |
| 10 | 24 | 1 |
| 50 | 51 | 12 |

- Es la variante con 930 fichas dibujadas por ordenador como ejemplos extra. Sin ellas: 14, 22, 24, 29 y 46, y en madera 0, 0, 0, 0 y 1. Se probaron unas 20 combinaciones de rasgos y ajustes; ninguna cambia la conclusión.
- El corte se elige mirando estas mismas paredes, así que en una pared nueva iría algo peor.
- Las fichas dibujadas sí ayudan a ordenar la madera (AUC 0,915 → 0,965; con un corte hecho a medida quitaría 20 de 38 sin perder ninguna), pero ese corte cambia de una pared a otra y no se puede saber antes de corregirla.
- **Decisión: no se lleva a la app.** Para quitar una parte útil de las fichas borra presas buenas, y el usuario no se entera de que faltan.

**Alternativa medida, sin modelo nuevo: señalar en vez de borrar.** De las 10 detecciones con menor confianza de cada pared, 72 de 210 son falsas (una de cada tres, el 39 % de todas las falsas). El clasificador, usado igual, encuentra 65. De ahí sale «Revisar dudosas».

## «Revisar dudosas» (2026-12-24, sin publicar)
Opción «Dudosas» del botón «+» del editor de presas. Vuelve a pasar el detector por la foto de cada panel, coge las 10 aceptadas con menor confianza (`REVIEW_PER_PANEL`, `leastSure` en `postprocess.ts`) y las empareja con las presas ya marcadas: la que tiene el centro dentro de la detección y más cerca del suyo. Luego pregunta por cada una, ampliada en la lupa: «Sí» o «No, borrar». No guarda sola y cada borrado se deshace.
- No guarda confianzas en la base: por eso sirve también para paredes antiguas. Repetirlo vuelve a preguntar por las que se dejaron.
- Una detección cuya presa ya se borró no se pregunta, ni se sustituye por la siguiente: la medida es sobre las 10 primeras.
- En la copia local de la pared del grupo (3 paneles, 500 presas): 27 preguntas y unas 15 no eran presas (fichas numeradas, letras del rótulo, sombras y media presa repetida). Mirado a ojo, una sola pared.
- Si al guardar alguna borrada está en un bloque, la base rechaza el borrado entero. El editor devuelve esas presas y deja guardar las demás (`HoldInUseError.holdIds`).
