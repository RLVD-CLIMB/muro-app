#!/usr/bin/env python3
"""Copia de seguridad de solo lectura: tablas, cuentas y fotos del muro, en ~/Spraywall-copias/<fecha>/.

    python3 scripts/copia_seguridad.py                 # todo
    python3 scripts/copia_seguridad.py --sin-cuentas   # sin correos ni contraseñas

No escribe nada en Supabase. La copia contiene correos y contraseñas cifradas: no la compartas.
Se guarda fuera del proyecto a propósito: los servidores de desarrollo sirven la carpeta del
proyecto a quien esté en la misma red.
"""
import datetime
import json
import os
import subprocess
import sys

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
accounts = '--sin-cuentas' not in sys.argv


def query(sql):
    # --agent no: la salida es siempre la lista de filas, se lance desde donde se lance
    r = subprocess.run(['npx', 'supabase', 'db', 'query', '--remote', '--read-only', '--agent', 'no', '--output-format', 'json', sql],
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit('No se pudo leer la base de datos:\n' + r.stderr[-2000:])
    return json.loads(r.stdout[r.stdout.index('['):])


# Todas las tablas propias, las que haya: así la copia sigue valiendo cuando se añadan más
tables = ['public.' + r['tablename'] for r in query("select tablename from pg_tables where schemaname = 'public' order by 1")]
if accounts:
    tables += ['auth.users', 'auth.identities']

# Fuera del proyecto: nada de aquí lo puede servir Vite
out = os.path.join(os.path.expanduser('~/Spraywall-copias'), datetime.datetime.now().strftime('%Y-%m-%d-%H%M%S'))
os.makedirs(os.path.join(out, 'fotos'), mode=0o700)
os.chmod(out, 0o700)

total = {}
data = {}
for table in tables:
    rows = query(f"select coalesce(json_agg(t), '[]'::json) as r from {table} t")[0]['r']
    data[table] = rows
    total[table] = len(rows)
    path = os.path.join(out, table + '.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(rows, f, ensure_ascii=False)
    os.chmod(path, 0o600)

ref = open('supabase/.temp/project-ref').read().strip()
photos = [p['image_path'] for p in data.get('public.panels', [])]
for path in photos:
    target = os.path.join(out, 'fotos', path.replace('/', '__'))
    url = f'https://{ref}.supabase.co/storage/v1/object/public/wall-photos/{path}'
    # curl usa los certificados del sistema
    subprocess.run(['curl', '-sSf', '-o', target, url], check=True)

for table, n in total.items():
    print(f'{n:>6}  {table}')
print(f'{len(photos):>6}  fotos del muro')
print(f'\nCopia guardada en {os.path.abspath(out)}')
