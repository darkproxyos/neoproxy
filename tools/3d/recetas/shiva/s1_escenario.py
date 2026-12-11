"""SHIVA · WIRED · 1: el escenario donde todavía no está. Metros, z arriba; la cámara mira hacia +y.
- altar: tres gradas octogonales de piedra oscura con surcos de luz y trazas de circuito que laten hacia afuera; en el
  frente de la grada baja, el tripundra (tres líneas de ceniza) y el bindu.
- loto: 16 pétalos abiertos y 12 interiores (carmesí oscuro, bordes de luz azul), estambres dorados y el disco vacío
  donde va a bailar, con su anillo de luz.
- anillo: el arco de fuego del Nataraja trenzado con cables (alma negra, tres hebras, una roja, abrazaderas de cobre),
  tríos de lenguas de fuego hacia afuera, llamitas hacia adentro, dos guardianes donde el arco apoya en el altar y en la
  cima un emblema con el tercer ojo bajo una llama mayor.
- kailash: la montaña piramidal con su cara sur hacia el escenario, el cauce oscuro del Ganges por la canaleta del frente
  (se enciende cuando el tercer ojo se abre) y la nieve que brilla apenas; dos cerros a los lados. Su cima queda por debajo
  del tercer ojo del cielo, para que el eje ojo → Ganges → loto se lea desde la cámara de la web.
- reliquias (cada una aparte, la web las hace orbitar): damaru, fuego (cuenco y llama), tridente, luna creciente,
  serpiente enroscada y mala de 108 cuentas.
Cada parte se guarda como .npz (V, T, C lineal, E emisión 0–1, MR metal/rugosidad, X fase para animar).
uso: python s1_escenario.py CARPETA"""
import os, sys, json, math
import numpy as np
from manifold3d import Manifold, CrossSection

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
un = lambda v: np.asarray(v, float) / np.linalg.norm(v)
AZUL = (0.45, 0.72, 1.0); AMBAR = (1.0, 0.42, 0.08); CENIZA = (0.82, 0.8, 0.76)

# ---------------- registro ----------------
class Parte:
    def __init__(s, nombre): s.nombre = nombre; s.V, s.F, s.C, s.E, s.MR, s.X = [], [], [], [], [], []; s.k = 0
    def add(s, V, F, C, E=0.0, metal=0.0, rug=0.6, X=0.0, plano=False):
        V = np.asarray(V, float); F = np.asarray(F, np.int64)
        if plano: V = V[F].reshape(-1, 3); F = np.arange(len(V)).reshape(-1, 3)      # caras planas (vértices sin compartir)
        n = len(V)
        col = np.asarray(C, float); col = np.broadcast_to(col, (n, 3)).copy() if col.ndim == 1 else col
        s.V.append(V); s.F.append(F + s.k); s.k += n; s.C.append(col)
        s.E.append(np.broadcast_to(np.asarray(E, float), (n,)).copy()); s.X.append(np.broadcast_to(np.asarray(X, float), (n,)).copy())
        s.MR.append(np.broadcast_to(np.asarray((metal, rug), float), (n, 2)).copy())
    def m(s, M, *a, **kw):
        mm = M.to_mesh(); V = np.asarray(mm.vert_properties)[:, :3]; F = np.asarray(mm.tri_verts)
        if len(F): s.add(V, F, *a, **kw)
    def guardar(s):
        if not s.V: return 0
        V = np.vstack(s.V); np.savez_compressed(os.path.join(OUT, s.nombre + '.npz'), V=V.astype(np.float32), T=np.vstack(s.F).astype(np.int32),
                                                 C=np.vstack(s.C).astype(np.float32), E=np.concatenate(s.E).astype(np.float32),
                                                 MR=np.vstack(s.MR).astype(np.float32), X=np.concatenate(s.X).astype(np.float32))
        return len(V)

# ---------------- primitivas ----------------
def torno(perfil, n=48, giro=0.0):
    M = CrossSection([np.asarray(perfil, float)]).revolve(n, 360.0)
    return M.rotate((0, 0, giro)) if giro else M
def caja(a, b): a, b = np.asarray(a, float), np.asarray(b, float); return Manifold.cube(tuple(b - a)).translate(tuple(a))
def hull(P): return Manifold.hull_points(np.asarray(P, float))
def esfera(c, r, n=16): return Manifold.sphere(r, n).translate(tuple(c))
def orientar(M, origen, eje, ref=(0, 0, 1)):
    w = un(eje); r = np.asarray(ref, float)
    if abs(np.dot(r, w)) > 0.95: r = np.array([1.0, 0, 0]) if abs(w[0]) < 0.9 else np.array([0, 1.0, 0])
    u = un(np.cross(r, w)); v = np.cross(w, u)
    return M.transform(np.c_[u, v, w, np.asarray(origen, float)])
def cil(r, a, b, n=16):
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a)
    return orientar(Manifold.cylinder(L, r, r, n), a, b - a)
def tubo(P, r, n=10, tapas=True):
    """tubo a lo largo de la polilínea P (radio fijo o por punto), con marcos de transporte paralelo"""
    P = np.asarray(P, float); m = len(P); r = np.broadcast_to(np.asarray(r, float), (m,))
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = np.array([0, 0, 1.0]) if abs(T[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    N = np.zeros_like(P); N[0] = un(np.cross(T[0], ref))
    for i in range(1, m): v = N[i - 1] - (N[i - 1] @ T[i]) * T[i]; N[i] = v / (np.linalg.norm(v) + 1e-12)
    Bn = np.cross(T, N); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    V = (P[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * Bn[:, None])).reshape(-1, 3)
    idx = np.arange(m * n).reshape(m, n)
    F = np.concatenate([np.stack([idx[:-1], np.roll(idx[:-1], -1, 1), np.roll(idx[1:], -1, 1)], -1).reshape(-1, 3),
                        np.stack([idx[:-1], np.roll(idx[1:], -1, 1), idx[1:]], -1).reshape(-1, 3)])
    if tapas:
        V = np.vstack([V, P[0], P[-1]]); c0, c1 = len(V) - 2, len(V) - 1
        F = np.vstack([F, [[c0, idx[0, (j + 1) % n], idx[0, j]] for j in range(n)], [[c1, idx[-1, j], idx[-1, (j + 1) % n]] for j in range(n)]])
    return V, F
def loft(S):
    """secciones de 4 puntos (cuadriláteros) → sólido cerrado; la última puede colapsar en una punta"""
    S = np.asarray(S, float); k = len(S); V = S.reshape(-1, 3); F = []
    for i in range(k - 1):
        for j in range(4):
            a, b = i * 4 + j, i * 4 + (j + 1) % 4; c, d = a + 4, b + 4
            F += [(a, b, d), (a, d, c)]
    F += [(0, 2, 1), (0, 3, 2), ((k - 1) * 4, (k - 1) * 4 + 1, (k - 1) * 4 + 2), ((k - 1) * 4, (k - 1) * 4 + 2, (k - 1) * 4 + 3)]
    return V, np.array(F)

# ---------------- altar y loto ----------------
def altar():
    A = Parte('altar'); L = Parte('loto'); S = Parte('surcos'); Tz = Parte('trazas')
    PIEDRA = (0.028, 0.022, 0.026)
    gradas = [(3.7, 0.0, 0.42), (3.1, 0.42, 0.84), (2.5, 0.84, 1.18)]
    for i, (r, z0, z1) in enumerate(gradas):
        A.m(torno([(0, z0), (r, z0), (r, z1 - 0.07), (r - 0.07, z1), (0, z1)], 8, 22.5), np.array(PIEDRA) * (1 + 0.25 * i), metal=0.25, rug=0.5, plano=True)
        for zz in (z0 + 0.13, z0 + 0.25) if i < 2 else (z0 + 0.15,):                     # surcos de luz en la cara de la grada
            ring = torno([(r + 0.004, zz), (r + 0.012, zz), (r + 0.012, zz + 0.022), (r + 0.004, zz + 0.022)], 8, 22.5)
            mm = ring.to_mesh(); V = np.asarray(mm.vert_properties)[:, :3]
            S.add(V, np.asarray(mm.tri_verts), AZUL, E=0.35, X=(np.arctan2(V[:, 1], V[:, 0]) / (2 * np.pi)) % 1.0)
    # trazas de circuito sobre las gradas: radiales que laten hacia afuera (fase = distancia al centro)
    for (r_in, r_out, z) in ((3.15, 3.62, 0.42), (2.55, 3.02, 0.84)):
        for k in range(20):
            a = 2 * np.pi * (k + 0.5) / 20; c, s_ = math.cos(a), math.sin(a)
            if abs(math.degrees(a) % 360 - 270) < 14: continue                                   # el frente queda libre para el tripundra
            r0 = r_in + 0.05 * (k % 3)
            M = caja((r0, -0.016, z), (r_out, 0.016, z + 0.012)).rotate((0, 0, math.degrees(a)))
            mm = M.to_mesh(); V = np.asarray(mm.vert_properties)[:, :3]
            Tz.add(V, np.asarray(mm.tri_verts), AZUL, E=0.22, X=np.linalg.norm(V[:, :2], axis=1))
    # tripundra y bindu en el frente de la grada baja (la cara que mira a la cámara, −y)
    yf = -3.7 * math.cos(math.radians(22.5)) - 0.004
    for j in range(3):
        z = 0.15 + j * 0.07
        A.m(caja((-0.72, yf - 0.012, z), (0.72, yf + 0.01, z + 0.032)), CENIZA, E=0.35, rug=0.8)
    A.m(cil(0.055, (0, yf + 0.01, 0.222), (0, yf - 0.02, 0.222), 32), (0.9, 0.04, 0.03), E=0.9, rug=0.4)
    # loto: pétalos (casco de una hoja curva), borde de luz, estambres, disco vacío con su anillo
    def petalo(Lp, ancho, incl, curva, esp):
        u = np.linspace(0, 1, 11); w = ancho * np.sin(np.pi * np.clip(u * 0.85 + 0.15, 0, 1)) ** 0.6 * (1 - u ** 4) + 0.02
        z = math.tan(math.radians(incl)) * u * Lp + curva * (u * Lp) ** 2
        top = [(t * Lp, s * wi / 2, zi + esp / 2) for t, wi, zi in zip(u, w, z) for s in (-1, 1)]
        bot = [(t * Lp, s * wi / 2, zi - esp / 2) for t, wi, zi in zip(u, w, z) for s in (-1, 1)]
        borde = [(t * Lp, wi / 2, zi + esp / 2 + 0.004) for t, wi, zi in zip(u, w, z)] + [(t * Lp, -wi / 2, zi + esp / 2 + 0.004) for t, wi, zi in zip(u[::-1], w[::-1], z[::-1])]
        return hull(top + bot), np.array(borde)
    for fila, (n, r0, Lp, ancho, incl, curva, desf, col) in enumerate(((16, 0.62, 1.62, 0.95, 16, 0.22, 0.0, (0.14, 0.012, 0.016)), (12, 0.52, 1.15, 0.78, 44, 0.3, 0.5, (0.2, 0.02, 0.025)))):
        for k in range(n):
            a = 360.0 * (k + desf) / n; M, borde = petalo(Lp, ancho, incl, curva, 0.05)
            M = M.translate((r0, 0, 1.18)).rotate((0, 0, a)); L.m(M, col, metal=0.55, rug=0.32, plano=True)
            ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a)); R = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]])
            P = (borde + [r0, 0, 1.18]) @ R.T; V, F = tubo(P, 0.011, 6); L.add(V, F, AZUL, E=0.8, X=np.linalg.norm(V[:, :2], axis=1))
    L.m(torno([(0, 1.18), (0.95, 1.18), (0.95, 1.26), (0.9, 1.3), (0, 1.3)], 64), (0.006, 0.006, 0.008), metal=0.9, rug=0.12)
    for r_, e in ((0.82, 1.0), (0.5, 0.6)):
        mm = torno([(r_ - 0.03, 1.3), (r_ + 0.03, 1.3), (r_ + 0.03, 1.305), (r_ - 0.03, 1.305)], 96).to_mesh(); V = np.asarray(mm.vert_properties)[:, :3]
        L.add(V, np.asarray(mm.tri_verts), AZUL, E=e, X=(np.arctan2(V[:, 1], V[:, 0]) / (2 * np.pi)) % 1.0)
    for k in range(24):
        a = 2 * np.pi * k / 24; p = np.array([1.02 * math.cos(a), 1.02 * math.sin(a), 1.2])
        L.m(cil(0.012, p, p + (0.04 * math.cos(a), 0.04 * math.sin(a), 0.2), 8), (0.8, 0.55, 0.2), metal=1.0, rug=0.25)
        L.m(esfera(p + (0.04 * math.cos(a), 0.04 * math.sin(a), 0.21), 0.026, 10), AMBAR, E=0.9)
    return A, L, S, Tz

# ---------------- el arco de fuego ----------------
CA = np.array([0.0, 0.8, 7.6]); RA = 7.0; A0 = math.radians(22)
def arco(a): return CA + RA * np.array([math.sin(a), 0, -math.cos(a)])
def radial(a): return np.array([math.sin(a), 0, -math.cos(a)])
def tang(a): return np.array([math.cos(a), 0, math.sin(a)])
BIN = np.array([0, 1.0, 0])
def anillo():
    A = Parte('anillo'); F_ = Parte('llamas'); Lm = Parte('lamparas'); Em = Parte('emblema')
    aa = np.linspace(A0, 2 * np.pi - A0, 900); P = np.array([arco(a) for a in aa])
    V, F = tubo(P, 0.13, 12); A.add(V, F, (0.012, 0.012, 0.014), metal=0.3, rug=0.55)
    s_ = RA * (aa - A0)
    for k, (col, met, rug) in enumerate((((0.016, 0.016, 0.018), 0.2, 0.45), ((0.016, 0.016, 0.018), 0.2, 0.45), ((0.32, 0.02, 0.02), 0.3, 0.38))):
        ph = 2 * np.pi * s_ / 0.95 + k * 2 * np.pi / 3
        Q = np.array([arco(a) + 0.16 * (math.cos(p_) * radial(a) + math.sin(p_) * BIN) for a, p_ in zip(aa, ph)])
        V, F = tubo(Q, 0.088, 10); A.add(V, F, col, metal=met, rug=rug)
    for a in np.arange(A0 + math.radians(4), 2 * np.pi - A0, math.radians(9)):                         # abrazaderas de cobre
        c = arco(a); t = tang(a)
        A.m(orientar(torno([(0, -0.06), (0.29, -0.06), (0.31, -0.04), (0.31, 0.04), (0.29, 0.06), (0, 0.06)], 20), c, t), (0.55, 0.22, 0.08), metal=1.0, rug=0.3)
    # riel interior con llamitas que apuntan al centro
    ai = np.linspace(A0 + 0.05, 2 * np.pi - A0 - 0.05, 700); Pi = np.array([CA + (RA - 0.42) * radial(a) for a in ai])
    V, F = tubo(Pi, 0.035, 8); A.add(V, F, (0.45, 0.18, 0.06), metal=1.0, rug=0.3)
    for a in np.arange(A0 + 0.08, 2 * np.pi - A0, math.radians(12)):
        A.m(cil(0.022, CA + (RA - 0.42) * radial(a), CA + (RA - 0.12) * radial(a), 8), (0.45, 0.18, 0.06), metal=1.0, rug=0.3)
    for a in np.arange(A0 + 0.06, 2 * np.pi - A0, math.radians(5)):
        base = CA + (RA - 0.45) * radial(a)
        Lm.m(orientar(torno([(0, 0), (0.05, 0), (0.06, 0.03), (0.04, 0.05), (0, 0.05)], 10), base, -radial(a)), (0.5, 0.2, 0.06), metal=1.0, rug=0.3)
        gota = orientar(torno([(0, 0.04), (0.035, 0.07), (0.03, 0.12), (0.012, 0.17), (0, 0.2)], 10), base, -radial(a))
        mm = gota.to_mesh(); V = np.asarray(mm.vert_properties)[:, :3]
        Lm.add(V, np.asarray(mm.tri_verts), (1.0, 0.55, 0.15), E=1.0, X=(a - A0) / (2 * np.pi - 2 * A0))
    # lenguas de fuego: tríos hacia afuera; fase = posición a lo largo del arco (la web las hace ondular)
    def lengua(a, Lf, ancho, giro, lado):
        S = []
        for t in np.linspace(0, 1, 9):
            w = ancho * (0.9 + 0.5 * math.sin(math.pi * min(t * 1.4, 1))) * (1 - t) ** 0.9 / 1.2
            cur = lado * 0.28 * Lf * t ** 2 + math.sin(t * 5 + a * 3) * 0.04 * t
            d = radial(a) * math.cos(giro) + tang(a) * math.sin(giro)
            c = CA + (RA + 0.2) * radial(a) + d * (Lf * t) + tang(a) * cur
            th = 0.05 * (1 - t) + 0.006
            S.append([c - tang(a) * w / 2 - BIN * th, c + tang(a) * w / 2 - BIN * th, c + tang(a) * w / 2 + BIN * th, c - tang(a) * w / 2 + BIN * th])
        V, Fv = loft(S)
        t_ = np.repeat(np.linspace(0, 1, 9), 4)
        col = np.array([np.interp(t_, [0, 0.45, 1], [1.0, 1.0, 1.0]), np.interp(t_, [0, 0.45, 1], [0.28, 0.5, 0.86]), np.interp(t_, [0, 0.45, 1], [0.03, 0.08, 0.45])]).T
        F_.add(V, Fv, col, E=1.0, X=(a - A0) / (2 * np.pi - 2 * A0))
    for k, a in enumerate(np.arange(A0 + math.radians(3), 2 * np.pi - A0 - math.radians(2), math.radians(7.5))):
        if abs(a - np.pi) < math.radians(8): continue                                                     # la cima lleva la llama mayor
        Lf = 1.05 + 0.25 * math.sin(k * 1.7) + 0.15 * rng.random()
        lengua(a, Lf, 0.34, 0.0, 1 if k % 2 else -1)
        lengua(a - math.radians(2.6), Lf * 0.7, 0.24, -0.32, -1)
        lengua(a + math.radians(2.6), Lf * 0.7, 0.24, 0.32, 1)
    lengua(np.pi, 2.4, 0.6, 0.0, 1); lengua(np.pi - 0.05, 1.5, 0.36, -0.35, -1); lengua(np.pi + 0.05, 1.5, 0.36, 0.35, 1)
    # emblema de la cima: disco facetado con el tercer ojo (almendra vertical, iris)
    c = arco(np.pi) + np.array([0, -0.32, 0])
    disco = orientar(torno([(0, -0.07), (0.62, -0.07), (0.66, -0.03), (0.66, 0.03), (0.62, 0.07), (0, 0.07)], 8, 22.5), c, (0, -1, 0))
    A.m(disco, (0.02, 0.018, 0.02), metal=0.6, rug=0.35, plano=True)
    t = np.linspace(0, np.pi, 40)
    der = np.c_[0.17 * np.sin(t), np.zeros_like(t), 0.4 * np.cos(t)]; izq = der[::-1] * [-1, 1, 1]
    alm = np.vstack([der, izq[1:]]) + c + (0, -0.08, 0)
    V, F = tubo(alm, 0.022, 8, tapas=False); Em.add(V, F, (0.85, 0.92, 1.0), E=1.0)
    Em.m(orientar(Manifold.cylinder(0.02, 0.085, 0.085, 32), c + (0, -0.075, 0), (0, -1, 0)), AZUL, E=1.0)
    Em.m(orientar(Manifold.cylinder(0.022, 0.035, 0.035, 24), c + (0, -0.09, 0), (0, -1, 0)), (1, 1, 1), E=1.0)
    # guardianes donde el arco apoya en el altar
    for s in (1, -1):
        a = A0 if s > 0 else 2 * np.pi - A0; e = arco(a); out = un(radial(a) * [1, 0, 0] + np.array([0, 0, 0.0]) + np.array([s * 0.6, 0, 0.8]))
        base = [e + (s * dx, dy, dz) for dx in (-0.45, 0.35) for dy in (-0.42, 0.42) for dz in (-0.3, 0.05)]
        cab = [e + (s * 0.5, -0.32, 0.35), e + (s * 0.5, 0.32, 0.35), e + (s * 0.85, -0.18, 0.55), e + (s * 0.85, 0.18, 0.55), e + (s * 1.15, 0, 0.42), e + (s * 0.2, 0, 0.65)]
        A.m(hull(base + cab), (0.03, 0.024, 0.03), metal=0.5, rug=0.4, plano=True)
        for dy in (-0.2, 0.2):
            Em.m(esfera(e + (s * 0.82, dy - 0.02, 0.58), 0.045, 12), (1.0, 0.15, 0.05), E=1.0)
        A.m(hull([e + (s * 0.6, -0.36, 0.5), e + (s * 0.6, 0.36, 0.5), e + (s * 0.3, -0.3, 0.9), e + (s * 0.3, 0.3, 0.9), e + (s * 0.15, 0, 1.25)]), (0.03, 0.024, 0.03), metal=0.5, rug=0.4, plano=True)
    return A, F_, Lm, Em

# ---------------- Kailash ----------------
def ruido(x, y, sem=0):
    r = np.random.default_rng(sem); acc = np.zeros_like(x)
    for k in range(7):
        f = 0.004 * 2 ** k; ang = r.random() * np.pi; ph = r.random(2) * 10
        u = x * math.cos(ang) + y * math.sin(ang); v = -x * math.sin(ang) + y * math.cos(ang)
        acc += (1 - np.abs(np.sin(u * f + ph[0]) * np.cos(v * f * 1.3 + ph[1]))) / 2 ** k
    return acc / 2.0
def montana(P, cx, cy, H, W, giro, sem, cara=False, n=200):
    g = np.linspace(-W, W, n); X, Y = np.meshgrid(g, g)
    c, s = math.cos(math.radians(giro)), math.sin(math.radians(giro)); u = X * c - Y * s; v = X * s + Y * c
    base = np.clip(1 - np.maximum(np.abs(u), np.abs(v)) / W, 0, 1)
    h = H * base ** 1.15 + 34 * (ruido(X + cx, Y + cy, sem) - 0.45) * base ** 0.6 * np.minimum(1, base * 4)
    sur = (v < 0) & (np.abs(u) < 2.2 + (1 - base) * 2.5) if cara else np.zeros_like(h, bool)
    canal = (v < 0) & (np.abs(u) < 10 + (1 - base) * 6) if cara else np.zeros_like(h, bool)
    if cara: h = h - 6 * canal * base * (1 - np.abs(u) / (10 + (1 - base) * 6))
    h = np.maximum(h, -2.0)
    V = np.c_[(X + cx).ravel(), (Y + cy).ravel(), h.ravel()]
    idx = np.arange(n * n).reshape(n, n)
    F = np.concatenate([np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:]], -1).reshape(-1, 3), np.stack([idx[:-1, :-1], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 3)])
    F = F[(V[F][:, :, 2] > 0.3).any(1)]
    hn = (h / H).ravel(); nz = ruido(X * 3, Y * 3, sem + 5).ravel()
    nieve = np.clip((hn - 0.42 + 0.35 * (nz - 0.5)) / 0.1, 0, 1)
    banda = 0.75 + 0.25 * np.sin(h.ravel() * 0.35 + 2 * nz)
    col = np.array([0.03, 0.017, 0.022]) * banda[:, None] * (1 - nieve[:, None]) + np.array([0.6, 0.62, 0.68]) * nieve[:, None]
    E = 0.015 * nieve; X_ = np.zeros(len(V))
    if cara:
        m = sur.ravel() & (hn > 0.03) & (hn < 0.97); col[m] = (0.025, 0.03, 0.05); E[m] = 0.6; X_[m] = hn[m]   # cauce oscuro: se enciende con el ojo
    P.add(V, F, col, E=E, rug=0.85, X=X_)

# ---------------- reliquias ----------------
def reliquias():
    out = []
    D = Parte('r_damaru')
    D.m(torno([(0, -0.26), (0.2, -0.26), (0.205, -0.245), (0.065, -0.025), (0.065, 0.025), (0.205, 0.245), (0.2, 0.26), (0, 0.26)], 40), (0.3, 0.09, 0.035), metal=0.2, rug=0.5)
    for z in (-0.262, 0.262): D.m(Manifold.cylinder(0.006, 0.19, 0.19, 40).translate((0, 0, z - 0.003)), (0.9, 0.78, 0.55), E=0.35, rug=0.7)
    D.m(torno([(0.066, -0.03), (0.082, -0.03), (0.082, 0.03), (0.066, 0.03)], 32), (0.5, 0.03, 0.03), rug=0.5)
    for s in (1, -1):
        Pc = np.array([(0.08 * s, 0, 0), (0.2 * s, 0.02, -0.05), (0.3 * s, 0.0, -0.12)]); V, F = tubo(Pc, 0.006, 6); D.add(V, F, (0.6, 0.5, 0.3), rug=0.7)
        D.m(esfera((0.3 * s, 0, -0.135), 0.032, 12), (0.85, 0.8, 0.6), metal=0.6, rug=0.35)
    out.append(D)
    Ag = Parte('r_agni'); Agl = Parte('r_agni_llama')
    Ag.m(torno([(0, -0.2), (0.07, -0.2), (0.05, -0.12), (0.03, -0.05), (0.08, 0), (0.2, 0.08), (0.22, 0.12), (0.2, 0.13), (0.08, 0.06), (0, 0.06)], 40), (0.6, 0.33, 0.12), metal=1.0, rug=0.28)
    t = np.linspace(0, 1, 14); prof = [(0, 0.07)] + [(0.11 * math.sin(math.pi * ti) ** 0.75 * (1 - ti) ** 0.35, 0.07 + 0.55 * ti) for ti in t[1:-1]] + [(0, 0.62)]
    Agl.m(torno(prof, 32), (1.0, 0.5, 0.12), E=1.0)
    Agl.m(torno([(0, 0.08)] + [(0.05 * math.sin(math.pi * ti) ** 0.8, 0.08 + 0.28 * ti) for ti in t[1:-1]] + [(0, 0.36)], 24).translate((0, -0.0, 0.0)), (1.0, 0.92, 0.7), E=1.0)
    out += [Ag, Agl]
    T = Parte('r_trishula'); ACERO = (0.62, 0.64, 0.68)
    T.m(Manifold.cylinder(1.2, 0.022, 0.022, 16).translate((0, 0, -0.9)), (0.12, 0.05, 0.03), metal=0.3, rug=0.5)
    T.m(caja((-0.27, -0.03, 0.28), (0.27, 0.03, 0.34)), ACERO, metal=1, rug=0.25, plano=True)
    T.m(hull([(0, -0.035, 0.34), (0, 0.035, 0.34), (-0.05, 0, 0.62), (0.05, 0, 0.62), (0, -0.012, 0.95), (0, 0.012, 0.95)]), ACERO, metal=1, rug=0.2, plano=True)
    for s in (1, -1):
        Pp = np.array([(0.24 * s, 0, 0.32), (0.34 * s, 0, 0.42), (0.32 * s, 0, 0.56), (0.25 * s, 0, 0.7)])
        V, F = tubo(Pp, np.array([0.03, 0.027, 0.02, 0.014]), 10); T.add(V, F, ACERO, metal=1, rug=0.25)
        T.m(hull([(0.27 * s, -0.025, 0.66), (0.27 * s, 0.025, 0.66), (0.21 * s, 0, 0.66), (0.22 * s, -0.006, 0.86), (0.22 * s, 0.006, 0.86)]), ACERO, metal=1, rug=0.2, plano=True)
    T.m(torno([(0, 0.18), (0.05, 0.18), (0.012, 0.25), (0.05, 0.28), (0, 0.28)], 24), (0.5, 0.03, 0.03), rug=0.5)
    out.append(T)
    Ch = Parte('r_chandra')
    cs = CrossSection.circle(0.34, 96) - CrossSection.circle(0.3, 96).translate((0.13, 0.05))
    Ch.m(cs.extrude(0.05).translate((0, 0, -0.025)).rotate((90, 0, 0)), (0.82, 0.84, 0.9), E=0.3, metal=0.8, rug=0.18)
    out.append(Ch)
    N = Parte('r_naga')
    t = np.linspace(0, 1, 260); ang = 2 * np.pi * 2.3 * t; rr = 0.17 - 0.05 * t
    Pn = np.c_[rr * np.cos(ang), rr * np.sin(ang), 0.32 * t]
    cuello = np.array([Pn[-1] + (0, 0, 0.04 * k) + (0.02 * k * math.cos(ang[-1] + 1.5), 0.02 * k * math.sin(ang[-1] + 1.5), 0) for k in range(1, 7)])
    Pn = np.vstack([Pn[::-1], cuello]); rad_ = np.r_[np.linspace(0.008, 0.042, len(Pn) - 6), np.full(6, 0.04)]
    V, F = tubo(Pn, rad_, 12); N.add(V, F, (0.02, 0.06, 0.045), metal=0.4, rug=0.35)
    hd = Pn[-1]
    N.m(hull([hd + (dx, dy, dz) for dx, dy, dz in ((-0.13, 0, 0.02), (0.13, 0, 0.02), (-0.08, 0.02, 0.18), (0.08, 0.02, 0.18), (0, 0.03, 0.24), (0, -0.03, 0.05), (-0.1, -0.02, 0.1), (0.1, -0.02, 0.1))]), (0.03, 0.08, 0.06), metal=0.4, rug=0.35, plano=True)
    for s in (1, -1): N.m(esfera(hd + (0.035 * s, -0.035, 0.2), 0.014, 8), (1.0, 0.1, 0.05), E=1.0)
    out.append(N)
    Ma = Parte('r_mala')
    for k in range(108):
        a = 2 * np.pi * k / 108; Ma.m(esfera((0.42 * math.cos(a), 0.42 * math.sin(a), 0), 0.021, 8), (0.2, 0.075, 0.03), rug=0.75)
    Ma.m(esfera((0.42, 0, -0.05), 0.04, 12), (0.22, 0.08, 0.03), rug=0.7)
    V, F = tubo(np.array([(0.42, 0, -0.09), (0.43, 0, -0.18), (0.42, 0, -0.26)]), np.array([0.03, 0.04, 0.02]), 10); Ma.add(V, F, (0.55, 0.05, 0.04), rug=0.8)
    out.append(Ma)
    return out

if __name__ == '__main__':
    partes = []
    partes += list(altar()); partes += list(anillo())
    K = Parte('kailash'); montana(K, 0, 470, 118, 185, 0, 3, cara=True, n=210); montana(K, -255, 560, 92, 150, 12, 11, n=150); montana(K, 270, 590, 80, 140, -9, 19, n=150)
    partes.append(K)
    partes += reliquias()
    info = {}
    for p in partes:
        n = p.guardar(); info[p.nombre] = n; print(f'{p.nombre:14s} {n:8d} vértices', flush=True)
    json.dump(dict(partes=info, anillo=dict(centro=list(CA), radio=RA, a0=A0)), open(os.path.join(OUT, 'escenario.json'), 'w'), indent=1)
    print('OK')
