/**
 * Detector de presas: YOLOv8n "freeclimbs" de John LaRocque, entrenado con muros de presas libres.
 * https://huggingface.co/jwlarocque/yolov8n-freeclimbs-detect-2 — licencia AGPL-3.0.
 * El navegador del admin lo descarga de Hugging Face al detectar (queda en la caché del navegador). Revisión fijada: si el autor cambiara el archivo, la app seguiría con este.
 */
const MODEL_BASE =
  'https://huggingface.co/jwlarocque/yolov8n-freeclimbs-detect-2/resolve/70bfd1ab33c90a8d5e37715843daf72416f88335/'
/** Media precisión (6,9 MB): la mitad de memoria en la tarjeta gráfica, que es lo que cierra la pestaña en un iPhone. Misma entrada y salida en float32. */
export const MODEL_FP16_URL = `${MODEL_BASE}yolov8n-freeclimbs-detect-2-fp16.onnx`
/** Respaldo con procesador, por si la tarjeta gráfica no puede con fp16 */
export const MODEL_URL = `${MODEL_BASE}yolov8n-freeclimbs-detect-2-fp32.onnx`

/** Debe coincidir con la versión de onnxruntime-web de package.json (los .wasm se cargan del CDN) */
export const ORT_VERSION = '1.31.1'

/** Tamaño de entrada del modelo si no lo declara (el autor indica 2560×2560) */
export const DEFAULT_INPUT_SIZE = 2560
export const SCORE_THRESHOLD = 0.25
export const IOU_THRESHOLD = 0.45
/** Por debajo de SCORE_THRESHOLD y desde aquí, una caja de cualquier tamaño se ofrece como sugerencia (nunca se añade sola) */
export const SUGGEST_ANY_SIZE_SCORE = 0.15
/** Entre esta puntuación y la anterior, solo si es grande */
export const SUGGEST_MIN_SCORE = 0.1
/** Lado menor mínimo (px de la foto del panel) para sugerir con tan poca puntuación: las pequeñas suelen ser ruido */
export const SUGGEST_MIN_SIDE = 140
/** Cuántas presas por panel se ofrecen en «Revisar dudosas»: con 10, una de cada tres no es una presa (docs/deteccion-presas.md) */
export const REVIEW_PER_PANEL = 10

/**
 * Segmentador de contornos: MobileSAM (codificador y decodificador de una máscara), licencia MIT.
 * https://huggingface.co/Acly/MobileSAM — revisión fijada.
 */
const SAM_BASE_URL = 'https://huggingface.co/Acly/MobileSAM/resolve/0d3b403339b4674a82493d5e97964dd78089ddc8/'
export const SAM_ENCODER_URL = `${SAM_BASE_URL}mobile_sam_image_encoder.onnx`
export const SAM_DECODER_URL = `${SAM_BASE_URL}sam_mask_decoder_single.onnx`
