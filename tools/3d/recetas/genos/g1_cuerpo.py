"""GENOS · 1: cuerpo del cyborg trascendente por campos de distancia (cabeza, torso hasta la cadera, brazos con manos).
La cara parte de la malla canónica de rostro de MediaPipe (Apache 2.0, viene con mind-ar en node_modules): se subdivide
y se vuelve un campo implícito con puntos orientados (distancia punto-plano promediada), con arco superciliar, pómulos,
mandíbula y mentón esculpidos encima. Cráneo, cuello, módulos de oído al ras, torso atlético (trapecios, deltoides,
pectorales, serratos, oblicuos, abdomen, pelvis) y los brazos —piezas aparte que giran en el hombro— con las manos
abiertas, palmas arriba, sosteniendo lo que fabrica.
Ejes: x derecha, y adelante (la cara mira a +y), z arriba; mm. Ojos en z = 0, y = 0, x = ±31.6.
uso: python g1_cuerpo.py SALIDA [h_cabeza] [h_torso] [h_brazo]   (también se importa desde g2 por las costuras)"""
import sys, os, json
import numpy as np
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
import vestir as VS
from nucleo.engine import smin, smax, ell, poly2, b_groove, b_cut, cyl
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

def cono(X, Y, Z, a, b, r1, r2):
    """cono redondeado entre dos esferas (radio r1 en a, r2 en b)"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ba = b - a; l2 = ba @ ba; rr = r1 - r2; a2 = l2 - rr * rr; il2 = 1.0 / l2
    px, py, pz = X - a[0], Y - a[1], Z - a[2]
    y = px * ba[0] + py * ba[1] + pz * ba[2]; z = y - l2
    qx, qy, qz = px * l2 - ba[0] * y, py * l2 - ba[1] * y, pz * l2 - ba[2] * y
    x2 = qx * qx + qy * qy + qz * qz; y2 = y * y * l2; z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d0 = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    d1 = np.sqrt(x2 + z2) * il2 - r2
    d2 = np.sqrt(x2 + y2) * il2 - r1
    return np.where(np.sign(z) * a2 * z2 > k, d1, np.where(np.sign(y) * a2 * y2 < k, d2, d0))

def unit(v): v = np.asarray(v, float); return v / np.linalg.norm(v)

# ---------------- cabeza y cuello ----------------
def cabeza(X, Y, Z, costuras=True):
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
        f = smin(f, ell(X, Y, Z, (s * 29, 6.0, 13.5), (22, 6, 5)), 6)              # arco superciliar
        f = smin(f, ell(X, Y, Z, (s * 53, -16, -12), (11, 6, 8)), 6)               # pómulo alto, plano
        f = smin(f, cyl(X, Y, Z, (s * 71, -61, -20), (1, 0, 0), 18, 4.5), 3)      # módulo de oído: disco al ras
        r = np.sqrt((Y + 61) ** 2 + (Z + 20) ** 2)
        f = b_groove(f, np.abs(r - 12.5), 0.8, 1.2, 0.3, 70 - s * X)              # anillo del módulo
    f = smin(f, ell(X, Y, Z, (0, 6.0, -111), (16, 6, 8)), 6)                       # mentón cuadrado
    # ojos abiertos: almendra que deja ver el globo (pieza aparte)
    for s in (1, -1):
        u = (X - s * 31.6) * s                                    # + hacia afuera de la cara
        alm = np.sqrt((u / 13.0) ** 2 + ((Z - 0.8 - 0.05 * u) / (4.6 * (1 - 0.35 * np.clip(u / 13.0, -1, 1) ** 2))) ** 2) - 1
        f = b_cut(f, smax(alm * 8, -12 - Y, 1), 1.2)
    if costuras:
        for d, w, dep, reg in costuras_cabeza(X, Y, Z): f = b_groove(f, d, w, dep, 0.5, reg)
    return f

def costuras_cabeza(X, Y, Z):
    """(distancia, medio ancho, profundidad, región) de cada costura del cráneo y la cara"""
    yield np.abs(X), 0.8, 1.2, np.maximum(np.maximum(84 - Z, Y - 0), -170 - Y)          # línea sagital (desde la coronilla)
    for s in (1, -1):
        yield poly2(Y, Z, [(-22, 50), (-50, 70), (-96, 72), (-128, 50), (-140, 18)]), 0.7, 1.0, np.maximum(46 - s * X, -s * X)   # traza de la sien
        yield poly2(X, Z, [(s * 46, -13), (s * 50, -42)]), 0.7, 1.0, -25 - Y                # línea bajo el ojo (lágrima de luz)

# ---------------- torso ----------------
def caja(X, Y, Z, c, b, r, rot=(0, 0, 0)):
    """caja redondeada girada (grados x, y, z)"""
    R = VS.rot_matrix(rot)
    x, y, z = X - c[0], Y - c[1], Z - c[2]
    u = R[0, 0] * x + R[1, 0] * y + R[2, 0] * z; v = R[0, 1] * x + R[1, 1] * y + R[2, 1] * z; w = R[0, 2] * x + R[1, 2] * y + R[2, 2] * z
    qx, qy, qz = np.abs(u) - b[0] + r, np.abs(v) - b[1] + r, np.abs(w) - b[2] + r
    return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - r

NUCLEO = (0.0, 62.0, -292.0)                                      # centro del núcleo del pecho (frente del alojamiento)

HOMBRO = (168.0, -22.0, -272.0)                                    # pivote del brazo derecho (el izquierdo es el espejo)

def costuras_torso(X, Y, Z):
    for s in (1, -1):
        yield poly2(X, Z, [(s * 34, -300), (s * 80, -334), (s * 124, -310), (s * 146, -272)]), 1.4, 1.8, -10 - Y   # conducto: núcleo → axila
        yield np.abs(ell(X, Y, Z, (s * 160, -20, -262), (53, 59, 70))), 1.5, 2.2, -(np.abs(X) - 128)      # casquete del deltoides
        yield poly2(X, Z, [(s * 104, -548), (s * 64, -620), (s * 30, -690)]), 1.2, 1.6, 20 - Y            # líneas de la cadera
    yield np.abs(X), 1.2, 1.8, np.maximum(np.maximum(10 - Y, Z + 214), np.maximum(-546 - Z, np.minimum(Z + 330, -254 - Z)))   # esternón y línea alba
    yield np.abs(X), 1.5, 2.2, np.maximum(Y + 60, Z + 230)                                   # columna (espalda)

def torso(X, Y, Z):
    """musculatura lisa de atleta hasta la cadera; la luz sale por pocas costuras que siguen la anatomía"""
    f = torso_base(X, Y, Z)
    for d, w, dep, reg in costuras_torso(X, Y, Z): f = b_groove(f, d, w, dep, 0.8, reg)
    nuc = np.sqrt(X ** 2 + (Z - NUCLEO[2]) ** 2) - 37                  # alojamiento del núcleo en el esternón
    f = smax(f, -smax(nuc, NUCLEO[1] - 9 - Y, 0.6), 1.2)
    f = smax(f, -735 - Z, 4)                                     # corte (la web lo disuelve en luz bastante antes)
    return f

def torso_base(X, Y, Z):
    """sólo la anatomía (sin costuras, núcleo ni corte): base del blindaje de g7"""
    f = ell(X, Y, Z, (0, -28, -362), (128, 95, 162))              # caja torácica
    f = smin(f, capsula(X, Y, Z, (0, -48, -205), (0, -32, -330), 55, (1.15, 1, 1)), 30)   # dorsal alta
    f = smin(f, cono(X, Y, Z, (0, -24, -420), (0, -16, -600), 100, 84), 46)              # abdomen que se angosta en la cintura
    f = smin(f, ell(X, Y, Z, (0, -32, -660), (110, 70, 90)), 36)                          # pelvis
    for s in (1, -1):
        f = smin(f, capsula(X, Y, Z, (s * 46, -62, -188), (s * 146, -36, -230), 26, (1, 1.2, 1)), 30)   # trapecio
        f = smin(f, ell(X, Y, Z, (s * 160, -20, -262), (47, 53, 64)), 18)        # deltoide
        f = smin(f, ell(X, Y, Z, (s * 98, -30, -400), (48, 84, 104)), 34)        # dorsal ancho
        f = smin(f, ell(X, Y, Z, (s * 70, 34, -288), (80, 36, 54)), 26)          # pectoral: ancho y plano
        f = smin(f, capsula(X, Y, Z, (s * 24, 26, -206), (s * 146, -6, -224), 8), 10)   # clavícula
        for k in range(4):                                                        # abdominales sutiles
            f = smin(f, ell(X, Y, Z, (s * 23, 60 - 4 * k, -366 - 38 * k), (20, 11, 15)), 10)
        for k in range(3):                                                        # serratos
            f = smin(f, ell(X, Y, Z, (s * (118 - 4 * k), 36 - 8 * k, -336 - 30 * k), (12, 14, 11)), 8)
        f = smin(f, ell(X, Y, Z, (s * 92, 8, -535), (30, 56, 66)), 26)           # oblicuos
    f = smax(f, -ell(X, Y, Z, (0, 61, -545), (5, 6, 7)), 3)                     # ombligo
    return f

# ---------------- brazo derecho con la mano abierta (el izquierdo es el espejo) ----------------
CODO = np.array([204.0, 2.0, -505.0])
MUNECA = np.array([152.0, 222.0, -556.0])
F_MANO = unit((-0.30, 1.0, 0.10))                                    # hacia donde apuntan los dedos
U_MANO = unit(np.array((-0.25, -0.05, 1.0)) - (np.array((-0.25, -0.05, 1.0)) @ F_MANO) * F_MANO)   # normal de la palma (arriba)
S_MANO = np.cross(F_MANO, U_MANO)                                    # hacia el pulgar (afuera)
DEDOS = [(+26, 44, 26, 21, 8.6, 0.10), (+9, 49, 29, 23, 8.9, 0.14), (-8, 46, 27, 22, 8.4, 0.20), (-24, 36, 22, 19, 7.4, 0.28)]   # (lado, falanges, radio, curva)

def en_mano(a, b, c):
    return MUNECA + a * F_MANO + b * S_MANO + c * U_MANO

def puntos_dedo(b0, L, curva, base_a=90.0):
    P = [en_mano(base_a, b0, 2.0)]; d = F_MANO.copy(); ang = 0.0
    for i, l in enumerate(L):
        ang += curva * (1.0 + 0.6 * i)
        d = np.cos(ang) * F_MANO + np.sin(ang) * U_MANO
        P.append(P[-1] + d * l)
    return P

PALMA_C = en_mano(48, 0, -1)
def brazo(X, Y, Z):
    S = np.array(HOMBRO) + np.array([4.0, 0, -8])
    f = cono(X, Y, Z, S, CODO, 41, 33)                                                    # brazo
    f = smin(f, ell(X, Y, Z, (192, 18, -398), (30, 30, 66)), 18)                          # bíceps
    f = smin(f, ell(X, Y, Z, (208, -30, -410), (30, 30, 74)), 18)                         # tríceps
    f = smin(f, cono(X, Y, Z, CODO, MUNECA, 32, 21), 14)                                  # antebrazo
    f = smin(f, ell(X, Y, Z, CODO + 0.28 * (MUNECA - CODO) + np.array([14, 4, 6]), (26, 40, 24)), 16)   # braquiorradial
    # palma: caja redondeada en el marco de la mano
    x, y, z = X - PALMA_C[0], Y - PALMA_C[1], Z - PALMA_C[2]
    a = x * F_MANO[0] + y * F_MANO[1] + z * F_MANO[2]; b = x * S_MANO[0] + y * S_MANO[1] + z * S_MANO[2]; c = x * U_MANO[0] + y * U_MANO[1] + z * U_MANO[2]
    c = c + 0.0025 * (b ** 2)                                                             # palma un poco ahuecada
    qa, qb, qc = np.abs(a) - 40 + 11, np.abs(b) - 37 + 11, np.abs(c) - 12 + 9
    palma = np.sqrt(np.maximum(qa, 0) ** 2 + np.maximum(qb, 0) ** 2 + np.maximum(qc, 0) ** 2) + np.minimum(np.maximum(qa, np.maximum(qb, qc)), 0) - 9
    f = smin(f, palma, 14)
    f = smin(f, ell(X, Y, Z, en_mano(30, 30, -2), (22, 16, 12)), 8)                      # eminencia del pulgar
    for b0, l1, l2, l3, r, cur in DEDOS:
        P = puntos_dedo(b0, (l1, l2, l3), cur)
        g = cono(X, Y, Z, P[0], P[1], r, r * 0.92)
        g = smin(g, cono(X, Y, Z, P[1], P[2], r * 0.9, r * 0.82), 2.5)
        g = smin(g, cono(X, Y, Z, P[2], P[3], r * 0.8, r * 0.68), 2.0)
        f = smin(f, g, 4.5)
    T0 = en_mano(16, 30, 1); dT = unit(0.72 * F_MANO + 0.58 * S_MANO + 0.30 * U_MANO)       # pulgar: hacia adelante y arriba, se cierra hacia el índice
    T1 = T0 + dT * 34; dT2 = unit(dT + 0.45 * F_MANO + 0.25 * U_MANO - 0.45 * S_MANO); T2 = T1 + dT2 * 26
    dT3 = unit(dT2 + 0.3 * F_MANO + 0.25 * U_MANO - 0.35 * S_MANO); T3 = T2 + dT3 * 21
    g = cono(X, Y, Z, T0, T1, 12, 10.5); g = smin(g, cono(X, Y, Z, T1, T2, 10, 9), 2.5); g = smin(g, cono(X, Y, Z, T2, T3, 8.8, 7.6), 2)
    f = smin(f, g, 7)
    return f

def costuras_brazo(X, Y, Z):
    """anillos de articulación (hombro, codo, muñeca)"""
    for c, eje, r0 in ((np.array(HOMBRO) + [10, 0, -56], unit(CODO - np.array(HOMBRO)), 0), (CODO, unit(MUNECA - CODO), 0), (MUNECA - 6 * unit(MUNECA - CODO), unit(MUNECA - CODO), 0)):
        yield np.abs((X - c[0]) * eje[0] + (Y - c[1]) * eje[1] + (Z - c[2]) * eje[2]), 1.0, 1.4, None

def brazo_con_costuras(X, Y, Z):
    f = brazo(X, Y, Z)
    for d, w, dep, reg in costuras_brazo(X, Y, Z): f = b_groove(f, d, w, dep, 0.6, reg)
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
    HB = float(sys.argv[4]) if len(sys.argv) > 4 else HC
    os.makedirs(OUT, exist_ok=True)
    V, T = VS.mesh_field(cabeza, (-100, -215, -265), (100, 60, 125), HC)
    guardar(OUT, 'cabeza', V, T, (0.05, 0.22, 0.7))
    V, T = VS.mesh_field(torso, (-260, -150, -745), (260, 120, -160), HT)
    guardar(OUT, 'torso', V, T, (0.05, 0.22, 0.7))
    V, T = VS.mesh_field(brazo_con_costuras, (100, -80, -660), (262, 370, -215), HB)
    guardar(OUT, 'brazo_d', V, T, (0.05, 0.22, 0.7))
    Vi = V.copy(); Vi[:, 0] *= -1
    guardar(OUT, 'brazo_i', Vi, T[:, [0, 2, 1]], (0.05, 0.22, 0.7))
    json.dump({'h_cabeza': HC, 'h_torso': HT, 'h_brazo': HB, 'ojos': [[-31.6, 0, 0.8], [31.6, 0, 0.8]], 'nucleo': NUCLEO, 'hombro': HOMBRO,
               'palma': PALMA_C.tolist(), 'normal_palma': U_MANO.tolist()}, open(os.path.join(OUT, 'cuerpo.json'), 'w'), indent=1)
