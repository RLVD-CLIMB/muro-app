"""Medida a foto entera de las paredes examen (salida/examen-*.zip), como la app: panel a 2560 de lado mayor, umbral 0,25, NMS 0,45, IoU 0,5 con la verdad.
Uso: python3 entrenamiento/medir_foto_entera.py modelo.pt [otro.pt ...]  (necesita ultralytics; en Mac Intel: Python 3.12 + torch 2.2.2)
Imprime por pared precisión/recall a 0,25, F1, AP50 y F1 máximo, y guarda salida/medidas/<modelo>.json"""
import glob, json, os, sys, zipfile
import numpy as np
from PIL import Image
from ultralytics import YOLO
ROOT = os.path.dirname(os.path.abspath(__file__))
ZIPS = f'{ROOT}/salida'
CACHE = f'{ROOT}/salida/_medida'  # carpeta ignorada por git
def paneles():
    out = {}
    for zp in sorted(glob.glob(f'{ZIPS}/examen-*.zip')):
        pared = os.path.basename(zp)[7:-4]; raiz = f'{CACHE}/{pared}'
        if not os.path.exists(raiz): zipfile.ZipFile(zp).extractall(raiz)
        meta = json.load(open(f'{raiz}/meta.json')); lst = []
        for n, p in enumerate(meta['paneles']):
            im = Image.open(f"{raiz}/{p['archivo']}").convert('RGB'); s = 2560 / max(im.size)
            im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
            ruta = f'{raiz}/p{n}_2560.jpg'; im.save(ruta, quality=95)
            gt = np.array([[min(q[0] for q in poly) * s, min(q[1] for q in poly) * s, max(q[0] for q in poly) * s, max(q[1] for q in poly) * s] for poly in p['presas']])
            lst.append((ruta, gt))
        out[pared] = lst
    return out
def iou(a, b):
    x1 = np.maximum(a[:, None, 0], b[None, :, 0]); y1 = np.maximum(a[:, None, 1], b[None, :, 1]); x2 = np.minimum(a[:, None, 2], b[None, :, 2]); y2 = np.minimum(a[:, None, 3], b[None, :, 3])
    i = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    aa = (a[:, 2] - a[:, 0]) * (a[:, 3] - a[:, 1]); bb = (b[:, 2] - b[:, 0]) * (b[:, 3] - b[:, 1])
    return i / (aa[:, None] + bb[None, :] - i)
def evaluar(modelo, P, thr=0.25):
    m = YOLO(modelo); res = {}
    for pared, lst in P.items():
        tp = fp = fn = 0; todas = []; ngt = 0
        for ruta, gt in lst:
            r = m.predict(ruta, imgsz=2560, conf=0.001, iou=0.45, device='cpu', verbose=False, max_det=1000)[0]
            b = r.boxes.xyxy.cpu().numpy(); sc = r.boxes.conf.cpu().numpy(); o = np.argsort(-sc); b, sc = b[o], sc[o]
            usado = np.zeros(len(gt), bool); ok = np.zeros(len(b), bool)
            M = iou(b, gt) if len(b) and len(gt) else np.zeros((len(b), len(gt)))
            for i in range(len(b)):
                c = np.where(~usado & (M[i] >= 0.5))[0]
                if len(c): j = c[np.argmax(M[i][c])]; usado[j] = True; ok[i] = True
            sel = sc >= thr
            tp += int((ok & sel).sum()); fp += int((~ok & sel).sum()); fn += int(len(gt) - (usado & True).sum() if False else 0)
            # recall a umbral: GT cubierta por detecciones >= thr
            cub = np.zeros(len(gt), bool)
            for i in np.where(sel)[0]:
                c = np.where(~cub & (M[i] >= 0.5))[0]
                if len(c): cub[c[np.argmax(M[i][c])]] = True
            fn += int((~cub).sum()); ngt += len(gt); todas.append((sc, ok))
        sc = np.concatenate([t[0] for t in todas]); ok = np.concatenate([t[1] for t in todas]); o = np.argsort(-sc); ok = ok[o]
        ctp = np.cumsum(ok); prec = ctp / np.arange(1, len(ok) + 1); rec = ctp / ngt
        ap = float(np.sum((rec[1:] - rec[:-1]) * prec[1:]) + rec[0] * prec[0]) if len(ok) else 0.0
        f1s = 2 * prec * rec / np.maximum(prec + rec, 1e-9); kmax = int(np.argmax(f1s)) if len(f1s) else 0; scs = sc[o]
        P_ = tp / max(tp + fp, 1); R_ = (ngt - fn) / ngt
        res[pared] = dict(gt=ngt, cajas=tp + fp, fp=fp, fn=fn, precision=round(P_, 3), recall=round(R_, 3), f1=round(2 * P_ * R_ / max(P_ + R_, 1e-9), 3), ap50=round(ap, 3), f1max=round(float(f1s[kmax]), 3), thr_f1max=round(float(scs[kmax]), 2))
    return res
if __name__ == '__main__':
    P = paneles()
    for modelo in sys.argv[1:]:
        r = evaluar(modelo, P); nom = os.path.basename(os.path.dirname(modelo)) + '_' + os.path.basename(modelo)[:-3]
        os.makedirs(f'{ROOT}/salida/medidas', exist_ok=True); json.dump(r, open(f'{ROOT}/salida/medidas/{nom}.json', 'w'), indent=1)
        print('MODELO', modelo.split('/')[-2:], flush=True)
        for k, v in r.items(): print('  ', k, v, flush=True)
