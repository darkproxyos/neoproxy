"""GENOS · 2: color, luz y piezas del cyborg trascendente.
- cabeza, torso y brazos: piel azul que brilla apenas; las costuras de g1 se vuelven líneas de luz casi blanca; anillo de luz en
  los módulos de oído; en los brazos, conductos de luz del núcleo a la palma, el hexagrama en cada palma y
  las yemas tibias.
- ojos: globos de luz blanca sin pupila; el derecho (+x) lleva el hexagrama de Genos grabado en luz.
- núcleo del pecho: bisel, placa con el hexagrama en relieve luminoso, abertura central con la brasa cálida (el 0.01%,
  lo único que no es azul) y dos compuertas que la tapan (la web las abre).
- collar en la base del cuello (tapa la unión cabeza-torso). Sin cables: en la última evolución ya no hacen falta.
Cada pieza: V, T, C (rgb lineal), E (emisión 0-1+), MT (metálico), R (rugosidad).
uso: python g2_detalle.py ENTRADA_g1 SALIDA"""
import sys, os, json, math, shutil
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
import g1_cuerpo as G1
import vestir as VS
from nucleo.engine import smin, smax, ell, torus, cyl
import trimesh

ENT, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
PIEL = np.array([0.045, 0.20, 0.62], np.float32)      # azul del cuerpo (lineal)
LUZ = np.array([0.42, 0.78, 1.0], np.float32)         # costuras y ojos
METAL = np.array([0.035, 0.045, 0.06], np.float32)    # restos de hardware
BRASA = np.array([1.0, 0.42, 0.12], np.float32)       # el 0.01%

def guardar(nombre, V, T, C, E, MT, R):
    n = len(V)
    f = lambda a, k: np.broadcast_to(np.asarray(a, np.float32), (n, k) if k > 1 else (n,)).copy()
    np.savez_compressed(os.path.join(OUT, nombre + '.npz'), V=np.asarray(V, np.float32), T=np.asarray(T, np.int32),
                        C=f(C, 3), E=f(E, 1), MT=f(MT, 1), R=f(R, 1))
    print(f'{nombre:12s} {n:7d} v  {len(T):7d} t', flush=True)

def luz_costuras(V, gen, extra=0.35):
    """emisión 0-1 por vértice: 1 dentro de la ranura, cae a 0 en 'extra' mm"""
    X, Y, Z = V[:, 0], V[:, 1], V[:, 2]
    e = np.zeros(len(V), np.float32)
    for d, w, dep, reg in gen(X, Y, Z):
        k = np.clip(1 - (d - w) / extra, 0, 1)
        if reg is not None: k = k * (reg < 0)
        e = np.maximum(e, k)
    return e

def hexagrama_d(u, v, R):
    """distancia 2D a las líneas de un hexagrama inscripto en un círculo de radio R (más el círculo)"""
    d = np.abs(np.sqrt(u ** 2 + v ** 2) - R)
    for k in range(2):
        pts = [(R * math.cos(math.radians(90 + 180 * k + 120 * i)), R * math.sin(math.radians(90 + 180 * k + 120 * i))) for i in range(4)]
        for (a0, a1), (b0, b1) in zip(pts[:-1], pts[1:]):
            pu, pv, bu, bv = u - a0, v - a1, b0 - a0, b1 - a1
            t = np.clip((pu * bu + pv * bv) / (bu * bu + bv * bv), 0, 1)
            d = np.minimum(d, np.sqrt((pu - t * bu) ** 2 + (pv - t * bv) ** 2))
    return d

# ---------------- conductos de luz: núcleo → axila → cara interna del brazo → palma ----------------
from scipy.spatial import cKDTree
def conducto_brazo(V):
    """polilínea pegada a la superficie del brazo derecho (coordenadas del brazo derecho)"""
    S, E, W = np.array(G1.HOMBRO) + [-8, 20, -18], G1.CODO, G1.MUNECA
    P = []
    for t in np.linspace(0, 1, 60):                                     # brazo: cara de adelante y adentro
        P.append(S + (E - S) * t + G1.unit((-0.45, 1.0, 0.0)) * (40 - 8 * t))
    for t in np.linspace(0, 1, 60):                                     # antebrazo: cara de arriba (palma arriba)
        P.append(E + (W - E) * t + G1.U_MANO * (30 - 9 * t) + G1.unit((-0.45, 1.0, 0.0)) * 6 * (1 - t))
    for t in np.linspace(0, 1, 20):                                     # muñeca → centro de la palma
        P.append(W + (G1.PALMA_C - W) * t + G1.U_MANO * 12)
    P = np.array(P); arbol = cKDTree(V)
    for _ in range(3):                                                  # pegar a la superficie y alisar
        _, i = arbol.query(P); P = V[i]
        P[1:-1] = 0.25 * P[:-2] + 0.5 * P[1:-1] + 0.25 * P[2:]
    _, i = arbol.query(P); P = V[i]
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; Q = np.array([np.interp(np.arange(0, L[-1], 1.0), L, P[:, k]) for k in range(3)]).T
    return Q

def luz_brazo(V):
    """emisión del brazo derecho: anillos de articulación, conducto, hexagrama de la palma, yemas"""
    e = luz_costuras(V, G1.costuras_brazo)
    Q = conducto_brazo(V); d, _ = cKDTree(Q).query(V)
    e = np.maximum(e, np.clip(1 - (d - 1.3) / 0.7, 0, 1))
    rel = V - G1.PALMA_C; a = rel @ G1.F_MANO; b = rel @ G1.S_MANO; c = rel @ G1.U_MANO
    hx = hexagrama_d(a, b, 15.0); en_palma = (c > 4) & (np.sqrt(a ** 2 + b ** 2) < 19)
    e = np.maximum(e, np.clip(1 - (hx - 0.8) / 0.5, 0, 1) * en_palma)
    for b0, l1, l2, l3, r, cur in G1.DEDOS:                               # yemas tibias
        P = G1.puntos_dedo(b0, (l1, l2, l3), cur); dd = np.linalg.norm(V - P[3], axis=1)
        e = np.maximum(e, 0.45 * np.clip(1 - (dd - 4) / 6, 0, 1))
    return e

# ---------------- cabeza, torso y brazos ----------------
for nombre, gen in (('cabeza', G1.costuras_cabeza), ('torso', G1.costuras_torso), ('brazo_d', None), ('brazo_i', None)):
    z = np.load(os.path.join(ENT, nombre + '.npz')); V, T = z['V'], z['T']
    if nombre.startswith('brazo'):
        Vd = V.copy(); Vd[:, 0] = np.abs(Vd[:, 0])                       # el izquierdo es el espejo del derecho
        e = luz_brazo(Vd)
    else:
        e = luz_costuras(V, gen)
    if nombre == 'cabeza':                                            # anillo de luz en la cara externa del módulo de oído
        r = np.sqrt((V[:, 1] + 61) ** 2 + (V[:, 2] + 20) ** 2)
        e = np.maximum(e, ((np.abs(V[:, 0]) > 92) & (r > 12.5) & (r < 16.5)).astype(np.float32))
        modulo = (np.abs(V[:, 0]) > 80) & (r < 24)
    else:
        modulo = np.zeros(len(V), bool)
    C = PIEL[None] * (1 - e[:, None]) + LUZ[None] * e[:, None]
    C[modulo & (e < 0.5)] = METAL * 3
    E = 0.04 + 1.15 * e
    MT = np.where(modulo, 0.85, 0.25); R = np.where(modulo, 0.3, 0.32)
    guardar(nombre, V, T, C, E, MT, R)

# ---------------- ojos ----------------
OJO_R, OJO_Y = 12.0, -9.5
for s, nombre in ((1, 'ojo_hex'), (-1, 'ojo')):
    m = trimesh.creation.icosphere(5, OJO_R)
    V = m.vertices + np.array([s * 31.6, OJO_Y, 0.8]); T = m.faces
    C = np.tile(np.array([0.8, 0.92, 1.0], np.float32), (len(V), 1)); E = np.full(len(V), 1.5, np.float32)
    if s == 1:                                                        # hexagrama en la cara frontal del globo: fondo más tenue, trazo intenso
        n = m.vertices / OJO_R
        dh = hexagrama_d(n[:, 0] * OJO_R, n[:, 2] * OJO_R, 6.4)
        k = np.clip(1 - (dh - 0.3) / 0.3, 0, 1) * (n[:, 1] > 0.3)
        C = np.tile(np.array([0.35, 0.62, 1.0], np.float32), (len(V), 1)) * (1 - k[:, None]) + np.array([0.9, 0.97, 1.0]) * k[:, None]
        E = 0.55 + 3.5 * k
    guardar(nombre, V, T, C, E, 0.0, 0.1)

# ---------------- núcleo del pecho ----------------
cx, cy, cz = G1.NUCLEO; piso = cy - 9                                 # piso del alojamiento (y = 53)
def nucleo_placa(X, Y, Z):
    u, v = X - cx, Z - cz
    r = np.sqrt(u ** 2 + v ** 2)
    f = smax(r - 31.5, np.abs(Y - (piso + 1.6)) - 1.6, 0.4)         # disco
    f = smax(f, -(r - 9.5), 0.3)                                       # abertura central
    lin = hexagrama_d(u, v, 24.0)
    rel = smax(lin - 1.0, np.abs(Y - (piso + 3.6)) - 0.8, 0.25)        # hexagrama en relieve
    f = smin(f, smax(rel, 9.5 - r + 0.0 * r, 0.3), 0.3)
    return f
def nucleo_bisel(X, Y, Z):
    return torus(X, Y, Z, (cx, piso + 3.2, cz), (0, 1, 0), 34.5, 3.6)

for nombre, fn, lo, hi, h in (('nucleo', nucleo_placa, (cx - 34, piso - 1, cz - 34), (cx + 34, piso + 6, cz + 34), 0.3),
                              ('bisel', nucleo_bisel, (cx - 40, piso - 2, cz - 40), (cx + 40, piso + 8, cz + 40), 0.4)):
    V, T = VS.mesh_field(fn, lo, hi, h)
    if nombre == 'nucleo':
        lin = hexagrama_d(V[:, 0] - cx, V[:, 2] - cz, 24.0)
        k = ((lin < 1.15) & (V[:, 1] > piso + 3.0)).astype(np.float32)
        C = METAL[None] * (1 - k[:, None]) + np.array([0.35, 0.8, 1.0])[None] * k[:, None]
        guardar(nombre, V, T, C, 0.02 + 3.0 * k, 0.9 - 0.9 * k, 0.28)
    else:
        guardar(nombre, V, T, METAL * 2.5, 0.0, 0.95, 0.22)

m = trimesh.creation.icosphere(4, 5.0)                                  # la brasa: el 0.01%
guardar('brasa', m.vertices + np.array([cx, piso + 1.5, cz]), m.faces, BRASA, 4.0, 0.0, 0.4)

def compuerta(s):                                                       # media tapa sobre la abertura (s = ±1)
    def fn(X, Y, Z):
        u, v = X - cx, Z - cz
        f = smax(np.sqrt(u ** 2 + v ** 2) - 11.5, np.abs(Y - (piso + 4.4)) - 0.9, 0.3)
        return smax(f, 0.45 - s * u, 0.2)
    return fn
for s, nombre in ((1, 'compuerta_d'), (-1, 'compuerta_i')):
    V, T = VS.mesh_field(compuerta(s), (cx - 13, piso + 2, cz - 13), (cx + 13, piso + 7, cz + 13), 0.25)
    guardar(nombre, V, T, METAL * 3, 0.0, 0.95, 0.25)

# ---------------- collar ----------------
eje = np.array([0, 32, -210.0]); eje /= np.linalg.norm(eje)
c0 = np.array([0, -43, -201.0])
def collar(X, Y, Z):
    f = torus(X, Y, Z, c0, eje, 59.5, 5.5)
    f = smin(f, torus(X, Y, Z, c0 - eje * 13, eje, 58.0, 3.2), 2)
    for k in range(10):                                               # bloques de anclaje
        a = 2 * math.pi * k / 10; p = c0 + np.array([math.cos(a) * 60, math.sin(a) * 60 * 0.99, -math.sin(a) * 60 * 0.15])
        f = smin(f, ell(X, Y, Z, p, (6, 6, 9)), 1.5)
    return f
V, T = VS.mesh_field(collar, (-75, -115, -232), (75, 30, -170), 0.6)
r = np.linalg.norm(np.cross(V - c0, eje), axis=1); a = (V - c0) @ eje
k = ((a < -4) & (a > -9)).astype(np.float32)                           # línea de luz entre los dos anillos
guardar('collar', V, T, METAL[None] * 2.5 * (1 - k[:, None]) + LUZ[None] * k[:, None], 2.0 * k, 0.95 - 0.9 * k, 0.25)

json.dump({'piel': PIEL.tolist(), 'luz': LUZ.tolist(), 'brasa': BRASA.tolist(), 'nucleo': list(G1.NUCLEO), 'piso_nucleo': piso,
           'ojos': {'hex': [31.6, OJO_Y, 0.8], 'otro': [-31.6, OJO_Y, 0.8], 'r': OJO_R}, 'collar': {'c': c0.tolist(), 'eje': eje.tolist()},
           'hombro': list(G1.HOMBRO), 'palma': G1.PALMA_C.tolist(), 'normal_palma': G1.U_MANO.tolist(), 'disuelve': '(z + 660) / 80 + (ruido − 0,5) · 1,4 > 0,5'},
          open(os.path.join(OUT, 'detalle.json'), 'w'), indent=1)
