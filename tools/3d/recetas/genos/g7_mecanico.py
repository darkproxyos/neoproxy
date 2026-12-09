"""GENOS v3 · 7: el cyborg mecánico, armado de miles de piezas.
Parte de la anatomía de g1 (torso_base, brazo) y la convierte en máquina por capas, cada pieza con su centro y su orden
de ensamble (la web las hace volar a su lugar):
  0.00-0.20  interior: superficie oscura bajo el blindaje (por las ranuras se escapa una luz azul tenue) y vértebras
  0.20-0.45  esqueleto, costillas, placa de circuitos del abdomen, pistones de los flancos, aro de la cintura, greebles
  0.45-0.60  cables: mazo de la columna, abdomen, los que lo cuelgan del techo y los que caen de la cadera
  0.60-0.95  blindaje: placas por partición de Voronoi sobre la anatomía (dual contouring, aristas nítidas, biseladas),
             simétricas, de espesor variable, con ventanas que dejan ver lo de adentro
  0.95-1.00  tornillos (instancias) sobre cada placa
Grupos de material: placas, interior, cromo, cables, cobre, pcb, luces + tornillos (instancias).
Ejes y unidades: los de g1 (mm, x derecha, y adelante, z arriba; ojos en el origen).
uso: python g7_mecanico.py SALIDA [h_placas] [solo]   (solo: torso | brazos | todo)"""
import sys, os, json, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
import g1_cuerpo as G1
import vestir as VS
from nucleo.engine import smin, smax, ell
from nucleo.cabeza import components
from scipy.spatial import cKDTree
import trimesh

OUT = sys.argv[1]; HP = float(sys.argv[2]) if len(sys.argv) > 2 else 1.25; SOLO = sys.argv[3] if len(sys.argv) > 3 else 'todo'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(23)
unit = G1.unit

# ---------------- paleta (lineal) ----------------
ACERO_AZUL = np.array([0.16, 0.20, 0.27]); ACERO = np.array([0.30, 0.31, 0.33]); GRAFITO = np.array([0.05, 0.055, 0.065])
NEGRO = np.array([0.012, 0.013, 0.015]); CROMO = np.array([0.75, 0.77, 0.80]); COBRE = np.array([0.62, 0.30, 0.13])
PCB = np.array([0.010, 0.035, 0.025]); AZUL_LUZ = np.array([0.35, 0.72, 1.0]); ROJO_OSC = np.array([0.20, 0.02, 0.02])

# ---------------- registro de piezas ----------------
GRUPOS = {}
def pieza(grupo, V, F, C, E=0.0, MT=0.8, R=0.35, orden=0.5, centro=None):
    V = np.asarray(V, np.float64); F = np.asarray(F, np.int64); n = len(V)
    C = np.broadcast_to(np.asarray(C, float), (n, 3)) if np.ndim(C) == 1 or np.shape(C) == (3,) else np.asarray(C, float)
    c = V.mean(0) if centro is None else np.asarray(centro, float)
    g = GRUPOS.setdefault(grupo, dict(V=[], F=[], C=[], E=[], MT=[], R=[], P=[], O=[], K=[], n=0, piezas=0))
    g['K'].append(np.full(n, g['piezas'], np.int32))                 # número de pieza dentro del grupo (la web lo usa para moverla entera)
    g['F'].append(F + g['n']); g['V'].append(V); g['n'] += n; g['piezas'] += 1
    g['C'].append(np.array(C, np.float32)); g['E'].append(np.broadcast_to(np.asarray(E, float), (n,)).astype(np.float32))
    g['MT'].append(np.broadcast_to(np.asarray(MT, float), (n,)).astype(np.float32)); g['R'].append(np.broadcast_to(np.asarray(R, float), (n,)).astype(np.float32))
    g['P'].append(np.tile(c.astype(np.float32), (n, 1))); g['O'].append(np.full(n, orden, np.float32))

def malla(grupo, m, *a, **k): pieza(grupo, m.vertices, m.faces, *a, **k)

ANCLAS = []             # extremos de cables que el cuarto continúa: (punto, dirección, radio, tipo)
TORNILLOS = []          # (posición, normal, escala, orden, zona)  zona: 0 torso, 1 brazo derecho, 2 brazo izquierdo, 3 cabeza

def marco(n):
    n = unit(n); a = np.array([0, 0, 1.0]) if abs(n[2]) < 0.9 else np.array([1.0, 0, 0])
    u = unit(np.cross(n, a)); return u, np.cross(n, u), n

def orientar(m, p, n, giro=0.0):
    """lleva una malla hecha con el eje z como 'arriba' a la posición p con su z sobre la normal n"""
    u, v, w = marco(n)
    c, s = math.cos(giro), math.sin(giro); u, v = c * u + s * v, -s * u + c * v
    R = np.eye(4); R[:3, 0], R[:3, 1], R[:3, 2], R[:3, 3] = u, v, w, p
    m = m.copy(); m.apply_transform(R); return m

def tubo(P, R, lados=8, tapas=True):
    P = np.asarray(P, float); n = len(P); R = np.broadcast_to(np.asarray(R, float), (n,))
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    ref = np.array([0, 0, 1.0]) if abs(T[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    N = np.zeros_like(P); N[0] = unit(np.cross(T[0], ref))
    for i in range(1, n):
        v = N[i - 1] - (N[i - 1] @ T[i]) * T[i]; N[i] = v / (np.linalg.norm(v) + 1e-12)
    B = np.cross(T, N); a = np.linspace(0, 2 * np.pi, lados, endpoint=False)
    V = (P[:, None] + R[:, None, None] * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * B[:, None])).reshape(-1, 3)
    idx = np.arange(n * lados).reshape(n, lados); a_, b_ = idx[:-1], np.roll(idx[:-1], -1, 1); c_, d_ = idx[1:], np.roll(idx[1:], -1, 1)
    F = np.concatenate([np.stack([a_, b_, d_], -1).reshape(-1, 3), np.stack([a_, d_, c_], -1).reshape(-1, 3)])
    if tapas:
        V = np.vstack([V, P[0], P[-1]]); k0, k1 = len(V) - 2, len(V) - 1
        F = np.vstack([F, np.stack([np.full(lados, k0), idx[0, 1:].tolist() + [idx[0, 0]], idx[0]], -1), np.stack([np.full(lados, k1), idx[-1], np.roll(idx[-1], -1)], -1)])
    return V, F

def bezier(pts, n=30):
    pts = np.asarray(pts, float); t = np.linspace(0, 1, n)[:, None]; k = len(pts) - 1
    return sum(math.comb(k, i) * (1 - t) ** (k - i) * t ** i * pts[i] for i in range(k + 1))

def grad(f, p, e=0.5):
    p = np.atleast_2d(p).astype(float); g = np.zeros_like(p)
    for k in range(3):
        d = np.zeros(3); d[k] = e
        g[:, k] = (f(*(p + d).T) - f(*(p - d).T)) / (2 * e)
    return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)

def a_superficie(f, P, nivel=0.0, it=6):
    """proyecta puntos a la superficie f = nivel (Newton sobre el campo)"""
    P = np.atleast_2d(np.asarray(P, float)).copy()
    for _ in range(it):
        d = f(*P.T) - nivel; P -= grad(f, P) * d[:, None]
    return P

def por_rayo(f, o, d, lmax=400):
    """superficie exterior en la dirección d desde o (o puede estar adentro): se marcha desde afuera hacia o"""
    o = np.asarray(o, float); d = unit(d); a = o + d * lmax; t = 0.0
    for _ in range(600):
        p = a - d * t; v = float(np.ravel(f(*p[:, None]))[0])
        if v < 0.05: return p
        t += max(v * 0.8, 0.3)
        if t > lmax: return None
    return None

# ---------------- blindaje: partición de Voronoi sobre la anatomía ----------------
def semillas_poisson(V, radio, espejo=True):
    """semillas sobre la mitad derecha (x ≥ 0) a distancia radio(p) entre sí, espejadas; las de la línea media quedan solas"""
    V = V[V[:, 0] >= 0]; S = []; arbol = None; n_arb = 0
    for i in rng.permutation(len(V)):
        p = V[i]; r = radio(p)
        if arbol is not None and arbol.query(p)[0] < r: continue
        if len(S) > n_arb and np.min(np.linalg.norm(np.array(S[n_arb:]) - p, axis=1)) < r: continue
        S.append(p)
        if len(S) - n_arb >= 48: arbol = cKDTree(np.array(S)); n_arb = len(S)
    S = np.array(S)
    if espejo:
        m = S[S[:, 0] > 5.0].copy(); m[:, 0] *= -1; S = np.vstack([S, m])
    return S

def blindaje(f_cuerpo, cortes, espesor, ventana, lo, hi, h, gap=1.6, base=-1.2, tag='placas', detalle=None):
    """placas = cáscara entre f = base y f = espesor(p), menos las ranuras de los cortes diseñados y las ventanas;
    cortes(X, Y, Z) → distancia (mm) a la línea de corte más cercana; detalle(X, Y, Z, f) → campo de paneles/rejillas"""
    def campo(X, Y, Z):
        sh = X.shape; f = f_cuerpo(X, Y, Z).ravel(); out = np.maximum(f - 16.0, base - f)
        cerca = np.abs(f) < 20
        if cerca.any():
            x, y, z = X.ravel()[cerca], Y.ravel()[cerca], Z.ravel()[cerca]; fc = f[cerca]
            t = espesor(x, y, z)
            cas = np.maximum(fc - t, base - fc)
            cas = smax(cas, gap - cortes(x, y, z), 0.5)                               # ranura entre placas (biselada)
            if detalle is not None: cas = detalle(x, y, z, fc, cas, t)
            out[cerca] = smax(cas, -ventana(x, y, z), 0.6)
        return out.reshape(sh)
    V, T = VS.mesh_field(campo, lo, hi, h)
    lab = components(V, T); u, inv = np.unique(lab, return_inverse=True)
    print(f'  {tag}: {len(u)} placas, {len(T)} triángulos', flush=True)
    return V, T, inv

def registrar_placas(V, T, inv, cortes, color_de, orden_de, min_tri=40, grupo='placas'):
    n_pl = inv.max() + 1; cuenta = np.bincount(inv, minlength=n_pl)
    VN = trimesh.Trimesh(V, T, process=False).vertex_normals; n_reg = 0
    for k in range(n_pl):
        if cuenta[k] < min_tri: continue
        Fk = T[inv == k]; u, Fi = np.unique(Fk, return_inverse=True); Vk = V[u]
        c = Vk.mean(0); col, mt, rug = color_de(c); o = orden_de(c)
        pieza(grupo, Vk, Fi.reshape(-1, 3), col, 0.0, mt, rug, o); n_reg += 1
        # tornillos: sobre la cara de arriba, a 4–6 mm de una ranura
        Nk = VN[u]; g = cortes(Vk[:, 0], Vk[:, 1], Vk[:, 2])
        cand = np.where((g > 4.0) & (g < 6.0) & ((Nk * unit(c - np.array([0, -20, -380]))).sum(1) > 0.2))[0]
        if len(cand) == 0: continue
        nb = min(len(cand), 4 + int(rng.integers(0, 6)))
        elegidos = []
        for j in rng.permutation(cand):
            if all(np.linalg.norm(Vk[j] - Vk[e]) > 11 for e in elegidos): elegidos.append(j)
            if len(elegidos) >= nb: break
        for j in elegidos: TORNILLOS.append((Vk[j], Nk[j], 1.0, min(0.995, o + 0.05), 0))
    return n_reg

# ---------------- torso: diseño del blindaje ----------------
def _seg(X, Z, a, b):
    from nucleo.engine import seg2
    return seg2(X, Z, a, b)

def cortes_torso(X, Y, Z):
    ax = np.abs(X); fr = Y > -10; at = ~fr; g = np.full(X.shape, 1e3)
    g = np.minimum(g, np.where(Z < -200, ax, 1e3))                                               # línea media (esternón y espalda)
    g = np.minimum(g, np.abs(Z + 205))                                                           # collar
    pec = np.minimum(np.abs(Z - (-338 + 0.16 * ax)), 1e3)                                        # borde inferior del pectoral
    g = np.minimum(g, np.where(fr & (ax < 150), pec, 1e3))
    g = np.minimum(g, np.where(fr & (Z > -335), _seg(ax, Z, (36, -214), (150, -300)), 1e3))   # diagonal del pecho
    for z0 in (-372, -404, -436, -468, -500, -532, -564, -596, -628):                            # bandas del abdomen (langosta)
        g = np.minimum(g, np.where(fr & (Z < -345) & (ax < 78), np.abs(Z - z0 - 0.06 * ax), 1e3))
    g = np.minimum(g, np.where((Z < -330) & (Z > -640), np.abs(ax - 80), 1e3))                   # borde de las bandas
    th = np.arctan2(ax, Y + 20)                                                                  # paneles laterales
    for t0 in (1.25, 1.55, 1.85, 2.2):
        g = np.minimum(g, np.where((Z < -300) & (Z > -640), np.abs(th - t0) * np.sqrt(X ** 2 + (Y + 20) ** 2), 1e3))
    for z0 in (-460, -540, -600):
        g = np.minimum(g, np.where(at & (Z < -420), np.abs(Z - z0), 1e3))                        # espalda baja
    esc = np.sqrt(((ax - 70) / 52) ** 2 + ((Z + 290) / 74) ** 2) - 1                             # omóplatos
    g = np.minimum(g, np.where(at, np.abs(esc) * 55, 1e3))
    g = np.minimum(g, np.where(at & (Z > -260), np.abs(ax - 54), 1e3))
    hom = np.sqrt((ax - 160) ** 2 + (Y + 20) ** 2 + (Z + 262) ** 2)                               # deltoides
    g = np.minimum(g, np.abs(hom - 62))
    # cortes secundarios: muchas más piezas
    g = np.minimum(g, np.where(fr & (Z > -335) & (Z < -205), np.minimum(np.abs(ax - 96), np.abs(Z + 262 + 0.1 * ax)), 1e3))   # pectoral en cuatro
    g = np.minimum(g, np.where(fr & (Z > -246), np.minimum(np.abs(ax - 30), np.abs(ax - 72)), 1e3))                            # banda del collar
    g = np.minimum(g, np.where(fr & (Z < -345) & (ax < 78), np.abs(ax - 40), 1e3))                                             # bandas en cuatro
    g = np.minimum(g, np.where((th > 1.2) & (th < 2.3) & (Z < -330), np.minimum.reduce([np.abs(Z - z0) for z0 in (-380, -432, -484, -536, -588)]), 1e3))   # flancos
    g = np.minimum(g, np.where(at & (Z < -360), np.minimum(np.abs(ax - 58), np.abs(ax - 104)), 1e3))                           # espalda baja en columnas
    g = np.minimum(g, np.where(at & (Z < -340) & (Z > -430), np.abs(Z + 385), 1e3))
    g = np.minimum(g, np.where(hom < 62, np.abs(np.sin(np.arctan2(Z + 262, Y + 20) * 3)) * hom, 1e3))                         # deltoides en gajos
    return g

def espesor_torso(X, Y, Z):
    ax = np.abs(X); t = np.full(X.shape, 4.5)
    t = np.where((Y > 0) & (Z > -340), 6.0, t)                                                   # pecho grueso
    band = np.floor((Z + 650) / 32).astype(int) % 2
    t = np.where((Y > 0) & (Z < -345) & (ax < 80), 4.0 + 1.6 * band, t)                          # bandas alternadas: escalonado
    t = np.where((ax > 118) & (Z > -320), 7.0, t)
    t = np.where((Y < 0) & (np.sqrt(((ax - 70) / 52) ** 2 + ((Z + 290) / 74) ** 2) < 1), 6.5, t)  # omóplatos
    return t

def detalle_torso(X, Y, Z, f, cas, t):
    """paneles rebajados en el pecho y la espalda, rejillas de ventilación en los flancos"""
    from nucleo.engine import b_recess
    ax = np.abs(X)
    reg = np.maximum(_seg(ax, Z, (70, -255), (110, -285)) - 14, -Y)                               # panel rebajado del pecho
    cas = smax(cas, -np.maximum(reg, (t - 1.2) - f), 0.4)
    th = np.arctan2(ax, Y + 20)
    reja = np.maximum(np.abs(np.sin(Z * 0.55)) * 3.0 - 1.2, np.maximum(np.abs(th - 1.4) * 140 - 12, np.abs(Z + 380) - 40))   # rejilla lateral
    cas = smax(cas, -np.maximum(reja, (t - 2.2) - f), 0.3)
    return cas

# ---------------- torso ----------------
def torso_mecanico():
    f = G1.torso_base
    def f_cortado(X, Y, Z): return smax(f(X, Y, Z), -652 - Z, 3)
    print('torso', flush=True)
    # ventanas (negativas adentro): núcleo, abdomen, columna, flancos
    def ventana(X, Y, Z):
        w = np.sqrt(X ** 2 + (Z + 292) ** 2) - 46 + np.maximum(0, -Y) * 9                 # núcleo
        w = np.minimum(w, (np.sqrt((X / 56) ** 2 + ((Z + 440) / 50) ** 2) - 1) * 46 + np.maximum(0, 10 - Y) * 9)   # abdomen
        w = np.minimum(w, np.maximum(np.abs(X) - 22, Z + 210) + np.maximum(0, Y + 30) * 9)        # columna (espalda)
        w = np.minimum(w, (np.sqrt(((np.abs(X) - 116) / 26) ** 2 + (Y / 48) ** 2 + ((Z + 520) / 80) ** 2) - 1) * 30)  # flancos
        w = np.minimum(w, (np.sqrt(((X + 82) / 44) ** 2 + ((Z + 292) / 36) ** 2) - 1) * 38 + np.maximum(0, 5 - Y) * 9)    # herida: pecho izquierdo abierto
        return w
    # interior: 2 mm adentro; en las ventanas, una cavidad de 16 mm donde viven los mecanismos
    def interior(X, Y, Z):
        w = ventana(X, Y, Z); prof = 2.0 + 14.0 * np.clip(-w / 6.0 + 0.5, 0, 1)
        return smax(f(X, Y, Z) + prof, -668 - Z, 3)
    Vi, Ti = VS.mesh_field(interior, (-215, -140, -675), (215, 100, -150), 2.0)
    lab = components(Vi, Ti); k = np.bincount(lab).argmax()
    keep = lab[Ti[:, 0]] == k; u, Fi = np.unique(Ti[keep], return_inverse=True)
    Vi = Vi[u]; Ti = Fi.reshape(-1, 3)
    pieza('interior', Vi, Ti, GRAFITO, 0.08, 0.6, 0.55, 0.02)
    cortes = cortes_torso; esp = espesor_torso
    V, T, inv = blindaje(f_cortado, cortes, esp, ventana, (-228, -152, -662), (228, 118, -145), HP, tag='blindaje torso', detalle=detalle_torso)
    def color_de(c):
        ax, z = abs(c[0]), c[2]
        if ax > 120 and z > -330: return ACERO_AZUL * 1.3, 0.95, 0.3                       # hombreras: acero azul
        if c[1] > 20 and z > -345: return ACERO * 0.9, 0.95, 0.28                          # pecho: acero cepillado
        if c[1] > 0 and z < -345: return (GRAFITO * 3.2 if int((z + 650) // 35) % 2 else ACERO_AZUL), 0.92, 0.35   # bandas alternadas
        return ACERO_AZUL * 0.9, 0.9, 0.38
    def orden_de(c): return 0.62 + 0.25 * float(np.clip((c[2] + 650) / 500, 0, 1)) + 0.1 * rng.random()
    n = registrar_placas(V, T, inv, cortes, color_de, orden_de); print('  placas registradas', n)
    fv = f_cortado(V[:, 0], V[:, 1], V[:, 2]); arriba = np.where((fv > 3.5) & (cortes(V[:, 0], V[:, 1], V[:, 2]) > 9) & (ventana(V[:, 0], V[:, 1], V[:, 2]) > 10))[0]
    NV = trimesh.Trimesh(V, T, process=False).vertex_normals
    for j in rng.choice(arriba, min(90, len(arriba)), replace=False):                   # puertos, conectores, luces de estado
        p, nn = V[j], NV[j]; tipo = rng.random()
        if tipo < 0.45:
            b = trimesh.creation.box((rng.uniform(6, 16), rng.uniform(4, 9), rng.uniform(1.5, 3.5))); b.apply_translation((0, 0, b.extents[2] / 2 - 0.4))
            malla('interior', orientar(b, p, nn, rng.uniform(0, 3.1)), GRAFITO * 3.5, 0.0, 0.9, 0.35, 0.93)
        elif tipo < 0.8:
            c = trimesh.creation.cylinder(rng.uniform(2.5, 5), rng.uniform(2, 4), sections=14); c.apply_translation((0, 0, c.extents[2] / 2 - 0.4))
            malla('cromo', orientar(c, p, nn), CROMO * 0.55, 0.0, 1.0, 0.3, 0.94)
        else:
            l = trimesh.creation.box((rng.uniform(4, 10), 1.4, 0.8)); l.apply_translation((0, 0, 0.2))
            malla('luces', orientar(l, p, nn, rng.uniform(0, 3.1)), AZUL_LUZ, 2.4, 0, 0.3, 0.95)
    # hombreras: segunda capa que rompe la silueta
    for s in (1, -1):
        c0 = np.array([s * 160, -20, -262.0])
        def hombrera(X, Y, Z, s=s, c0=c0):
            fb = f_cortado(X, Y, Z); r = np.sqrt((X - c0[0]) ** 2 + (Y - c0[1]) ** 2 + ((Z - c0[2]) * 0.9) ** 2)
            cas = np.maximum(fb - 12.0, 5.5 - fb)                                            # 5,5–12 mm sobre el cuerpo
            cas = smax(cas, r - 74, 2.0); cas = smax(cas, (c0[2] - 30) - Z, 2.0)             # sólo el casquete de arriba
            g = np.minimum(np.abs(r - 34), np.abs(r - 54))                                    # tres anillos
            ang = np.arctan2(Y - c0[1], s * (X - c0[0])); g = np.minimum(g, np.abs(np.sin((ang - 0.3) * 1.5)) * r)   # y cortes radiales
            return smax(cas, 1.3 - g, 0.5)
        Vh, Th = VS.mesh_field(hombrera, (c0[0] - 85, -110, -340), (c0[0] + 85, 70, -185), HP)
        lab = components(Vh, Th); uu, invh = np.unique(lab, return_inverse=True)
        registrar_placas(Vh, Th, invh, lambda X, Y, Z: np.full(len(X), 5.0), lambda c: (ACERO_AZUL * 1.45, 0.95, 0.28), lambda c: 0.9 + 0.05 * rng.random())

    # vértebras en la ventana de la espalda
    for z in np.arange(-215, -640, -19.5):
        pb = por_rayo(f_cortado, (0, 0, z), (0, -1, 0))
        if pb is None: continue
        c = pb + np.array([0, 3.5, 0])
        m = trimesh.util.concatenate([trimesh.creation.box((20, 13, 11)), trimesh.creation.box((6, 12, 7), trimesh.transformations.translation_matrix((0, -9, -1))),
                                      trimesh.creation.box((34, 6, 5), trimesh.transformations.translation_matrix((0, 2, 2)))])
        m.apply_translation(c); malla('interior', m, GRAFITO * 2.5, 0.0, 0.85, 0.4, 0.08 + 0.1 * (z + 640) / 430)
        led = trimesh.creation.box((3, 1, 2)); led.apply_translation(c + [0, -15.2, 0]); malla('luces', led, AZUL_LUZ, 2.5, 0, 0.3, 0.2)
    # costillas (se ven por los flancos y el abdomen)
    for k, z in enumerate(np.arange(-330, -470, -24)):
        a = np.linspace(-2.6, 2.6, 40); P = []
        for t in a:
            d = np.array([math.sin(t), math.cos(t), 0.0]); p = por_rayo(f_cortado, (0, -20, z), d)
            if p is not None: P.append(p - d * 7)
        if len(P) > 10:
            V2, F2 = tubo(np.array(P), 4.2, 7); pieza('interior', V2, F2, GRAFITO * 3, 0.0, 0.8, 0.4, 0.22 + 0.01 * k)
    # placa de circuitos del abdomen
    cA = por_rayo(f_cortado, (0, 0, -438), (0, 1, 0)); nA = grad(f_cortado, cA)[0]
    if cA is not None:
        base = cA - nA * 9
        tabla = orientar(trimesh.creation.box((104, 112, 2.2)), base, nA); malla('pcb', tabla, PCB, 0.0, 0.2, 0.5, 0.28)
        for j in range(26):                                                              # chips, capacitores, conectores
            x, y = rng.uniform(-44, 44), rng.uniform(-48, 48); u, v, w = marco(nA); p = base + u * x + v * y + w * 1.2
            if rng.random() < 0.55:
                sx, sy = rng.uniform(6, 18), rng.uniform(6, 16); ch = trimesh.creation.box((sx, sy, 2.4)); ch.apply_translation((0, 0, 1.2))
                malla('interior', orientar(ch, p, nA, rng.uniform(0, 0.3)), NEGRO * 2, 0.0, 0.3, 0.3, 0.3 + 0.02 * rng.random())
            else:
                cp = trimesh.creation.cylinder(rng.uniform(1.8, 3.2), rng.uniform(4, 9), sections=12); cp.apply_translation((0, 0, cp.extents[2] / 2))
                malla('cromo', orientar(cp, p, nA), CROMO * 0.6, 0.0, 0.95, 0.25, 0.31)
        for j in range(34):                                                              # pistas de luz
            x0, y0 = rng.uniform(-48, 40), rng.uniform(-52, 52); L = rng.uniform(8, 40); hz = rng.random() < 0.5
            tr = trimesh.creation.box((L if hz else 0.9, 0.9 if hz else L, 0.4)); u, v, w = marco(nA)
            p = base + u * (x0 + (L / 2 if hz else 0)) + v * (y0 + (0 if hz else L / 2)) + w * 1.25
            malla('luces', orientar(tr, p, nA), AZUL_LUZ * (0.6 + 0.4 * rng.random()), 1.6, 0, 0.3, 0.32)
    # pistones de los flancos
    for s in (1, -1):
        for dy in (22, -22):
            a = np.array([s * 112, dy, -452]); b = np.array([s * 104, dy * 0.6, -612])
            cuerpo = trimesh.creation.cylinder(7.5, 0.55 * np.linalg.norm(b - a), sections=16); cuerpo.apply_translation((0, 0, 0.275 * np.linalg.norm(b - a)))
            vastago = trimesh.creation.cylinder(3.6, np.linalg.norm(b - a), sections=12); vastago.apply_translation((0, 0, 0.5 * np.linalg.norm(b - a)))
            for m, g, col, mt in ((cuerpo, 'interior', GRAFITO * 3, 0.85), (vastago, 'cromo', CROMO, 1.0)):
                malla(g, orientar(m, a, b - a), col, 0.0, mt, 0.2 if g == 'cromo' else 0.4, 0.3)
            for q in (a, b):
                oj = trimesh.creation.cylinder(6, 10, sections=14); malla('interior', orientar(oj, q - [0, 5, 0], (0, 1, 0)), GRAFITO * 4, 0.0, 0.85, 0.35, 0.29)
    # herida del pecho izquierdo: ventilador, pistón, cobre que revienta hacia afuera (Tetsuo)
    ch = por_rayo(f_cortado, (-82, 0, -292), (0, 1, 0)); nh = grad(f_cortado, ch)[0]
    ventilador(ch - nh * 9, nh, 24, 0.27)
    for k in range(9):
        a0 = ch - nh * 6 + rng.normal(0, 12, 3) * [1, 0.3, 1]; d = unit(nh + rng.normal(0, 0.6, 3))
        P = bezier([a0, a0 + d * rng.uniform(15, 30), a0 + d * rng.uniform(35, 60) + rng.normal(0, 10, 3), a0 + d * rng.uniform(25, 50) + [rng.uniform(-40, 40), 0, rng.uniform(-50, 10)]], 16)
        cable(P, rng.uniform(0.7, 1.6), COBRE * (0.6 + 0.4 * rng.random()), 0.5, 'cobre', 6)
    # mangueras que pasan por arriba de los hombros (espalda → pecho)
    for s in (1, -1):
        for k in range(3):
            P = bezier([[s * (52 + 10 * k), -86, -262 + 4 * k], [s * (66 + 12 * k), -30, -176], [s * (62 + 12 * k), 40, -186], [s * (44 + 14 * k), 58, -238 - 6 * k]], 40)
            manguera(f_cortado, P, 5.5 - 0.8 * k, 0.55 + 0.01 * k, sobre=11.5 + 6.5 * k)
    # disipadores en los omóplatos y ventiladores en la espalda baja
    for s in (1, -1):
        disipador(f_cortado, (s * 70, -120, -300), 11, 38, 10, 6.5, (0, 0, 1), 0.5)
        pf = por_rayo(f_cortado, (s * 62, 0, -560), (0, -1, 0)); ventilador(pf + grad(f_cortado, pf)[0] * 2, grad(f_cortado, pf)[0], 21, 0.52)
    # aro de la cintura (de él caen los cables)
    aro = trimesh.creation.torus(96, 9, major_sections=64, minor_sections=12); aro.apply_scale((1.12, 0.82, 1)); aro.apply_translation((0, -20, -650))
    malla('interior', aro, GRAFITO * 3, 0.0, 0.9, 0.3, 0.18)
    tapa = trimesh.creation.cylinder(96, 14, sections=64); tapa.apply_scale((1.1, 0.8, 1)); tapa.apply_translation((0, -20, -662))
    malla('interior', tapa, NEGRO * 3, 0.0, 0.8, 0.45, 0.17)
    for k in range(24):
        a = 2 * math.pi * k / 24; p = np.array([math.cos(a) * 104, -20 + math.sin(a) * 76, -650])
        b = trimesh.creation.box((8, 8, 12)); malla('cromo', orientar(b, p, (math.cos(a), math.sin(a), 0)), CROMO * 0.7, 0.0, 1.0, 0.3, 0.19)
    # cables
    cables_torso(f_cortado)
    # greebles en el interior (se asoman por ranuras y ventanas)
    arbI = cKDTree(Vi); NI = trimesh.Trimesh(Vi, Ti, process=False).vertex_normals
    for j in rng.choice(len(Vi), 520, replace=False):
        p, n = Vi[j], NI[j]
        if rng.random() < 0.6:
            b = trimesh.creation.box((rng.uniform(5, 14), rng.uniform(4, 10), rng.uniform(2, 6))); b.apply_translation((0, 0, b.extents[2] / 2))
            malla('interior', orientar(b, p, n, rng.uniform(0, 3)), [GRAFITO * 3, NEGRO * 3, ACERO * 0.5][rng.integers(0, 3)], 0.0, 0.85, 0.4, 0.1 + 0.1 * rng.random())
        else:
            c = trimesh.creation.cylinder(rng.uniform(2.5, 6), rng.uniform(2, 6), sections=14); c.apply_translation((0, 0, c.extents[2] / 2))
            malla('cobre' if rng.random() < 0.2 else 'interior', orientar(c, p, n), COBRE if rng.random() < 0.2 else GRAFITO * 3, 0.0, 0.9, 0.35, 0.12 + 0.1 * rng.random())

def ventilador(p, n, r, orden):
    """aro, cubo con luz y siete aspas inclinadas"""
    aro = trimesh.creation.torus(r, r * 0.12, major_sections=40, minor_sections=8); malla('interior', orientar(aro, p, n), GRAFITO * 3, 0.0, 0.9, 0.35, orden)
    rejilla = trimesh.creation.cylinder(r * 1.08, r * 0.1, sections=40); rejilla.apply_translation((0, 0, -r * 0.25)); malla('interior', orientar(rejilla, p, n), NEGRO * 2, 0.0, 0.6, 0.5, orden - 0.01)
    cubo = trimesh.creation.cylinder(r * 0.3, r * 0.3, sections=20); malla('interior', orientar(cubo, p, n), GRAFITO * 4, 0.0, 0.9, 0.3, orden + 0.01)
    led = trimesh.creation.cylinder(r * 0.12, r * 0.32, sections=16); malla('luces', orientar(led, p, n), AZUL_LUZ, 2.2, 0, 0.3, orden + 0.02)
    for k in range(7):
        aspa = trimesh.creation.box((r * 0.62, r * 0.22, r * 0.05)); aspa.apply_transform(trimesh.transformations.rotation_matrix(0.45, (1, 0, 0)))
        aspa.apply_translation((r * 0.55, 0, 0)); aspa.apply_transform(trimesh.transformations.rotation_matrix(2 * math.pi * k / 7, (0, 0, 1)))
        malla('cromo', orientar(aspa, p, n), GRAFITO * 6, 0.0, 1.0, 0.35, orden + 0.015)

def disipador(f, centro, n_aletas, largo, alto, paso, eje, orden):
    """aletas que siguen la superficie (cada aleta, una pieza)"""
    eje = unit(eje)
    for k in range(n_aletas):
        q = np.array(centro) + eje * (k - (n_aletas - 1) / 2) * paso
        p = a_superficie(f, q, 4.0)[0]; nrm = grad(f, p)[0]
        aleta = trimesh.creation.box((largo, 1.6, alto)); aleta.apply_translation((0, 0, alto / 2))
        u, v, w = marco(nrm); giro = math.atan2(eje @ v, eje @ u) + math.pi / 2
        malla('cromo', orientar(aleta, p - nrm * 1.0, nrm, giro), ACERO * 0.9, 0.0, 1.0, 0.25, orden + 0.003 * k)

def manguera(f, P, r, orden, sobre=None):
    """manguera corrugada que va sobre la superficie (a r + 1 mm)"""
    P = a_superficie(f, P, r + 1.5 if sobre is None else sobre)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    Q = np.array([np.interp(np.arange(0, L[-1], 2.0), L, P[:, k]) for k in range(3)]).T
    s = np.arange(len(Q)) * 2.0; R = r * (1 + 0.12 * (np.sin(s * 1.1) > 0.3))
    V, F = tubo(Q, R, 10); pieza('cables', V, F, NEGRO * 3, 0.0, 0.3, 0.45, orden)
    for q in (Q[0], Q[-1]):
        ab = trimesh.creation.cylinder(r * 1.35, 8, sections=14); malla('cromo', orientar(ab, q, grad(f, q)[0]), CROMO * 0.7, 0.0, 1.0, 0.25, orden + 0.01)

def cable(P, r, color=None, orden=0.5, grupo='cables', lados=7):
    V, F = tubo(P, r, lados)
    col = NEGRO * (1.5 + rng.random()) if color is None else color
    pieza(grupo, V, F, col, 0.0, 0.1 if grupo == 'cables' else 0.9, 0.55 if grupo == 'cables' else 0.3, orden)

def cables_torso(f):
    # mazo de la columna: baja junto a las vértebras y sale por la espalda baja hacia el piso
    for k in range(12):
        x0 = (k - 5.5) * 4.6 + rng.uniform(-1, 1)
        P = []
        for z in np.linspace(-210, -560, 16):
            pb = por_rayo(f, (x0 * 1.6 + 24 * np.sign(x0), 0, z), (0, -1, 0))
            P.append(pb + np.array([0, 4 + rng.uniform(0, 3), 0]) if pb is not None else P[-1] + [0, 0, -20])
        P = np.array(P)
        cola = bezier([P[-1], P[-1] + [0, -60, -40], P[-1] + [x0 * 2, -120 - rng.uniform(0, 60), -260], P[-1] + [x0 * 3, -150 - rng.uniform(0, 90), -700]], 24)
        cable(np.vstack([P, cola[1:]]), rng.uniform(2.6, 4.2), ROJO_OSC * 2 if k == 3 else None, 0.46 + 0.01 * k)
    # cables de suspensión: salen entre los omóplatos y suben (el cuarto los lleva al techo)
    for s in (1, -1):
        for k in range(5):
            a = np.array([s * (34 + 7 * k), -70, -250 - 6 * k]); pb = por_rayo(f, a + [0, 60, 0], (0, -1, 0))
            if pb is None: continue
            P = bezier([pb, pb + [s * 8, -40, 30], pb + [s * (20 + 10 * k), -70, 160], pb + [s * (40 + 25 * k), -90 - 15 * k, 420]], 24)
            cable(P, 5.5 - 0.5 * k, None, 0.5); ANCLAS.append((P[-1].tolist(), unit(P[-1] - P[-3]).tolist(), 5.5 - 0.5 * k, 'techo'))
            ca = trimesh.creation.cylinder(8.5 - 0.5 * k, 16, sections=16); malla('cromo', orientar(ca, pb, P[2] - P[0]), CROMO * 0.6, 0.0, 1.0, 0.3, 0.45)
    # abdomen: cables que cruzan la ventana
    for k in range(7):
        a = np.array([-62 + 6 * k, 64, -390 - 4 * k]); b = np.array([58 - 4 * k, 64, -482 + 3 * k])
        pa = por_rayo(f, a - [0, 60, 0], (0, 1, 0)); pb = por_rayo(f, b - [0, 60, 0], (0, 1, 0))
        if pa is None or pb is None: continue
        m = (pa + pb) / 2; n = grad(f, m)[0]
        P = bezier([pa - n * 2, m + n * 2 + [0, 0, rng.uniform(-10, 10)], pb - n * 2], 20)
        cable(P, rng.uniform(2.2, 3.5), COBRE * 0.5 if k == 2 else (ROJO_OSC * 3 if k == 5 else None), 0.48, 'cobre' if k == 2 else 'cables')
    # los que caen de la cadera
    for k in range(96):
        a = 2 * math.pi * k / 96 + rng.uniform(-0.05, 0.05); r = rng.uniform(30, 92)
        p0 = np.array([math.cos(a) * r * 1.1, -20 + math.sin(a) * r * 0.78, -664])
        L = rng.uniform(260, 900); dx, dy = rng.uniform(-60, 60), rng.uniform(-60, 60)
        P = bezier([p0, p0 + [dx * 0.2, dy * 0.2, -L * 0.3], p0 + [dx, dy, -L * 0.7], p0 + [dx * 1.4, dy * 1.4 + 20, -L]], 22)
        cable(P, rng.uniform(1.2, 5.0) if k % 3 else rng.uniform(0.8, 1.6), COBRE * 0.6 if k % 9 == 0 else None, 0.42 + 0.06 * rng.random(), 'cobre' if k % 9 == 0 else 'cables', 6)

# ---------------- brazos ----------------
def cascara(r_in, r_out, h, a0, a1, segs=24):
    """casco cilíndrico parcial (eje z, de 0 a h), ángulos a0→a1, cerrado"""
    a = np.linspace(a0, a1, segs + 1); V = []
    for z in (0.0, h):
        for r in (r_in, r_out):
            V += [[r * math.cos(t), r * math.sin(t), z] for t in a]
    V = np.array(V); n = segs + 1; F = []
    def q(a_, b_, c_, d_): F.extend([[a_, b_, c_], [a_, c_, d_]])
    i0, o0, i1, o1 = 0, n, 2 * n, 3 * n
    for k in range(segs):
        q(o0 + k, o0 + k + 1, o1 + k + 1, o1 + k)          # exterior
        q(i0 + k, i1 + k, i1 + k + 1, i0 + k + 1)          # interior
        q(i0 + k, i0 + k + 1, o0 + k + 1, o0 + k)          # abajo
        q(i1 + k, o1 + k, o1 + k + 1, i1 + k + 1)          # arriba
    q(i0, o0, o1, i1); q(i0 + segs, i1 + segs, o1 + segs, o0 + segs)
    return trimesh.Trimesh(V, F, process=False)

def en_eje(m, a, eje, ref):
    """lleva una malla con eje z a lo largo de 'eje' desde a; 'ref' fija el ángulo 0 (eje x local)"""
    w = unit(eje); u = unit(np.asarray(ref, float) - (np.asarray(ref, float) @ w) * w); v = np.cross(w, u)
    R = np.eye(4); R[:3, 0], R[:3, 1], R[:3, 2], R[:3, 3] = u, v, w, a
    m = m.copy(); m.apply_transform(R); return m

def piston(z, a, b, r, col_cuerpo=None, orden=0.3, frac=0.55):
    L = np.linalg.norm(np.asarray(b) - a); d = unit(np.asarray(b) - a)
    cu = trimesh.creation.cylinder(r, L * frac, sections=18); cu.apply_translation((0, 0, L * frac / 2))
    va = trimesh.creation.cylinder(r * 0.48, L, sections=12); va.apply_translation((0, 0, L / 2))
    malla(z + 'interior', en_eje(cu, a, d, (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)), GRAFITO * 3.5 if col_cuerpo is None else col_cuerpo, 0.0, 0.85, 0.35, orden)
    malla(z + 'cromo', en_eje(va, a, d, (1, 0, 0)), CROMO, 0.0, 1.0, 0.15, orden + 0.01)
    for q_, rr in ((a, r * 1.1), (b, r * 0.9)):
        oj = trimesh.creation.uv_sphere(rr, count=[10, 10]); oj.apply_translation(q_); malla(z + 'interior', oj, GRAFITO * 4, 0.0, 0.9, 0.3, orden - 0.01)

def tornillos_aro(z, c, eje, ref, r, n, orden, zona):
    w = unit(eje); u = unit(np.asarray(ref, float) - (np.asarray(ref, float) @ w) * w); v = np.cross(w, u)
    for k in range(n):
        t = 2 * math.pi * k / n; p = c + (u * math.cos(t) + v * math.sin(t)) * r
        TORNILLOS.append((p, w, 0.9, orden, zona))

def brazo_mecanico():
    """brazo derecho (zona 'bd_'); el izquierdo se arma espejando"""
    z = 'bd_'; ZN = 1
    Sh = np.array(G1.HOMBRO); E = G1.CODO; W = G1.MUNECA
    u1 = unit(E - Sh); u2 = unit(W - E); bis = unit(np.cross(u1, u2)); fr = unit(u2 - (u2 @ u1) * u1)
    # servo del hombro
    hub = trimesh.creation.cylinder(40, 34, sections=40); malla(z + 'interior', en_eje(hub, Sh + [-4, 0, 0], (1, 0, 0), (0, 1, 0)), GRAFITO * 3, 0.0, 0.9, 0.35, 0.2)
    tapa = trimesh.creation.cylinder(34, 6, sections=40); malla(z + 'placas', en_eje(tapa, Sh + [16, 0, 0], (1, 0, 0), (0, 1, 0)), ACERO_AZUL * 1.3, 0.0, 0.95, 0.3, 0.8)
    aro = trimesh.creation.torus(37, 3.5, major_sections=48, minor_sections=8); malla(z + 'cromo', en_eje(aro, Sh + [15, 0, 0], (1, 0, 0), (0, 1, 0)), CROMO * 0.8, 0.0, 1.0, 0.2, 0.78)
    luz = trimesh.creation.torus(14, 1.6, major_sections=40, minor_sections=6); malla(z + 'luces', en_eje(luz, Sh + [19.5, 0, 0], (1, 0, 0), (0, 1, 0)), AZUL_LUZ, 2.4, 0, 0.3, 0.82)
    tornillos_aro(z, Sh + [19.5, 0, 0], (1, 0, 0), (0, 1, 0), 25, 8, 0.86, ZN)
    # húmero, pistones de bíceps y tríceps
    hu = trimesh.creation.cylinder(15, np.linalg.norm(E - Sh), sections=20); hu.apply_translation((0, 0, np.linalg.norm(E - Sh) / 2))
    malla(z + 'interior', en_eje(hu, Sh, u1, fr), GRAFITO * 2.5, 0.0, 0.9, 0.4, 0.1)
    for sgn in (1, -1):
        piston(z, Sh + fr * 30 + bis * sgn * 12 + u1 * 40, E + fr * 22 + bis * sgn * 10 + u2 * 46, 8.0, None, 0.3)
    piston(z, Sh - fr * 28 + u1 * 34, E - fr * 20 - u1 * 6, 10.0, GRAFITO * 4.5, 0.32)
    # blindaje del brazo: dos cascos en el lado de afuera y atrás
    L1 = np.linalg.norm(E - Sh)
    for k, (t0, t1) in enumerate(((0.16, 0.5), (0.53, 0.86))):
        c = cascara(31, 37, (t1 - t0) * L1, -1.9, 1.5, 28); m = en_eje(c, Sh + u1 * t0 * L1, u1, -fr)
        malla(z + 'placas', m, ACERO_AZUL * (1.2 if k == 0 else 1.0), 0.0, 0.95, 0.32, 0.7 + 0.05 * k)
        for t in (0.25, 0.75):
            for ang in (-1.4, 0.0, 1.2):
                w_ = unit(u1); u_ = unit(-fr); v_ = np.cross(w_, u_)
                p = Sh + u1 * (t0 + (t1 - t0) * t) * L1 + (u_ * math.cos(ang) + v_ * math.sin(ang)) * 37
                TORNILLOS.append((p, u_ * math.cos(ang) + v_ * math.sin(ang), 0.9, 0.8, ZN))
    # codo
    ce = trimesh.creation.cylinder(24, 60, sections=32); malla(z + 'interior', en_eje(ce, E - bis * 30, bis, u1), GRAFITO * 3.5, 0.0, 0.9, 0.3, 0.22)
    for sgn in (1, -1):
        tp = trimesh.creation.cylinder(27, 5, sections=32); malla(z + 'placas', en_eje(tp, E + bis * sgn * 31 - bis * 2.5, bis, u1), ACERO * 0.9, 0.0, 0.95, 0.3, 0.75)
        tornillos_aro(z, E + bis * sgn * 33.6, bis * sgn, u1, 17, 6, 0.8, ZN)
        lz = trimesh.creation.torus(9, 1.2, major_sections=32, minor_sections=6); malla(z + 'luces', en_eje(lz, E + bis * sgn * 33.8, bis, u1), AZUL_LUZ, 2.2, 0, 0.3, 0.8)
    # antebrazo: núcleo, anillos segmentados abiertos arriba (se ven cables y pistones), muñeca
    L2 = np.linalg.norm(W - E)
    nu = trimesh.creation.cylinder(12, L2, sections=18); nu.apply_translation((0, 0, L2 / 2)); malla(z + 'interior', en_eje(nu, E, u2, G1.U_MANO), GRAFITO * 2.5, 0.0, 0.9, 0.4, 0.12)
    for k in range(5):
        t0 = 0.1 + 0.155 * k; rr = 31 - 7.5 * (t0 + 0.07)
        c = cascara(rr, rr + 5.5, 0.135 * L2, 0.75, 2 * math.pi - 0.75, 30)
        malla(z + 'placas', en_eje(c, E + u2 * t0 * L2, u2, G1.U_MANO), (ACERO_AZUL * 1.25 if k % 2 == 0 else GRAFITO * 3.2), 0.0, 0.95, 0.32, 0.72 + 0.04 * k)
        for ang in np.linspace(1.0, 2 * math.pi - 1.0, 9):
            w_ = u2; u_ = unit(G1.U_MANO - (G1.U_MANO @ w_) * w_); v_ = np.cross(w_, u_)
            p = E + u2 * (t0 + 0.0675) * L2 + (u_ * math.cos(ang) + v_ * math.sin(ang)) * (rr + 5.5)
            TORNILLOS.append((p, u_ * math.cos(ang) + v_ * math.sin(ang), 0.8, 0.85, ZN))
    up = unit(G1.U_MANO - (G1.U_MANO @ u2) * u2)
    for sgn in (1, -1):
        piston(z, E + u2 * 26 + up * 14 + bis * sgn * 8, W - u2 * 22 + up * 10 + bis * sgn * 6, 4.5, None, 0.34, 0.5)
    for k in range(5):                                                                             # cables por arriba del antebrazo
        off = (k - 2) * 4.2
        P = bezier([E + up * 16 + bis * off - u2 * 10, E + u2 * L2 * 0.4 + up * 21 + bis * off, W - u2 * 10 + up * 15 + bis * off * 0.8, G1.PALMA_C - G1.F_MANO * 20 + G1.U_MANO * 2 + G1.S_MANO * off * 0.6], 26)
        cable(P, 1.7, COBRE * 0.7 if k == 2 else None, 0.5, z + ('cobre' if k == 2 else 'cables'), 6)
    mu = trimesh.creation.torus(22, 4.5, major_sections=36, minor_sections=10); malla(z + 'cromo', en_eje(mu, W - u2 * 4, u2, G1.U_MANO), CROMO * 0.7, 0.0, 1.0, 0.25, 0.4)
    # mano: palma, nudillos, falanges con articulaciones, pulgar
    F_, S_, U_ = G1.F_MANO, G1.S_MANO, G1.U_MANO
    def en_mano(m, c):
        R = np.eye(4); R[:3, 0], R[:3, 1], R[:3, 2], R[:3, 3] = F_, S_, U_, c; m = m.copy(); m.apply_transform(R); return m
    palma = trimesh.creation.box((78, 70, 12)); malla(z + 'interior', en_mano(palma, G1.PALMA_C - U_ * 3), GRAFITO * 3, 0.0, 0.9, 0.35, 0.36)
    tapa = trimesh.creation.box((66, 60, 3)); malla(z + 'placas', en_mano(tapa, G1.PALMA_C + U_ * 4.5), ACERO_AZUL * 1.2, 0.0, 0.95, 0.3, 0.86)
    dorso = trimesh.creation.box((70, 64, 4)); malla(z + 'placas', en_mano(dorso, G1.PALMA_C - U_ * 10.5), ACERO * 0.85, 0.0, 0.95, 0.3, 0.86)
    for (x0, y0), (x1, y1) in ((( -14, 0), (14, 0)),):
        pass
    for k in range(6):                                                                             # hexagrama de luz en la palma
        t = math.pi / 2 + k * math.pi / 3 * 2 + (math.pi / 3 if k >= 3 else 0)
    hx = []
    for sgn in (0, 1):
        pts = [(13 * math.cos(math.radians(90 + 180 * sgn + 120 * i)), 13 * math.sin(math.radians(90 + 180 * sgn + 120 * i))) for i in range(4)]
        for (a0, b0), (a1, b1) in zip(pts[:-1], pts[1:]):
            L = math.hypot(a1 - a0, b1 - b0); bx = trimesh.creation.box((L, 1.3, 0.8))
            bx.apply_transform(trimesh.transformations.rotation_matrix(math.atan2(b1 - b0, a1 - a0), (0, 0, 1))); bx.apply_translation(((a0 + a1) / 2, (b0 + b1) / 2, 0))
            hx.append(bx)
    anillo = trimesh.creation.annulus(14.2, 15.6, 0.8, sections=40); hx.append(anillo)
    malla(z + 'luces', en_mano(trimesh.util.concatenate(hx), G1.PALMA_C + U_ * 6.3), AZUL_LUZ, 3.0, 0, 0.3, 0.9)
    nud = trimesh.creation.cylinder(9.5, 70, sections=20); malla(z + 'interior', en_eje(nud, G1.PALMA_C + F_ * 40 + S_ * 35, -S_, U_), GRAFITO * 4, 0.0, 0.9, 0.3, 0.38)
    for b0, l1, l2, l3, r, cur in G1.DEDOS:
        P = G1.puntos_dedo(b0, (l1, l2, l3), cur)
        for k in range(3):
            a, b = P[k], P[k + 1]; L = np.linalg.norm(b - a); d = unit(b - a)
            seg = trimesh.creation.box((r * 1.7, r * 1.6, L * 0.82)); seg.apply_translation((0, 0, L * 0.5))
            malla(z + 'placas', en_eje(seg, a, d, U_), (ACERO_AZUL * 1.25 if k % 2 == 0 else ACERO * 0.8), 0.0, 0.95, 0.3, 0.42 + 0.03 * k)
            ar = trimesh.creation.cylinder(r * 0.72, r * 2.0, sections=14); malla(z + 'interior', en_eje(ar, a - S_ * r, S_, U_), GRAFITO * 4, 0.0, 0.9, 0.3, 0.41 + 0.03 * k)
        ye = trimesh.creation.uv_sphere(r * 0.55, count=[10, 10]); ye.apply_translation(P[3] + U_ * r * 0.4); malla(z + 'luces', ye, AZUL_LUZ * 0.7, 1.6, 0, 0.3, 0.52)
    T0 = G1.MUNECA + 16 * F_ + 30 * S_ + 1 * U_; dT = unit(0.72 * F_ + 0.58 * S_ + 0.30 * U_)
    T1 = T0 + dT * 34; dT2 = unit(dT + 0.45 * F_ + 0.25 * U_ - 0.45 * S_); T2 = T1 + dT2 * 26; dT3 = unit(dT2 + 0.3 * F_ + 0.25 * U_ - 0.35 * S_); T3 = T2 + dT3 * 21
    for k, (a, b, r) in enumerate(((T0, T1, 11), (T1, T2, 9.5), (T2, T3, 8.5))):
        L = np.linalg.norm(b - a); d = unit(b - a); seg = trimesh.creation.box((r * 1.8, r * 1.7, L * 0.85)); seg.apply_translation((0, 0, L * 0.5))
        malla(z + 'placas', en_eje(seg, a, d, U_), ACERO_AZUL * 1.2 if k % 2 == 0 else ACERO * 0.8, 0.0, 0.95, 0.3, 0.44 + 0.03 * k)
        ar = trimesh.creation.uv_sphere(r * 0.8, count=[10, 10]); ar.apply_translation(a); malla(z + 'interior', ar, GRAFITO * 4, 0.0, 0.9, 0.3, 0.43 + 0.03 * k)
    # cables que entran al hombro desde la espalda
    for k in range(4):
        P = bezier([Sh + [-34, -40 - 6 * k, 8 + 5 * k], Sh + [-6, -52 - 6 * k, 30], Sh + [22, -36, 10 - 6 * k], Sh + [14, -10 + 4 * k, -30 - 8 * k] + u1 * 30], 22)
        cable(P, 3.2 - 0.3 * k, ROJO_OSC * 2.5 if k == 1 else None, 0.48, z + 'cables')

# ---------------- cabeza ----------------
def frontera_cara(Z):
    """borde escalonado entre la piel (x mayor) y la máquina (x menor)"""
    return 3.0 + 7.0 * (np.floor((Z + 140) / 22) % 2) - 2.0 * (np.floor((Z + 140) / 11) % 2)

def cabeza_mecanica():
    z = 'cb_'; ZN = 3
    fc = lambda X, Y, Z: G1.cabeza(X, Y, Z, costuras=False)
    def solo_cabeza(X, Y, Z): return smax(fc(X, Y, Z), -128 - Z + 0.25 * np.maximum(0, -Y - 40), 2.0)
    # 1) piel: media cara derecha (el 0.01%)
    def piel(X, Y, Z):
        f = solo_cabeza(X, Y, Z)
        f = smax(f, frontera_cara(Z) - X, 0.6)                            # sólo x > frontera
        f = smax(f, -38 - Y, 1.0)                                         # sólo el frente
        f = smax(f, Z - 62, 2.0)
        return smax(f, -(f + 4.5), 0.4)                                   # cáscara de 4,5 mm (por adentro se ve hueca)
    V, T = VS.mesh_field(piel, (-15, -50, -132), (92, 45, 70), 0.75)
    lab = components(V, T); k = np.bincount(lab).argmax(); keep = lab[T[:, 0]] == k; u, Fi = np.unique(T[keep], return_inverse=True)
    V = V[u]; T = Fi.reshape(-1, 3)
    borde = np.clip(1 - np.abs(V[:, 0] - frontera_cara(V[:, 2])) / 2.2, 0, 1) * (V[:, 1] > -36)
    C = np.array([0.34, 0.36, 0.40])[None] * (1 - borde[:, None]) + AZUL_LUZ[None] * borde[:, None]
    pieza(z + 'piel', V, T, C, 1.4 * borde, 0.0, 0.45, 0.97)
    # 2) cráneo interior (se ve en la media cara izquierda y en la nuca)
    def interior(X, Y, Z):
        f = smax(solo_cabeza(X, Y, Z) + 7.0, Z - 100, 2)
        estria = np.abs(((Z + 200) % 5.5) - 2.75) - 1.0                     # músculo mecánico: estrías horizontales en la media cara
        reg = np.maximum(X - frontera_cara(Z) + 2, -30 - Y)
        return smax(f, -np.maximum(np.maximum(estria, -(f + 1.6)), reg), 0.3)
    Vi, Ti = VS.mesh_field(interior, (-95, -205, -132), (95, 60, 110), 0.9)
    lab = components(Vi, Ti); k = np.bincount(lab).argmax(); keep = lab[Ti[:, 0]] == k; u, Fi = np.unique(Ti[keep], return_inverse=True)
    Vi = Vi[u]; Ti = Fi.reshape(-1, 3); pieza(z + 'interior', Vi, Ti, NEGRO * 2.6, 0.03, 0.7, 0.42, 0.05)
    # estructura de la media cara: barra del pómulo, arco de la órbita, placa del maxilar, nervios con luz
    for a_, b_, r in (((-14, 6, -30), (-72, -30, -24), 4.0), ((-12, 10, 14), (-56, -6, 12), 3.2), ((-56, -6, 12), (-50, -4, -16), 3.0), ((-10, 14, -50), (-58, -22, -60), 3.4), ((-58, -22, -60), (-66, -44, -70), 3.4)):
        P = a_superficie(solo_cabeza, bezier([a_, ((np.array(a_) + b_) / 2).tolist(), b_], 14), 2.5 - r)
        V2, F2 = tubo(P, r, 10); pieza(z + 'cromo', V2, F2, CROMO * 0.55, 0.0, 1.0, 0.3, 0.28)
    for k in range(7):
        P = a_superficie(solo_cabeza, bezier([[-8 - 6 * k, 12, -2 - 9 * k], [-30 - 4 * k, 4, -12 - 8 * k], [-56 - 2 * k, -14, -20 - 6 * k]], 14), -1.2)
        V2, F2 = tubo(P, 0.9, 6); pieza(z + ('luces' if k % 3 == 0 else 'cobre'), V2, F2, AZUL_LUZ if k % 3 == 0 else COBRE * 0.7, 1.8 if k % 3 == 0 else 0.0, 0.0 if k % 3 == 0 else 0.9, 0.3, 0.27)
    # 3) blindaje del cráneo: placas con cortes, sin cubrir la cara izquierda ni los enchufes de la nuca
    def ventana(X, Y, Z):
        w = np.maximum(np.maximum(X - frontera_cara(Z) + 0.5, -44 - Y), Z - 34)                   # cara izquierda al descubierto
        w = np.minimum(w, np.maximum(-(X - frontera_cara(Z) - 0.5), np.maximum(-40 - Y, Z - 64)))   # donde está la piel no van placas
        w = np.minimum(w, (np.sqrt((X / 38) ** 2 + ((Z + 26) / 40) ** 2) - 1) * 30 + np.maximum(0, Y + 150) * 9)   # enchufes de la nuca
        return w
    def cortes(X, Y, Z):
        ax = np.abs(X); g = np.where(Z > 40, ax, 1e3)
        g = np.minimum(g, np.abs(Z - 62)); g = np.minimum(g, np.where(Y < -60, np.abs(Z - 8), 1e3))
        g = np.minimum(g, np.where(Z > 62, np.abs(ax - 30), 1e3)); g = np.minimum(g, np.abs(Y + 100))
        g = np.minimum(g, np.where(Z < 62, np.abs(Y + 55), 1e3))
        return g
    Vp, Tp, inv = blindaje(solo_cabeza, cortes, lambda X, Y, Z: np.full(X.shape, 4.0) + 1.5 * (Z > 62), ventana, (-100, -210, -130), (100, 60, 125), 0.9, tag='blindaje cráneo')
    registrar_placas(Vp, Tp, inv, cortes, lambda c: (ACERO_AZUL * 1.2 if c[2] > 62 else ACERO * 0.8, 0.95, 0.3), lambda c: 0.88 + 0.06 * rng.random(), grupo=z + 'placas')
    for i in range(len(TORNILLOS)):
        if TORNILLOS[i][4] == 0 and np.linalg.norm(TORNILLOS[i][0] - np.array([0, -60, 0])) < 160 and TORNILLOS[i][0][2] > -135:
            p_, n_, s_, o_, _ = TORNILLOS[i]; TORNILLOS[i] = (p_, n_, 0.7, o_, ZN)
    # 4) ojo lente (izquierdo): carcasa, anillos de diafragma, lente
    co = np.array([-31.6, -4.0, 0.8]); eje = np.array([0, 1.0, 0])
    ca = trimesh.creation.cylinder(15.5, 26, sections=32); malla(z + 'interior', en_eje(ca, co - eje * 20, eje, (1, 0, 0)), GRAFITO * 4, 0.0, 0.9, 0.3, 0.3)
    for k, (r, w) in enumerate(((14.5, 2.4), (11, 1.8), (7.8, 1.4))):
        an = trimesh.creation.torus(r, w, major_sections=36, minor_sections=8); malla(z + 'cromo', en_eje(an, co + eje * (4.5 - 2.2 * k), eje, (1, 0, 0)), CROMO * (0.9 - 0.15 * k), 0.0, 1.0, 0.15, 0.33 + 0.01 * k)
    le = trimesh.creation.uv_sphere(7.0, count=[16, 16]); le.apply_scale((1, 0.45, 1)); le.apply_translation(co + eje * 0.5)
    malla(z + 'luces', le, np.array([0.75, 0.9, 1.0]), 2.4, 0, 0.05, 0.36)
    for k in range(6):                                                     # aspas del diafragma
        a = 2 * math.pi * k / 6; bl = trimesh.creation.box((6.5, 1.0, 3.2)); bl.apply_transform(trimesh.transformations.rotation_matrix(a, (0, 0, 1)))
        bl.apply_translation((math.cos(a + 0.6) * 9.5, math.sin(a + 0.6) * 9.5, 0)); malla(z + 'interior', en_eje(bl, co + eje * 1.8, eje, (1, 0, 0)), NEGRO * 4, 0.0, 0.9, 0.3, 0.35)
    # 5) mandíbula izquierda: servo de la bisagra, pistón de la mejilla, dientes de metal, pómulo
    sv = trimesh.creation.cylinder(11, 14, sections=24); malla(z + 'interior', en_eje(sv, np.array([-70, -46, -66]), (1, 0, 0), (0, 1, 0)), GRAFITO * 4, 0.0, 0.9, 0.3, 0.3)
    lz = trimesh.creation.torus(6, 1.0, major_sections=24, minor_sections=6); malla(z + 'luces', en_eje(lz, np.array([-77.2, -46, -66]), (1, 0, 0), (0, 1, 0)), AZUL_LUZ, 2.0, 0, 0.3, 0.32)
    piston(z, np.array([-50, -6, -24]), np.array([-46, -8, -100]), 4.2, None, 0.31, 0.5)
    piston(z, np.array([-64, -40, -40]), np.array([-30, 0, -112]), 3.6, GRAFITO * 4.5, 0.32, 0.5)
    pm = trimesh.creation.box((40, 9, 7)); pm.apply_transform(trimesh.transformations.rotation_matrix(-0.25, (0, 1, 0))); pm.apply_translation((-50, -10, -16))
    malla(z + 'interior', pm, GRAFITO * 3.5, 0.0, 0.9, 0.3, 0.29)
    for k in range(8):                                                     # dientes: media sonrisa de metal
        x = -3 - 4.2 * k; yy = 15 - 0.055 * x * x * 0.7; zz = -68.5 - 0.01 * x * x
        for dz, h in ((1.8, 5.0), (-3.6, 4.4)):
            d = trimesh.creation.box((3.6, 3.2, h)); d.apply_translation((x, yy - 2, zz + dz)); malla(z + 'cromo', d, CROMO * 0.85, 0.0, 1.0, 0.25, 0.34)
    # 6) cuello mecánico: vértebras, cuatro pistones, mazo de cables
    for k in range(6):
        zz = -126 - 14 * k; v = trimesh.creation.cylinder(17, 9, sections=20); v.apply_translation((0, -52 + 2.5 * k, zz)); malla(z + 'interior', v, GRAFITO * 3, 0.0, 0.9, 0.35, 0.15 + 0.01 * k)
        dk = trimesh.creation.cylinder(13, 4, sections=16); dk.apply_translation((0, -52 + 2.5 * k, zz - 7)); malla(z + 'cobre', dk, COBRE * 0.8, 0.0, 0.95, 0.3, 0.16)
    for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        piston(z, np.array([sx * 32, -40 + sy * 22, -112]), np.array([sx * 50, -40 + sy * 30, -212]), 6.5, None, 0.2, 0.55)
    for k in range(30):
        a = 2 * math.pi * k / 30; r0 = 24 + 4 * (k % 3)
        P = bezier([[math.cos(a) * r0 * 0.7, -50 + math.sin(a) * r0 * 0.6, -110], [math.cos(a) * r0, -46 + math.sin(a) * r0 * 0.8, -150], [math.cos(a) * r0 * 1.3, -44 + math.sin(a) * r0, -195], [math.cos(a) * r0 * 1.6, -42 + math.sin(a) * r0 * 1.2, -230]], 18)
        cable(P, rng.uniform(1.8, 3.0), COBRE * 0.6 if k % 5 == 0 else (ROJO_OSC * 2.5 if k == 3 else None), 0.4, z + ('cobre' if k % 5 == 0 else 'cables'), 6)
    # 7) enchufes de la nuca: tres cables gruesos que bajan hacia la espalda
    for k, dx in enumerate((-18, 0, 18)):
        pb = por_rayo(solo_cabeza, (dx, -100, -26 - abs(dx) * 0.3), (0, -1, 0)); nb = grad(solo_cabeza, pb)[0]
        so = trimesh.creation.cylinder(9.5, 14, sections=20); malla(z + 'cromo', en_eje(so, pb - nb * 6, nb, (0, 0, 1)), CROMO * 0.75, 0.0, 1.0, 0.2, 0.4)
        lz = trimesh.creation.torus(9.8, 1.0, major_sections=24, minor_sections=6); malla(z + 'luces', en_eje(lz, pb + nb * 7.5, nb, (0, 0, 1)), AZUL_LUZ, 2.2, 0, 0.3, 0.42)
        P = bezier([pb + nb * 6, pb + nb * 50 + [dx * 0.6, 0, 40], pb + [dx * 1.6, -110, 160], pb + [dx * 2.2, -120, 330]], 30)
        cable(P, 6.5 - abs(dx) * 0.06, None, 0.45, z + 'cables', 10); ANCLAS.append((P[-1].tolist(), unit(P[-1] - P[-3]).tolist(), 6.5 - abs(dx) * 0.06, 'nuca'))
    # 8) módulo de oído derecho (sobre la piel no, en el cráneo) y engranajes al descubierto a la izquierda
    od = trimesh.creation.cylinder(17, 7, sections=32); malla(z + 'placas', en_eje(od, np.array([74, -61, -20]), (1, 0, 0), (0, 1, 0)), ACERO_AZUL * 1.3, 0.0, 0.95, 0.3, 0.92)
    for k in range(5):
        rej = trimesh.creation.box((1.2, 22 - 3 * abs(k - 2), 1.6)); rej.apply_translation((78, -61, -20 + (k - 2) * 4.5)); malla(z + 'interior', rej, NEGRO * 2, 0.0, 0.5, 0.5, 0.93)
    lo = trimesh.creation.torus(17, 1.1, major_sections=36, minor_sections=6); malla(z + 'luces', en_eje(lo, np.array([77.6, -61, -20]), (1, 0, 0), (0, 1, 0)), AZUL_LUZ, 2.0, 0, 0.3, 0.94)
    for k, (r, dz, dy) in enumerate(((13, 0, 0), (8, 14, 10), (6, -10, 12))):
        gr = engranaje(r, 4.5, int(r * 1.1)); malla(z + 'cromo', en_eje(gr, np.array([-70 - 2 * k, -58 + dy, -20 + dz]), (-1, 0, 0), (0, 1, 0)), (CROMO * 0.6 if k % 2 == 0 else COBRE * 0.9), 0.0, 1.0, 0.3, 0.33)

def engranaje(r, h, dientes):
    pts = []
    for i in range(dientes * 4):
        a = 2 * math.pi * i / (dientes * 4); rr = r if (i % 4) in (1, 2) else r * 0.82; pts.append((rr * math.cos(a), rr * math.sin(a)))
    from shapely.geometry import Polygon
    m = trimesh.creation.extrude_polygon(Polygon(pts, [[(r * 0.3 * math.cos(a), r * 0.3 * math.sin(a)) for a in np.linspace(0, 2 * np.pi, 16, endpoint=False)]]), h)
    return m

def espejar_brazo():
    """brazo izquierdo = espejo en x del derecho: mismas piezas y orden, caras con el giro invertido"""
    for g in [k for k in GRUPOS if k.startswith('bd_')]:
        d = GRUPOS[g]; e = GRUPOS['bi_' + g[3:]] = dict(V=[], F=[], C=d['C'], E=d['E'], MT=d['MT'], R=d['R'], P=[], O=d['O'], K=d['K'], n=d['n'], piezas=d['piezas'])
        for V, F, P in zip(d['V'], d['F'], d['P']):                # las caras de 'bd' ya llevan su desplazamiento acumulado: valen tal cual
            e['V'].append(V * [-1, 1, 1]); e['P'].append(P * [-1, 1, 1]); e['F'].append(F[:, [0, 2, 1]].copy())
    for p, n, s_, o, zz in list(TORNILLOS):
        if zz == 1: TORNILLOS.append((p * [-1, 1, 1], n * [-1, 1, 1], s_, o, 2))

def guardar():
    resumen = {}
    for g, d in GRUPOS.items():
        np.savez_compressed(os.path.join(OUT, f'm_{g}.npz'), V=np.vstack(d['V']).astype(np.float32), T=np.vstack(d['F']).astype(np.int32),
                            C=np.vstack(d['C']).astype(np.float32), E=np.concatenate(d['E']), MT=np.concatenate(d['MT']), R=np.concatenate(d['R']),
                            P=np.vstack(d['P']).astype(np.float32), O=np.concatenate(d['O']), K=np.concatenate(d['K']))
        resumen[g] = dict(piezas=d['piezas'], vertices=d['n'], triangulos=int(sum(len(x) for x in d['F'])))
        print(f'{g:10s} {d["piezas"]:6d} piezas {d["n"]:8d} v', flush=True)
    if TORNILLOS:
        A = np.array([np.r_[p, n, s, o, z] for p, n, s, o, z in TORNILLOS], np.float32); np.save(os.path.join(OUT, 'm_tornillos.npy'), A)
        resumen['tornillos'] = dict(piezas=len(A))
        print(f'tornillos  {len(A):6d} piezas', flush=True)
    resumen['total_piezas'] = int(sum(v['piezas'] for v in resumen.values()))
    resumen['anclas'] = ANCLAS
    json.dump(resumen, open(os.path.join(OUT, 'mecanico.json'), 'w'), indent=1)
    print('total de piezas', resumen['total_piezas'])

if __name__ == '__main__':
    if SOLO in ('torso', 'todo'): torso_mecanico()
    if SOLO in ('brazos', 'todo'): brazo_mecanico(); espejar_brazo()
    if SOLO in ('cabeza', 'todo'): cabeza_mecanica()
    guardar()
