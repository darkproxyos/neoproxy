"""GENOS · 21: el cuerpo completo en estilo militar — torso, cuello y cabeza a nivel de película, con los dos brazos de
g18 montados en los hombros (el derecho es el izquierdo reflejado). Cuelga de mazos de cables que le salen de la
espalda y de la nuca, y de la cintura le caen mazos de cables, como en su cuarto.
v5 (después de las referencias: casco cerrado, cabeza chica, hombros y pecho pesados, luz escasa):
- Cabeza: un casco, sin cara humana. Cráneo oscuro por placas (parches de un elipsoide sobre un núcleo oscuro, las juntas
  se ven como líneas); corona y máscara color hueso; la máscara es un casco convexo de puntos (quilla al centro, cejas,
  pómulos, mentón) vaciado por dentro, con un visor en V que la corta de sien a sien: detrás, la luz ámbar y el iris
  hexagrama del ojo derecho. Mentón con rejilla, sensor redondo a la derecha, óptica lateral a la izquierda (el ojo
  lente), cresta, enchufes de la nuca y rastas de cable que caen por la espalda con casquillos.
- Cuello: corto y grueso: columna, gola de tres anillos facetados, cilindros, dos mangueras al mentón y el mazo de la nuca.
- Torso: envolvente de secciones superelípticas con quilla en el esternón (pecho en V); hombros a la altura del cuello
  con un yugo de tres placas a cada lado que sube del hombro al cuello (juntas con luz). Placas facetadas (parches de la
  envolvente), pectorales en dos capas, abdomen en bandas en cheurón, costados, escápulas, mochila de energía con los
  enchufes de los mazos del techo, espinazo segmentado, lumbares,
  cinturón con cartucheras y hebilla, mangueras por los costados, columna, costillas, mamparos donde atornillan los
  brazos, núcleo hexagrama con bisel, vidrio, compuertas y brasa. Calcos: 05, NPX-G05, Δ, código de barras, franjas.
Ejes: x derecha, y adelante, z arriba, mm; los ojos en z = 0 (como la v3, así la web lo cuelga igual).
uso: SIN_BANCO=1 python g18_brazo.py brazo_cuerpo.blend; python g21_cuerpo.py brazo_cuerpo.blend SALIDA.blend
env: POSE_CUERPO (cuelga por defecto)"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from manifold3d import Manifold, CrossSection
import g12_menique as G
from g12_menique import circ, poly, en_y, en_z, torno, orientar, caja, cil, tornillo_allen
rad = math.radians
S = bpy.context.scene
BRAZO_BLEND, OUT = sys.argv[-2], sys.argv[-1]

HOMBRO = np.array([290.0, -20.0, -360.0])        # centro del hombro derecho (el izquierdo: x negativo)
CUELLO = np.array([0.0, -45.0, -215.0])         # pivote de la cabeza (la web la gira acá)
NUCLEO = np.array([0.0, 0.0, -480.0])           # altura del núcleo (y sale de la envolvente)
ESC_CABEZA = 1.0
un = lambda v: np.asarray(v, float) / np.linalg.norm(v)

# ---------------- registro ----------------
CU = []
def pz(nombre, tipo, M, mat, marco='torso', bisel=0.6, seg=2, montaje=(0, 0, 0), orden=0.5, giro=0.0, seccion=None):
    if marco == 'cabeza': M = ('tubo', M[1] - CUELLO, M[2], M[3]) if isinstance(M, tuple) else M.translate(tuple(-CUELLO))
    CU.append(dict(nombre=('cabeza_' if marco == 'cabeza' else 'cuerpo_') + nombre, tipo=tipo, M=M, mat=mat, marco=marco, bisel=bisel, seg=seg,
                   montaje=[float(v) for v in montaje], orden=orden, giro=giro, seccion=seccion or ('cb' if marco == 'cabeza' else 'to')))
def tubo(P, r, n=10): return ('tubo', np.asarray(P, float), r, n)
def spline(pts, n=40):
    P = np.asarray(pts, float); Q = np.r_[[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]; out = []
    for i in range(1, len(Q) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return np.array(out + [P[-1]])
def a_lo_largo(P, f):
    """punto y tangente a la fracción f del largo de la polilínea P"""
    d = np.linalg.norm(np.diff(P, axis=0), axis=1); s = np.r_[0, np.cumsum(d)]; t = f * s[-1]; i = min(np.searchsorted(s, t) - 1, len(P) - 2); i = max(i, 0)
    u = (t - s[i]) / max(d[i], 1e-9); return P[i] + (P[i + 1] - P[i]) * u, un(P[i + 1] - P[i])
def malla_np(M):
    mm = M.to_mesh(); return np.asarray(mm.vert_properties)[:, :3], np.asarray(mm.tri_verts)

# ---------------- calcos proyectados sobre una pieza ----------------
def calco(nombre, V2, F, M, O, U, N, mat_, marco='torso', sobre=0.35, sub=2):
    """figura 2D (u, v) en el plano (O, U, N × U), proyectada a lo largo de -N sobre la malla de M y levantada 'sobre' mm"""
    V2, F = G.subdividir(np.asarray(V2, float), np.asarray(F), sub)
    VV, FF = malla_np(M); bvh = BVHTree.FromPolygons([tuple(v) for v in VV], [tuple(int(i) for i in f) for f in FF])
    U = un(U); N = un(N); W = np.cross(N, U); out = []
    for u, v in V2:
        p = np.asarray(O, float) + u * U + v * W
        hit = bvh.ray_cast(Vector(p + N * 80), Vector(-N), 300)
        if hit[0] is None: print('  calco sin superficie:', nombre); return
        out.append(np.array(hit[0]) + N * sobre)
    V = np.array(out) - (CUELLO if marco == 'cabeza' else 0)
    CU.append(dict(nombre=('cabeza_' if marco == 'cabeza' else 'cuerpo_') + nombre, tipo='calco', M=None, V=V, F=F, mat=mat_, marco=marco, bisel=0, seg=0,
                   montaje=list(N * 10), orden=0.99, giro=0, seccion='cb' if marco == 'cabeza' else 'to'))
def impacto(M, origen, direccion):
    """punto y normal donde un rayo toca la malla de M (o None)"""
    VV, FF = malla_np(M); bvh = BVHTree.FromPolygons([tuple(v) for v in VV], [tuple(int(i) for i in f) for f in FF])
    h = bvh.ray_cast(Vector(origen), Vector(un(direccion)), 2000)
    return (np.array(h[0]), np.array(h[1])) if h[0] is not None else None
def texto(txt, alto, neg=True): return G.texto_2d(txt, alto, neg)
def barras(anchos, alto):
    V, F, x = [], [], 0.0
    for i, w in enumerate(anchos):
        if i % 2 == 0: k = len(V); V += [(x, 0), (x + w, 0), (x + w, alto), (x, alto)]; F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
        x += w
    V = np.array(V, float) - (x / 2, alto / 2); return V, np.array(F)
def franjas2d(largo, alto, n):
    V, F = [], []
    for i in range(n):
        x0 = (i - (n - 1) / 2) * largo / n; q = [(x0 - largo / n * 0.25, -alto / 2), (x0 + largo / n * 0.25, -alto / 2), (x0 + largo / n * 0.25 + alto * 0.6, alto / 2), (x0 - largo / n * 0.25 + alto * 0.6, alto / 2)]
        k = len(V); V += q; F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    return np.array(V, float), np.array(F)

# ---------------- envolvente del torso (con quilla en el esternón) ----------------
ZT = [-240, -280, -330, -390, -450, -510, -570, -640, -710, -780, -840, -885]
AX = [100, 150, 172, 178, 182, 180, 160, 140, 128, 124, 136, 148]
BF = [72, 122, 160, 176, 176, 162, 140, 120, 108, 104, 110, 114]
BB = [88, 122, 138, 144, 142, 134, 120, 108, 100, 98, 102, 106]
P_SE = 2.4
def quilla(z): return float(np.interp(-z, [240, 300, 380, 520, 610, 720], [0, 8, 16, 14, 6, 0]))
def radio(th, z, extra=0.0):
    a = np.interp(-z, [-v for v in ZT], AX); b = np.interp(-z, [-v for v in ZT], BF if math.sin(th) >= 0 else BB)
    c, s = abs(math.cos(th)), abs(math.sin(th))
    r = 1.0 / ((c / a) ** P_SE + (s / b) ** P_SE) ** (1 / P_SE)
    if math.sin(th) > 0:
        d = abs(math.degrees(th) % 360 - 90)
        if d < 32: r += quilla(z) * (1 - d / 32)
    return r + extra
def env(th_deg, z, extra=0.0):
    th = rad(th_deg); r = radio(th, z, extra); return np.array([r * math.cos(th), r * math.sin(th), z])
def normal_env(th_deg, z):
    e = 0.5; p = env(th_deg, z); a = env(th_deg + e, z) - env(th_deg - e, z); b = env(th_deg, z + 2) - env(th_deg, z - 2)
    n = np.cross(a, b); n /= np.linalg.norm(n)
    return n if np.dot(n, [p[0], p[1], 0]) > 0 else -n
def cheuron(t, v): return v * max(0.0, 1 - abs(t - 90) / 34)                               # caída hacia el centro del frente
def parche(t0, t1, z0, z1, esp=5.0, sobre=1.0, nt=4, nz=3, gap=2.0, v=0.0):
    """placa facetada sobre la envolvente: θ en grados (0 = +x, 90 = frente), z de abajo hacia arriba; v: cheurón (baja v mm al centro)"""
    rm = radio(rad((t0 + t1) / 2), (z0 + z1) / 2); dg = math.degrees(gap / 2 / rm)
    ts = np.linspace(t0 + dg, t1 - dg, nt); zs = np.linspace(z0 + gap / 2, z1 - gap / 2, nz)
    fuera = np.array([env(t, z - cheuron(t, v), sobre + esp) for t in ts for z in zs]); dentro = np.array([env(t, z - cheuron(t, v), sobre) for t in ts for z in zs])
    eje = np.array([[0, 0, zs[0] - 5], [0, 0, zs[-1] + 5]])
    return Manifold.hull_points(np.r_[fuera, dentro]) - Manifold.hull_points(np.r_[dentro, eje])
def tornillos_parche(nombre, t0, t1, z0, z1, esp=5.0, sobre=1.0, d=4.0, marco='torso', orden=0.96, m=0.18):
    for k, (t, z) in enumerate(((t0 + (t1 - t0) * m, z0 + (z1 - z0) * m), (t1 - (t1 - t0) * m, z0 + (z1 - z0) * m), (t0 + (t1 - t0) * m, z1 - (z1 - z0) * m), (t1 - (t1 - t0) * m, z1 - (z1 - z0) * m))):
        n = normal_env(t, z); p = env(t, z, sobre + esp)
        pz(f'{nombre}_tornillo_{k}', f'tornillo avellanado M{d:g}', orientar(G.tornillo_avellanado(d, d * 2), p, n), 'tornillo', marco, bisel=0.1, montaje=tuple(n * 12), orden=orden, giro=4)

def interior_torso():
    """casco interior oscuro bajo las placas (15 mm adentro), por tramos convexos"""
    secc = lambda z: np.array([env(t, z, -15.0) for t in np.linspace(0, 360, 64, endpoint=False)])
    M = None
    for z0, z1 in zip(ZT[:-1], ZT[1:]):
        h = Manifold.hull_points(np.r_[secc(z0), secc(z1)]); M = h if M is None else M + h
    return M

PIEZAS_M = {}    # piezas que reciben calcos
def torso():
    ventana = nucleo()
    pz('casco_interior', 'casco interior', interior_torso() - ventana, 'anodizado', bisel=0.8, montaje=(0, 0, -40), orden=0.05)
    # columna: vértebras con apófisis, discos
    for k, z in enumerate(np.arange(-300.0, -830.0, -26.0)):
        yb = -np.interp(-z, [-v for v in ZT], BB) + 12
        v = torno([(0, -7), (17, -7), (19, -4), (19, 4), (17, 7), (0, 7)], 6).translate((0, yb + 8, z))
        v = v + Manifold.hull_points(np.array([(-5, yb + 4, z - 6), (5, yb + 4, z - 6), (-5, yb + 4, z + 6), (5, yb + 4, z + 6), (-2.5, yb - 16, z - 9), (2.5, yb - 16, z - 9), (0, yb - 18, z - 4)]))
        v = v + caja((-34, yb + 4, z - 3), (34, yb + 12, z + 3))
        pz(f'vertebra_{k}', 'vértebra', v, 'aluminio_oscuro', bisel=0.6, montaje=(0, -30, 0), orden=0.08 + k * 0.004)
        pz(f'disco_{k}', 'disco', torno([(0, 7), (15, 7), (15, 13), (0, 13)], 24).translate((0, yb + 8, z)), 'goma', bisel=0.3, montaje=(0, -26, 0), orden=0.09 + k * 0.004)
    # costillas: barras del espinazo al esternón (se ven por las juntas)
    for k in range(7):
        z = -352 - k * 34
        for s in (1, -1):
            th = np.linspace(272, 438, 28) if s > 0 else np.linspace(268, 102, 28)
            P = np.array([env(t, z - 26 * f, -9.0) for f, t in zip(np.linspace(0, 1, 28), th)])
            pz(f'costilla_{k}_{"d" if s > 0 else "i"}', 'costilla', tubo(P, 4.2, 10), 'acero_negro', bisel=0.0, montaje=(s * 30, 0, 0), orden=0.12 + k * 0.01)
    # mamparos de los hombros: marco cajón donde atornilla la placa de montaje del brazo
    for s in (1, -1):
        x0 = s * 140; x1 = s * 176
        mp = caja((min(x0, x1), -78, -430), (max(x0, x1), 38, -290)) - caja((min(x0, x1) - 1, -64, -416), (max(x0, x1) + 1, 24, -304))
        mp = mp - cil(46, (s * 100, HOMBRO[1], HOMBRO[2]), (s * 160, HOMBRO[1], HOMBRO[2]), 48)
        pz(f'mamparo_hombro_{"d" if s > 0 else "i"}', 'mamparo del hombro', mp, 'aluminio_oscuro', bisel=0.8, montaje=(s * 40, 0, 0), orden=0.15)
    # placas: (nombre, θ0, θ1, z0, z1, material, espesor, sobre)
    PL = [('pecho_d', 22, 86, -470, -312, 'pintura_b', 8, 1), ('pecho_i', 94, 158, -470, -312, 'pintura_b', 8, 1),
          ('pectoral_d', 34, 80, -420, -326, 'pintura_titanio_b', 6, 9.5), ('pectoral_i', 100, 146, -420, -326, 'pintura_titanio_b', 6, 9.5),
          ('esternon', 86, 94, -440, -300, 'pintura_titanio_b', 6, 1), ('pecho_bajo_d', 26, 70, -556, -474, 'pintura_titanio_b', 6, 1), ('pecho_bajo_i', 110, 154, -556, -474, 'pintura_titanio_b', 6, 1),
          ('collar_d', 24, 88, -316, -262, 'pintura_titanio_b', 6, 1), ('collar_i', 92, 156, -316, -262, 'pintura_titanio_b', 6, 1)]
    for i, (z1, z0) in enumerate(((-560, -610), (-614, -664), (-668, -718), (-722, -772))):
        m_ = 'pintura_b' if i % 2 == 0 else 'pintura_titanio_b'
        PL += [(f'abdomen_{i}_d', 56 + i * 3, 88, z0, z1, m_, 10, 1), (f'abdomen_{i}_i', 92, 124 - i * 3, z0, z1, m_, 10, 1)]
    PL += [('pelvis_d', 62, 88, -826, -778, 'pintura_titanio_b', 9, 1), ('pelvis_i', 92, 118, -826, -778, 'pintura_titanio_b', 9, 1)]
    PL += [('costado_alto_d', 18, 54, -664, -560, 'pintura_b', 6, -1), ('costado_alto_i', 126, 162, -664, -560, 'pintura_b', 6, -1),
           ('costado_bajo_d', 16, 58, -772, -668, 'pintura_b', 6, -1), ('costado_bajo_i', 122, 164, -772, -668, 'pintura_b', 6, -1),
           ('trapecio_d', 274, 338, -312, -256, 'pintura_b', 6, 1), ('trapecio_i', 202, 266, -312, -256, 'pintura_b', 6, 1),
           ('flanco_d', -26, 20, -560, -436, 'pintura_b', 7, 1), ('flanco_i', 160, 206, -560, -436, 'pintura_b', 7, 1),
           ('escapula_d', 276, 336, -486, -316, 'pintura_b', 8, 1), ('escapula_i', 204, 264, -486, -316, 'pintura_b', 8, 1),
           ('lumbar_alta_d', 280, 332, -664, -490, 'pintura_titanio_b', 7, 1), ('lumbar_alta_i', 208, 260, -664, -490, 'pintura_titanio_b', 7, 1),
           ('lumbar_baja_d', 282, 330, -812, -668, 'pintura_b', 7, 1), ('lumbar_baja_i', 210, 258, -812, -668, 'pintura_b', 7, 1),
           ('cadera_d', -30, 14, -812, -690, 'pintura_titanio_b', 7, 1), ('cadera_i', 166, 210, -812, -690, 'pintura_titanio_b', 7, 1)]
    for i, q in enumerate((0, 90, 180, 270)):                                            # cinturón en cuatro sectores
        PL.append((f'cinturon_{i}', q - 44, q + 44, -884, -830, 'pintura_titanio_b' if i % 2 else 'pintura_b', 11, 1))
    for nom, t0, t1, z0, z1, m_, e, so in PL:
        v = 16.0 if nom.startswith(('abdomen', 'pelvis')) else 0.0
        pl = parche(t0, t1, z0, z1, esp=e, sobre=so, nt=6 if t1 - t0 > 50 else 4, nz=4 if z1 - z0 > 120 else 3, v=v)
        if nom.startswith(('pecho', 'esternon', 'pectoral')): pl = pl - ventana
        PIEZAS_M[nom] = pl
        pz(nom, 'placa de blindaje', pl, m_, bisel=1.0, seg=3, montaje=tuple(normal_env((t0 + t1) / 2, (z0 + z1) / 2) * 60), orden=0.7 + 0.002 * len(nom))
        if not nom.startswith(('cinturon', 'esternon')) and not v: tornillos_parche(nom, t0, t1, z0, z1, esp=e, sobre=so)
    # espinazo: placas segmentadas sobre la columna, bajo la mochila
    for k, (z0, z1) in enumerate(((-664, -616), (-716, -668), (-768, -720), (-820, -772))):
        pl = parche(262, 278, z0, z1, esp=11, sobre=1, nt=3, nz=2)
        pz(f'espinazo_{k}', 'placa del espinazo', pl, 'pintura_titanio_b', bisel=1.0, seg=3, montaje=(0, -50, 0), orden=0.76)
    mochila()
    yugo()
    # mangueras por los costados del pecho, del yugo al cinturón, con abrazaderas
    for s in (1, -1):
        th = lambda t: t if s > 0 else 180 - t
        P = spline([env(th(60), -300, 18), env(th(44), -420, 17), env(th(28), -560, 16), env(th(26), -700, 15), env(th(32), -826, 18)], 14)
        pz(f'manguera_pecho_{"d" if s > 0 else "i"}', 'manguera', tubo(P, 7.5, 14), 'manguera', bisel=0.0, montaje=(s * 30, 20, 0), orden=0.9)
        for k, f in enumerate((0.3, 0.62)):
            c, t = a_lo_largo(P, f); n = un(np.array([c[0], c[1], 0]))
            ab = orientar(caja((-11, -6, -2), (11, 6, 19)), c - n * 9, n, ref=t)
            pz(f'abrazadera_pecho_{"d" if s > 0 else "i"}_{k}', 'abrazadera', ab, 'acero_negro', bisel=0.4, montaje=tuple(n * 20), orden=0.92)
    # cartucheras y hebilla del cinturón
    for i, tq in enumerate((32, 148, 214, 326)):
        p = env(tq, -856, 12); n = normal_env(tq, -856)
        ca = orientar(caja((-34, -30, 0), (34, 26, 30)), p, n) + orientar(caja((-36, 18, -2), (36, 30, 33)), p, n)
        pz(f'cartuchera_{i}', 'cartuchera', ca, 'pintura_b' if i % 2 else 'pintura_titanio_b', bisel=1.2, seg=3, montaje=tuple(n * 50), orden=0.93)
        pz(f'cartuchera_{i}_broche', 'broche', orientar(caja((-7, 8, 30), (7, 18, 35)), p, n), 'acero_negro', bisel=0.4, montaje=tuple(n * 54), orden=0.95)
    p = env(90, -857, 12); n = normal_env(90, -857)
    hb = orientar(caja((-40, -24, 0), (40, 24, 12)), p, n); PIEZAS_M['hebilla'] = hb
    pz('hebilla', 'hebilla', hb, 'pintura_titanio_b', bisel=1.0, seg=3, montaje=tuple(n * 50), orden=0.94)
    pz('hebilla_luz', 'luz de la hebilla', orientar(caja((-22, -2, 12), (22, 2, 12.6)), p, n), 'luz_ambar', bisel=0.0, montaje=tuple(n * 52), orden=0.95)

def mochila():
    """la mochila de energía entre las escápulas: de su lomo salen los mazos que lo cuelgan del techo"""
    P = espejo([(82, -214, -372), (90, -214, -584), (98, -186, -340), (98, -196, -606), (102, -128, -336), (102, -128, -610)])
    M = Manifold.hull_points(P); PIEZAS_M['mochila'] = M
    pz('mochila', 'mochila de energía', M, 'pintura_b', bisel=1.6, seg=3, montaje=(0, -70, 0), orden=0.8)
    T = espejo([(70, -214, -392), (76, -214, -566), (66, -221, -398), (72, -221, -560)])
    tapa = Manifold.hull_points(T)
    for j in range(6):
        for sx in (1, -1): tapa = tapa - caja((sx * 18 if sx > 0 else -60, -240, -548 + j * 13), (60 if sx > 0 else -18, -200, -543 + j * 13))
    tapa = tapa - caja((-3, -240, -536), (3, -200, -416)); PIEZAS_M['mochila_tapa'] = tapa
    pz('mochila_tapa', 'tapa de la mochila', tapa, 'pintura_titanio_b', bisel=1.0, seg=3, montaje=(0, -90, 0), orden=0.85)
    pz('mochila_luz', 'luz de la mochila', caja((-2.4, -215.2, -534), (2.4, -214.2, -418)), 'luz_ambar', bisel=0.0, montaje=(0, -86, 0), orden=0.84)
    for k, (x, z) in enumerate(((60, -404), (-60, -404), (64, -556), (-64, -556))):
        h = impacto(tapa, (x, -400, z), (0, 1, 0))
        if h is not None: pz(f'mochila_tornillo_{k}', 'tornillo allen M5', orientar(tornillo_allen(5, 10), h[0], h[1]), 'tornillo', bisel=0.15, montaje=(0, -100, 0), orden=0.96, giro=4)
    en = torno([(0, -14), (10, -14), (10, -2), (13, 0), (13, 6), (10.5, 8), (8, 8), (8, 2), (0, 2)], 32)
    for j, x in enumerate((-66.0, -24.0, 24.0, 66.0)):
        h = impacto(M, (x, -168, 0), (0, 0, -1))
        if h is None: continue
        p, n = h[0], un(h[1] + np.array([0, -0.25, 0]))
        pz(f'enchufe_mochila_{j}', 'enchufe del mazo', orientar(en, p, n), 'cromo', bisel=0.3, montaje=tuple(n * 30), orden=0.86)
        ANCLAS.append([list(np.round(p + n * 6, 1)), list(np.round(un(np.array([0, -0.3, 1.0])), 3)), 5.5, 'techo'])

def yugo():
    """a cada lado, la masa que sube del hombro al cuello (trapecio + deltoides), en tres placas con juntas de luz"""
    for s in (1, -1):
        P = np.array([(60, 46, -192), (60, -112, -200), (132, 48, -210), (132, -96, -216), (205, 84, -256), (205, -132, -262),
                      (178, 100, -296), (178, -146, -302), (92, 112, -262), (92, -134, -262)], float) * [s, 1, 1]
        Y = Manifold.hull_points(P); nombre = 'd' if s > 0 else 'i'
        for k, (y0, y1, m_) in enumerate(((16, 200, 'pintura_b'), (-58, 12, 'pintura_titanio_b'), (-300, -62, 'pintura_b'))):
            pl = Y ^ caja((-400, y0, -400), (400, y1, 0)); PIEZAS_M[f'yugo_{k}_{nombre}'] = pl
            pz(f'yugo_{k}_{nombre}', 'placa del yugo', pl, m_, bisel=1.4, seg=3, montaje=(s * 30, (y0 + y1) / 2 * 0.2, 50), orden=0.74 + k * 0.004)
        Yi = Manifold.hull_points((P - [0, 0, 0]) * 0.985 + np.array([s * 1.5, -1, -3]))
        for k, (y0, y1) in enumerate(((11.5, 16.5), (-62.5, -57.5))):
            pz(f'yugo_luz_{k}_{nombre}', 'costura de luz', Yi ^ caja((-400, y0, -400), (400, y1, 0)), 'luz_ambar', bisel=0.0, montaje=(s * 26, 0, 46), orden=0.72)
        for k, (x, y, kk) in enumerate(((150, 66, 0), (110, 40, 0), (150, -104, 2), (110, -86, 2), (130, -22, 1))):
            h = impacto(PIEZAS_M[f'yugo_{kk}_{nombre}'], (s * x, y, 0), (0, 0, -1))
            if h is None: continue
            pz(f'yugo_tornillo_{nombre}_{k}', 'tornillo allen M6', orientar(tornillo_allen(6, 12), h[0], h[1]), 'tornillo', bisel=0.15, montaje=(s * 30, 0, 60), orden=0.96, giro=4)

def nucleo():
    """el núcleo hexagrama del pecho: copa, hexagrama de luz, vidrio, bisel con seis tornillos, compuertas y la brasa"""
    yf = radio(rad(90), NUCLEO[2]) + 1.0
    def ey(M, y0): return M.rotate((-90, 0, 0)).translate((0, y0, NUCLEO[2]))
    ventana = ey(torno([(0, -60), (74, -60), (74, 40), (0, 40)], 6), yf)
    copa = ey(torno([(58, -48), (72, -48), (72, 6), (58, 6)], 6) + torno([(0, -48), (58, -48), (58, -42), (0, -42)], 6), yf)
    pz('nucleo_copa', 'copa del núcleo', copa, 'anodizado', bisel=0.6, montaje=(0, 40, 0), orden=0.3)
    tri = lambda r, a0: poly([(r * math.cos(a0 + k * 2 * math.pi / 3), r * math.sin(a0 + k * 2 * math.pi / 3)) for k in range(3)])
    hexa = (tri(50, math.pi / 2) - tri(44, math.pi / 2)) + (tri(50, -math.pi / 2) - tri(44, -math.pi / 2)) + (circ(55, n=96) - circ(52.5, n=96))
    hx = en_z(hexa, 0, 2.5).transform(np.array([[1, 0, 0, 0], [0, 0, 1, yf - 30], [0, 1, 0, NUCLEO[2]]], float))
    pz('nucleo_hexagrama', 'hexagrama del núcleo', hx, 'luz_emisor', bisel=0.0, montaje=(0, 46, 0), orden=0.32)
    pz('nucleo_fondo', 'fondo del núcleo', ey(torno([(0, -40), (57, -40), (57, -31), (0, -31)], 6), yf), 'cobre', bisel=0.3, montaje=(0, 44, 0), orden=0.31)
    pz('nucleo_vidrio', 'vidrio del núcleo', ey(torno([(0, -4), (58, -4), (58, -1.5), (0, 0)], 64), yf), 'vidrio', bisel=0.0, montaje=(0, 60, 0), orden=0.9)
    bis = ey(torno([(56, -2), (78, -2), (78, 4), (74, 8), (56, 8)], 6), yf)
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6; bis = bis - cil(2.6, (67 * math.cos(a), yf - 6, NUCLEO[2] + 67 * math.sin(a)), (67 * math.cos(a), yf + 12, NUCLEO[2] + 67 * math.sin(a)), 16)
        pz(f'nucleo_tornillo_{k}', 'tornillo allen M5', orientar(tornillo_allen(5, 10), (67 * math.cos(a), yf + 8, NUCLEO[2] + 67 * math.sin(a)), (0, 1, 0)), 'tornillo', bisel=0.15, montaje=(0, 14, 0), orden=0.95, giro=4)
    pz('nucleo_bisel', 'bisel del núcleo', bis, 'pintura_titanio_b', bisel=0.8, seg=3, montaje=(0, 50, 0), orden=0.88)
    for s in (1, -1):                                                                       # compuertas sobre la brasa
        h = ey(torno([(0, -10), (26, -10), (26, -6), (0, -6)], 6), yf) ^ caja((0 if s > 0 else -40, -1000, -1000), (40 if s > 0 else 0, 1000, 1000))
        pz(f'nucleo_compuerta_{"d" if s > 0 else "i"}', 'compuerta', h, 'pintura_titanio_b', bisel=0.4, montaje=(s * 30, 20, 0), orden=0.86)
    pz('nucleo_brasa', 'brasa', Manifold.sphere(12, 48).translate((0, yf - 22, NUCLEO[2])), 'luz_brasa', bisel=0.0, montaje=(0, 30, 0), orden=0.29)
    NUC['y'] = yf
    return ventana

def cuello():
    """corto y grueso: columna, gola de tres anillos, cilindros, mangueras al mentón y el mazo de la nuca"""
    pz('columna_cuello', 'columna del cuello', torno([(0, 0), (40, 0), (40, 190), (0, 190)], 32).translate((CUELLO[0], CUELLO[1], -300)), 'anodizado', bisel=0.4, montaje=(0, 0, -20), orden=0.38)
    for k, z in enumerate((-282, -258, -234, -210, -186, -162)):
        pz(f'anillo_columna_{k}', 'anillo de la columna', torno([(39, 0), (46, 0), (46, 6), (39, 6)], 32).translate((CUELLO[0], CUELLO[1], z)), 'aluminio_oscuro', bisel=0.3, montaje=(0, 0, -16), orden=0.4)
    for i, (x, y) in enumerate(((50, 10), (-50, 10), (46, -96), (-46, -96))):                 # cilindros del cuello (estáticos)
        a = np.array([x * 1.1, y, -262.0]); b = np.array([x * 0.82, y * 0.9 - 4, -150.0]); d = b - a; L = np.linalg.norm(d); u = d / L
        pz(f'cilindro_cuello_{i}', 'cilindro del cuello', orientar(torno([(0, 0), (8, 0), (8, L * 0.55), (3.4, L * 0.55), (3.4, L), (0, L)], 32), a, u), 'acero_negro', bisel=0.3, montaje=tuple(np.r_[x, 0, 0] * 0.6), orden=0.44)
        pz(f'vastago_cuello_{i}', 'vástago cromado', orientar(torno([(0, L * 0.55), (3.2, L * 0.55), (3.2, L - 1), (0, L - 1)], 24), a, u), 'cromo', bisel=0.0, montaje=tuple(np.r_[x, 0, 0] * 0.6), orden=0.45)
    for i, (z0, r0, r1) in enumerate(((-214, 60, 88), (-194, 56, 80), (-174, 52, 72))):      # gola (sobre el yugo, a la vista)
        g = torno([(r0, 0), (r1, 0), (r1, 10), (r1 - 6, 17), (r0, 17)], 8).rotate((0, 0, 22.5)).translate((0, -40, z0))
        pz(f'gola_{i}', 'anillo de la gola', g, 'pintura_b' if i % 2 == 0 else 'pintura_titanio_b', bisel=1.0, seg=3, montaje=(0, 0, 30 + i * 10), orden=0.75 + i * 0.01)
    for s in (1, -1):
        P = spline([(s * 38, 74, -300), (s * 40, 66, -250), (s * 34, 40, -190), (s * 26, 18, -150)], 12)
        pz(f'manguera_cuello_{"d" if s > 0 else "i"}', 'manguera', tubo(P, 6.5, 14), 'manguera', bisel=0.0, montaje=(s * 20, 20, 0), orden=0.46)
    P = spline([(0, -116, -300), (0, -112, -250), (0, -100, -190), (0, -86, -150)], 12)
    pz('mazo_nuca', 'mazo trenzado', tubo(P, 9.0, 18), 'trenzado', bisel=0.0, montaje=(0, -20, 0), orden=0.42)

# ---------------- cabeza: el casco ----------------
HC = np.array([0.0, -24.0, 20.0]); RC = np.array([80.0, 112.0, 98.0])                    # elipsoide del cráneo (cara exterior de las placas)
def ecs(phi, eps, extra=0.0):
    p, e = rad(phi), rad(eps); r = RC + extra
    return HC + np.array([r[0] * math.cos(e) * math.cos(p), r[1] * math.cos(e) * math.sin(p), r[2] * math.sin(e)])
def n_ecs(q): return un((q - HC) / RC ** 2)
def placa_casco(p0, p1, e0, e1, esp=6.0, base=-6.0, gap=2.4, n=7):
    dp = math.degrees(gap / 2 / 100.0); ps = np.linspace(p0 + dp, p1 - dp, n); es = np.linspace(e0 + dp, e1 - dp, n)
    fuera = np.array([ecs(p, e, base + esp) for p in ps for e in es]); dentro = np.array([ecs(p, e, base) for p in ps for e in es])
    return Manifold.hull_points(np.r_[fuera, dentro]) - Manifold.hull_points(np.r_[dentro, HC[None]])
# cara: piezas macizas (casco convexo de puntos) sobre el cráneo: ceja en V con quilla que sobresale del visor,
# mejillas angulosas en dos, mentón oscuro con rejilla; el visor queda hundido entre la ceja y las mejillas
def domo_y(x, z, extra=0.0):
    k = 1 - (x / (RC[0] + extra)) ** 2 - ((z - HC[2]) / (RC[2] + extra)) ** 2
    return HC[1] + (RC[1] + extra) * math.sqrt(max(k, 0.0))
def ceja_z(x): return 8.0 + 0.24 * abs(x)                                                 # borde inferior de la ceja (V)
def mejilla_z(x): return -5.0 + 0.27 * abs(x)                                              # borde superior de las mejillas
def visor_z(x): return 0.5 * (ceja_z(x) + mejilla_z(x))
def espejo(P): P = np.asarray(P, float); return np.r_[P, P[P[:, 0] > 0.01] * [-1, 1, 1]]
def casco():
    # ceja (hueso): pesada, cae hacia el centro sobre el visor; la quilla al frente; arriba deja ver el cráneo oscuro
    LAB = [(0, 118), (20, 108), (40, 92), (58, 70)]                                          # planta del labio (x, y)
    pts = []
    for x, y in LAB:
        zl = ceja_z(x); pts += [(x, y, zl), (x, domo_y(x, zl) - 4, zl - 1)]
        for z in (28.0 - 0.05 * x, 46.0 - 0.1 * x):
            y0 = domo_y(x, z); f = (46.0 - z) / (46.0 - zl); pts += [(x, y0 + 5 + (y - y0 - 5) * f * 0.85, z), (x, y0 - 4, z)]
    frente = Manifold.hull_points(espejo(pts)) - caja((-200, -300, -300), (200, 300, ceja_z(0) - 0.01))
    PIEZAS_M['mascara_frente'] = frente
    pz('mascara_frente', 'ceja', frente, 'pintura_hueso', 'cabeza', bisel=1.2, seg=3, montaje=(0, 30, 24), orden=0.84)
    # pico de la máscara (hueso): mejillas angostas en dos niveles, quilla en la junta del centro; ranuras en las bajas
    for s, nom in ((1, 'd'), (-1, 'i')):
        alta = [(2, 114, mejilla_z(2)), (22, 104, mejilla_z(22)), (40, 88, mejilla_z(40)), (52, 70, mejilla_z(52)), (2, 110, -34), (22, 99, -33), (38, 84, -30), (47, 66, -26)]
        baja = [(3, 107, -39), (22, 96, -38), (38, 80, -35), (46, 62, -31), (3, 98, -74), (18, 89, -73), (28, 76, -68), (34, 60, -60)]
        for k, P in enumerate((alta, baja)):
            P = np.array(P, float) * [s, 1, 1]; mj = Manifold.hull_points(np.r_[P, P - [0, 18, 0]])
            if k == 1:
                for j in range(3): mj = mj - orientar(caja((-7, -1.2, -40), (7, 1.2, 40)), (s * 26, 84, -47 - j * 6.5), (s * 0.55, 0.83, 0))
            PIEZAS_M[f'mejilla_{k}_{nom}'] = mj
            pz(f'mejilla_{k}_{nom}', 'placa del pico', mj, 'pintura_hueso', 'cabeza', bisel=1.2, seg=3, montaje=(s * 26, 24, -6 - k * 10), orden=0.83)
        # articulación de la mandíbula: disco con tapa, cilindro hidráulico hacia el pico, bloque de ventilación
        aj = np.array([s * 58, -4.0, -46.0])
        pz(f'articulacion_{nom}', 'articulación de la mandíbula', orientar(torno([(0, 0), (19, 0), (20, 3), (20, 11), (16, 14), (0, 14)], 8), aj, (s, 0, 0)), 'pintura_titanio_b', 'cabeza', bisel=0.6, seg=3, montaje=(s * 30, 0, 0), orden=0.8)
        pz(f'articulacion_{nom}_tapa', 'tapa', orientar(torno([(0, 14), (9, 14), (9, 18), (0, 18)], 24), aj, (s, 0, 0)), 'cromo', 'cabeza', bisel=0.2, montaje=(s * 34, 0, 0), orden=0.86)
        a = np.array([s * 54, 8.0, -24.0]); b = np.array([s * 42, 50.0, -64.0]); d = b - a; L = np.linalg.norm(d); u = d / L
        pz(f'cilindro_mandibula_{nom}', 'cilindro de la mandíbula', orientar(torno([(0, 0), (6, 0), (6, L * 0.55), (0, L * 0.55)], 24), a, u), 'acero_negro', 'cabeza', bisel=0.3, montaje=(s * 20, 0, 0), orden=0.7)
        pz(f'vastago_mandibula_{nom}', 'vástago cromado', orientar(torno([(0, L * 0.55), (2.6, L * 0.55), (2.6, L), (0, L)], 16), a, u), 'cromo', 'cabeza', bisel=0.0, montaje=(s * 20, 0, 0), orden=0.71)
        ve = Manifold.hull_points(np.array([(48, 40, 4), (64, 10, 6), (46, 34, -20), (62, 6, -22), (40, 30, 4), (56, 0, 6), (40, 26, -20), (54, -2, -22)], float) * [s, 1, 1])
        for j in range(4): ve = ve - orientar(caja((-14, -1.0, -3), (14, 1.0, 30)), (s * 58, 24, -18 + j * 5.5), (s * 0.85, 0.5, 0))
        pz(f'ventila_{nom}', 'ventilación lateral', ve, 'acero_negro', 'cabeza', bisel=0.4, montaje=(s * 24, 10, 0), orden=0.75)
    for pieza, (x, z) in (('mascara_frente', (44, 30)), ('mascara_frente', (-44, 30)), ('mejilla_0_d', (36, -20)), ('mejilla_0_i', (-36, -20))):
        h = impacto(PIEZAS_M[pieza], (x, 300, z), (0, -1, 0))
        if h is not None: pz(f'tornillo_{pieza}_{"d" if x > 0 else "i"}', 'tornillo allen M4', orientar(tornillo_allen(4, 8), h[0], h[1]), 'tornillo', 'cabeza', bisel=0.1, montaje=tuple(h[1] * 20), orden=0.97, giro=3)
    # mentón (oscuro) con rejilla de cinco ranuras
    MT = espejo([(0, 98, -78), (18, 92, -77), (0, 86, -110), (20, 76, -108), (0, 72, -132), (12, 62, -135)])
    menton = Manifold.hull_points(np.r_[MT, MT - [0, 20, 0]])
    for k in range(5): menton = menton - caja((-14.6 + k * 6.6, 70, -110), (-11.8 + k * 6.6, 200, -86))
    pz('menton', 'mentón con rejilla', menton, 'pintura_titanio_b', 'cabeza', bisel=1.0, seg=3, montaje=(0, 26, -24), orden=0.82)
    # visor: hueco oscuro detrás, banda de luz en V, iris hexagrama (ojo derecho) y pupila (izquierdo)
    luz = None
    xs = np.linspace(-58, 58, 13)
    for a, b in zip(xs[:-1], xs[1:]):
        q = []
        for x in (a, b):
            zc = visor_z(x); y = domo_y(x, zc) + 2.5; h = 2.6 - 0.006 * abs(x)
            q += [(x, y, zc - h), (x, y, zc + h), (x, y - 2, zc - h), (x, y - 2, zc + h)]
        h_ = Manifold.hull_points(np.array(q)); luz = h_ if luz is None else luz + h_
    pz('visor', 'luz del visor', luz, 'luz_ambar', 'cabeza', bisel=0.0, montaje=(0, 18, 0), orden=0.6)
    fondo = None
    for a, b in zip(xs[:-1], xs[1:]):
        q = []
        for x in (a, b):
            y = domo_y(x, visor_z(x)) + 0.5; q += [(x, y, mejilla_z(x) - 3), (x, y, ceja_z(x) + 3), (x, y - 5, mejilla_z(x) - 3), (x, y - 5, ceja_z(x) + 3)]
        h_ = Manifold.hull_points(np.array(q)); fondo = h_ if fondo is None else fondo + h_
    pz('visor_fondo', 'fondo del visor', fondo, 'acero_negro', 'cabeza', bisel=0.0, montaje=(0, 14, 0), orden=0.55)
    tri = lambda r, a0: poly([(r * math.cos(a0 + k * 2 * math.pi / 3), r * math.sin(a0 + k * 2 * math.pi / 3)) for k in range(3)])
    hexa = (tri(4.8, math.pi / 2) - tri(3.8, math.pi / 2)) + (tri(4.8, -math.pi / 2) - tri(3.8, -math.pi / 2)) + (circ(5.5, n=48) - circ(4.9, n=48))
    for s, x in ((1, 30.0), (-1, -30.0)):
        y = domo_y(x, visor_z(x)) + 2.9
        if s > 0: pz('ojo_hex', 'iris hexagrama', en_z(hexa, 0, 0.8).transform(np.array([[1, 0, 0, x], [0, 0, 1, y], [0, 1, 0, visor_z(x)]], float)), 'luz_emisor', 'cabeza', bisel=0.0, montaje=(0, 20, 0), orden=0.61)
        else: pz('ojo_lente_luz', 'pupila', Manifold.cylinder(0.8, 3.0, 3.0, 24).rotate((-90, 0, 0)).translate((x, y, visor_z(x))), 'luz_emisor', 'cabeza', bisel=0.0, montaje=(0, 20, 0), orden=0.61)
    # bloque de la mandíbula (oscuro, detrás de mejillas y mentón)
    jb = espejo([(0, 80, -40), (0, 80, -76), (0, 66, -118), (0, 50, -130), (40, 70, -40), (44, 62, -72), (56, 46, -60), (70, 20, -40), (66, 0, -80), (40, 20, -116),
                 (52, -50, -80), (0, -80, -76), (0, -10, -124), (60, 20, -10)])
    pz('mandibula', 'bloque de la mandíbula', Manifold.hull_points(jb), 'anodizado', 'cabeza', bisel=0.8, montaje=(0, 0, -30), orden=0.2)
    pz('craneo', 'cráneo', Manifold.sphere(1.0, 96).scale(tuple(RC - 6)).translate(tuple(HC)), 'anodizado', 'cabeza', bisel=0.0, montaje=(0, -20, 0), orden=0.1)
    # placas del cráneo: corona hueso, sienes, nuca, occipital y quijadas oscuras
    PC = [('corona_d', -88, 88, 46, 89, 'pintura_b'), ('corona_i', 92, 268, 46, 89, 'pintura_b'),
          ('sien_d', -50, 42, -30, 44, 'pintura_b'), ('sien_i', 138, 230, -30, 44, 'pintura_b'), ('frontal', 44, 136, 16, 44, 'pintura_titanio_b'),
          ('nuca_d', 272, 310, -30, 44, 'pintura_titanio_b'), ('nuca_i', 230, 268, -30, 44, 'pintura_titanio_b'),
          ('occipital', 226, 314, -60, -34, 'pintura_b'), ('quijada_d', -50, 40, -62, -34, 'pintura_titanio_b'), ('quijada_i', 140, 230, -62, -34, 'pintura_titanio_b')]
    for nom, p0, p1, e0, e1, m_ in PC:
        pl = placa_casco(p0, p1, e0, e1); PIEZAS_M['casco_' + nom] = pl
        pz('placa_' + nom, 'placa del casco', pl, m_, 'cabeza', bisel=1.0, seg=3, montaje=tuple((ecs((p0 + p1) / 2, (e0 + e1) / 2) - HC) / 3), orden=0.78)
    sag = lambda a, ex=0.0: HC + np.array([0, (RC[1] + ex) * math.cos(a), (RC[2] + ex) * math.sin(a)])  # arco sagital (a en rad)
    for k, (a0, a1) in enumerate(((52, 68), (71, 87), (90, 106), (109, 125), (128, 144), (147, 160))):
        a0, a1 = math.radians(a0), math.radians(a1); h = 9 + 2.2 * k; atras = un(sag(a1) - sag(a0))
        q0, q1 = sag(a0, -1), sag(a1, -1); n0, n1 = un(q0 - HC), un(q1 - HC)
        aleta = Manifold.hull_points(np.array([q0 + (-6, 0, 0), q0 + (6, 0, 0), q1 + (-6, 0, 0), q1 + (6, 0, 0),
                                               q0 + n0 * h * 0.55 + (-2, 0, 0), q0 + n0 * h * 0.55 + (2, 0, 0), q1 + n1 * h + atras * 6 + (-1.6, 0, 0), q1 + n1 * h + atras * 6 + (1.6, 0, 0)]))
        pz(f'cresta_{k}', 'aleta de la cresta', aleta, 'pintura_titanio_b', 'cabeza', bisel=0.6, seg=3, montaje=tuple(n1 * 40), orden=0.86 + k * 0.002)
    # sensor redondo a la derecha (aletas y anillo de luz) con antena; óptica lateral a la izquierda
    so = np.array([74.0, -32.0, 2.0])
    sen = orientar(torno([(0, 0), (31, 0), (33, 4), (33, 13), (27, 17), (0, 17)], 8), so, (1, 0, 0))
    for k in range(6): sen = sen + orientar(caja((-1.6, 17, 12), (1.6, 32, 19)).rotate((0, 0, k * 60 + 30)), so, (1, 0, 0))
    pz('sensor', 'sensor lateral', sen, 'pintura_titanio_b', 'cabeza', bisel=0.8, seg=3, montaje=(40, 0, 0), orden=0.85)
    pz('sensor_tapa', 'tapa del sensor', orientar(torno([(0, 17), (16, 17), (16, 21), (12, 23), (0, 23)], 32), so, (1, 0, 0)), 'acero_negro', 'cabeza', bisel=0.3, montaje=(46, 0, 0), orden=0.87)
    pz('sensor_luz', 'anillo de luz', orientar(torno([(18, 17.1), (24, 17.1), (24, 17.9), (18, 17.9)], 48), so, (1, 0, 0)), 'luz_ambar', 'cabeza', bisel=0.0, montaje=(44, 0, 0), orden=0.86)
    pz('antena', 'antena', cil(2.4, so + (14, -20, 20), so + (24, -86, 96), 16), 'acero_negro', 'cabeza', bisel=0.0, montaje=(30, -10, 30), orden=0.88)
    pz('antena_punta', 'punta de la antena', Manifold.sphere(3.6, 16).translate(tuple(so + (24, -86, 96))), 'cromo', 'cabeza', bisel=0.0, montaje=(30, -10, 30), orden=0.89)
    oo = np.array([-78.0, -6.0, 30.0])
    pz('optica_base', 'base de la óptica', Manifold.hull_points(np.array([oo + (6, -30, -12), oo + (6, -30, 12), oo + (6, 14, -12), oo + (6, 14, 12), oo + (-6, -24, -9), oo + (-6, -24, 9), oo + (-6, 10, -9), oo + (-6, 10, 9)])),
       'pintura_titanio_b', 'cabeza', bisel=0.6, seg=3, montaje=(-30, 0, 0), orden=0.85)
    barril = torno([(0, 0), (10, 0), (11, 3), (11, 30), (9.5, 34), (9.5, 44), (0, 44)], 48)
    for k in range(4): barril = barril - torno([(10.4, 6 + k * 5), (11.5, 6 + k * 5), (11.5, 8 + k * 5), (10.4, 8 + k * 5)], 48)
    pz('optica_barril', 'barril de la óptica', orientar(barril, oo + (-10, -6, 0), (0, 1, 0)), 'acero_negro', 'cabeza', bisel=0.3, montaje=(-30, 20, 0), orden=0.86)
    pz('optica_lente', 'lente', orientar(torno([(0, 43.5), (8.2, 43.5), (7.2, 45.5), (0, 46.5)], 48), oo + (-10, -6, 0), (0, 1, 0)), 'luz_ambar', 'cabeza', bisel=0.0, montaje=(-30, 24, 0), orden=0.87)
    # nuca: dos enchufes de los mazos del techo y las rastas de cable con casquillos
    for j, ph in enumerate((248, 292)):
        q = ecs(ph, 30, 1.0); n = n_ecs(q)
        en = torno([(0, -12), (8.5, -12), (8.5, -2), (11, 0), (11, 5), (9, 7), (6.5, 7), (6.5, 2), (0, 2)], 32)
        pz(f'enchufe_nuca_{j}', 'enchufe del mazo', orientar(en, q, n), 'cromo', 'cabeza', bisel=0.25, montaje=tuple(n * 24), orden=0.83)
        ANCLAS.append([list(np.round(q + n * 5, 1)), list(np.round(un(n * 0.4 + np.array([0, 0, 1.0])), 3)), 4.5, 'nuca'])
    rastas = [(214, -18), (232, -20), (250, -22), (290, -22), (308, -20), (326, -18), (222, 2), (242, 6), (298, 6), (318, 2), (236, -44), (304, -44)]
    for k, (ph, ep) in enumerate(rastas):
        q = ecs(ph, ep, 0.5); n = n_ecs(q); s = 1.0 if q[0] > 0 else -1.0
        # rígidas y cortas: caen hacia atrás por encima del yugo y la mochila, así la cabeza puede girar (web: ±18°) sin meterlas en la espalda
        xe = s * min(150, 96 + abs(q[0]) * 0.7 + (k % 3) * 10); ye = -232 - (k % 2) * 10; ze = -186 - (k % 4) * 12 - (10 if ep < -30 else 0)
        P = spline([q - n * 4, q + n * 24, q + n * 50 + (s * 8, -6, -30), (xe * 0.8, ye + 18, (q[2] + ze) * 0.5 - 8), (xe, ye, ze)], 14)
        r = 6.4 if k % 3 else 5.2
        pz(f'rasta_{k}', 'rasta de cable', tubo(P, r, 12), 'cable_negro' if k % 4 else 'trenzado', 'cabeza', bisel=0.0, montaje=tuple(n * 30), orden=0.9)
        pz(f'rasta_{k}_enchufe', 'enchufe de la rasta', orientar(torno([(0, -6), (r + 3.2, -6), (r + 3.2, 4), (r + 1.6, 7), (0, 7)], 24), q, n), 'aluminio_oscuro', 'cabeza', bisel=0.3, montaje=tuple(n * 26), orden=0.88)
        for j, (f, L, mt) in enumerate(((0.3, 9, 'cromo'), (0.56, 24, 'funda_ambar' if k % 3 != 1 else 'aluminio_oscuro'), (0.995, 14, 'cromo'))):
            c, t = a_lo_largo(P, f); c = c - t * (L if f > 0.99 else L / 2)
            pz(f'rasta_{k}_casquillo_{j}', 'casquillo', orientar(torno([(0, 0), (r + 1.6, 0), (r + 1.9, 1.5), (r + 1.9, L - 1.5), (r + 1.6, L), (0, L)], 24), c, t), mt, 'cabeza', bisel=0.0, montaje=tuple(n * 30), orden=0.92)
    pz('cuello_anillo', 'anillo del cuello', torno([(30, 0), (56, 0), (58, 6), (56, 14), (30, 14)], 8).rotate((0, 0, 22.5)).translate((CUELLO[0], CUELLO[1], -146)), 'aluminio_oscuro', 'cabeza', bisel=0.6, montaje=(0, 0, -20), orden=0.2)

ANCLAS = []; NUC = {}

# ---------------- blindaje de los brazos (sobre el módulo de g18, en los marcos de cada copia) ----------------
def manga(th0, th1, y0, y1, r0, r1, esp, cx=0.0, cz=0.0, nt=6, ny=4, p=2.2, gap=2.0):
    """placa facetada alrededor del eje y del marco: θ desde +x (medial) hacia +z (frente); r0, r1 = (rx, rz) adentro en y0, y1"""
    def rad_(th, rx, rz): c, s = abs(math.cos(th)), abs(math.sin(th)); return 1.0 / ((c / rx) ** p + (s / rz) ** p) ** (1 / p)
    dentro, fuera = [], []
    for y in np.linspace(y0, y1, ny):
        f = (y - y0) / (y1 - y0); rx = r0[0] + (r1[0] - r0[0]) * f; rz = r0[1] + (r1[1] - r0[1]) * f; dg = math.degrees(gap / 2 / rx)
        for th in np.radians(np.linspace(th0 + dg, th1 - dg, nt)):
            r = rad_(th, rx, rz); u = np.array([math.cos(th), 0, math.sin(th)])
            dentro.append(np.array([cx, y, cz]) + u * r); fuera.append(np.array([cx, y, cz]) + u * (r + esp))
    eje = np.array([[cx, y0 - 5, cz], [cx, y1 + 5, cz]])
    return Manifold.hull_points(np.array(fuera + dentro)) - Manifold.hull_points(np.r_[np.array(dentro), eje])
def blindaje_brazos():
    """brazales del húmero (frente, lado, atrás), del antebrazo (lado y medial) y guardas del hombro delante y detrás de
    los motores; el mismo sólido en las dos copias (la derecha la refleja su raíz)"""
    BR = [('brazal_frontal', 'brazo', 52, 136, 98, 272, (70, 56), (60, 50), 7, 'pintura_b'), ('brazal_lateral', 'brazo', 140, 220, 98, 272, (70, 56), (60, 50), 8, 'pintura_titanio_b'),
          ('brazal_posterior', 'brazo', 224, 300, 98, 272, (70, 56), (60, 50), 7, 'pintura_b'),
          ('antebrazal_lateral', 'antebrazo', 150, 240, 70, 246, (48, 50), (40, 40), 7, 'pintura_b'), ('antebrazal_medial', 'antebrazo', -60, 30, 70, 246, (48, 50), (40, 40), 7, 'pintura_titanio_b')]
    for nom, marco, t0, t1, y0, y1, r0, r1, e, m_ in BR:
        M = manga(t0, t1, y0, y1, r0, r1, e, cx=-4.0 if marco == 'brazo' else 0.0, cz=2.0 if marco == 'brazo' else 2.0)
        th = math.radians((t0 + t1) / 2); mo = (math.cos(th) * 40, 0, math.sin(th) * 40)
        for lado in ('i', 'd'): pz(f'{nom}_{lado}', 'brazal', M, m_, f'{marco}_{lado}', bisel=1.0, seg=3, montaje=mo, orden=0.72, seccion='brazo')
    for nom, y_, sg in (('guarda_hombro_frente', 68.0, 1), ('guarda_hombro_atras', -68.0, -1)):
        P = np.array([(-118, y_, 26), (-48, y_, 26), (-118, y_, -52), (-48, y_, -42), (-116, y_ + sg * 16, 12), (-62, y_ + sg * 18, 12),
                      (-114, y_ + sg * 14, -40), (-62, y_ + sg * 16, -32)], float)
        M = Manifold.hull_points(P)
        for lado in ('i', 'd'): pz(f'{nom}_{lado}', 'guarda del hombro', M, 'pintura_b', f'hombro_{lado}', bisel=1.2, seg=3, montaje=(0, sg * 40, 0), orden=0.76, seccion='hombro')

def calcos():
    """estarcidos: 05 y NPX-G05 en el yugo, Δ y código de barras en los pectorales, franjas en la hebilla, G05 en el casco"""
    for s, txt, alto in ((1, '05', 34), (-1, 'G05', 20)):
        M = PIEZAS_M[f'yugo_0_{"d" if s > 0 else "i"}']; O = np.array([s * 134, 80, -226]); N = un((0, 0.62, 0.78)); U = (-1, 0, 0.42) if s > 0 else (-1, 0, -0.42)
        calco(f'calco_yugo_{"d" if s > 0 else "i"}', *texto(txt, alto), M, O, U, N, 'calco_blanco')
    p = env(60, -360, 12); n = normal_env(60, -360); t = un(np.cross([0, 0, 1], n))
    calco('calco_delta', *texto('Δ', 30), PIEZAS_M['pectoral_d'], p, t, n, 'calco_naranja')
    p = env(120, -350, 14); n = normal_env(120, -350); t = un(np.cross([0, 0, 1], n))
    calco('calco_npx', *texto('NPX', 13), PIEZAS_M['pectoral_i'], p, t, n, 'calco_blanco')
    p = env(120, -380, 14)
    calco('calco_barras', *barras([2, 1, 1, 1, 3, 1, 1, 2, 1, 1, 2, 3, 1, 1, 1, 2, 1, 1, 3, 1, 2, 1, 1], 12), PIEZAS_M['pectoral_i'], p, t, n, 'calco_blanco')
    p = env(90, -857, 24); n = normal_env(90, -857)
    calco('calco_hebilla', *franjas2d(58, 14, 6), PIEZAS_M['hebilla'], p + (0, 0, -10), (-1, 0, 0), n, 'calco_amarillo')
    calco('calco_ceja', *texto('Δ', 11), PIEZAS_M['mascara_frente'], np.array([0.0, 112.0, 30.0]), (-1, 0, 0), un((0, 0.8, 0.6)), 'calco_naranja', marco='cabeza')
    q = ecs(-18, 18, 0.0); calco('calco_casco', *texto('G05', 11), PIEZAS_M['casco_sien_d'], q, (0, 1, 0), n_ecs(q), 'calco_blanco', marco='cabeza')

# ---------------- escena ----------------
def materiales_cuerpo():
    def simple(n, col, met, rug, **kw):
        m = G.mat(n); b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = tuple(col) + (1,); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rug
        for k, v in kw.items(): b.inputs[k].default_value = v
        return m, b
    simple('funda_ambar', (0.5, 0.2, 0.012), 0.0, 0.42, **{'Coat Weight': 0.3})
    # pintura hueso: la misma pintura gastada del brazo con otro tinte
    if 'pintura_hueso' not in G.MAT:
        m = bpy.data.materials['pintura_b'].copy(); m.name = 'pintura_hueso'; G.MAT['pintura_hueso'] = m
        for nd in m.node_tree.nodes:
            if nd.type == 'VECT_MATH' and nd.operation == 'SCALE' and abs(nd.inputs[0].default_value[0] - 0.017) < 1e-3: nd.inputs[0].default_value = (0.6, 0.575, 0.5)

def apendice(ruta, raiz):
    """carga los objetos del brazo y los cuelga de 'raiz'; devuelve {nombre original: objeto nuevo}"""
    with bpy.data.libraries.load(ruta, link=False) as (src, dst): nombres = list(src.objects); dst.objects = list(nombres)   # copia: Blender reemplaza la lista en su lugar
    mapa = {n: o for n, o in zip(nombres, dst.objects) if o is not None}
    col = bpy.data.collections.new('brazo_' + raiz.name); S.collection.children.link(col)
    for o in mapa.values(): col.objects.link(o)
    for o in mapa.values():                                                     # rutas de cables con los nombres nuevos
        if 'ruta' in o:
            o['ruta'] = json.dumps([[mapa[m].name if m in mapa else m, x, y, z] for m, x, y, z in json.loads(o['ruta'])])
    b = mapa['banco']; b.parent = raiz; b.location = (0, 0, -560.0)
    return mapa

def construir():
    global MARC
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    MARC = {}
    def vacio(n, padre=None, loc=(0, 0, 0)):
        e = bpy.data.objects.new(n, None); S.collection.objects.link(e)
        if padre: e.parent = MARC[padre]
        e.location = loc; MARC[n] = e; return e
    vacio('cuerpo'); vacio('torso', 'cuerpo'); vacio('cabeza', 'torso', tuple(CUELLO)); MARC['cabeza'].scale = (ESC_CABEZA,) * 3
    ri = vacio('raiz_brazo_i', 'torso', tuple(HOMBRO * [-1, 1, 1])); rd = vacio('raiz_brazo_d', 'torso', tuple(HOMBRO)); rd.scale = (-1, 1, 1)
    BI = apendice(BRAZO_BLEND, ri); BD = apendice(BRAZO_BLEND, rd)
    for o in BD.values():                                                       # en el reflejado, los textos quedarían en espejo
        if o.get('tipo') == 'calco' and not any(k in o.name for k in ('franja', 'torque')): o.hide_render = True; o.hide_viewport = True; o['espejo_oculto'] = 1
    G.MAT.update({m.name: m for m in bpy.data.materials}); G.ESTILO = 'militar'
    materiales_cuerpo()
    for k in ('hombro', 'brazo', 'antebrazo'): MARC[k + '_i'] = BI[k]; MARC[k + '_d'] = BD[k]
    torso(); cuello(); casco(); blindaje_brazos(); calcos()
    piezas = [p for p in CU if p.get('M') is not None]
    G.mallas(piezas)
    for p in CU:
        if p.get('M') is None:
            me = G.mesh_de(p['nombre'], p['V'], p['F']); me.polygons.foreach_set('use_smooth', np.full(len(p['F']), not p.get('plano'), bool)); me.materials.append(G.mat(p['mat'])); G.MALLAS[p['nombre']] = me
        if p['nombre'] not in G.MALLAS: continue
        try: ob = bpy.data.objects.new(p['nombre'], G.MALLAS[p['nombre']])
        except MemoryError: ob = bpy.data.objects.new(p['nombre'] + '~', G.MALLAS[p['nombre']]); ob.name = p['nombre']
        S.collection.objects.link(ob); ob.parent = MARC[p['marco']]
        ob['tipo'] = p['tipo']; ob['material'] = p['mat']; ob['orden'] = p['orden']; ob['giro'] = p['giro']; ob['montaje'] = p['montaje']; ob['dedo'] = p['seccion']
    # mazos del techo (espalda y nuca) y mazos de cables que caen de la cintura
    vacio('techo', 'cuerpo', (0, -120, 1400))
    def cable(nombre, ruta, r, mat_, lados=16, muestras=120, tipo='mazo trenzado', seccion='to'):
        me = bpy.data.meshes.new(nombre); ob = bpy.data.objects.new(nombre, me); S.collection.objects.link(ob)
        ob['ruta'] = json.dumps(ruta); ob['seccion'] = [r, r]; ob['lados'] = lados; ob['muestras'] = muestras; ob['tipo'] = tipo; ob['orden'] = 0.6; ob['ref'] = [0, 0, 1]; ob['dedo'] = seccion
        me.materials.append(G.mat(mat_))
    for i, (p, d, r, tipo) in enumerate(ANCLAS):
        marco = 'cabeza' if tipo == 'nuca' else 'torso'; d = np.array(d)
        for j, off in enumerate(((0, 0, 0), (7, 0, 5), (-7, 0, 5))):
            pj = np.array(p) + np.array(off) * (0.8 if tipo == 'nuca' else 1.0); p0 = (pj - CUELLO) / ESC_CABEZA if marco == 'cabeza' else pj
            q = pj + d * 140; arriba = np.array([pj[0] * 0.35 + off[0] * 3, (-110 if tipo == 'nuca' else -250) + (i % 3 - 1) * 30 + j * 12, 1500])
            cable(f'mazo_techo_{i}_{j}', [[marco, *p0], [marco, *(p0 + d * 40)], ['cuerpo' if marco == 'torso' else 'torso', *q], ['cuerpo', *(q * 0.5 + arriba * 0.5 + np.array([0, 0, 140]))], ['cuerpo', *arriba]],
                  r * (1.25 if j == 0 else 0.9), 'trenzado' if j == 0 else ('cable_negro' if j == 1 else 'manguera'), muestras=160, seccion='cb' if marco == 'cabeza' else 'to')
    for g, tq in enumerate((18, 62, 118, 162, 232, 308)):                       # seis mazos de cinco cables, con una funda
        c = env(tq, -884, -10); n = normal_env(tq, -884); t = un(np.cross([0, 0, 1], n))
        for j, o_ in enumerate((-14, -7, 0, 7, 14)):
            p = c + t * o_ + n * (abs(o_) * -0.3); q = p + n * (18 + j % 2 * 6)
            mt = ['cable_negro', 'trenzado', 'cable_negro', 'manguera', 'cable_amarillo' if g % 2 == 0 else 'cable_negro'][j]
            cable(f'cable_cintura_{g}_{j}', [['torso', *p], ['torso', *(q + np.array([0, 0, -50]))], ['torso', *(q * [1.04, 1.04, 1] + np.array([0, 0, -320 - g * 25]))], ['torso', *(q * [1.08, 1.08, 1] + np.array([0, 0, -1400]))]],
                  4.6 + (j % 3) * 1.0, mt, lados=12, muestras=80, tipo='cable', seccion='to')
    S['espejo'] = -1.0
    return BI, BD

# ---------------- poses ----------------
DEDOS = ['i_', 'm_', 'a_', 'e_', 'p_']
ABD0 = {'i_': 7, 'm_': 1, 'a_': -4, 'e_': -10, 'p_': 6}
MANO = {
    'relajada': {'i_': (14, 24, 14, -2), 'm_': (18, 30, 18, 0), 'a_': (22, 36, 20, 2), 'e_': (28, 42, 24, 4), 'p_': (16, 22, 16, -4)},
    'semi': {'i_': (36, 50, 30, -2), 'm_': (40, 56, 32, 0), 'a_': (44, 60, 34, 2), 'e_': (48, 64, 36, 4), 'p_': (22, 26, 18, -8)},
    'puno': {'i_': (82, 96, 62, -5), 'm_': (84, 98, 62, -1), 'a_': (86, 98, 62, 3), 'e_': (88, 96, 60, 8), 'p_': (40, 46, 44, -14)},
}
POSES = {   # por brazo: hombro_x, rotación del húmero, codo, pronación, muñeca x, muñeca z, mano
    'cuelga': ((-86, 0, 22, -84, 6, 0, 'semi'), (-86, 0, 22, -84, 6, 0, 'semi')),
    'ofrece': ((-68, -6, 84, 180, -14, 0, 'relajada'), (-68, -6, 84, 180, -14, 0, 'relajada')),
    'guardia': ((-66, 0, 104, -84, 8, 0, 'puno'), (-74, 0, 96, -84, 6, 0, 'puno')),
    'canon': ((-8, 0, 8, 0, 78, 0, 'semi'), (-80, 0, 30, -80, 0, 0, 'semi')),
}
def poner_brazo(L, v):
    hx, hb, co, an, mx, mz, mano = v
    L['hombro_x'].rotation_euler = (rad(hx), 0, 0); L['brazo'].rotation_euler = (0, rad(hb), 0); L['codo'].rotation_euler = (rad(co), 0, 0)
    L['antebrazo'].rotation_euler = (0, rad(an), 0); L['muneca_x'].rotation_euler = (rad(mx), 0, 0); L['muneca_z'].rotation_euler = (0, 0, rad(mz))
    for d in DEDOS:
        mcp, pip, dip, abd = MANO[mano][d]
        L[d + 'yugo'].rotation_euler = (0, 0, rad(-1.0 * (ABD0[d] + abd))); L[d + 'p1'].rotation_euler = (rad(-mcp), 0, 0)
        L[d + 'p2'].rotation_euler = (rad(-pip), 0, 0); L[d + 'p3'].rotation_euler = (rad(-dip), 0, 0)

if __name__ == '__main__':
    BI, BD = construir()
    POSE = os.environ.get('POSE_CUERPO', 'cuelga')
    poner_brazo(BI, POSES[POSE][0]); poner_brazo(BD, POSES[POSE][1])
    G.rehacer_cables(primera=True)
    n_brazo = len([o for o in bpy.data.objects if o.type == 'MESH' and ('montaje' in o or 'ruta' in o) and o.users_collection and o.users_collection[0].name.startswith('brazo_')])
    total = len([o for o in bpy.data.objects if o.type == 'MESH' and ('montaje' in o or 'ruta' in o)])
    def tres(a_):                                                              # cada enchufe lleva tres cables (como en la escena)
        p_, d_, r_, t_ = a_; k_ = 0.8 if t_ == 'nuca' else 1.0
        return [[list(np.round(np.array(p_) + np.array(o_) * k_, 1)), d_, round(r_ * f_, 2), t_] for o_, f_ in (((0, 0, 0), 1.25), ((7, 0, 5), 0.9), ((-7, 0, 5), 0.9))]
    info = dict(piezas=total, cuerpo=total - n_brazo, brazos=n_brazo, anclas=[b_ for a_ in ANCLAS for b_ in tres(a_)], hombro=list(HOMBRO), cuello=list(CUELLO), nucleo=[0.0, NUC['y'], NUCLEO[2]],
                ojos=dict(hex=[30.0, domo_y(30, visor_z(30)) + 3, visor_z(30)], otro=[-30.0, domo_y(30, visor_z(30)) + 3, visor_z(30)]), poses=POSES, pose=POSE)
    json.dump(info, open(os.path.splitext(OUT)[0] + '.json', 'w'), indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    print('OK', total, 'piezas (brazos', n_brazo, ')')
