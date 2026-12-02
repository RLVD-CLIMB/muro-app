"""Empaqueta fotos y contornos corregidos de UNA pared en un .zip para entrenar (solo biblioteca estándar).

Uso, desde la raíz:  python3 entrenamiento/preparar.py NOMBRE [--examen] [--datos dev-demo/copia]
  NOMBRE     identifica la pared (p. ej. muro-2026-11); sale entrenamiento/salida/NOMBRE.zip
  --examen   la pared no se entrena: sirve solo para medir (pared que el modelo no ha visto)
  --datos    carpeta con datos.json y panelN.jpg (la deja `python3 dev-demo/copia.py`)
  --paneles  solo estos paneles, por nombre y separados por comas (p. ej. "Panel 3"). Sin esto van todos.
             Sirve para aislar una pared nueva añadida a la versión actual y usarla de examen.

El zip lleva solo fotos de panel y polígonos de presas: ni usuarios, ni ascensiones, ni correos.
No se sube a git (entrenamiento/salida/ está ignorada): es tu propiedad y contiene fotos del rocódromo.
"""
import argparse, json, os, zipfile

ap = argparse.ArgumentParser()
ap.add_argument('nombre')
ap.add_argument('--examen', action='store_true')
ap.add_argument('--datos', default='dev-demo/copia')
ap.add_argument('--paneles', default='')
a = ap.parse_args()

db = json.load(open(os.path.join(a.datos, 'datos.json')))
querido = {n.strip().lower() for n in a.paneles.split(',') if n.strip()}
nombres = [p['name'] for p in db['panels']]
if querido and not any(n.lower() in querido for n in nombres):
    raise SystemExit(f'Ningún panel se llama así. Paneles de la copia: {", ".join(nombres)}')
paneles = []
indices = []  # número de cada panel en la copia: de él depende panel{i}.jpg
for i, p in enumerate(db['panels']):
    if querido and p['name'].lower() not in querido:
        continue  # i sigue siendo el de la copia: panel{i}.jpg
    holds = [h['shape'] for h in db['holds'] if h['panel_id'] == p['id'] and h['shape']['type'] == 'polygon']
    indices.append(i)
    paneles.append({'archivo': f'fotos/{a.nombre}-panel{i}.jpg', 'presas': [[(q['x'], q['y']) for q in s['points']] for s in holds]})
meta = {'pared': a.nombre, 'examen': a.examen, 'paneles': paneles}

os.makedirs('entrenamiento/salida', exist_ok=True)
destino = f'entrenamiento/salida/{a.nombre}.zip'
with zipfile.ZipFile(destino, 'w', zipfile.ZIP_STORED) as z:  # JPEG ya va comprimido
    z.writestr('meta.json', json.dumps(meta))
    for i, p in zip(indices, paneles):
        z.write(os.path.join(a.datos, f'panel{i}.jpg'), p['archivo'])
print(destino, f'{os.path.getsize(destino) / 1e6:.1f} MB', [len(p['presas']) for p in paneles], 'presas por panel', '(examen)' if a.examen else '')
