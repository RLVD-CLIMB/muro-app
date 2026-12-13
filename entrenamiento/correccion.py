"""Corrección de imagen antes del detector (experimento): balance de blancos «mundo gris» + contraste local (CLAHE) en la luminancia.
Se aplica a la foto del panel ya escalada como en la app (lado mayor 2560), igual al entrenar que al detectar.
Si gana en las paredes examen habría que repetirla igual en el navegador: por eso es simple y determinista."""
import cv2
import numpy as np

def corregir(rgb: np.ndarray) -> np.ndarray:
    """rgb: uint8 alto×ancho×3. Devuelve otra imagen del mismo tamaño y tipo."""
    f = rgb.astype(np.float32)
    medias = f.reshape(-1, 3).mean(0) + 1e-6
    f *= medias.mean() / medias  # cada canal a la media gris: quita la dominante de la luz
    lab = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_RGB2LAB)
    lab[..., 0] = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(lab[..., 0])
    return cv2.cvtColor(lab, cv2.COLOR_LAB2RGB)
