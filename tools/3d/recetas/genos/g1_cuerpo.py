"""GENOS · 1: busto del cyborg trascendente por campos de distancia.
La cara parte de la malla canónica de rostro de MediaPipe (Apache 2.0, viene con mind-ar en node_modules): se subdivide
y se vuelve un campo implícito con puntos orientados (distancia punto-plano promediada). Cráneo, cuello, módulos de oído
y torso atlético (trapecios, deltoides, pectorales, clavículas, costillas, brazos cortados) son primitivas suaves.
Ejes: x derecha, y adelante (la cara mira a +y), z arriba; mm. Ojos en z = 0, y = 0, x = ±31.6.
uso: python g1_cuerpo.py SALIDA [h_cabeza] [h_torso]   (también se importa desde g2 por las costuras)"""
import sys, os, json
import numpy as np
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
import vestir as VS
from nucleo.engine import smin, smax, ell, poly2, b_groove, b_cut
from scipy.spatial import cKDTree
import trimesh

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
OBJ = os.path.join(RAIZ, 'node_modules/mind-ar/src/face-target/face-geometry/canonical-face-model.obj')

# ---------------- cara: malla canónica → puntos orientados ----------------
def cara_canonica():
    V, F = [], []
    for l in open(OBJ):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '): F.append([int(x.split('/')[0]) - 1 for x in l.split()[1:4]])
    V = np.array(V); F = np.array(F)
    ojo = np.array([3.164, 2.627, 3.646])                       # centro de los ojos en la malla canónica
    P = np.c_[V[:, 0], V[:, 2] - ojo[2], V[:, 1] - ojo[1]] * 10.0  # (x, z, y) canónico → (x, y, z) del taller, cm → mm
    m = trimesh.Trimesh(P, F[:, [0, 2, 1]], process=False)        # el cambio de ejes invierte el giro: se corrige
    for _ in range(2):
        v2, f2 = trimesh.remesh.subdivide_loop(m.vertices, m.faces)
        m = trimesh.Trimesh(v2, f2, process=False)
    return m

CARA = cara_canonica()
assert CARA.vertex_normals[np.argmax(CARA.vertices[:, 1]), 1] > 0.8, 'las normales de la cara deben mirar hacia +y'
PC, NC = CARA.vertices.copy(), CARA.vertex_normals.copy()
ARBOL = cKDTree(PC)
LO_C, HI_C = PC.min(0) - 22, PC.max(0) + 22

def campo_cara(X, Y, Z):
    """distancia con signo a la superficie de la cara (negativa detrás): media ponderada de distancias punto-plano"""
    sh = X.shape; Q = np.c_[X.ravel(), Y.ravel(), Z.ravel()]
    d = np.full(len(Q), 40.0)
    dentro = np.all((Q > LO_C) & (Q < HI_C), 1)
    if dentro.any():
        q = Q[dentro]; dist, idx = ARBOL.query(q, k=40)
        w = np.clip(1 - (dist / 6.5) ** 2, 0, None) ** 3 + 1e-12 * np.exp(-dist)   # peso de soporte compacto: sin saltos al cambiar de vecinos
        pp = np.einsum('nkj,nkj->nk', q[:, None, :] - PC[idx], NC[idx])
        d[dentro] = (w * pp).sum(1) / w.sum(1)
    return d.reshape(sh)

def capsula(X, Y, Z, a, b, r, esc=(1, 1, 1)):
    a, b, s = np.asarray(a, float), np.asarray(b, float), np.asarray(esc, float)
    px, py, pz = (X - a[0]) / s[0], (Y - a[1]) / s[1], (Z - a[2]) / s[2]
    ab = (b - a) / s; L = (ab ** 2).sum()
    t = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / L, 0, 1)
    return np.sqrt((px - t * ab[0]) ** 2 + (py - t * ab[1]) ** 2 + (pz - t * ab[2]) ** 2) * s.min() - r

# ---------------- cabeza y cuello ----------------
def cabeza(X, Y, Z):
    f = campo_cara(X, Y, Z)
    f = smax(f, -70 - Y, 6)                                      # la cara es una placa de 70 mm de fondo
    con = (np.sqrt((X / 77.0) ** 2 + ((Z + 31) / 91.0) ** 2) - 1) * 80   # contorno frontal de la cara (elipse en xz)
    f = smax(f, con, 6)
    zj = -120 + (6 - Y) * (45 / 66)                                # línea de la mandíbula: mentón → ángulo bajo la oreja
    f = smax(f, zj - Z, 5)
    cr = ell(X, Y, Z, (0, -80, 18), (73, 96, 100))                # bóveda craneal
    cr = smin(cr, ell(X, Y, Z, (0, -112, -38), (58, 66, 62)), 22)  # occipital
    f = smin(f, cr, 20)
    cu = capsula(X, Y, Z, (0, -70, -40), (0, -38, -250), 54, (1.08, 1.0, 1))   # cuello
    f = smin(f, cu, 22)
    for s in (1, -1):                                              # esternocleidomastoideos en V
        f = smin(f, capsula(X, Y, Z, (s * 56, -66, -55), (s * 13, 6, -212), 12), 10)
        f = smin(f, capsula(X, Y, Z, (s * 71, -61, -20), (s * 83, -61, -20), 23), 4)   # módulo de oído (en lugar de la oreja)
    # ojos abiertos: almendra que deja ver el globo (pieza aparte)
    for s in (1, -1):
        u = (X - s * 31.6) * s                                    # + hacia afuera de la cara
        alm = np.sqrt((u / 13.0) ** 2 + ((Z - 0.8 - 0.05 * u) / (4.6 * (1 - 0.35 * np.clip(u / 13.0, -1, 1) ** 2))) ** 2) - 1
        f = b_cut(f, smax(alm * 8, -12 - Y, 1), 1.2)
    for d, w, dep, reg in costuras_cabeza(X, Y, Z): f = b_groove(f, d, w, dep, 0.5, reg)
    return f

def costuras_cabeza(X, Y, Z):
    """(distancia, medio ancho, profundidad, región) de cada costura del cráneo y la cara"""
    con = (np.sqrt((X / 77.0) ** 2 + ((Z + 31) / 91.0) ** 2) - 1) * 80
    yield np.abs(con + 5), 0.9, 1.4, np.maximum(-52 - Y, -98 - Z)                       # borde de la placa facial
    yield np.abs(X), 0.9, 1.4, np.maximum(62 - Z, Y - 20)                                # línea sagital
    for s in (1, -1):
        yield np.abs(X - s * 21), 0.7, 1.0, np.maximum(np.maximum(92 - Z, Y + 40), -150 - Y)   # trazas paralelas
        yield poly2(X, Z, [(s * 47, -12), (s * 51, -48), (s * 46, -96)]), 0.8, 1.2, -25 - Y    # pómulo → mandíbula
    yield np.abs(Z + 168), 1.0, 1.6, None                                                 # anillo del cuello

# ---------------- torso ----------------
def caja(X, Y, Z, c, b, r, rot=(0, 0, 0)):
    """caja redondeada girada (grados x, y, z)"""
    R = VS.rot_matrix(rot)
    x, y, z = X - c[0], Y - c[1], Z - c[2]
    u = R[0, 0] * x + R[1, 0] * y + R[2, 0] * z; v = R[0, 1] * x + R[1, 1] * y + R[2, 1] * z; w = R[0, 2] * x + R[1, 2] * y + R[2, 2] * z
    qx, qy, qz = np.abs(u) - b[0] + r, np.abs(v) - b[1] + r, np.abs(w) - b[2] + r
    return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - r

NUCLEO = (0.0, 62.0, -292.0)                                      # centro del núcleo del pecho (frente del alojamiento)

def costuras_torso(X, Y, Z):
    for s in (1, -1):
        yield poly2(X, Z, [(s * 4, -336), (s * 56, -346), (s * 104, -328), (s * 138, -292)]), 1.6, 2.2, -10 - Y   # borde inferior del pectoral
        yield poly2(X, Z, [(s * 138, -292), (s * 134, -248), (s * 120, -226), (s * 96, -214)]), 1.6, 2.2, -30 - Y
        yield poly2(X, Z, [(s * 50, -346), (s * 54, -470)]), 1.4, 2.0, 10 - Y               # borde del recto abdominal
        yield np.abs(ell(X, Y, Z, (s * 160, -20, -262), (53, 59, 70))), 1.5, 2.2, -(np.abs(X) - 128)   # casquete del deltoides
    yield np.abs(X), 1.6, 2.4, np.maximum(10 - Y, Z + 214)                                   # esternón y línea alba
    for z0 in (-382, -418, -452):
        yield poly2(X, Z, [(-48, z0), (48, z0)]), 1.3, 1.8, 30 - Y                           # abdominales
    yield np.abs(Z + 420), 1.4, 2.0, 150 - np.abs(X)                                         # anillo de los brazos
    yield np.abs(X), 1.5, 2.2, np.maximum(Y + 60, Z + 230)                                   # columna (espalda)

def torso(X, Y, Z):
    """musculatura lisa de atleta con costuras de panel (la luz sale por ellas)"""
    f = ell(X, Y, Z, (0, -28, -362), (128, 95, 162))              # caja torácica
    f = smin(f, capsula(X, Y, Z, (0, -48, -205), (0, -32, -330), 55, (1.15, 1, 1)), 30)   # dorsal alta
    for s in (1, -1):
        f = smin(f, capsula(X, Y, Z, (s * 46, -62, -188), (s * 146, -36, -230), 26, (1, 1.2, 1)), 30)   # trapecio
        f = smin(f, ell(X, Y, Z, (s * 160, -20, -262), (47, 53, 64)), 18)        # deltoide
        f = smin(f, capsula(X, Y, Z, (s * 176, -22, -300), (s * 192, -18, -470), 40), 16)   # brazo
        f = smin(f, ell(X, Y, Z, (s * 98, -30, -400), (48, 84, 104)), 34)        # dorsal ancho
        f = smin(f, ell(X, Y, Z, (s * 70, 34, -288), (80, 36, 54)), 26)          # pectoral: ancho y plano
        f = smin(f, capsula(X, Y, Z, (s * 24, 26, -206), (s * 146, -6, -224), 8), 10)   # clavícula
        for k in range(3):                                                        # abdominales sutiles
            f = smin(f, ell(X, Y, Z, (s * 24, 58 - 3 * k, -362 - 36 * k), (21, 12, 15)), 10)
    for d, w, dep, reg in costuras_torso(X, Y, Z): f = b_groove(f, d, w, dep, 0.8, reg)
    nuc = np.sqrt(X ** 2 + (Z - NUCLEO[2]) ** 2) - 37                  # alojamiento del núcleo en el esternón
    f = smax(f, -smax(nuc, NUCLEO[1] - 9 - Y, 0.6), 1.2)
    f = smax(f, -470 - Z, 4)                                     # corte (la web lo disuelve en luz)
    return f

def guardar(OUT, nombre, V, T, color, emis=0.0, metal=0.2, rug=0.35):
    n = len(V)
    np.savez_compressed(os.path.join(OUT, nombre + '.npz'), V=V.astype(np.float32), T=T.astype(np.int32),
                        C=np.tile(np.array(color, np.float32), (n, 1)), E=np.full(n, emis, np.float32),
                        MT=np.full(n, metal, np.float32), R=np.full(n, rug, np.float32))
    print(nombre, len(V), 'vértices', len(T), 'triángulos', 'caja', V.min(0).round(1), V.max(0).round(1), flush=True)

if __name__ == '__main__':
    OUT = sys.argv[1]
    HC = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    HT = float(sys.argv[3]) if len(sys.argv) > 3 else 2.0
    os.makedirs(OUT, exist_ok=True)
    V, T = VS.mesh_field(cabeza, (-100, -215, -265), (100, 60, 125), HC)
    guardar(OUT, 'cabeza', V, T, (0.05, 0.22, 0.7))
    V, T = VS.mesh_field(torso, (-260, -150, -480), (260, 120, -160), HT)
    guardar(OUT, 'torso', V, T, (0.05, 0.22, 0.7))
    json.dump({'h_cabeza': HC, 'h_torso': HT, 'ojos': [[-31.6, 0, 0.8], [31.6, 0, 0.8]], 'nucleo': NUCLEO}, open(os.path.join(OUT, 'cuerpo.json'), 'w'), indent=1)
