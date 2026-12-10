"""GENOS v3 · 9: el cuarto (metros, z arriba; Genos mira a +y, colgado de sus cables).
Un taller cerrado con algo del cuarto de Lain: racks de servidores con LEDs que parpadean, pilas de monitores CRT con
datos, un escritorio con tres pantallas, cortinas de cables colgando del techo, cables por el piso hacia los racks y el
aro del techo del que cuelga Genos (los cables de su espalda y de su nuca, que g7 deja anclados, siguen hasta acá).
Grupos: suelo, muros, techo, racks, crt (carcasas), pantallas (con UV y semilla por pantalla en F), leds (fase de
parpadeo en F), cables (los del cuarto), y seis piezas que fabrica (engranaje, tuerca, chip, resorte, lente, placa).
uso: python g9_cuarto.py SALIDA CARPETA_g7 [semilla]"""
import sys, os, json, math
import numpy as np
import trimesh
OUT, G7 = sys.argv[1], sys.argv[2]; SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 9
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(SEED)
EG, H0 = float(os.environ.get('EG', 0.0016)), 2.75   # escala del cuerpo (mm → m; v3 0,0016, v4 0,001) y altura de los ojos
ALTO = 4.6                             # techo
lin = lambda c: np.asarray(c, float) ** 2.2
NEGRO = lin((0.05, 0.055, 0.06)); GRIS = lin((0.16, 0.17, 0.18)); GRAFITO = lin((0.09, 0.095, 0.1)); BEIGE = lin((0.55, 0.53, 0.47))
VERDE = np.array([0.25, 1.0, 0.55]); AZUL = np.array([0.35, 0.7, 1.0]); AMBAR = np.array([1.0, 0.55, 0.15])

class Grupo:
    def __init__(s): s.V, s.F, s.C, s.E, s.X, s.U = [], [], [], [], [], []; s.n = 0
    def add(s, V, F, C, E, X=0.0, U=None):
        V = np.asarray(V, float); n = len(V); s.V.append(V); s.F.append(np.asarray(F, np.int64) + s.n); s.n += n
        s.C.append(np.broadcast_to(np.asarray(C, float), (n, 3)).copy()); s.E.append(np.broadcast_to(np.asarray(E, float), (n,)).copy())
        s.X.append(np.broadcast_to(np.asarray(X, float), (n,)).copy()); s.U.append(np.zeros((n, 2)) if U is None else np.asarray(U, float))
    def malla(s, m, C, E, X=0.0): s.add(m.vertices, m.faces, C, E, X)
    def guardar(s, nombre):
        if not s.V: return
        np.savez_compressed(os.path.join(OUT, nombre + '.npz'), V=np.vstack(s.V).astype(np.float32), T=np.vstack(s.F).astype(np.int32), C=np.vstack(s.C).astype(np.float32),
                            E=np.concatenate(s.E).astype(np.float32), X=np.concatenate(s.X).astype(np.float32), U=np.vstack(s.U).astype(np.float32))
        print(f'{nombre:10s} {s.n:7d} v {sum(len(f) for f in s.F):7d} t', flush=True)
G = {k: Grupo() for k in ('suelo', 'muros', 'techo', 'racks', 'crt', 'pantallas', 'leds', 'cables', 'cables_nuca')}

def M(t=(0, 0, 0), rz=0.0, rx=0.0, ry=0.0):
    T = trimesh.transformations; return T.translation_matrix(t) @ T.euler_matrix(rx, ry, rz, 'sxyz')
def caja(g, ext, t, rz=0.0, C=GRIS, E=0.0, X=0.0, rx=0.0):
    m = trimesh.creation.box(ext); m.apply_transform(M(t, rz, rx)); G[g].malla(m, C, E, X); return m

def tubo(P, R, lados=7):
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
def bez(pts, n=30):
    pts = np.asarray(pts, float); t = np.linspace(0, 1, n)[:, None]; k = len(pts) - 1
    return sum(math.comb(k, i) * (1 - t) ** (k - i) * t ** i * pts[i] for i in range(k + 1))
def cable(P, r, C=None, E=0.0):
    V, F = tubo(P, r, 7); G['cables'].add(V, F, NEGRO * rng.uniform(0.4, 1.2) if C is None else C, E)

# ---------------- suelo, muros, techo ----------------
for i in range(-11, 12):
    for j in range(-11, 12):
        x, y = i * 0.62, j * 0.62
        if math.hypot(x, y) > 7.2: continue
        caja('suelo', (0.6, 0.6, 0.04), (x, y, -0.02), 0, GRAFITO * rng.uniform(0.7, 1.15))
        for k in range(2):                                              # ranuras antideslizantes
            caja('suelo', (0.48, 0.022, 0.006), (x, y - 0.1 + 0.2 * k, 0.001), 0, NEGRO * 0.4)
for k in range(36):                                                     # muro: paneles alrededor
    a = 2 * math.pi * k / 36; r = 7.0; p = (math.cos(a) * r, math.sin(a) * r)
    caja('muros', (1.24, 0.12, ALTO), (p[0], p[1], ALTO / 2), a + math.pi / 2, GRAFITO * rng.uniform(0.6, 1.0))
    if k % 6 == 0: caja('muros', (0.03, 0.03, ALTO * 0.55), (p[0] * 0.985, p[1] * 0.985, ALTO * 0.5), a + math.pi / 2, AZUL * 0.6, 0.05)
for k in range(-6, 7):                                                  # techo: vigas
    caja('techo', (14, 0.16, 0.22), (0, k * 1.1, ALTO), 0, NEGRO * 1.2); caja('techo', (0.16, 14, 0.22), (k * 1.1, 0, ALTO + 0.05), 0, NEGRO * 1.2)
aro = trimesh.creation.torus(0.85, 0.07, major_sections=64, minor_sections=10); aro.apply_translation((0, -0.2, ALTO - 0.25)); G['techo'].malla(aro, GRIS * 1.5, 0.0)
luz_aro = trimesh.creation.torus(0.85, 0.012, major_sections=64, minor_sections=6); luz_aro.apply_translation((0, -0.2, ALTO - 0.33)); G['techo'].malla(luz_aro, AZUL, 1.4)
for k in range(6):
    a = 2 * math.pi * k / 6; caja('techo', (0.05, 0.05, 0.3), (math.cos(a) * 0.85, -0.2 + math.sin(a) * 0.85, ALTO - 0.1), 0, GRIS * 1.3)

# ---------------- racks ----------------
RACKS = []
for k in range(13):
    a = math.radians(150 + 240 * k / 12); r = rng.uniform(4.5, 5.4)
    if 55 < math.degrees(a) % 360 < 125: continue
    p = np.array([math.cos(a) * r, math.sin(a) * r]); h = rng.uniform(1.9, 2.25); yaw = math.atan2(-p[1], -p[0]) - math.pi / 2
    caja('racks', (0.62, 0.9, h), (p[0], p[1], h / 2), yaw, NEGRO * 1.4)
    fr = np.array([-math.sin(yaw), math.cos(yaw)])                     # frente del rack (+y local girado)
    nu = int(h / 0.1)
    for u in range(nu):
        zc = 0.08 + u * 0.1
        if zc > h - 0.08: break
        c = p + fr * 0.452
        caja('racks', (0.56, 0.01, 0.085), (c[0], c[1], zc), yaw, GRAFITO * rng.uniform(0.8, 1.4))
        for l in range(rng.integers(2, 7)):                              # LEDs de cada unidad
            off = rng.uniform(-0.25, 0.25); q = c + np.array([math.cos(yaw), math.sin(yaw)]) * off + fr * 0.006
            col = [VERDE, AZUL, AMBAR][rng.choice(3, p=[0.55, 0.35, 0.1])]
            caja('leds', (0.012, 0.006, 0.008), (q[0], q[1], zc + rng.uniform(-0.02, 0.02)), yaw, col, 2.6, rng.uniform(0, 1))
    RACKS.append((p, yaw, h))

# ---------------- monitores CRT ----------------
def crt(c, yaw, tam, semilla):
    w, d = tam, tam * 1.05
    caja('crt', (w, d * 0.55, w * 0.82), (c[0], c[1], c[2]), yaw, BEIGE * rng.uniform(0.55, 0.8))           # frente
    cola = trimesh.creation.cone(w * 0.48, d * 0.7, sections=4)                                              # tubo: pirámide hacia atrás
    cola.apply_transform(M((c[0], c[1], c[2]), yaw) @ trimesh.transformations.rotation_matrix(math.pi / 2, (1, 0, 0)) @ M((0, 0, 0), math.pi / 4))
    G['crt'].malla(cola, BEIGE * 0.45, 0.0)
    fr = np.array([-math.sin(yaw), math.cos(yaw), 0.0]); s = w * 0.78; t = w * 0.62                  # pantalla (con UV)
    ctr = np.array(c) + fr * (d * 0.275 + 0.003)
    ex = np.array([math.cos(yaw), math.sin(yaw), 0.0]); ez = np.array([0, 0, 1.0])
    V = np.array([ctr - ex * s / 2 - ez * t / 2, ctr + ex * s / 2 - ez * t / 2, ctr + ex * s / 2 + ez * t / 2, ctr - ex * s / 2 + ez * t / 2])
    G['pantallas'].add(V, [[0, 1, 2], [0, 2, 3]], np.array([0.25, 1.0, 0.55]) if semilla % 3 else np.array([0.35, 0.7, 1.0]), 1.0, semilla, [[0, 0], [1, 0], [1, 1], [0, 1]])
PILAS = []
for k in range(7):
    a = math.radians([140, 165, 195, 222, 312, 338, 4][k])        # detrás de Genos (vista de frente) queda libre; r = rng.uniform(3.3, 4.1)
    p = np.array([math.cos(a) * r, math.sin(a) * r]); yaw = math.atan2(-p[1], -p[0]) - math.pi / 2 + rng.uniform(-0.35, 0.35)
    z = 0.0
    for n in range(rng.integers(2, 5)):
        tam = rng.uniform(0.38, 0.52); z += tam * 0.41; crt((p[0] + rng.uniform(-0.06, 0.06), p[1] + rng.uniform(-0.06, 0.06), z), yaw + rng.uniform(-0.2, 0.2), tam, 10 * k + n + 1)
        z += tam * 0.41
    PILAS.append((p, yaw))
dp = np.array([2.9, 2.1]); dyaw = math.atan2(-dp[1], -dp[0]) - math.pi / 2                    # escritorio con tres pantallas
caja('racks', (1.6, 0.75, 0.05), (dp[0], dp[1], 0.74), dyaw, GRAFITO * 1.2)
for sx in (-0.72, 0.72):
    q = dp + np.array([math.cos(dyaw), math.sin(dyaw)]) * sx; caja('racks', (0.05, 0.7, 0.72), (q[0], q[1], 0.36), dyaw, NEGRO * 1.5)
for i, sx in enumerate((-0.5, 0, 0.5)):
    q = dp + np.array([math.cos(dyaw), math.sin(dyaw)]) * sx; crt((q[0], q[1], 0.77 + 0.2), dyaw + (sx * -0.4), 0.44, 90 + i)
kb = dp + np.array([-math.sin(dyaw), math.cos(dyaw)]) * 0.22; caja('racks', (0.5, 0.18, 0.03), (kb[0], kb[1], 0.78), dyaw, BEIGE * 0.5)

# ---------------- cables ----------------
for k in range(46):                                                     # piso: de los racks al centro, bajo Genos
    p, yaw, h = RACKS[k % len(RACKS)]; a = p + rng.normal(0, 0.15, 2); b = rng.normal(0, 0.35, 2)
    m1 = a * 0.62 + rng.normal(0, 0.4, 2); m2 = a * 0.3 + rng.normal(0, 0.4, 2)
    P = bez([[a[0], a[1], 0.03], [m1[0], m1[1], 0.02], [m2[0], m2[1], 0.03], [b[0], b[1], 0.02]], 40); r = rng.uniform(0.008, 0.022)
    P[:, 2] = r + 0.002 + 0.006 * np.abs(np.sin(np.linspace(0, 9, len(P)) + k))
    cable(P, r, lin((0.35, 0.05, 0.04)) if k % 11 == 0 else None)
    if rng.random() < 0.5: cable(np.vstack([P[:1] + [0, 0, 0.0], [[a[0], a[1], h * rng.uniform(0.3, 0.9)]]]), r * 0.9)
pts_techo = [np.array([rng.uniform(-6, 6), rng.uniform(-6, 6), ALTO - 0.12]) for _ in range(90)]
for k in range(34):                                                     # mazos de catenarias del techo: bajan en comba, no son varas
    a, b = pts_techo[rng.integers(0, 90)], pts_techo[rng.integers(0, 90)]
    if not 1.5 < np.linalg.norm(a - b) < 6 or np.linalg.norm((a + b)[:2] / 2) < 1.6: continue
    if (a[1] + b[1]) / 2 > -0.5: comba_max = 0.9                       # del lado de la cámara: altos, que no tapen
    else: comba_max = 9.0
    comba = min(rng.uniform(0.25, 0.6) * np.linalg.norm(a - b), comba_max); t = np.linspace(0, 1, 40)[:, None]
    for j in range(rng.integers(2, 6)):
        o = np.r_[rng.normal(0, 0.05, 2), 0]; P = (a + o) * (1 - t) + (b + o) * t
        P[:, 2] -= (comba + rng.normal(0, 0.06)) * 4 * t[:, 0] * (1 - t[:, 0])
        cable(P, rng.uniform(0.008, 0.02))
for k in range(90):                                                     # cortina: caen del techo (atrás y a los lados)
    a = pts_techo[k % 90] + np.r_[rng.normal(0, 0.1, 2), 0]
    if np.linalg.norm(a[:2]) < 1.8 or (a[1] > -1.0 and abs(a[0]) < 4.5): continue          # nada colgando entre la cámara y Genos
    L = rng.uniform(0.8, ALTO - 0.15); P = bez([a, a + [rng.normal(0, 0.1), rng.normal(0, 0.1), -L * 0.5], a + [rng.normal(0, 0.25), rng.normal(0, 0.25), -L]], 20)
    cable(P, rng.uniform(0.006, 0.016))
    if rng.random() < 0.25: caja('cables', (0.03, 0.03, 0.06), tuple(P[-1]), 0, GRIS * 1.5)   # conector colgando
# los cables de Genos siguen hasta el aro del techo (anclas de g7, en mm del cuerpo). Los de la nuca van aparte: en la web
# la cabeza gira y esos tramos se rehacen en cada cuadro (mismo trazado que acá: arranque, dirección del ancla, aro)
mec = json.load(open(os.path.join(G7, 'mecanico.json'))); ARO = np.array([0, -0.2, ALTO - 0.3]); R_ARO = 0.85
def hasta_el_aro(w, dd):
    a = math.atan2(w[1] - ARO[1], w[0]); top = ARO + [math.cos(a) * R_ARO, math.sin(a) * R_ARO, 0]
    return bez([w, w + dd * 0.35, top + [0, 0, -0.5], top], 30)
for p, d, r, tipo in mec.get('anclas', []):
    w = np.array([p[0] * EG, p[1] * EG, H0 + p[2] * EG]); V, F = tubo(hasta_el_aro(w, np.array(d)), r * EG, 9)
    G['cables' if tipo == 'techo' else 'cables_nuca'].add(V, F, NEGRO * 0.9, 0.0)

# ---------------- piezas que fabrica ----------------
from shapely.geometry import Polygon
def mv(m, t): m.apply_translation(t); return m
def aro_pts(r, n): return [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, 2 * np.pi, n, endpoint=False)]
def engranaje(r, h, n):
    pts = [((r if (i % 4) in (1, 2) else r * 0.8) * math.cos(2 * math.pi * i / (n * 4)), (r if (i % 4) in (1, 2) else r * 0.8) * math.sin(2 * math.pi * i / (n * 4))) for i in range(n * 4)]
    return mv(trimesh.creation.extrude_polygon(Polygon(pts, [aro_pts(r * 0.3, 16)]), h), (0, 0, -h / 2))
ACERO_C = lin((0.7, 0.72, 0.75))
FAB = {'engranaje': [(engranaje(0.07, 0.018, 14), ACERO_C, 0.0)],
       'tuerca': [(mv(trimesh.creation.extrude_polygon(Polygon(aro_pts(0.05, 6), [aro_pts(0.025, 16)]), 0.035), (0, 0, -0.0175)), lin((0.6, 0.62, 0.65)), 0.0)]}
patas = trimesh.util.concatenate([mv(trimesh.creation.box((0.006, 0.02, 0.003)), ((i % 8 - 3.5) * 0.01, (1 if i < 8 else -1) * 0.05, -0.004)) for i in range(16)])
FAB['chip'] = [(trimesh.creation.box((0.09, 0.09, 0.012)), lin((0.03, 0.03, 0.035)), 0.0), (patas, lin((0.8, 0.7, 0.4)), 0.0), (mv(trimesh.creation.box((0.03, 0.03, 0.002)), (0, 0, 0.007)), AZUL, 1.5)]
t = np.linspace(0, 6 * np.pi, 160); V, F = tubo(np.c_[0.035 * np.cos(t), 0.035 * np.sin(t), np.linspace(-0.05, 0.05, 160)], 0.006, 8)
FAB['resorte'] = [(trimesh.Trimesh(V, F, process=False), ACERO_C, 0.0)]
vi = trimesh.creation.uv_sphere(0.038, count=[14, 14]); vi.apply_scale((1, 1, 0.35)); vi.apply_translation((0, 0, 0.016))
FAB['lente'] = [(trimesh.creation.cylinder(0.05, 0.03, sections=32), lin((0.08, 0.08, 0.09)), 0.0), (trimesh.creation.torus(0.046, 0.006, major_sections=32, minor_sections=6), ACERO_C, 0.0), (vi, AZUL, 0.5)]
FAB['placa'] = [(trimesh.creation.box((0.14, 0.09, 0.008)), lin((0.16, 0.2, 0.27)), 0.0)] + [(mv(trimesh.creation.cylinder(0.006, 0.006, sections=6), (x, y, 0.005)), lin((0.6, 0.6, 0.62)), 0.0) for x in (-0.06, 0.06) for y in (-0.035, 0.035)]
for nombre, partes in FAB.items():
    g = Grupo()
    for m, C, E in partes: g.malla(m, C, E)
    V = np.vstack(g.V); np.savez_compressed(os.path.join(OUT, f'fab_{nombre}.npz'), V=V.astype(np.float32), T=np.vstack(g.F).astype(np.int32), C=np.vstack(g.C).astype(np.float32),
                                            E=np.concatenate(g.E).astype(np.float32), X=np.zeros(len(V), np.float32), U=np.zeros((len(V), 2), np.float32))
for k, g in G.items(): g.guardar(k)
json.dump(dict(escala_cuerpo=EG, H0=H0, techo=ALTO, aro=ARO.tolist(), r_aro=R_ARO, fabrica=list(FAB), racks=len(RACKS), pilas=len(PILAS)), open(os.path.join(OUT, 'cuarto.json'), 'w'), indent=1)
print('OK')
