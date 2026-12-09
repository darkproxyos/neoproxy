"""GENOS · 4: la Forja, su taller (metros, z arriba; Genos mira a +y y flota sobre la cuba).
Grupos con color por vértice (C, lineal) y emisión (E): suelo (losetas hexagonales con canales de luz hacia la cuba),
cuba (pared, borde, luces), resina (superficie líquida), brazos (cuatro brazos robóticos dormidos: ya no los necesita),
pilares (anillo de columnas con franjas de luz, vigas y cables colgantes), merkaba (dos tetraedros entrelazados: el
hexagrama en 3D, gira a su alrededor), orbitas (anillos finos) y fragmentos (siete sólidos que fabrica en el aire, cada
uno como pieza aparte con aristas de luz).
uso: python g4_forja.py SALIDA [semilla]"""
import sys, os, json, math
import numpy as np
import trimesh
OUT = sys.argv[1]; SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 5
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(SEED)
lin = lambda c: np.asarray(c, float) ** 2.2
H0 = 3.1                         # altura de los ojos de Genos (mm del busto × ESC_G + H0)
ESC_G = 0.0024                   # escala del busto: más grande que un humano (ya no tiene por qué serlo)
R_CUBA, Z_RESINA = 1.75, 0.38
OSCURO = lin((0.10, 0.11, 0.13)); ACERO = lin((0.16, 0.17, 0.19)); AZUL = np.array([0.25, 0.62, 1.0]); CIAN = np.array([0.42, 0.82, 1.0])

class Grupo:
    def __init__(s): s.V, s.F, s.C, s.E = [], [], [], []; s.n = 0
    def add(s, V, F, C, E):
        V = np.asarray(V, float); s.V.append(V); s.F.append(np.asarray(F, np.int64) + s.n); s.n += len(V)
        s.C.append(np.broadcast_to(np.asarray(C, float), (len(V), 3)).copy()); s.E.append(np.broadcast_to(np.asarray(E, float), (len(V),)).copy())
    def malla(s, m, C, E): s.add(m.vertices, m.faces, C, E)
    def guardar(s, nombre):
        V, F, C, E = np.vstack(s.V), np.vstack(s.F), np.vstack(s.C), np.concatenate(s.E)
        np.savez_compressed(os.path.join(OUT, nombre + '.npz'), V=V.astype(np.float32), T=F.astype(np.int32), C=C.astype(np.float32), E=E.astype(np.float32))
        print(f'{nombre:12s} {len(V):7d} v {len(F):7d} t', flush=True)

def M(t=(0, 0, 0), rz=0.0, rx=0.0, ry=0.0):
    T = trimesh.transformations
    return T.translation_matrix(t) @ T.euler_matrix(rx, ry, rz, 'sxyz')

def tubo(P, R, lados=8):
    P = np.asarray(P, float); n = len(P)
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    ref = np.array([0, 0, 1.0]) if abs(T[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    N = np.zeros_like(P); N[0] = np.cross(T[0], ref); N[0] /= np.linalg.norm(N[0])
    for i in range(1, n):
        v = N[i - 1] - (N[i - 1] @ T[i]) * T[i]; N[i] = v / (np.linalg.norm(v) + 1e-12)
    B = np.cross(T, N); a = np.linspace(0, 2 * np.pi, lados, endpoint=False)
    V = (P[:, None] + R * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * B[:, None])).reshape(-1, 3)
    idx = np.arange(n * lados).reshape(n, lados); a_, b_ = idx[:-1], np.roll(idx[:-1], -1, 1); c_, d_ = idx[1:], np.roll(idx[1:], -1, 1)
    return V, np.concatenate([np.stack([a_, b_, d_], -1).reshape(-1, 3), np.stack([a_, d_, c_], -1).reshape(-1, 3)])

def poligonos_con_aristas(G, P, caras, C_cuerpo, E_cuerpo, C_arista, E_arista, inset=0.86):
    """cada cara poligonal: centro oscuro + banda de borde luminosa (sombreado plano, vértices propios)"""
    P = np.asarray(P, float)
    for f in caras:
        q = P[f]; c = q.mean(0); qi = c + (q - c) * inset; k = len(f)
        V = np.vstack([q, qi]); F = []
        for i in range(k):
            j = (i + 1) % k; F += [[i, j, k + j], [i, k + j, k + i]]
        for i in range(1, k - 1): F.append([k, k + i, k + i + 1])
        n = np.cross(q[1] - q[0], q[2] - q[0])
        if n @ c < 0: F = [[a, c_, b] for a, b, c_ in F]
        G.add(V, F, np.r_[[C_arista] * k, [C_cuerpo] * k], np.r_[[E_arista] * k, [E_cuerpo] * k])

# ---------------- suelo: losetas hexagonales ----------------
suelo = Grupo(); RH, GAP = 0.42, 0.022
for q in range(-42, 43):
    for r in range(-42, 43):
        x = RH * 1.5 * q; y = RH * math.sqrt(3) * (r + q / 2)
        d = math.hypot(x, y)
        if d > 15.5 or d < 2.55: continue
        a = np.radians(np.arange(6) * 60); ro = RH - GAP; ri = ro * 0.9
        top_o = np.c_[x + ro * np.cos(a), y + ro * np.sin(a), np.zeros(6)]; top_i = np.c_[x + ri * np.cos(a), y + ri * np.sin(a), np.full(6, 0.004)]
        bot = top_o.copy(); bot[:, 2] = -0.06
        V = np.vstack([top_o, top_i, bot]); F = []
        for i in range(6):
            j = (i + 1) % 6; F += [[i, j, 6 + j], [i, 6 + j, 6 + i], [12 + i, 12 + j, j], [12 + i, j, i]]
        for i in range(1, 5): F.append([6, 6 + i, 6 + i + 1])
        ang = math.atan2(y, x); canal = min(abs(((ang - math.pi / 6) % (math.pi / 3)) - math.pi / 6) * d, 9)   # 6 canales radiales
        luz = math.exp(-canal ** 2 / 0.08) * math.exp(-(d - 2.5) / 6.0)
        tono = OSCURO * rng.uniform(0.6, 1.25)
        e_borde = 0.35 * luz + (0.25 if rng.random() < 0.015 else 0.0)
        C = np.r_[[CIAN] * 6, [tono] * 6, [tono] * 6] if e_borde > 0.02 else np.r_[[tono * 1.4] * 6, [tono] * 6, [tono] * 6]
        suelo.add(V, F, C, np.r_[[e_borde] * 6, [0.06 * luz] * 6, [0.0] * 6])
# plataforma alrededor de la cuba con líneas radiales
anillo = trimesh.creation.annulus(R_CUBA + 0.12, 2.55, 0.05, sections=96, transform=M((0, 0, 0.0)))
suelo.malla(anillo, ACERO * 0.8, 0.0)
for k in range(24):
    a = 2 * math.pi * k / 24
    b = trimesh.creation.box((0.62, 0.018, 0.006), transform=M((math.cos(a) * 2.2, math.sin(a) * 2.2, 0.028), rz=a))
    suelo.malla(b, CIAN, 1.2)
suelo.guardar('suelo')

# ---------------- cuba de resina ----------------
cuba = Grupo()
pared = trimesh.creation.annulus(R_CUBA, R_CUBA + 0.12, 0.5, sections=96, transform=M((0, 0, 0.25)))
cuba.malla(pared, ACERO, 0.0)
borde = trimesh.creation.torus(R_CUBA + 0.06, 0.075, major_sections=96, minor_sections=12, transform=M((0, 0, 0.5)))
cuba.malla(borde, OSCURO * 1.6, 0.0)
for k in range(32):                                                    # costillas y luces de la pared
    a = 2 * math.pi * k / 32
    cuba.malla(trimesh.creation.box((0.05, 0.07, 0.46), transform=M((math.cos(a) * (R_CUBA + 0.14), math.sin(a) * (R_CUBA + 0.14), 0.24), rz=a)), OSCURO, 0.0)
    if k % 2 == 0:
        cuba.malla(trimesh.creation.box((0.012, 0.05, 0.22), transform=M((math.cos(a + 0.098) * (R_CUBA + 0.125), math.sin(a + 0.098) * (R_CUBA + 0.125), 0.26), rz=a)), CIAN, 1.4)
fondo = trimesh.creation.cylinder(R_CUBA, 0.04, sections=96, transform=M((0, 0, 0.02)))
cuba.malla(fondo, OSCURO * 0.5, 0.0)
cuba.guardar('cuba')
resina = Grupo()
nr, na = 40, 128                                                       # disco con anillos (la web lo ondula)
rr = np.linspace(0, R_CUBA - 0.01, nr); aa = np.linspace(0, 2 * np.pi, na, endpoint=False)
V = np.c_[(rr[:, None] * np.cos(aa)).ravel(), (rr[:, None] * np.sin(aa)).ravel(), np.full(nr * na, Z_RESINA)]
idx = np.arange(nr * na).reshape(nr, na); a_, b_ = idx[:-1], np.roll(idx[:-1], -1, 1); c_, d_ = idx[1:], np.roll(idx[1:], -1, 1)
F = np.concatenate([np.stack([a_, d_, b_], -1).reshape(-1, 3), np.stack([a_, c_, d_], -1).reshape(-1, 3)])
rad = np.repeat(rr, na) / R_CUBA
resina.add(V, F, lin((0.10, 0.16, 0.55)) * (0.7 + 0.5 * rad[:, None]), 0.55 + 0.45 * (1 - rad))
resina.guardar('resina')

# ---------------- brazos robóticos dormidos ----------------
brazos = Grupo()
def brazo(ang, sem):
    r = np.random.default_rng(sem); R0 = 4.7
    base = np.array([math.cos(ang) * R0, math.sin(ang) * R0, 0.0]); hacia = -base / np.linalg.norm(base)
    yaw = math.atan2(hacia[1], hacia[0]) + r.uniform(-0.25, 0.25)
    T0 = M(base, rz=yaw)
    def pon(m, C, E=0.0): m.apply_transform(T0); brazos.malla(m, C, E)
    pon(trimesh.creation.cylinder(0.42, 0.22, sections=40, transform=M((0, 0, 0.11))), OSCURO)
    pon(trimesh.creation.cylinder(0.33, 0.45, sections=40, transform=M((0, 0, 0.44))), ACERO)
    pon(trimesh.creation.cylinder(0.2, 0.62, sections=32, transform=M((0, 0, 0.95), rx=math.pi / 2)), OSCURO * 1.3)      # hombro
    pon(trimesh.creation.box((0.12, 0.012, 0.12), transform=M((0.2, 0.33, 0.6))), CIAN, 0.25)                                 # testigo apagado
    th1 = math.radians(r.uniform(58, 72)); L1 = 1.55                                                                             # brazo: sube hacia atrás
    p1 = np.array([-math.cos(th1) * L1, 0, 0.95 + math.sin(th1) * L1])
    def viga(a, b, w, h, C):
        a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d)
        pitch = math.atan2(d[2], math.hypot(d[0], d[1])); yy = math.atan2(d[1], d[0])
        m = trimesh.creation.box((L, w, h)); m.apply_transform(M((a + b) / 2, rz=yy, ry=-pitch)); pon(m, C)
    viga((0, 0, 0.95), p1, 0.26, 0.3, ACERO * 1.1)
    viga((0, 0.17, 0.95), p1 + np.array([0, 0.17, 0]), 0.05, 0.12, OSCURO)
    for sy in (1, -1):                                                                                                         # franjas de estado (apagadas)
        viga(np.array([0, sy * 0.132, 1.05]), p1 + np.array([0.12, sy * 0.132, -0.08]), 0.006, 0.03, CIAN); brazos.E[-1][:] = 0.35
    pon(trimesh.creation.cylinder(0.17, 0.5, sections=28, transform=M(p1, rx=math.pi / 2)), OSCURO * 1.3)                    # codo
    th2 = math.radians(r.uniform(-58, -40)); L2 = 1.35                                                                           # antebrazo: cae hacia la cuba
    p2 = p1 + np.array([math.cos(th2) * L2, 0, math.sin(th2) * L2])
    viga(p1, p2, 0.2, 0.22, ACERO)
    for sy in (1, -1):
        viga(p1 + np.array([0, sy * 0.102, 0]), p2 + np.array([0, sy * 0.102, 0]), 0.006, 0.025, CIAN); brazos.E[-1][:] = 0.35
    pon(trimesh.creation.cylinder(0.12, 0.3, sections=24, transform=M(p2, rx=math.pi / 2)), OSCURO)                         # muñeca
    cab = trimesh.creation.cone(0.12, 0.26, sections=24); cab.apply_transform(M(p2 + np.array([0.02, 0, -0.06]), ry=math.pi)); pon(cab, OSCURO * 1.5)   # boquilla de impresión
    for k in range(3):                                                                                                         # mangueras
        P = np.array([[-0.25, -0.12 + 0.12 * k, 0.6], [-0.7, -0.12 + 0.12 * k, 0.4 + 0.2 * k], p1 + np.array([-0.2, -0.12 + 0.12 * k, -0.25]), p1 + np.array([0, -0.12 + 0.12 * k, 0])])
        t = np.linspace(0, 1, 18)[:, None]; B = (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t ** 2 * P[2] + t ** 3 * P[3]
        V, F = tubo(B, 0.028, 8); pon(trimesh.Trimesh(V, F, process=False), OSCURO * 0.8)
    return dict(base=base.tolist(), yaw=yaw, punta=(T0 @ np.r_[p2, 1])[:3].tolist())
BRAZOS = [brazo(math.radians(45 + 90 * k), 30 + k) for k in range(4)]
brazos.guardar('brazos')

# ---------------- pilares, vigas, cables ----------------
pil = Grupo(); NP, RP, HP = 10, 12.0, 13.0
for k in range(NP):
    a = 2 * math.pi * k / NP; c = np.array([math.cos(a) * RP, math.sin(a) * RP, 0])
    pil.malla(trimesh.creation.box((0.8, 0.8, HP), transform=M(c + [0, 0, HP / 2], rz=a)), OSCURO * 1.2, 0.0)
    pil.malla(trimesh.creation.box((0.03, 0.16, HP * 0.82), transform=M(c - 0.41 * np.array([math.cos(a), math.sin(a), 0]) + [0, 0, HP * 0.45], rz=a)), AZUL, 0.9)
    for z in (0.5, 6.5, 12.6):                                                                  # collarines
        pil.malla(trimesh.creation.box((1.0, 1.0, 0.18), transform=M(c + [0, 0, z], rz=a)), ACERO, 0.0)
    b = 2 * math.pi * (k + 1) / NP; c2 = np.array([math.cos(b) * RP, math.sin(b) * RP, 0])
    m = (c + c2) / 2; L = np.linalg.norm(c2 - c)
    pil.malla(trimesh.creation.box((L, 0.45, 0.6), transform=M(m + [0, 0, HP - 0.3], rz=math.atan2(*(c2 - c)[[1, 0]]))), OSCURO, 0.0)
    for j in range(2):                                                                          # cables que cuelgan entre pilares
        t = np.linspace(0, 1, 30)[:, None]; P = c * (1 - t) + c2 * t; P[:, 2] = HP - 1.2 - 0.4 * j - (2.2 + rng.uniform(0, 1.2)) * np.sin(np.pi * t[:, 0])
        P[:, :2] *= 0.97 - 0.02 * j
        V, F = tubo(P, 0.035 - 0.01 * j, 8); pil.add(V, F, OSCURO * 0.7, 0.0)
pil.guardar('pilares')

# ---------------- merkaba y órbitas ----------------
CENTRO = np.array([0, 0, H0 - 0.292 * ESC_G * 1000])               # a la altura del núcleo del pecho
mk = Grupo(); RM = 2.3
tet = np.array([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], float) / math.sqrt(3)
Ral = trimesh.geometry.align_vectors(tet[0], [0, 0, 1])[:3, :3]
tet = tet @ Ral.T @ trimesh.transformations.rotation_matrix(math.radians(30), [0, 0, 1])[:3, :3].T   # eje vertical, como el hexagrama visto de frente
TET_UNIT = tet.copy(); tet = tet * RM
for s in (1, -1):
    P = tet * s
    for i in range(4):
        for j in range(i + 1, 4):
            V, F = tubo(np.linspace(P[i], P[j], 24), 0.004, 6); mk.add(V + CENTRO, F, CIAN, 0.2)
    for i in range(4):
        nodo = trimesh.creation.icosphere(2, 0.018); nodo.apply_translation(P[i] + CENTRO); mk.malla(nodo, CIAN, 1.5)
mk.guardar('merkaba')
orb = Grupo()
for k, (R, inc, fase) in enumerate(((1.25, 0.35, 0.0), (1.6, -0.5, 1.2), (2.25, 0.18, 2.4))):
    m = trimesh.creation.torus(R, 0.0025, major_sections=160, minor_sections=5); m.apply_transform(M(CENTRO, rz=fase, rx=inc)); orb.malla(m, AZUL, 0.5)
orb.guardar('orbitas')

# ---------------- fragmentos: siete sólidos ----------------
phi = (1 + 5 ** 0.5) / 2
def solido(tipo):
    if tipo == 'tetra': P = TET_UNIT; caras = [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]]
    elif tipo == 'octa': P = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], float); caras = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]
    elif tipo == 'cubo': P = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) / math.sqrt(3); caras = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    elif tipo == 'ico':
        m = trimesh.creation.icosahedron(); P = m.vertices / np.linalg.norm(m.vertices[0]); caras = m.faces.tolist()
    elif tipo == 'dodeca':
        ico = trimesh.creation.icosahedron(); P = ico.vertices[ico.faces].mean(1); P /= np.linalg.norm(P, axis=1, keepdims=True)
        caras = []
        for v in range(12):                                            # cada vértice del icosaedro → un pentágono del dodecaedro
            fs = np.where((ico.faces == v).any(1))[0]; c = ico.vertices[v]; u = np.cross(c, [0.3, 0.5, 0.8]); u /= np.linalg.norm(u); w = np.cross(c, u)
            ang = [math.atan2((P[f] - c) @ w, (P[f] - c) @ u) for f in fs]; caras.append([int(f) for f in np.array(fs)[np.argsort(ang)]])
    return P, caras
FRAG = []
for k, tipo in enumerate(('tetra', 'octa', 'cubo', 'ico', 'dodeca')):
    g = Grupo(); P, caras = solido(tipo); esc = 0.15 if tipo != 'tetra' else 0.19
    poligonos_con_aristas(g, P * esc, caras, lin((0.05, 0.08, 0.16)), 0.12, CIAN, 2.2)
    g.guardar(f'frag_{tipo}'); FRAG.append(tipo)
g = Grupo()                                                            # engranaje
nz = 14; pts = []
for i in range(nz * 4):
    a = 2 * math.pi * i / (nz * 4); rr = 0.16 if (i % 4) in (1, 2) else 0.13; pts.append((rr * math.cos(a), rr * math.sin(a)))
from shapely.geometry import Polygon
eng = trimesh.creation.extrude_polygon(Polygon(pts, [[(0.05 * math.cos(a), 0.05 * math.sin(a)) for a in np.linspace(0, 2 * np.pi, 24, endpoint=False)]]), 0.045)
eng.apply_translation((0, 0, -0.0225)); g.malla(eng, lin((0.12, 0.14, 0.2)), 0.05)
rim = trimesh.creation.torus(0.095, 0.006, major_sections=64, minor_sections=6); rim.apply_translation((0, 0, 0.024)); g.malla(rim, CIAN, 2.0)
g.guardar('frag_engranaje'); FRAG.append('engranaje')
g = Grupo()                                                            # retícula impresa (cubo de vigas)
for a in range(3):
    for i in (-1, 1):
        for j in (-1, 1):
            p0 = np.zeros(3); p0[(a + 1) % 3] = i * 0.11; p0[(a + 2) % 3] = j * 0.11; p1 = p0.copy(); p0[a] = -0.11; p1[a] = 0.11
            V, F = tubo(np.linspace(p0, p1, 6), 0.012, 6); g.add(V, F, CIAN, 1.4)
for d in ((1, 1, 1), (1, -1, 1)):
    d = np.array(d, float) * 0.11; V, F = tubo(np.linspace(-d, d, 8), 0.009, 6); g.add(V, F, AZUL, 1.0)
g.malla(trimesh.creation.icosphere(2, 0.03), lin((0.6, 0.85, 1.0)), 2.5)
g.guardar('frag_reticula'); FRAG.append('reticula')

json.dump(dict(H0=H0, centro=CENTRO.tolist(), cuba=dict(r=R_CUBA, z_resina=Z_RESINA), brazos=BRAZOS, fragmentos=FRAG, merkaba_r=RM,
               pilares=dict(n=NP, r=RP, h=HP), escala_busto=ESC_G), open(os.path.join(OUT, 'forja.json'), 'w'), indent=1)
