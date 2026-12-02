"""Prueba de preparar.py: con --paneles, cada panel lleva SU foto (no la del panel que tenga el mismo número en el zip).
Se ejecuta con:  python3 -m unittest entrenamiento/test_preparar.py"""
import json, os, subprocess, sys, tempfile, unittest, zipfile

class Preparar(unittest.TestCase):
    def test_cada_panel_lleva_su_foto(self):
        with tempfile.TemporaryDirectory() as t:
            datos = os.path.join(t, 'copia'); os.makedirs(datos)
            paneles = [{'id': f'p{i}', 'name': f'Panel {i + 1}'} for i in range(3)]
            holds = [{'id': f'h{i}', 'panel_id': f'p{i}', 'kind': 'hold', 'shape': {'type': 'polygon', 'points': [{'x': 0, 'y': 0}, {'x': 1, 'y': 0}, {'x': 1, 'y': 1}]}} for i in range(3)]
            json.dump({'panels': paneles, 'holds': holds}, open(os.path.join(datos, 'datos.json'), 'w'))
            for i in range(3):
                open(os.path.join(datos, f'panel{i}.jpg'), 'wb').write(f'foto-{i}'.encode())
            raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            r = subprocess.run([sys.executable, 'entrenamiento/preparar.py', 'x', '--paneles', 'Panel 3', '--datos', datos], cwd=t if False else raiz, capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            try:
                z = zipfile.ZipFile(os.path.join(raiz, 'entrenamiento/salida/x.zip'))
                archivo = json.loads(z.read('meta.json'))['paneles'][0]['archivo']
                self.assertEqual(z.read(archivo), b'foto-2')
            finally:
                os.path.exists(os.path.join(raiz, 'entrenamiento/salida/x.zip')) and os.remove(os.path.join(raiz, 'entrenamiento/salida/x.zip'))

if __name__ == '__main__':
    unittest.main()
