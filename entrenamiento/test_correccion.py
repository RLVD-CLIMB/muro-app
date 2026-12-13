"""Prueba de correccion.py. Necesita numpy y opencv (en Colab ya están).
Se ejecuta con:  python3 -m unittest entrenamiento/test_correccion.py"""
import os, sys, unittest
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from correccion import corregir

class Correccion(unittest.TestCase):
    def test_quita_dominante_de_color(self):
        foto = np.zeros((64, 64, 3), np.uint8)
        foto[..., 0], foto[..., 1], foto[..., 2] = 180, 120, 60  # luz anaranjada
        foto[:, :32] //= 2  # mitad en sombra, para que haya algo que contrastar
        r, g, b = corregir(foto).reshape(-1, 3).mean(0)
        self.assertLess(max(r, g, b) - min(r, g, b), 12)

    def test_misma_forma_y_tipo(self):
        foto = np.random.default_rng(0).integers(0, 256, (50, 70, 3), dtype=np.uint8)
        out = corregir(foto)
        self.assertEqual((out.shape, out.dtype), (foto.shape, np.uint8))

    def test_sube_el_contraste_de_una_foto_apagada(self):
        y = np.linspace(100, 140, 128, dtype=np.uint8)
        foto = np.repeat(np.repeat(y[:, None, None], 128, 1), 3, 2)
        self.assertGreater(corregir(foto).std(), foto.std())  # CLAHE con límite 2: sube poco a propósito (no amplifica ruido)

if __name__ == '__main__':
    unittest.main()
