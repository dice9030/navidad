"""Prepara las escenas: foto ampliada, mapa de profundidad y máscara del portal (puerta/arco).
Uso: ../../.venv-img/Scripts/python build.py [--debug carpeta]
La profundidad usa Depth Anything V2 small (ONNX, local) del proyecto tambo."""
import sys
from pathlib import Path
import cv2, numpy as np, onnxruntime as ort
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "site" / "img"
MODEL = HERE.parent.parent / "tambo/assets-src/models/depth-v2-small.onnx"
W, H = 1344, 756
# Hueco por el que se cruza a la escena siguiente, en píxeles de la foto original
PORTAL = {
    "puerta": [(587, 198), (762, 188), (762, 578), (587, 578)],
    "sala": [(1046, 524), (1046, 312), (1084, 275), (1156, 275), (1193, 312), (1193, 541)],
    "taller": [(319, 489), (319, 322), (357, 284), (466, 284), (504, 322), (504, 523)],
}
debug = Path(sys.argv[sys.argv.index("--debug") + 1]) if "--debug" in sys.argv else None
sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
MEAN, STD = np.array([.485, .456, .406]), np.array([.229, .224, .225])

for n in ["puerta", "sala", "taller", "noel"]:
    im = Image.open(HERE / f"raw/{n}.jpg").convert("RGB")
    big = im.resize((2016, 1134), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 70, 2))
    big.save(OUT / f"{n}.webp", quality=84, method=5)
    im.resize((1008, 567), Image.LANCZOS).save(OUT / f"{n}-m.jpg", quality=80)

    x = (np.asarray(im.resize((924, 518), Image.BICUBIC)) / 255. - MEAN) / STD
    d = sess.run(None, {sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    d = cv2.resize(d, (1008, 567), interpolation=cv2.INTER_CUBIC)
    lo, hi = np.percentile(d, 1), np.percentile(d, 99.5)
    d8 = (np.clip((d - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)
    d8 = cv2.GaussianBlur(cv2.bilateralFilter(d8, 9, 40, 9), (0, 0), 1.8)
    # canal R = profundidad, canal G = portal
    m = Image.new("L", (W * 2, H * 2), 0)
    if n in PORTAL:
        ImageDraw.Draw(m).polygon([(a * 2, b * 2) for a, b in PORTAL[n]], fill=255)
    m = m.resize((1008, 567), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.8))
    Image.merge("RGB", (Image.fromarray(d8), m, Image.new("L", m.size))).save(OUT / f"{n}-map.png", optimize=True)
    if debug:
        dbg = im.copy()
        if n in PORTAL:
            ImageDraw.Draw(dbg).polygon(PORTAL[n], outline=(0, 255, 255))
            xs, ys = zip(*PORTAL[n]); c = (min(xs) - 40, min(ys) - 40, max(xs) + 40, max(ys) + 40)
            c = dbg.crop(c); c.resize((int(c.width * 700 / c.height), 700)).save(debug / f"{n}.png")
        Image.fromarray(d8).resize((672, 378)).save(debug / f"{n}-d.png")
    print(n, "ok")
if debug:
    s = Image.new("RGB", (1500, 700)); x = 0
    for n in PORTAL:
        c = Image.open(debug / f"{n}.png"); s.paste(c, (x, 0)); x += c.width + 10
    s.save(debug / "portales.png")
    s = Image.new("L", (1344, 756))
    for i, n in enumerate(["puerta", "sala", "taller", "noel"]):
        s.paste(Image.open(debug / f"{n}-d.png"), (i % 2 * 672, i // 2 * 378))
    s.save(debug / "prof.png")
