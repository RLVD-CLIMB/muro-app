#!/usr/bin/env python3
"""Genera los iconos PNG de la PWA (public/icons) con la biblioteca estándar de Python.

Dibujo: fondo negro (--bg de src/styles.css) con una presa de escalada y su agujero del tornillo.
Uso:  python3 scripts/make-icons.py
"""
import os
import struct
import zlib

BG = (0x00, 0x00, 0x00)
HOLD = (0xFF, 0x6B, 0x35)    # resina naranja
SHADE = (0xC2, 0x41, 0x0C)   # canto inferior, da volumen
LIGHT = (0xFF, 0xA0, 0x70)   # brillo del borde donde se agarra
HOLE = (0x1C, 0x1C, 0x1E)
WASHER = (0xB8, 0xBC, 0xC4)
SS = 4  # muestras por eje para suavizar bordes


def smooth(points, steps=16):
    """Curva cerrada suave (Catmull-Rom) que pasa por los puntos, en coordenadas 0..1."""
    out = []
    n = len(points)
    for i in range(n):
        p0, p1, p2, p3 = (points[(i + k - 1) % n] for k in range(4))
        for s in range(steps):
            t = s / steps
            out.append(tuple(
                0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t
                       + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t ** 3)
                for a in (0, 1)))
    return out


# Presa tipo "canto": más ancha que alta e irregular, dentro de la zona segura del icono
BODY = smooth([(0.17, 0.47), (0.25, 0.28), (0.45, 0.22), (0.62, 0.28), (0.80, 0.27), (0.86, 0.45),
               (0.79, 0.67), (0.60, 0.79), (0.38, 0.78), (0.21, 0.66)])
LIP = smooth([(0.25, 0.40), (0.33, 0.30), (0.46, 0.28), (0.61, 0.35), (0.75, 0.33), (0.79, 0.40),
              (0.64, 0.44), (0.46, 0.38), (0.33, 0.39)])


def inside(poly, x, y):
    hit = False
    j = len(poly) - 1
    for i, (xi, yi) in enumerate(poly):
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            hit = not hit
        j = i
    return hit


def color_at(px, py):
    d2 = (px - 0.52) ** 2 + (py - 0.56) ** 2
    if not inside(BODY, px, py):
        return BG
    if d2 <= 0.040 ** 2:
        return HOLE
    if d2 <= 0.072 ** 2:
        return WASHER
    if inside(LIP, px, py):
        return LIGHT
    # La parte que queda por debajo del cuerpo desplazado hacia arriba es la sombra
    return HOLD if inside(BODY, px + 0.015, py + 0.085) else SHADE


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
                    color = color_at(px, py)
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
    # Safari y los buscadores piden además /favicon.ico: un ICO con un PNG de 48 px dentro
    png = render(48)
    with open(os.path.join(out, "..", "favicon.ico"), "wb") as f:
        f.write(struct.pack("<HHHBBBBHHII", 0, 1, 1, 48, 48, 0, 0, 1, 32, len(png), 22) + png)
    print("favicon.ico: 48x48")


if __name__ == "__main__":
    main()
