# Muro (nombre provisional)

App web instalable en el móvil para crear, buscar, repetir y valorar bloques sobre un muro de multipresas que cambia cada pocos meses.

- Diseño: `docs/2026-11-26-diseno.md`
- Plan de la fase 1: `docs/superpowers/plans/2026-11-27-fase-1.md`
- Guía para fotografiar el muro: `docs/guia-fotos.md`

## Requisitos
Node 22 o superior.

## Uso
```bash
npm install
npm run dev     # abre en http://localhost:5173 y en la red local para probar desde el móvil
npm test
npm run build
```

## Detección automática de presas
La app usa el modelo [yolov8n-freeclimbs-detect-2](https://huggingface.co/jwlarocque/yolov8n-freeclimbs-detect-2)
de John LaRocque, entrenado con muros de presas libres y publicado con licencia **AGPL-3.0**. El navegador del admin
lo descarga de Hugging Face al crear una pared. Por esa licencia, el código de esta app es público.

## Contornos de presas
Los contornos de cada presa se calculan con [MobileSAM](https://github.com/ChaoningZhang/MobileSAM), de Chaoning Zhang
y otros (arXiv:2306.14289; código con licencia Apache-2.0). Los pesos que usa la app son la conversión a ONNX
de [Acly/MobileSAM](https://huggingface.co/Acly/MobileSAM), con licencia **MIT**, descargada de Hugging Face con una
revisión fijada. Si no se pueden cargar, las presas se marcan con elipses.

## Fotos HEIC
Para abrir fotos HEIC en navegadores que no saben, se usa [heic-to](https://github.com/hoppergee/heic-to) (LGPL-3.0, con libheif), cargada solo cuando hace falta.
