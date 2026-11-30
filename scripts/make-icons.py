#!/usr/bin/env python3
"""Genera los iconos PNG de la PWA (public/icons) con la biblioteca estándar de Python.

Dibujo plano: fondo oscuro (--bg de src/styles.css) con tres presas redondas.
Uso:  python3 scripts/make-icons.py
"""
import os
import struct
import zlib

BG = (0x0F, 0x11, 0x15)
ACCENT = (0x3B, 0x82, 0xF6)
WHITE = (0xF3, 0xF4, 0xF6)
SS = 4  # muestras por eje para suavizar bordes

# Presas en coordenadas relativas (0..1): (centro x, centro y, radio)
HOLDS = [
    (0.32, 0.36, 0.13, ACCENT),
    (0.68, 0.56, 0.13, WHITE),
    (0.36, 0.76, 0.10, ACCENT),
]


def render(size: int) -> bytes:
    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r = g = b = 0.0
            for sy in range(SS):
                for sx in range(SS):
                    px = (x + (sx + 0.5) / SS) / size
                    py = (y + (sy + 0.5) / SS) / size
                    color = BG
                    for cx, cy, rad, col in HOLDS:
                        if (px - cx) ** 2 + (py - cy) ** 2 <= rad * rad:
                            color = col
                    r += color[0]
                    g += color[1]
                    b += color[2]
            n = SS * SS
            row += bytes((int(r / n + 0.5), int(g / n + 0.5), int(b / n + 0.5)))
        rows.append(b"\x00" + bytes(row))
    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8 bits, RGB, sin transparencia
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main() -> None:
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "icons")
    os.makedirs(out, exist_ok=True)
    targets = {"icon-192.png": 192, "icon-512.png": 512, "apple-touch-icon.png": 180}
    for name, size in targets.items():
        with open(os.path.join(out, name), "wb") as f:
            f.write(render(size))
        print(f"{name}: {size}x{size}")


if __name__ == "__main__":
    main()
