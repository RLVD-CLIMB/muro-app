/**
 * Detector de presas: YOLOv8n "freeclimbs" de John LaRocque, entrenado con muros de presas libres.
 * https://huggingface.co/jwlarocque/yolov8n-freeclimbs-detect-2 — licencia AGPL-3.0.
 * El navegador del admin lo descarga de Hugging Face al detectar (queda en la caché del navegador).
 */
export const MODEL_URL =
  'https://huggingface.co/jwlarocque/yolov8n-freeclimbs-detect-2/resolve/main/yolov8n-freeclimbs-detect-2-fp32.onnx'

/** Debe coincidir con la versión de onnxruntime-web de package.json (los .wasm se cargan del CDN) */
export const ORT_VERSION = '1.31.1'

/** Tamaño de entrada del modelo si no lo declara (el autor indica 2560×2560) */
export const DEFAULT_INPUT_SIZE = 2560
export const SCORE_THRESHOLD = 0.25
export const IOU_THRESHOLD = 0.45
