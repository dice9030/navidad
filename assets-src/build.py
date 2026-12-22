"""Prepara las escenas: foto ampliada, mapa de profundidad, máscara del hueco y vista de la escena siguiente dentro del hueco.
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
RAW = {"puerta": "puerta-cerrada", "sala": "sala-2", "taller": "taller-2", "lejos": "noel-lejos", "noel": "noel-2"}
# Hueco por el que se cruza a la escena siguiente, en píxeles de la foto
PORTAL = {
    "puerta": [(579, 185), (766, 185), (766, 575), (579, 575)],
    "sala": [(952, 260), (1011, 196), (1143, 166), (1201, 226), (1201, 622), (952, 569)],
    "taller": [(317, 300), (352, 269), (470, 271), (503, 312), (503, 516), (317, 526)],
}
# Escena siguiente ya colocada dentro del hueco: (cuál, punto del hueco, punto de esa foto, tamaño). Igual que 'portal' y 'entra' en recorrido.js
DENTRO = {"taller": ("lejos", (440, 386), (975, 284), .35), "sala": ("taller", (1090, 400), (520, 400), .66)}
debug = Path(sys.argv[sys.argv.index("--debug") + 1]) if "--debug" in sys.argv else None
sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
MEAN, STD = np.array([.485, .456, .406]), np.array([.229, .224, .225])
foto = {n: np.asarray(Image.open(HERE / f"raw/{r}.jpg").convert("RGB"))[6:6 + H].copy() for n, r in RAW.items()}

def sillon(im):
    """El sillón rojo de la sala queda delante del arco: se recorta para que no lo tape la escena siguiente."""
    m = np.full((H, W), cv2.GC_BGD, np.uint8); m[380:680, 850:1210] = cv2.GC_PR_BGD; m[425:660, 850:955] = cv2.GC_PR_FGD
    cv2.fillPoly(m, [np.array([(915, 485), (960, 465), (1035, 460), (1040, 480), (1020, 560), (1005, 640), (930, 640), (915, 600)])], cv2.GC_PR_FGD)
    cv2.fillPoly(m, [np.array([(935, 490), (970, 475), (1025, 470), (1010, 550), (995, 625), (945, 620), (930, 560)])], cv2.GC_FGD)
    cv2.grabCut(im[..., ::-1].copy(), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    f = cv2.morphologyEx(((m == 1) | (m == 3)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, l, st, _ = cv2.connectedComponentsWithStats(f)
    return cv2.morphologyEx((l == 1 + st[1:, 4].argmax()).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))

def hueco(n):  # máscara al doble de tamaño
    m = Image.new("L", (W * 2, H * 2), 0)
    ImageDraw.Draw(m).polygon([(a * 2, b * 2) for a, b in PORTAL[n]], fill=255)
    m = np.asarray(m).astype(np.float32) / 255
    if n == "sala": m = m * (1 - cv2.resize(delante.astype(np.float32), (W * 2, H * 2)))
    return cv2.GaussianBlur(m, (0, 0), 1.5)

def disparidad(im):
    x = (np.asarray(Image.fromarray(im).resize((924, 518), Image.BICUBIC)) / 255. - MEAN) / STD
    d = sess.run(None, {sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    return cv2.resize(d, (1008, 567), interpolation=cv2.INTER_CUBIC)

delante = sillon(foto["sala"])
grande = {n: np.asarray(Image.fromarray(i).resize((2016, 1134), Image.LANCZOS)) for n, i in foto.items()}
for n in ("taller", "sala"):  # primero el taller, para que la sala lo muestre completo
    otra, (px, py), (qx, qy), s = DENTRO[n]; k = 1.5
    A = np.float32([[s, 0, (px - qx * s) * k], [0, s, (py - qy * s) * k]])
    src = cv2.GaussianBlur(grande[otra], (0, 0), .35 / s)
    v = cv2.warpAffine(src, A, (2016, 1134), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    m = cv2.resize(hueco(n), (2016, 1134), interpolation=cv2.INTER_AREA)[..., None]
    # sombra suave junto al marco para que se lea como un espacio detrás
    som = 1 - .3 * np.clip(cv2.GaussianBlur(1 - m[..., 0], (0, 0), 7), 0, 1)[..., None]
    grande[n] = (grande[n] * (1 - m) + v * som * m).clip(0, 255).astype(np.uint8)

for n in RAW:
    big = Image.fromarray(grande[n])
    big.filter(ImageFilter.UnsharpMask(1.6, 60, 2)).save(OUT / f"{n}.webp", quality=84, method=5)
    if n != "lejos": big.resize((1008, 567), Image.LANCZOS).save(OUT / f"{n}-m.jpg", quality=80)
    d = disparidad(foto[n])
    if n == "lejos":
        # Noel a 1.5 y la pared a 4.17: así, al caminar, crecen igual que en la foto de cerca
        pared, el = np.median(d[int(120*.75):int(200*.75), int(500*.75):int(850*.75)]), np.median(d[int(380*.75):int(480*.75), int(930*.75):int(1010*.75)])
        d8 = (np.clip((d - pared) / (el - pared) * .561, 0, .9) * 255).astype(np.uint8)
    else:
        lo, hi = np.percentile(d, 1), np.percentile(d, 99.5)
        d8 = (np.clip((d - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)
    d8 = cv2.GaussianBlur(cv2.bilateralFilter(d8, 9, 40, 9), (0, 0), 1.8)
    f = np.zeros((567, 1008), np.float32)
    if n == "lejos":
        # Noel, su sillón y la mesa van como una figura rígida a 1.5: al caminar crecen sin deformarse.
        # Se separan del piso porque sobresalen de la profundidad que tiene el piso en esa misma fila.
        r = d8 / 255.; piso = np.median(r[:, 400:450], 1); piso[:345] = .14
        fig = (r > np.maximum(piso, .14)[:, None] + .07).astype(np.uint8); fig[:, :500] = 0; fig[:150] = 0
        # la chimenea se pega a la pared: así coincide con la de la foto de cerca
        q = piso.copy(); q[:345] = 0; plana = np.minimum(r, q[:, None]); p = np.zeros(r.shape, np.float32); p[:, :500] = 1  # y el árbol: así no se estira al salir de la vista
        p = cv2.GaussianBlur(p, (0, 0), 3); d8 = d8 * (1 - p) + plana * 255 * p
        c, l, st, _ = cv2.connectedComponentsWithStats(fig); fig = np.isin(l, [i for i in range(1, c) if st[i, 4] > 3000]).astype(np.uint8)
        fig = cv2.dilate(cv2.morphologyEx(fig, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)), np.ones((5, 5), np.uint8))
        f = cv2.GaussianBlur(fig.astype(np.float32), (0, 0), .8); d8 = (d8 * (1 - f) + 143 * f).astype(np.uint8)
    m = np.zeros((567, 1008), np.float32)
    if n in PORTAL:  # el marco queda en un plano parejo para que la cámara lo cruce sin deformarlo
        xs, ys = zip(*PORTAL[n]); k = .75
        x0, y0, x1, y1 = [round(v * k) for v in (min(xs), min(ys), max(xs), max(ys))]
        g = 26 if n == "puerta" else 18
        lados = [d8[y0:y1, x1 + 4:x1 + g].ravel()] + ([] if n == "sala" else [d8[y0:y1, x0 - g:x0 - 4].ravel()])
        v = float(np.median(np.concatenate(lados))); plano = np.zeros(d8.shape, np.float32)
        plano[y0 - g:y1 + 4, x0 - g:x1 + g] = 1
        if n == "sala": plano *= 1 - cv2.resize(cv2.dilate(delante, np.ones((9, 9), np.uint8)).astype(np.float32), (1008, 567))
        plano = cv2.GaussianBlur(plano, (0, 0), 3 if n == "sala" else 5)
        d8 = (d8 * (1 - plano) + v * plano).astype(np.uint8)
        print(n, "distancia del marco:", round(1 / (.24 + .76 * v / 255), 3))
        m = cv2.resize(hueco(n), (1008, 567), interpolation=cv2.INTER_AREA)
    # canal R = profundidad, canal G = hueco, canal B = figura rígida
    Image.merge("RGB", (Image.fromarray(d8), Image.fromarray((m * 255).astype(np.uint8)), Image.fromarray((f * 255).astype(np.uint8)))).save(OUT / f"{n}-map.png", optimize=True)
    if debug: cv2.imwrite(str(debug / f"{n}-v.png"), np.vstack([cv2.resize(grande[n][..., ::-1], (960, 540)), cv2.resize(cv2.cvtColor(d8, cv2.COLOR_GRAY2BGR), (960, 540))]))
    print(n, "ok", flush=True)

# Ojos cerrados, alineados con la foto de cerca, para el parpadeo
a, b = foto["noel"], cv2.imread(str(HERE / "raw/noel-ojos.jpg"))[6:6 + H, :, ::-1]
x0, y0, x1, y1 = 820, 175, 960, 265
sf = cv2.SIFT_create(4000); ma = np.zeros((H, W), np.uint8); ma[130:340, 800:1010] = 255
ka, da = sf.detectAndCompute(a, ma); kb, db = sf.detectAndCompute(b, ma)
g = [p for p, q in cv2.BFMatcher().knnMatch(db, da, k=2) if p.distance < .75 * q.distance]
M, _ = cv2.estimateAffinePartial2D(np.float32([kb[p.queryIdx].pt for p in g]), np.float32([ka[p.trainIdx].pt for p in g]), ransacReprojThreshold=2)
c = cv2.warpAffine(b, M, (W, H), flags=cv2.INTER_CUBIC)
dif = (cv2.GaussianBlur(a.astype(np.float32), (0, 0), 14) - cv2.GaussianBlur(c.astype(np.float32), (0, 0), 14))
c = np.clip(c + dif, 0, 255).astype(np.uint8)[y0:y1, x0:x1]
Image.fromarray(c).resize((280, 180), Image.LANCZOS).save(OUT / "ojos.webp", quality=88)
if debug: cv2.imwrite(str(debug / "ojos.png"), np.hstack([cv2.resize(i[..., ::-1], (840, 540)) for i in (a[y0:y1, x0:x1], c)]))
