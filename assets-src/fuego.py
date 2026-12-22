"""Arma el atlas de llamas (site/img/fuego.webp, 48 cuadros en 8x6, en bucle) con la simulación de fuego_sim.py.
Uso: python fuego.py carpeta_temporal [vista.png]"""
import sys
from pathlib import Path
import numpy as np, cv2
from PIL import Image
N, COL, FIL, CW, CH, MEZCLA, INI = 48, 8, 6, 192, 224, 14, 44
OUT = Path(__file__).resolve().parent.parent / "site/img/fuego.webp"
a = np.load(Path(sys.argv[1]) / "llama.npy"); print(a.shape)
a = np.stack([cv2.GaussianBlur(q, (0, 0), sigmaX=.8, sigmaY=1.5) for q in a])  # sin grano: lenguas alargadas
a = a[INI:INI + N + MEZCLA] / np.percentile(a[INI:][a[INI:] > 1e-3], 97)
med = a.max(0); fil = np.where(med.max(1) > .12)[0]; col = np.where(med.max(0) > .12)[0]; print("ocupa", fil[[0, -1]], col[[0, -1]])
y0, y1, x0, x1 = max(0, fil[0] - 4), fil[-1] + 2, max(0, col[0] - 4), col[-1] + 5
c = a[:, y0:y1, x0:x1].copy()
for i in range(MEZCLA): p = i / MEZCLA; c[i] = c[i] * p + c[N + i] * (1 - p)  # bucle sin salto
def color(t):
    t = cv2.resize(t, (CW, CH), interpolation=cv2.INTER_CUBIC); t = np.clip(t + 1.3 * (t - cv2.GaussianBlur(t, (0, 0), 7)), 0, None)
    b = 1 - np.exp(-1.9 * t)
    e = np.stack([np.clip(1.75 * b ** 1.2, 0, 1), np.clip(1.3 * b ** 1.75, 0, 1) * .92, np.clip(1.1 * b ** 4, 0, 1) * .6], -1)
    y, x = np.mgrid[0:CH, 0:CW] / np.array([CH, CW])[:, None, None]
    return (e * (np.clip(np.minimum(x, 1 - x) / .06, 0, 1) * np.clip(y / .06, 0, 1) * np.clip((1 - y) / .05, 0, 1))[..., None] * 255).astype(np.uint8)
at = np.zeros((FIL * CH, COL * CW, 3), np.uint8)
for i in range(N): at[i // COL * CH:(i // COL + 1) * CH, i % COL * CW:(i % COL + 1) * CW] = color(c[i])
Image.fromarray(at).save(OUT, quality=82, method=5); print(OUT.stat().st_size // 1024, "KB")
if len(sys.argv) > 2: Image.fromarray(at[:CH * 2]).save(sys.argv[2])
