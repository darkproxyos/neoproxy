"""SNAKE · 2: textura de escamas que se repite sin costura (u alrededor, v a lo largo del cuerpo).
u = 0 vientre, 0,5 lomo. Escamas dorsales en panal con domo, escudos ventrales anchos que se solapan, manchas de pitón
con contorno de luz verde (circuito), escamas implante (metal negro con punto de luz). Salidas: color (sRGB), normales
(OpenGL, espacio tangente u/v), emisión (gris) y ORM (oclusión, rugosidad, metal).
uso: python s2_textura.py SALIDA [res]"""
import sys, os, json
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image
OUT = sys.argv[1]; RES = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
os.makedirs(OUT, exist_ok=True)
CIRC = 2 * np.pi * 30.0; MM = CIRC / RES                               # mm por texel
v_, u_ = np.mgrid[0:RES, 0:RES] / RES                                  # fila = v, columna = u
U, V = u_ + 0.5 / RES, v_ + 0.5 / RES
rng = np.random.default_rng(5)
# ---------- escamas dorsales: panal periódico ----------
NU, NV = 30, 30
pts, ids = [], []
for j in range(NV):
    for i in range(NU):
        pts.append(((i + 0.5 * (j % 2) + rng.uniform(-0.08, 0.08)) / NU, (j + rng.uniform(-0.08, 0.08)) / NV)); ids.append(j * NU + i)
pts = np.array(pts); ids = np.array(ids)
G = np.concatenate([pts + [du, dv] for du in (-1, 0, 1) for dv in (-1, 0, 1)]); Gid = np.tile(ids, 9)
d, k = cKDTree(G).query(np.c_[U.ravel(), V.ravel()], k=2, workers=-1)
cell = Gid[k[:, 0]].reshape(RES, RES); edge = ((d[:, 1] - d[:, 0]) * NU).reshape(RES, RES)        # en "escamas"
dom = np.clip(edge / 0.55, 0, 1); dom = 1 - (1 - dom) ** 2
h_dors = 0.7 * dom
# ---------- vientre: escudos anchos que se solapan ----------
du_b = np.minimum(U, 1 - U)                                             # distancia al centro del vientre
NB = 15; fr = (V * NB) % 1
h_vent = 0.55 * np.clip(fr / 0.85, 0, 1) ** 0.7 * (1 - np.clip((fr - 0.9) / 0.1, 0, 1))
w_vent = np.clip((0.15 - du_b) / 0.03, 0, 1)                            # 1 en el vientre
H = h_dors * (1 - w_vent) + h_vent * w_vent
# ---------- manchas de pitón (ruido periódico) ----------
def ruido(semilla, terms):
    r = np.random.default_rng(semilla); n = np.zeros_like(U)
    for ku, kv, a in terms: n += a * np.sin(2 * np.pi * (ku * U + kv * V) + r.uniform(0, 2 * np.pi))
    return n
n1 = ruido(1, [(2, 1, 1.0), (3, 2, 0.7), (4, -1, 0.6), (6, 3, 0.35), (8, -2, 0.25), (10, 5, 0.15), (2, -3, 0.5)])
dors = np.exp(-((U - 0.5) / 0.2) ** 2)
lat = np.exp(-((np.abs(U - 0.5) - 0.27) / 0.06) ** 2)
campo = n1 * (0.55 + 0.45 * dors) + 0.9 * dors - 0.4 * lat
T0 = 0.9
mancha = np.clip((campo - T0) * 3.0, 0, 1) * (1 - w_vent)
gy, gx = np.gradient(campo, 1.0 / RES)
dist_px = np.abs(campo - T0) / (np.hypot(gx, gy) / RES + 1e-6)
linea = np.clip(1.6 - dist_px, 0, 1) * (1 - w_vent) * (dors > 0.08)
lin = lambda c: np.asarray(c) ** 2.2
VERDE, OSCURO, LATERAL, VIENTRE = lin((0.10, 0.40, 0.17)), lin((0.02, 0.07, 0.04)), lin((0.30, 0.50, 0.16)), lin((0.52, 0.56, 0.32))
C = VERDE[None, None] * (1 - lat[..., None] * 0.6) + LATERAL[None, None] * lat[..., None] * 0.6
C = C * (1 - mancha[..., None]) + OSCURO[None, None] * mancha[..., None]
C = C * (1 - w_vent[..., None]) + VIENTRE[None, None] * w_vent[..., None]
C = C * (0.45 + 0.55 * np.where(w_vent > 0.5, 0.4 + 0.6 * np.clip(fr / 0.85, 0, 1), dom))[..., None]   # bordes de escama oscuros
# ---------- escamas implante: metal negro con punto de luz ----------
hsh = (np.sin(cell * 12.9898) * 43758.5453) % 1
cen = pts[cell % (NU * NV)]
implante = (hsh < 0.035) & (dors > 0.15) & (w_vent < 0.1)
C = np.where(implante[..., None], lin((0.02, 0.022, 0.024))[None, None], C)
du_c = (U - cen[..., 0] + 0.5) % 1 - 0.5; dv_c = (V - cen[..., 1] + 0.5) % 1 - 0.5
punto = implante & (np.hypot(du_c * NU, dv_c * NV) < 0.16)
E = np.maximum(linea, punto.astype(float))
C = np.where(E[..., None] > 0.05, C * (1 - E[..., None]) + lin((0.25, 1.0, 0.45))[None, None] * E[..., None], C)
# ---------- normales (OpenGL: verde = +v) ----------
Hmm = gaussian_filter(H, 0.6, mode='wrap')
dHdu = (np.roll(Hmm, -1, 1) - np.roll(Hmm, 1, 1)) / (2 * MM); dHdv = (np.roll(Hmm, -1, 0) - np.roll(Hmm, 1, 0)) / (2 * MM)
Nn = np.dstack([-dHdu, -dHdv, np.ones_like(H)]); Nn /= np.linalg.norm(Nn, axis=2, keepdims=True)
R = np.where(implante, 0.3, np.where(w_vent > 0.5, 0.5, 0.42 - 0.12 * dom))
M = np.where(implante, 0.9, 0.0)
AO = 0.55 + 0.45 * np.where(w_vent > 0.5, np.clip(fr / 0.3, 0, 1), dom)
srgb = lambda c: np.clip(c, 0, 1) ** (1 / 2.2)
sav = lambda a, f: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{f}')
sav(srgb(C), 'escamas_color.png'); sav(Nn * 0.5 + 0.5, 'escamas_normal.png'); sav(E, 'escamas_emis.png'); sav(np.dstack([AO, R, M]), 'escamas_orm.png')
json.dump(dict(res=RES, mm_por_texel=round(MM, 3), escamas_alrededor=NU, escamas_por_vuelta=NV, escudos_ventrales_por_vuelta=NB,
               implantes_pct=round(float(implante.mean() * 100), 2), luz_pct=round(float((E > 0.3).mean() * 100), 2)), open(f'{OUT}/escamas.json', 'w'), indent=1)
print('OK', json.load(open(f'{OUT}/escamas.json')))
