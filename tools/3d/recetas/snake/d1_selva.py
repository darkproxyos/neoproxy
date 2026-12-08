"""DOMINIO DE SNAKE · 1: selva digital procedural (metros, z arriba). Todo sale como grupos de malla con color por vértice
(C, lineal), emisión (E, 0–1) y, en las trazas del suelo, la fase F (distancia a lo largo de la traza, para los pulsos).
Grupos: suelo, trazas, troncos, hojas, lianas, rocas, nucleo; instanciados: helecho (3 variantes), planta (2), hongo (2),
con sus matrices. Terreno analítico: altura(x, y) (la web usa la misma fórmula). Obstáculos (troncos) para la serpiente.
uso: python d1_selva.py SALIDA [semilla]"""
import sys, os, json, math
import numpy as np
OUT = sys.argv[1]; SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 7
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(SEED)
lin = lambda c: np.asarray(c, float) ** 2.2
sst = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
R_DOM = 42.0                     # radio del dominio

def altura(x, y):
    r = np.hypot(x, y)
    h = (0.45 * np.sin(0.23 * x + 0.4) * np.cos(0.19 * y - 0.7) + 0.3 * np.sin(0.13 * x - 0.11 * y + 1.3) + 0.18 * np.sin(0.41 * x + 0.37 * y)) * sst(3, 14, r)
    return h - 0.25 * (1 - sst(0, 6, r)) + 1.6 * sst(24, 42, r)

class Grupo:
    def __init__(s): s.V, s.F, s.C, s.E, s.X = [], [], [], [], []; s.n = 0
    def add(s, V, F, C, E, X=None):
        V = np.asarray(V, float); s.V.append(V); s.F.append(np.asarray(F, np.int64) + s.n); s.n += len(V)
        s.C.append(np.broadcast_to(np.asarray(C, float), (len(V), 3)).copy()); s.E.append(np.broadcast_to(np.asarray(E, float), (len(V),)).copy())
        s.X.append(np.zeros(len(V)) if X is None else np.asarray(X, float))
    def arr(s):
        return dict(V=np.vstack(s.V), F=np.vstack(s.F), C=np.vstack(s.C), E=np.concatenate(s.E), X=np.concatenate(s.X))
G = {k: Grupo() for k in ('suelo', 'trazas', 'troncos', 'hojas', 'lianas', 'rocas', 'nucleo')}

def tubo(P, R, lados=8, cerrar=True):
    """barrido con marcos de transporte paralelo; R escalar o por punto"""
    P = np.asarray(P, float); n = len(P); R = np.broadcast_to(np.asarray(R, float), (n,))
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    ref = np.array([0, 0, 1.0]) if abs(T[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    N = np.zeros_like(P); N[0] = np.cross(T[0], ref); N[0] /= np.linalg.norm(N[0])
    for i in range(1, n):
        v = N[i - 1] - (N[i - 1] @ T[i]) * T[i]; N[i] = v / (np.linalg.norm(v) + 1e-12)
    B = np.cross(T, N)
    a = np.linspace(0, 2 * np.pi, lados, endpoint=False)
    V = P[:, None] + R[:, None, None] * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * B[:, None])
    V = V.reshape(-1, 3); idx = np.arange(n * lados).reshape(n, lados)
    a_, b_ = idx[:-1], np.roll(idx[:-1], -1, 1); c_, d_ = idx[1:], np.roll(idx[1:], -1, 1)
    F = np.concatenate([np.stack([a_, b_, d_], -1).reshape(-1, 3), np.stack([a_, d_, c_], -1).reshape(-1, 3)])
    if cerrar:
        V = np.vstack([V, P[-1:]]); k = len(V) - 1; F = np.vstack([F, np.stack([idx[-1], np.full(lados, k), np.roll(idx[-1], -1)], -1)])
    t = np.repeat(np.linspace(0, 1, n), lados); t = np.r_[t, 1.0] if cerrar else t
    return V, F, t

def ruido2(x, y, sem, f=1.0):
    r = np.random.default_rng(sem); n = 0
    for k in range(5):
        a = r.uniform(0, 2 * np.pi); fr = f * (1.7 ** k) * r.uniform(0.8, 1.2)
        n = n + np.sin((np.cos(a) * x + np.sin(a) * y) * fr + r.uniform(0, 6.3)) / (1.6 ** k)
    return n

# ---------------- suelo ----------------
NG = 200
gx = np.linspace(-R_DOM, R_DOM, NG); X, Y = np.meshgrid(gx, gx); Z = altura(X, Y)
Vg = np.c_[X.ravel(), Y.ravel(), Z.ravel()]; idx = np.arange(NG * NG).reshape(NG, NG)
a_, b_, c_, d_ = idx[:-1, :-1], idx[:-1, 1:], idx[1:, :-1], idx[1:, 1:]
Fg = np.concatenate([np.stack([a_, b_, d_], -1).reshape(-1, 3), np.stack([a_, d_, c_], -1).reshape(-1, 3)])
dentro = np.hypot(Vg[:, 0], Vg[:, 1]) < R_DOM
keep = dentro[Fg].all(1); Fg = Fg[keep]
musgo = sst(-0.3, 0.8, ruido2(Vg[:, 0], Vg[:, 1], 3, 0.35)); tierra = lin((0.018, 0.022, 0.016)); verde = lin((0.03, 0.09, 0.04))
Cg = tierra[None] * (1 - musgo[:, None]) + verde[None] * musgo[:, None]
Cg *= (0.7 + 0.3 * sst(-1, 1, ruido2(Vg[:, 0], Vg[:, 1], 9, 2.2)))[:, None]
G['suelo'].add(Vg, Fg, Cg, 0.0)

# ---------------- árboles-cable ----------------
arboles = []
def lugar_libre(r0, r1, sep, n, intentos=4000):
    out = []
    for _ in range(intentos):
        if len(out) >= n: break
        a = rng.uniform(0, 2 * np.pi); r = math.sqrt(rng.uniform(r0 ** 2, r1 ** 2)); p = np.array([r * math.cos(a), r * math.sin(a)])
        if all(np.linalg.norm(p - q) > sep for q in out + [x['p'] for x in arboles]): out.append(p)
    return out

def hoja(L, W, caida, pliegue, n=9, m=5):
    l = np.linspace(0, 1, n); w = np.linspace(-1, 1, m); LL, WW = np.meshgrid(l, w, indexing='ij')
    ancho = W * np.sin(np.pi * np.clip(LL, 0.02, 1) ** 0.85) ** 0.9
    x = WW * ancho; y = L * LL; z = -caida * LL ** 2 - pliegue * np.abs(WW) * ancho
    V = np.c_[x.ravel(), y.ravel(), z.ravel()]; idx = np.arange(n * m).reshape(n, m)
    a_, b_, c_, d_ = idx[:-1, :-1], idx[:-1, 1:], idx[1:, :-1], idx[1:, 1:]
    F = np.concatenate([np.stack([a_, b_, d_], -1).reshape(-1, 3), np.stack([a_, d_, c_], -1).reshape(-1, 3)])
    borde = (np.abs(WW) > 0.99).ravel().astype(float) * (LL.ravel() > 0.05)
    nervio = (np.abs(WW) < 0.01).ravel().astype(float)
    return V, F, borde, nervio

def girar(V, yaw, pitch, roll=0.0):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    Rz = np.array([[cy, -sy, 0], [sy, cy, 0], [0, 0, 1]]); Rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]); Ry = np.array([[cr, 0, sr], [0, 1, 0], [-sr, 0, cr]])
    return V @ (Rz @ Rx @ Ry).T

def copa(c, n, L, W, sem, brillo=0.8, tono=(0.02, 0.11, 0.045)):
    r = np.random.default_rng(sem)
    for k in range(n):
        V, F, borde, nervio = hoja(L * r.uniform(0.75, 1.15), W * r.uniform(0.8, 1.2), L * r.uniform(0.25, 0.5), 0.12)
        V = girar(V, 2 * np.pi * k / n + r.uniform(-0.2, 0.2), r.uniform(-0.25, 0.35), r.uniform(-0.3, 0.3)) + c
        col = lin(tono) * r.uniform(0.7, 1.3) + nervio[:, None] * lin((0.05, 0.2, 0.08))
        G['hojas'].add(V, F, col, brillo * borde + 0.35 * nervio * (r.uniform() < 0.3))

def arbol(p, H, sem, cerca=True):
    r = np.random.default_rng(sem); base = np.array([p[0], p[1], altura(p[0], p[1])])
    lean = r.uniform(-1, 1, 2) * H * 0.06; nc = r.integers(5, 8) if cerca else r.integers(3, 5)
    bundle = r.uniform(0.3, 0.45) if cerca else r.uniform(0.22, 0.32)
    t = np.linspace(0, 1, 46 if cerca else 24)
    eje = base + np.c_[lean[0] * t ** 1.5 + 0.25 * np.sin(t * 5 + sem), lean[1] * t ** 1.5 + 0.25 * np.cos(t * 4 + sem), H * t]
    tw = r.uniform(0.8, 1.6) * r.choice([-1, 1]); lados = 8 if cerca else 6
    ramas = []
    nr = r.integers(3, 6)
    for j in range(nr):                                                   # ramas de la copa
        a = 2 * np.pi * j / nr + r.uniform(-0.3, 0.3); largo = r.uniform(2.2, 4.0) * (1 if cerca else 0.7)
        u = np.linspace(0, 1, 14); ini = eje[-1] - [0, 0, r.uniform(0.5, 2.0)]
        rama = ini + np.c_[np.cos(a) * largo * u, np.sin(a) * largo * u, largo * (0.55 * u - 0.35 * u ** 2)]
        ramas.append(rama)
    for k in range(nc):
        a0 = 2 * np.pi * k / nc + r.uniform(-0.2, 0.2); rk = r.uniform(0.08, 0.14) * (1 if cerca else 0.8)
        tronco = eje + np.c_[bundle * (1 - 0.35 * t) * np.cos(a0 + 2 * np.pi * tw * t), bundle * (1 - 0.35 * t) * np.sin(a0 + 2 * np.pi * tw * t), 0 * t]
        # raíz: se abre hacia afuera y baja al suelo
        u = np.linspace(1, 0, 12)[:-1]; out = r.uniform(1.6, 3.2) * (1 if cerca else 0.6); ar = a0 + 2 * np.pi * tw * 0
        rx = base[0] + (bundle + out * u ** 1.2) * math.cos(ar); ry = base[1] + (bundle + out * u ** 1.2) * math.sin(ar)
        rz = altura(rx, ry) + 1.1 * (1 - u) ** 2 - 0.12 * u
        raiz = np.c_[rx, ry, rz]
        rama = ramas[k % nr]; tramo = rama[1:] + (tronco[-1] - rama[0]) * np.linspace(1, 0, len(rama) - 1)[:, None]
        P = np.vstack([raiz, tronco, tramo])
        Rr = np.r_[np.linspace(rk * 1.5, rk, len(raiz)), np.full(len(tronco), rk), np.linspace(rk, rk * 0.45, len(tramo))]
        V, F, tt = tubo(P, Rr, lados)
        tono = r.choice([0, 0, 0, 1, 2]); col = [lin((0.02, 0.026, 0.022)), lin((0.12, 0.03, 0.24)), lin((0.02, 0.09, 0.04))][tono]
        col = np.tile(col * r.uniform(0.7, 1.2), (len(V), 1))
        E = np.zeros(len(V))
        if k == 0 and cerca:                                              # un cable por árbol lleva una línea de datos
            ang = np.r_[np.tile(np.arange(lados), len(P)), 0]; E = ((ang == 0) & ((tt * 40) % 1 < 0.55)).astype(float) * 0.9
        G['troncos'].add(V, F, col, E)
    if cerca:                                                             # abrazaderas de luz
        for hh in r.uniform(0.15, 0.75, r.integers(2, 4)):
            i = int(hh * (len(t) - 1)); c = eje[i]
            th = np.linspace(0, 2 * np.pi, 24, endpoint=False); ring = c + np.c_[np.cos(th), np.sin(th), 0 * th] * (bundle + 0.16)
            V, F, _ = tubo(np.vstack([ring, ring[:1]]), 0.045, 6, cerrar=False)
            G['troncos'].add(V, F, lin((0.2, 1, 0.45)), 1.0)
    for rama in ramas:
        copa(rama[-1], r.integers(6, 10), r.uniform(1.8, 2.8) * (1 if cerca else 0.8), r.uniform(0.45, 0.7), int(r.integers(1e6)), 0.85 if cerca else 0.5)
    arboles.append(dict(p=np.array(p[:2]), r=bundle + 0.3, H=H, copa=[list(map(float, x[-1])) for x in ramas], eje=eje))

for i, p in enumerate(lugar_libre(9.5, 17, 4.2, 11)): arbol(p, rng.uniform(10, 15), 100 + i, True)
for i, p in enumerate(lugar_libre(18, 38, 3.6, 34)): arbol(p, rng.uniform(11, 18), 300 + i, False)
print('árboles', len(arboles), flush=True)

# ---------------- lianas: catenarias entre copas y lianas colgantes ----------------
cop = [np.array(c) for a in arboles[:20] for c in a['copa']]
for k in range(26):
    i, j = rng.choice(len(cop), 2, replace=False); A, B = cop[i], cop[j]
    if np.linalg.norm(A - B) > 12 or np.linalg.norm(A - B) < 3: continue
    u = np.linspace(0, 1, 30); P = A + (B - A) * u[:, None]; P[:, 2] -= rng.uniform(1.5, 4) * np.sin(np.pi * u)
    V, F, tt = tubo(P, 0.05, 6); col = lin((0.15, 0.04, 0.32)) if rng.uniform() < 0.6 else lin((0.02, 0.1, 0.04))
    E = (((tt * 9) % 1) < 0.06).astype(float)
    G['lianas'].add(V, F, col, E)
for k in range(40):
    A = cop[rng.integers(len(cop))] + rng.uniform(-0.8, 0.8, 3); L = rng.uniform(3, 9); u = np.linspace(0, 1, 22)
    P = A + np.c_[0.3 * np.sin(u * 6 + k), 0.3 * np.cos(u * 5 + k), -L * u]; P[:, 2] = np.maximum(P[:, 2], altura(P[:, 0], P[:, 1]) + 0.3)
    V, F, tt = tubo(P, np.linspace(0.04, 0.02, 22), 5); col = lin((0.15, 0.04, 0.32)) if k % 3 else lin((0.02, 0.1, 0.04))
    G['lianas'].add(V, F, col, (tt > 0.92).astype(float))

# ---------------- trazas de circuito en el suelo (pulsos de datos hacia el centro) ----------------
def traza(p0, pasos, sem):
    r = np.random.default_rng(sem); P = [np.array(p0, float)]; d = -P[0] / np.linalg.norm(P[0])
    ang = math.atan2(d[1], d[0])
    for _ in range(pasos):
        ang_q = round(ang / (np.pi / 4)) * (np.pi / 4)                       # giros de 45°, como en un circuito
        L = r.uniform(0.8, 2.6); q = P[-1] + L * np.array([math.cos(ang_q), math.sin(ang_q)])
        if np.linalg.norm(q) < 2.2: break
        P.append(q); ang = math.atan2(-q[1], -q[0]) + r.uniform(-0.9, 0.9)
    P = np.array(P)
    if len(P) < 2: return
    # cinta densa sobre el terreno
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s = np.arange(0, d[-1], 0.12)
    Q = np.c_[np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1])]
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; Nn = np.c_[-T[:, 1], T[:, 0]]
    w = 0.02; L_ = Q - Nn * w; R_ = Q + Nn * w
    V = np.vstack([np.c_[L_, altura(L_[:, 0], L_[:, 1]) + 0.025], np.c_[R_, altura(R_[:, 0], R_[:, 1]) + 0.025]])
    n = len(Q); i = np.arange(n - 1); F = np.r_[np.c_[i, i + n, i + 1], np.c_[i + 1, i + n, i + n + 1]]
    fase = np.r_[d[-1] - s, d[-1] - s]                                    # distancia hasta el centro (el pulso viaja hacia adentro)
    G['trazas'].add(V, F, lin((0.2, 1, 0.45)), 1.0, fase)
    th = np.linspace(0, 2 * np.pi, 12, endpoint=False); c = P[0]          # pad (vía) al inicio
    V = np.vstack([[c[0], c[1], altura(c[0], c[1]) + 0.03], np.c_[c[0] + 0.12 * np.cos(th), c[1] + 0.12 * np.sin(th), altura(c[0] + 0.12 * np.cos(th), c[1] + 0.12 * np.sin(th)) + 0.03]])
    F = np.c_[np.zeros(12, int), 1 + np.arange(12), 1 + (np.arange(12) + 1) % 12]
    G['trazas'].add(V, F, lin((0.2, 1, 0.45)), 1.0, np.full(13, d[-1]))
for k in range(24):
    a = rng.uniform(0, 2 * np.pi); r = rng.uniform(8, 22); traza((r * math.cos(a), r * math.sin(a)), 14, 500 + k)
for a_ in arboles[:11]:                                                   # cada árbol cercano echa una traza desde su raíz
    p = a_['p'] * (1 - 1.6 / np.linalg.norm(a_['p'])); traza(p, 12, int(p[0] * 100) % 9999)

# ---------------- monolitos y núcleo ----------------
def caja(c, b, yaw, tilt, col, emis_lineas=True):
    sx, sy, sz = b; V = np.array([[x, y, z] for x in (-sx, sx) for y in (-sy, sy) for z in (0, 2 * sz)], float)
    F = np.array([[0, 2, 1], [1, 2, 3], [4, 5, 6], [5, 7, 6], [0, 1, 4], [1, 5, 4], [2, 6, 3], [3, 6, 7], [0, 4, 2], [2, 4, 6], [1, 3, 5], [3, 7, 5]])
    V = girar(V, yaw, tilt) + c
    G['rocas'].add(V, F, col, 0.0)
    if emis_lineas:                                                        # grabados de luz en la cara del frente
        for z0 in np.sort(rng.uniform(0.3, 2 * sz - 0.3, rng.integers(3, 6))):
            x0, x1 = sorted(rng.uniform(-sx * 0.8, sx * 0.8, 2))
            q = np.array([[x0, -sy - 0.012, z0], [x1, -sy - 0.012, z0], [x1, -sy - 0.012, z0 + 0.035], [x0, -sy - 0.012, z0 + 0.035]])
            G['rocas'].add(girar(q, yaw, tilt) + c, [[0, 1, 2], [0, 2, 3]], lin((0.2, 1, 0.45)), 1.0)
monos = []
for k in range(7):
    a = 2 * np.pi * k / 7 + rng.uniform(-0.3, 0.3); r = rng.uniform(11, 15); c = np.array([r * math.cos(a), r * math.sin(a), 0]); c[2] = altura(c[0], c[1]) - 0.4
    caja(c, (rng.uniform(0.4, 0.7), 0.22, rng.uniform(1.2, 2.2)), a + np.pi / 2 + rng.uniform(-0.3, 0.3), rng.uniform(-0.25, 0.25), lin((0.012, 0.014, 0.014)))
    monos.append(dict(p=c[:2].tolist(), r=0.9))
for k in range(13):                                                       # aletas rotas del nido central
    a = 2 * np.pi * k / 13 + rng.uniform(-0.1, 0.1); r = 2.35 + rng.uniform(-0.1, 0.15); c = np.array([r * math.cos(a), r * math.sin(a), altura(r * math.cos(a), r * math.sin(a)) - 0.15])
    caja(c, (rng.uniform(0.06, 0.14), 0.025, rng.uniform(0.18, 0.45)), a + np.pi / 2, -rng.uniform(0.3, 0.6), lin((0.012, 0.014, 0.014)), emis_lineas=False)
th = np.linspace(0, 2 * np.pi, 48, endpoint=False)
for rr, zz, w in ((1.6, -0.18, 0.06), (2.1, -0.16, 0.035)):
    ring = np.c_[rr * np.cos(th), rr * np.sin(th), altura(rr * np.cos(th), rr * np.sin(th)) + 0.03]
    V, F, _ = tubo(np.vstack([ring, ring[:1]]), w, 6, cerrar=False); G['nucleo'].add(V, F, lin((0.2, 1, 0.45)), 1.0)

# ---------------- prototipos instanciados ----------------
def proto_helecho(sem, n=11, L=1.2):
    r = np.random.default_rng(sem); g = Grupo()
    for k in range(n):
        yaw = 2 * np.pi * k / n + r.uniform(-0.2, 0.2); Lk = L * r.uniform(0.7, 1.1); u = np.linspace(0, 1, 16)
        sp = np.c_[0 * u, Lk * u, Lk * (0.7 * u - 0.85 * u ** 2)]
        for i in range(1, 15):                                             # foliolos a ambos lados
            for s in (1, -1):
                lw = 0.14 * Lk * math.sin(math.pi * u[i]) ** 0.7 + 0.02; p = sp[i]
                q = np.array([p, p + [s * lw, 0.03, -0.02], p + [s * lw * 0.75, 0.09, -0.04], p + [0, 0.07, 0]])
                g.add(girar(q, yaw, 0), [[0, 1, 2], [0, 2, 3]] if s > 0 else [[0, 2, 1], [0, 3, 2]], lin((0.02, 0.1, 0.04)) * r.uniform(0.7, 1.3), 0.5 * (i > 12))
    return g.arr()
def proto_planta(sem, n=5):
    r = np.random.default_rng(sem); g = Grupo()
    for k in range(n):
        yaw = 2 * np.pi * k / n + r.uniform(-0.3, 0.3); hgt = r.uniform(0.6, 1.3)
        V, F, _ = tubo(np.c_[0.25 * np.linspace(0, 1, 8) * math.cos(yaw), 0.25 * np.linspace(0, 1, 8) * math.sin(yaw), np.linspace(0, hgt, 8)], 0.018, 5)
        g.add(V, F, lin((0.02, 0.07, 0.03)), 0.0)
        V, F, borde, nervio = hoja(r.uniform(0.6, 0.9), r.uniform(0.3, 0.42), 0.25, 0.06, 8, 5)
        V = girar(V, yaw - np.pi / 2, r.uniform(-0.6, -0.2)) + [0.25 * math.cos(yaw), 0.25 * math.sin(yaw), hgt]
        g.add(V, F, lin((0.025, 0.12, 0.05)) + nervio[:, None] * lin((0.1, 0.3, 0.12)), 0.8 * borde)
    return g.arr()
def proto_hongo(sem):
    r = np.random.default_rng(sem); g = Grupo()
    for k in range(r.integers(4, 7)):
        p = r.uniform(-0.25, 0.25, 2); h = r.uniform(0.08, 0.3); rc = r.uniform(0.04, 0.09)
        V, F, _ = tubo(np.c_[np.full(5, p[0]), np.full(5, p[1]), np.linspace(0, h, 5)], 0.012, 5); g.add(V, F, lin((0.6, 0.7, 0.6)), 0.15)
        th = np.linspace(0, 2 * np.pi, 10, endpoint=False); ph = np.linspace(0, np.pi / 2, 4)
        cap = [[p[0] + rc * math.cos(t) * math.cos(f_), p[1] + rc * math.sin(t) * math.cos(f_), h + 0.6 * rc * math.sin(f_)] for f_ in ph for t in th]
        cap = np.array(cap); F = []
        for i in range(3):
            for j in range(10):
                a_, b_ = i * 10 + j, i * 10 + (j + 1) % 10; F += [[a_, b_, b_ + 10], [a_, b_ + 10, a_ + 10]]
        g.add(cap, F, lin((0.3, 1.0, 0.75)) if sem % 2 else lin((0.45, 1.0, 0.4)), 1.0)
    return g.arr()
PROTO = {'helecho_0': proto_helecho(1), 'helecho_1': proto_helecho(2, 9, 1.5), 'helecho_2': proto_helecho(3, 13, 0.9),
         'planta_0': proto_planta(4), 'planta_1': proto_planta(5, 7), 'hongo_0': proto_hongo(6), 'hongo_1': proto_hongo(7)}
INST = {k: [] for k in PROTO}
obst = [(a['p'], a['r']) for a in arboles] + [(np.array(m['p']), m['r']) for m in monos]
def libre(p, m=0.6):
    return all(np.linalg.norm(p - q) > r + m for q, r in obst)
def mat(p, yaw, s):
    c, s_ = math.cos(yaw), math.sin(yaw)
    return [c * s, -s_ * s, 0, s_ * s, c * s, 0, 0, 0, s, float(p[0]), float(p[1]), float(altura(p[0], p[1]))]
for k in range(520):
    r = math.sqrt(rng.uniform(5.5 ** 2, 36 ** 2)); a = rng.uniform(0, 2 * np.pi); p = np.array([r * math.cos(a), r * math.sin(a)])
    if not libre(p): continue
    dens = sst(5, 12, r)                                                  # el claro del centro queda abierto
    if rng.uniform() > dens: continue
    tipo = rng.choice(['helecho_0', 'helecho_1', 'helecho_2', 'planta_0', 'planta_1'], p=[0.3, 0.2, 0.2, 0.15, 0.15])
    INST[tipo].append(mat(p, rng.uniform(0, 2 * np.pi), rng.uniform(0.8, 1.5) * (1 + 0.6 * sst(15, 30, r))))
for a_ in arboles[:20]:                                                   # hongos al pie de los árboles
    for k in range(rng.integers(1, 4)):
        p = a_['p'] + rng.uniform(-1.5, 1.5, 2)
        if np.linalg.norm(p) > 4: INST[rng.choice(['hongo_0', 'hongo_1'])].append(mat(p, rng.uniform(0, 6.3), rng.uniform(0.9, 1.8)))
for k in range(30):
    r = rng.uniform(4, 12); a = rng.uniform(0, 2 * np.pi); p = np.array([r * math.cos(a), r * math.sin(a)])
    if libre(p): INST[rng.choice(['hongo_0', 'hongo_1'])].append(mat(p, rng.uniform(0, 6.3), rng.uniform(0.8, 1.4)))

# ---------------- guardar ----------------
res = {}
for k, g in G.items():
    a = g.arr(); res[k] = a
    np.savez(f'{OUT}/g_{k}.npz', V=a['V'].astype(np.float32), T=a['F'].astype(np.int32), C=a['C'].astype(np.float32), E=a['E'].astype(np.float32), X=a['X'].astype(np.float32))
for k, a in PROTO.items():
    np.savez(f'{OUT}/p_{k}.npz', V=a['V'].astype(np.float32), T=a['F'].astype(np.int32), C=a['C'].astype(np.float32), E=a['E'].astype(np.float32),
             M=np.array(INST[k], np.float32).reshape(-1, 12))
man = dict(radio=R_DOM, altura='h = (0.45 sin(0.23x+0.4) cos(0.19y-0.7) + 0.3 sin(0.13x-0.11y+1.3) + 0.18 sin(0.41x+0.37y)) * sst(3,14,r) - 0.25 (1-sst(0,6,r)) + 1.6 sst(24,42,r)',
           obstaculos=[dict(p=[round(float(q[0]), 2), round(float(q[1]), 2)], r=round(float(r), 2)) for q, r in obst],
           caras={k: int(len(v['F'])) for k, v in res.items()}, instancias={k: len(v) for k, v in INST.items()},
           caras_proto={k: int(len(v['F'])) for k, v in PROTO.items()})
man['caras_total_dibujadas'] = sum(man['caras'].values()) + sum(man['caras_proto'][k] * man['instancias'][k] for k in PROTO)
json.dump(man, open(f'{OUT}/selva.json', 'w'), indent=1, ensure_ascii=False)
print(json.dumps({k: man[k] for k in ('caras', 'instancias', 'caras_total_dibujadas')}))
