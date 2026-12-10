"""GENOS · 21: el cuerpo completo en estilo militar — torso, cuello y cabeza a nivel de película, con los dos brazos de
g18 montados en los hombros (el derecho es el izquierdo reflejado). Cuelga de mazos de cables que le salen de la
espalda y de la nuca, y de la cintura le caen cables, como en su cuarto.
- Torso: envolvente de secciones superelípticas (ancho, frente y espalda por altura). Las placas son parches de esa
  envolvente (θ, z): una grilla de puntos afuera y la misma sobre la envolvente; su casco convexo menos el cono hacia el
  eje deja una cáscara facetada con cantos radiales. Pectorales, esternón, bandas abdominales en columnas, flancos,
  escápulas con los enchufes de los mazos, lumbares, collar y anillo de cintura. Abajo, un casco interior oscuro; entre
  las juntas, costuras de luz ámbar. Columna de vértebras con discos, costillas y músculos a la vista en los flancos,
  mamparos de los hombros donde atornillan los brazos, el núcleo hexagrama con bisel, vidrio, compuertas y la brasa.
- Cuello: vértebras cervicales, cuatro cilindros, mazos y una gola de anillos facetados.
- Cabeza: la media cara sintética derecha (el campo de la cara de g1, malla canónica de MediaPipe, ×1,4) con el ojo
  hexagrama; el resto es máquina: cráneo interior oscuro con estrías, placas del cráneo (parches de un elipsoide),
  cresta, sien, nuca con enchufes, ojo lente con anillos, órbita y luz, barra del pómulo, mandíbula blindada con servo y
  cilindro, dientes, módulo de oído con aletas.
Ejes: x derecha, y adelante, z arriba, mm; los ojos en z = 0 (como la v3, así la web lo cuelga igual).
uso: SIN_BANCO=1 python g18_brazo.py brazo_cuerpo.blend; python g21_cuerpo.py brazo_cuerpo.blend SALIDA.blend"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from mathutils import Vector, Matrix
from manifold3d import Manifold, CrossSection
import g12_menique as G
from g12_menique import circ, rect, poly, hull, en_x, en_y, en_z, torno, orientar, caja, cil, tornillo_allen, tornillo_boton, arandela
rad = math.radians
S = bpy.context.scene
BRAZO_BLEND, OUT = sys.argv[-2], sys.argv[-1]

HOMBRO = np.array([290.0, -20.0, -400.0])        # centro del hombro derecho (el izquierdo: x negativo)
CUELLO = np.array([0.0, -45.0, -215.0])         # pivote de la cabeza
NUCLEO = np.array([0.0, 0.0, -520.0])           # altura del núcleo (y sale de la envolvente)
ESC_CARA = 1.4
ESC_CABEZA = 1.12                               # la cabeza entera (marco) un poco más grande que el resto del cuerpo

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

# ---------------- envolvente del torso ----------------
ZT = [-290, -330, -380, -440, -500, -560, -620, -700, -780, -860, -905]
AX = [98, 140, 170, 182, 190, 178, 152, 136, 128, 124, 122]
BF = [62, 104, 136, 152, 152, 136, 120, 110, 104, 100, 98]
BB = [80, 104, 120, 128, 126, 118, 108, 102, 98, 98, 98]
P_SE = 2.4
def radio(th, z, extra=0.0):
    a = np.interp(-z, [-v for v in ZT], AX); b = np.interp(-z, [-v for v in ZT], BF if math.sin(th) >= 0 else BB)
    c, s = abs(math.cos(th)), abs(math.sin(th))
    r = 1.0 / ((c / a) ** P_SE + (s / b) ** P_SE) ** (1 / P_SE)
    return r + extra
def env(th_deg, z, extra=0.0):
    th = rad(th_deg); r = radio(th, z, extra); return np.array([r * math.cos(th), r * math.sin(th), z])
def normal_env(th_deg, z):
    e = 0.5; p = env(th_deg, z); a = env(th_deg + e, z) - env(th_deg - e, z); b = env(th_deg, z + 2) - env(th_deg, z - 2)
    n = np.cross(a, b); n /= np.linalg.norm(n)
    return n if np.dot(n, [p[0], p[1], 0]) > 0 else -n
def parche(t0, t1, z0, z1, esp=5.0, sobre=1.0, nt=4, nz=3, gap=2.0):
    """placa facetada sobre la envolvente: θ en grados (0 = +x, 90 = frente), z de abajo hacia arriba"""
    rm = radio(rad((t0 + t1) / 2), (z0 + z1) / 2); dg = math.degrees(gap / 2 / rm)
    ts = np.linspace(t0 + dg, t1 - dg, nt); zs = np.linspace(z0 + gap / 2, z1 - gap / 2, nz)
    fuera = np.array([env(t, z, sobre + esp) for t in ts for z in zs]); dentro = np.array([env(t, z, sobre) for t in ts for z in zs])
    eje = np.array([[0, 0, zs[0] - 5], [0, 0, zs[-1] + 5]])
    return Manifold.hull_points(np.r_[fuera, dentro]) - Manifold.hull_points(np.r_[dentro, eje])
def tornillos_parche(nombre, t0, t1, z0, z1, esp=5.0, sobre=1.0, d=4.0, marco='torso', orden=0.96, m=0.18):
    for k, (t, z) in enumerate(((t0 + (t1 - t0) * m, z0 + (z1 - z0) * m), (t1 - (t1 - t0) * m, z0 + (z1 - z0) * m), (t0 + (t1 - t0) * m, z1 - (z1 - z0) * m), (t1 - (t1 - t0) * m, z1 - (z1 - z0) * m))):
        n = normal_env(t, z); p = env(t, z, sobre + esp)
        pz(f'{nombre}_tornillo_{k}', f'tornillo avellanado M{d:g}', orientar(G.tornillo_avellanado(d, d * 2), p, n), 'tornillo', marco, bisel=0.1, montaje=tuple(n * 12), orden=orden, giro=4)

def interior_torso():
    """casco interior oscuro bajo las placas (15 mm adentro), por tramos convexos"""
    secc = lambda z: np.array([env(t, z, -15.0) for t in np.linspace(0, 360, 48, endpoint=False)])
    M = None
    for z0, z1 in zip(ZT[:-1], ZT[1:]):
        h = Manifold.hull_points(np.r_[secc(z0), secc(z1)]); M = h if M is None else M + h
    return M

def torso():
    ventana = nucleo()
    pz('casco_interior', 'casco interior', interior_torso() - ventana, 'anodizado', bisel=0.8, montaje=(0, 0, -40), orden=0.05)
    # columna: vértebras con apófisis, discos y el tubo medular
    for k, z in enumerate(np.arange(-340.0, -860.0, -26.0)):
        yb = -np.interp(-z, [-v for v in ZT], BB) + 12
        v = torno([(0, -7), (17, -7), (19, -4), (19, 4), (17, 7), (0, 7)], 6).translate((0, yb + 8, z))
        v = v + Manifold.hull_points(np.array([(-5, yb + 4, z - 6), (5, yb + 4, z - 6), (-5, yb + 4, z + 6), (5, yb + 4, z + 6), (-2.5, yb - 16, z - 9), (2.5, yb - 16, z - 9), (0, yb - 18, z - 4)]))
        v = v + caja((-34, yb + 4, z - 3), (34, yb + 12, z + 3))
        pz(f'vertebra_{k}', 'vértebra', v, 'aluminio', bisel=0.6, montaje=(0, -30, 0), orden=0.08 + k * 0.004)
        pz(f'disco_{k}', 'disco', torno([(0, 7), (15, 7), (15, 13), (0, 13)], 24).translate((0, yb + 8, z)), 'goma', bisel=0.3, montaje=(0, -26, 0), orden=0.09 + k * 0.004)
    # costillas: barras del espinazo al esternón, bajando hacia adelante
    for k in range(7):
        z = -392 - k * 34
        for s in (1, -1):
            th = np.linspace(272, 438, 28) if s > 0 else np.linspace(268, 102, 28)   # de la espalda al esternón por el costado
            P = np.array([env(t, z - 26 * f, -9.0) for f, t in zip(np.linspace(0, 1, 28), th)])
            pz(f'costilla_{k}_{"d" if s > 0 else "i"}', 'costilla', tubo(P, 4.2, 10), 'acero', bisel=0.0, montaje=(s * 30, 0, 0), orden=0.12 + k * 0.01)
    # músculos de los flancos (oblicuos): haces diagonales sobre el casco interior
    for s in (1, -1):
        for k in range(5):
            t0, t1 = (0 + 9 * k, 40 + 9 * k) if s > 0 else (180 - 9 * k, 140 - 9 * k)
            P = [env(t0 - s * 20, -600, -5.0), env((t0 + t1) / 2 - s * 10, -680, -3.0), env(t1, -770, -5.0)]
            pz(f'oblicuo_{"d" if s > 0 else "i"}_{k}', 'músculo artificial', tubo(spline(P, 12), 5.0, 12), 'musculo', bisel=0.0, montaje=(s * 25, 0, 0), orden=0.2)
    # mamparos de los hombros: marco cajón donde atornilla la placa de montaje del brazo
    for s in (1, -1):
        x0 = s * 140; x1 = s * 180
        mp = caja((min(x0, x1), -78, -470), (max(x0, x1), 38, -330)) - caja((min(x0, x1) - 1, -64, -456), (max(x0, x1) + 1, 24, -344))
        mp = mp - cil(46, (s * 100, HOMBRO[1], HOMBRO[2]), (s * 160, HOMBRO[1], HOMBRO[2]), 48)
        pz(f'mamparo_hombro_{"d" if s > 0 else "i"}', 'mamparo del hombro', mp, 'aluminio', bisel=0.8, montaje=(s * 40, 0, 0), orden=0.15)
    # placas
    PL = []   # (nombre, t0, t1, z0, z1, material, esp)
    PL += [('pecho_d', 22, 84, -505, -352, 'pintura_b', 6), ('pecho_i', 96, 158, -505, -352, 'pintura_b', 6),
           ('esternon', 84, 96, -440, -330, 'pintura_titanio_b', 5), ('pecho_bajo_d', 26, 68, -592, -510, 'pintura_titanio_b', 5), ('pecho_bajo_i', 112, 154, -592, -510, 'pintura_titanio_b', 5)]
    for i, (z1, z0) in enumerate(((-600, -650), (-654, -704), (-708, -758), (-762, -812))):
        m_ = 'pintura_b' if i % 2 == 0 else 'pintura_titanio_b'
        PL += [(f'abdomen_{i}_d', 46 + i * 2, 87, z0, z1, m_, 6), (f'abdomen_{i}_i', 93, 134 - i * 2, z0, z1, m_, 6)]
    PL += [('collar_d', 22, 88, -350, -296, 'pintura_titanio_b', 5), ('collar_i', 92, 158, -350, -296, 'pintura_titanio_b', 5),
           ('trapecio_d', 274, 338, -352, -296, 'pintura_b', 5), ('trapecio_i', 202, 266, -352, -296, 'pintura_b', 5),
           ('flanco_d', -24, 20, -600, -478, 'pintura_b', 6), ('flanco_i', 160, 204, -600, -478, 'pintura_b', 6),
           ('escapula_d', 278, 334, -522, -356, 'pintura_b', 7), ('escapula_i', 206, 262, -522, -356, 'pintura_b', 7),
           ('lumbar_alta_d', 280, 330, -700, -528, 'pintura_titanio_b', 6), ('lumbar_alta_i', 210, 260, -700, -528, 'pintura_titanio_b', 6),
           ('lumbar_baja_d', 282, 326, -850, -706, 'pintura_b', 6), ('lumbar_baja_i', 214, 258, -850, -706, 'pintura_b', 6),
           ('cadera_d', 0, 44, -850, -730, 'pintura_titanio_b', 6), ('cadera_i', 136, 180, -850, -730, 'pintura_titanio_b', 6)]
    for i, q in enumerate((0, 90, 180, 270)):                                            # anillo de cintura en cuatro sectores
        PL.append((f'cintura_{i}', q - 44, q + 44, -903, -858, 'pintura_titanio_b' if i % 2 else 'pintura_b', 10))
    for nom, t0, t1, z0, z1, m_, e in PL:
        pl = parche(t0, t1, z0, z1, esp=e, nt=5 if t1 - t0 > 50 else 4, nz=4 if z1 - z0 > 120 else 3)
        if nom.startswith(('pecho', 'esternon', 'abdomen_0')): pl = pl - ventana
        if nom.startswith('escapula'):                                                     # enchufes de los mazos del techo
            for j in range(2):
                tc = t0 + (t1 - t0) * (0.35 + 0.3 * j); p = env(tc, -392.0, 1 + e); n = normal_env(tc, -392.0)
                pl = pl - orientar(Manifold.cylinder(30, 11, 11, 32).translate((0, 0, -15)), p, n)
        pz(nom, 'placa de blindaje', pl, m_, bisel=1.0, seg=3, montaje=tuple(normal_env((t0 + t1) / 2, (z0 + z1) / 2) * 60), orden=0.7 + 0.002 * len(nom))
        if not nom.startswith('cintura') and not nom.startswith('esternon'): tornillos_parche(nom, t0, t1, z0, z1, esp=e)
    # costuras de luz: bajo las juntas entre bandas del abdomen y alrededor del núcleo
    for i, z in enumerate((-652, -706, -760)):
        for s, (t0, t1) in ((1, (44, 88)), (-1, (92, 136))):
            pz(f'luz_abdomen_{i}_{"d" if s > 0 else "i"}', 'costura de luz', parche(t0, t1, z - 3, z + 3, esp=1.0, sobre=-1.5, nt=4, nz=2, gap=0), 'luz_ambar', bisel=0.0, montaje=(0, 30, 0), orden=0.66)
    for s, (t0, t1) in ((1, (84, 90)), (-1, (90, 96))):
        pz(f'luz_esternon_{"d" if s > 0 else "i"}', 'costura de luz', parche(t0, t1, -812, -600, esp=1.0, sobre=-1.5, nt=2, nz=4, gap=0), 'luz_ambar', bisel=0.0, montaje=(0, 30, 0), orden=0.66)
    # enchufes de los mazos de la espalda
    for s, (t0, t1) in ((1, (278, 334)), (-1, (206, 262))):
        for j in range(2):
            tc = t0 + (t1 - t0) * (0.35 + 0.3 * j); p = env(tc, -392.0, 8.0); n = normal_env(tc, -392.0)
            en = torno([(0, -14), (10, -14), (10, -2), (13, 0), (13, 6), (10.5, 8), (8, 8), (8, 2), (0, 2)], 32)
            pz(f'enchufe_{"d" if s > 0 else "i"}_{j}', 'enchufe del mazo', orientar(en, p, n), 'cromo', bisel=0.3, montaje=tuple(n * 30), orden=0.82)
            ANCLAS.append([list(np.round(p + n * 6, 1)), list(np.round((n + np.array([0, 0, 2.2])) / np.linalg.norm(n + np.array([0, 0, 2.2])), 3)), 5.5, 'techo'])

def nucleo():
    """el núcleo hexagrama del pecho: copa, hexagrama de luz, vidrio, bisel con seis tornillos, compuertas y la brasa"""
    yf = radio(rad(90), NUCLEO[2]) + 1.0; c = (0, yf, NUCLEO[2])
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
    for k, z in enumerate(np.linspace(-342, -238, 6)):
        v = torno([(0, -6), (20, -6), (22, -3), (22, 3), (20, 6), (0, 6)], 6).translate((0, -40, z)) + caja((-30, -44, z - 2.5), (30, -36, z + 2.5))
        v = v + Manifold.hull_points(np.array([(-4, -54, z - 5), (4, -54, z - 5), (-4, -54, z + 5), (4, -54, z + 5), (0, -70, z - 6)]))
        pz(f'cervical_{k}', 'vértebra cervical', v, 'aluminio', bisel=0.5, montaje=(0, -24, 0), orden=0.4 + k * 0.01)
        pz(f'cervical_disco_{k}', 'disco', torno([(0, 6), (17, 6), (17, 11), (0, 11)], 24).translate((0, -40, z)), 'goma', bisel=0.2, montaje=(0, -20, 0), orden=0.41 + k * 0.01)
    for i, (x, y) in enumerate(((44, 4), (-44, 4), (40, -86), (-40, -86))):                 # cilindros del cuello (estáticos)
        a = np.array([x * 1.15, y * 1.05, -338.0]); b = np.array([x * 0.85, y * 0.95 - 4, -232.0]); d = b - a; L = np.linalg.norm(d); u = d / L
        pz(f'cilindro_cuello_{i}', 'cilindro del cuello', orientar(torno([(0, 0), (7.5, 0), (7.5, L * 0.55), (3.2, L * 0.55), (3.2, L), (0, L)], 32), a, u), 'acero_negro', bisel=0.3, montaje=tuple(np.r_[x, 0, 0] * 0.6), orden=0.44)
        pz(f'vastago_cuello_{i}', 'vástago cromado', orientar(torno([(0, L * 0.55), (3.0, L * 0.55), (3.0, L - 1), (0, L - 1)], 24), a, u), 'cromo', bisel=0.0, montaje=tuple(np.r_[x, 0, 0] * 0.6), orden=0.45)
    for i, (z0, r0, r1) in enumerate(((-352, 92, 106), (-338, 84, 98), (-324, 76, 90))):     # gola
        g = torno([(r0, 0), (r1, 0), (r1, 8), (r1 - 4, 14), (r0, 14)], 8).rotate((0, 0, 22.5)).translate((0, -40, z0))
        pz(f'gola_{i}', 'anillo de la gola', g, 'pintura_b' if i % 2 == 0 else 'pintura_titanio_b', bisel=0.8, seg=3, montaje=(0, 0, 30 + i * 10), orden=0.75 + i * 0.01)
    for i, (x, y) in enumerate(((18, -20), (-18, -20), (0, -66))):
        P = spline([(x * 1.4, y, -350), (x * 1.1, y - 2, -300), (x, y - 6, -250), (x * 0.8, y - 10, -205)], 10)
        pz(f'mazo_cuello_{i}', 'mazo trenzado', tubo(P, 6.0, 16), 'trenzado', bisel=0.0, montaje=(0, -10, 0), orden=0.42)

# ---------------- cabeza ----------------
CS = np.array([0.0, -112.0, 25.0]); RS = np.array([103.0, 135.0, 141.0])                 # elipsoide del cráneo (afuera del interior)
def ecr(phi, eps, extra=0.0):
    p, e = rad(phi), rad(eps); r = RS + extra
    return CS + np.array([r[0] * math.cos(e) * math.cos(p), r[1] * math.cos(e) * math.sin(p), r[2] * math.sin(e)])
def placa_craneo(p0, p1, e0, e1, esp=4.5, gap=2.0, n=5):
    dp = math.degrees(gap / 2 / 120.0); ps = np.linspace(p0 + dp, p1 - dp, n); es = np.linspace(e0 + dp, e1 - dp, n)
    fuera = np.array([ecr(p, e, esp) for p in ps for e in es]); dentro = np.array([ecr(p, e, 0) for p in ps for e in es])
    return Manifold.hull_points(np.r_[fuera, dentro]) - Manifold.hull_points(np.r_[dentro, CS[None]])
def campo(fn, lo, hi, h):
    import vestir as VS
    return VS.mesh_field(fn, [v * ESC_CARA for v in lo], [v * ESC_CARA for v in hi], h)
def cabeza():
    sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
    import g1_cuerpo as G1
    from nucleo.engine import smax
    s = ESC_CARA
    fr = lambda Z: 3.0 + 7.0 * (np.floor((Z + 140) / 22) % 2) - 2.0 * (np.floor((Z + 140) / 11) % 2)
    def solo(X, Y, Z): return smax(G1.cabeza(X, Y, Z, costuras=False), -128 - Z + 0.25 * np.maximum(0, -Y - 40), 2.0)
    def piel(X, Y, Z):
        X, Y, Z = X / s, Y / s, Z / s; f = solo(X, Y, Z)
        f = smax(f, fr(Z) - X, 0.6); f = smax(f, -38 - Y, 1.0); f = smax(f, Z - 62, 2.0)
        return smax(f, -(f + 3.2), 0.4) * s
    def interior(X, Y, Z):
        X, Y, Z = X / s, Y / s, Z / s
        f = smax(solo(X, Y, Z) + 7.0, Z - 100, 2)
        estria = np.abs(((Z + 200) % 3.4) - 1.7) - 0.55                                # estrías finas, poco profundas
        reg = np.maximum(X - fr(Z) + 2, -30 - Y)
        return smax(f, -np.maximum(np.maximum(estria, -(f + 0.9)), reg), 0.25) * s
    cache = os.path.join(os.path.dirname(os.path.abspath(OUT)), 'cabeza_campos_v2.npz')
    if os.path.exists(cache):
        z = np.load(cache); Vp, Tp, Vi, Ti = z['Vp'], z['Tp'], z['Vi'], z['Ti']
    else:
        Vp, Tp = campo(piel, (-15, -50, -132), (92, 45, 70), 1.0)
        Vi, Ti = campo(interior, (-95, -205, -132), (95, 60, 110), 1.3)
        np.savez_compressed(cache, Vp=Vp, Tp=Tp, Vi=Vi, Ti=Ti)
    def mayor(V, T):
        from nucleo.cabeza import components
        lab = components(V, T); k = np.bincount(lab).argmax(); keep = lab[T[:, 0]] == k; u, Fi = np.unique(T[keep], return_inverse=True)
        return V[u], Fi.reshape(-1, 3)
    Vp, Tp = mayor(Vp, Tp); Vi, Ti = mayor(Vi, Ti)
    CU.append(dict(nombre='cabeza_piel', tipo='piel sintética', M=None, V=Vp - CUELLO, F=Tp, mat='piel', marco='cabeza', bisel=0, seg=0, montaje=[0, 30, 0], orden=0.95, giro=0, seccion='cb'))
    CU.append(dict(nombre='cabeza_interior', tipo='cráneo interior', M=None, V=Vi - CUELLO, F=Ti, mat='anodizado', marco='cabeza', bisel=0, seg=0, montaje=[0, -20, 0], orden=0.1, giro=0, seccion='cb'))
    # media máscara facetada del lado mecánico: la piel reflejada en x, decimada a facetas grandes y partida en paneles
    # (frente, ceja, pómulo, quijada) que se separan 1,5 mm; agujeros para el ojo lente y la boca
    Vm = Vp * np.array([-1, 1, 1]); Fm = Tp[:, [0, 2, 1]]; cen = np.array([0, -70.0, -20.0])
    tr = Vm[Fm]; fn = np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]); Fm = Fm[np.einsum('ij,ij->i', fn, tr.mean(1) - cen) > 0]
    me = G.mesh_de('_mascara', Vm, Fm); obm = bpy.data.objects.new('_mascara', me); S.collection.objects.link(obm)
    dm = obm.modifiers.new('d', 'DECIMATE'); dm.ratio = 700 / len(Fm); dm.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(obm.evaluated_get(dg))
    V2 = np.array([v.co[:] for v in me2.vertices]); F2 = np.array([q.vertices[:] for q in me2.polygons if len(q.vertices) == 3])
    bpy.data.objects.remove(obm); bpy.data.meshes.remove(me); bpy.data.meshes.remove(me2)
    lx, lz = -31.6 * s, 0.8 * s
    def panel(c_):
        x, y, z = c_
        if math.hypot(x - lx, z - lz) < 27: return None
        if x > -36 and -152 < z < -116: return None
        if z > 60: return 'frente'
        if z > 18: return 'ceja'
        if z > -64: return 'pomulo'
        return 'quijada'
    nomb = [panel(c_) for c_ in V2[F2].mean(1)]
    for k_, mat_ in (('frente', 'pintura_b'), ('ceja', 'pintura_titanio_b'), ('pomulo', 'pintura_b'), ('quijada', 'pintura_titanio_b')):
        Fs = F2[[n_ == k_ for n_ in nomb]]
        if not len(Fs): continue
        u, inv = np.unique(Fs, return_inverse=True); Vs = V2[u].copy(); Fs = inv.reshape(-1, 3)
        tr = Vs[Fs]; fn = np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]); vn = np.zeros_like(Vs)
        for j in range(3): np.add.at(vn, Fs[:, j], fn)
        vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9
        cg = Vs.mean(0); Vs = Vs + (cg - Vs) * (1.5 / max(10.0, np.linalg.norm(Vs - cg, axis=1).max()))      # junta entre paneles
        afuera, adentro = Vs + vn * 5.4, Vs + vn * 1.2; n_ = len(Vs)
        aristas = {}
        for f in Fs:
            for a_, b_ in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): aristas[(min(a_, b_), max(a_, b_))] = aristas.get((min(a_, b_), max(a_, b_)), 0) + 1
        lados = []
        for f in Fs:
            for a_, b_ in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
                if aristas[(min(a_, b_), max(a_, b_))] == 1: lados += [(a_, b_, b_ + n_), (a_, b_ + n_, a_ + n_)]
        VV = np.r_[afuera, adentro]; FF = np.r_[Fs, Fs[:, [0, 2, 1]] + n_, np.array(lados).reshape(-1, 3)[:, [0, 2, 1]]]
        CU.append(dict(nombre=f'cabeza_mascara_{k_}', tipo='placa de la máscara', M=None, V=VV - CUELLO, F=FF, mat=mat_, marco='cabeza', bisel=0, seg=0, montaje=[-14, 12, 0], orden=0.8, giro=0, seccion='cb', plano=True))
    # ojo hexagrama (derecho, detrás de la almendra de la piel) y ojo lente (izquierdo)
    ex, ey_, ez = 31.6 * s, -9.5 * s, 0.8 * s
    pz('ojo_hex_globo', 'globo ocular', Manifold.sphere(15.5, 64).translate((ex, ey_ - 4, ez)), 'esclerotica', 'cabeza', bisel=0.0, montaje=(0, 20, 0), orden=0.6)
    tri = lambda r, a0: poly([(r * math.cos(a0 + k * 2 * math.pi / 3), r * math.sin(a0 + k * 2 * math.pi / 3)) for k in range(3)])
    hexa = (tri(7.5, math.pi / 2) - tri(6.2, math.pi / 2)) + (tri(7.5, -math.pi / 2) - tri(6.2, -math.pi / 2)) + (circ(8.6, n=64) - circ(7.9, n=64))
    pz('ojo_hex_iris', 'iris hexagrama', en_z(hexa, 0, 0.8).transform(np.array([[1, 0, 0, ex], [0, 0, 1, ey_ + 10.6], [0, 1, 0, ez]], float)), 'luz_emisor', 'cabeza', bisel=0.0, montaje=(0, 22, 0), orden=0.61)
    lx = -ex; L0 = ey_ - 14
    barril = torno([(0, 0), (16, 0), (17, 3), (17, 16), (15.5, 18), (14, 26), (12.5, 30), (0, 30)], 64)
    for k in range(5): barril = barril - torno([(16.4, 4 + k * 2.4), (17.5, 4 + k * 2.4), (17.5, 5.2 + k * 2.4), (16.4, 5.2 + k * 2.4)], 64)
    E = lambda M: M.rotate((-90, 0, 0)).translate((lx, L0, ez))
    pz('lente_barril', 'barril del ojo lente', E(barril), 'acero_negro', 'cabeza', bisel=0.3, montaje=(-10, 20, 0), orden=0.55)
    pz('lente_anillo', 'anillo de foco', E(torno([(15.5, 20), (18.5, 20), (18.5, 25), (15.5, 25)], 64)), 'cromo', 'cabeza', bisel=0.2, montaje=(-10, 24, 0), orden=0.57)
    pz('lente_iris', 'iris del lente', E(torno([(6, 29.6), (10.5, 29.6), (10.5, 30.4), (6, 30.4)], 64)), 'luz_ambar', 'cabeza', bisel=0.0, montaje=(0, 26, 0), orden=0.58)
    pz('lente_vidrio', 'vidrio del lente', E(torno([(0, 29.5), (12.3, 29.5), (11, 32.5), (0, 34)], 64)), 'vidrio', 'cabeza', bisel=0.0, montaje=(0, 30, 0), orden=0.59)
    orb = E(torno([(18, 8), (25, 8), (26, 12), (25, 20), (18, 20)], 6).rotate((0, 0, 30)))
    pz('lente_orbita', 'órbita del lente', orb, 'pintura_titanio_b', 'cabeza', bisel=0.6, seg=3, montaje=(-20, 10, 0), orden=0.8)
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.5; p = (lx + 22 * math.cos(a), L0 + 20, ez + 22 * math.sin(a))
        pz(f'lente_orbita_tornillo_{k}', 'tornillo allen M3', orientar(tornillo_allen(3, 5), p, (0, 1, 0)), 'tornillo', 'cabeza', bisel=0.08, montaje=(0, 10, 0), orden=0.96, giro=3)
    # barra del pómulo, cilindro y servo de la mandíbula, mandíbula blindada, dientes, oído
    P = spline([(-14 * s, 6 * s, -30 * s), (-44 * s, -6 * s, -28 * s), (-72 * s, -30 * s, -24 * s)], 12)
    pz('barra_pomulo', 'barra del pómulo', tubo(P, 5.5, 12), 'cromo', 'cabeza', bisel=0.0, montaje=(-14, 0, 0), orden=0.5)
    sv = np.array([-101.0, -70.0, -70.0])
    pz('servo_mandibula', 'servo de la mandíbula', orientar(torno([(0, 0), (17, 0), (18, 3), (18, 22), (15, 26), (0, 26)], 48), sv, (-1, 0, 0)), 'anodizado', 'cabeza', bisel=0.4, montaje=(-20, 0, 0), orden=0.52)
    pz('servo_tapa', 'tapa del servo', orientar(torno([(0, 26), (15, 26), (15, 28), (12, 30), (0, 30)], 6), sv, (-1, 0, 0)), 'pintura_titanio_b', 'cabeza', bisel=0.2, montaje=(-24, 0, 0), orden=0.85)
    a = np.array([-74.0, -26.0, -36.0]); b = np.array([-60.0, -8.0, -132.0]); d = b - a; Ld = np.linalg.norm(d); u = d / Ld
    pz('cilindro_mandibula', 'cilindro de la mandíbula', orientar(torno([(0, 0), (6.5, 0), (6.5, Ld * 0.55), (0, Ld * 0.55)], 32), a, u), 'acero_negro', 'cabeza', bisel=0.3, montaje=(-14, 0, 0), orden=0.53)
    pz('vastago_mandibula', 'vástago cromado', orientar(torno([(0, Ld * 0.55), (2.8, Ld * 0.55), (2.8, Ld), (0, Ld)], 24), a, u), 'cromo', 'cabeza', bisel=0.0, montaje=(-14, 0, 0), orden=0.54)
    mand = np.array([(-2, 20, -150), (-2, 22, -172), (-40, 8, -158), (-44, 6, -142), (-86, -40, -118), (-94, -58, -96), (-98, -64, -66), (-92, -70, -60), (-80, -52, -120),
                     (-2, 12, -150), (-2, 14, -170), (-40, 0, -156), (-86, -48, -114), (-90, -64, -70)])
    pz('mandibula', 'mandíbula blindada', Manifold.hull_points(mand) - Manifold.hull_points(mand * np.array([0.9, 1, 1]) + np.array([0, -8, 6])), 'pintura_b', 'cabeza', bisel=0.8, seg=3, montaje=(-20, 0, -20), orden=0.82)
    for k in range(7):
        x = -6 - k * 5.2; y = 19 - k * k * 0.18
        pz(f'diente_{k}', 'diente', caja((x - 2.1, y - 3, -134), (x + 2.1, y + 2, -124)), 'cromo', 'cabeza', bisel=0.4, montaje=(0, 8, 0), orden=0.6)
        pz(f'diente_inf_{k}', 'diente', caja((x - 2.1, y - 4, -143), (x + 2.1, y + 1, -134.5)), 'cromo', 'cabeza', bisel=0.4, montaje=(0, 8, -6), orden=0.6)
    oi = np.array([-104.0, -85.0, -28.0])
    oido = orientar(torno([(0, 0), (30, 0), (31, 3), (31, 8), (24, 12), (0, 12)], 6), oi, (-1, 0, 0))
    for k in range(4): oido = oido + orientar(caja((-3, -28 + k * 2, 10), (3, 28 - k * 2, 14 + k * 6)), oi + np.array([0, -k * 8 + 8, 0]), (-1, 0, 0))
    pz('oido', 'módulo de oído', oido, 'pintura_titanio_b', 'cabeza', bisel=0.6, seg=3, montaje=(-30, 0, 0), orden=0.84)
    pz('oido_luz', 'luz del oído', orientar(torno([(14, 11.8), (19, 11.8), (19, 12.6), (14, 12.6)], 6), oi, (-1, 0, 0)), 'luz_ambar', 'cabeza', bisel=0.0, montaje=(-30, 0, 0), orden=0.84)
    # placas del cráneo: corona en dos, sien, nuca con enchufes; cresta sagital
    PC = [('corona_d', -70, 84, 48, 86, 'pintura_b'), ('corona_i', 96, 250, 48, 86, 'pintura_b'),
          ('sien_i', 140, 200, -8, 46, 'pintura_titanio_b'), ('sien_d', -42, 14, 4, 46, 'pintura_titanio_b'),
          ('nuca_d', 274, 330, -34, 46, 'pintura_b'), ('nuca_i', 210, 266, -34, 46, 'pintura_b'), ('occipital', 236, 304, -58, -36, 'pintura_titanio_b')]
    for nom, p0, p1, e0, e1, m_ in PC:
        pl = placa_craneo(p0, p1, e0, e1)
        if nom.startswith('nuca'):
            for j in range(2):
                pc = p0 + (p1 - p0) * (0.3 + 0.4 * j); q = ecr(pc, -10, 6); n = q - ecr(pc, -10, 0); n /= np.linalg.norm(n)
                pl = pl - orientar(Manifold.cylinder(30, 9.5, 9.5, 32).translate((0, 0, -15)), q, n)
                en = torno([(0, -12), (8.5, -12), (8.5, -2), (11, 0), (11, 5), (9, 7), (6.5, 7), (6.5, 2), (0, 2)], 32)
                pz(f'enchufe_nuca_{nom[-1]}_{j}', 'enchufe del mazo', orientar(en, q, n), 'cromo', 'cabeza', bisel=0.25, montaje=tuple(n * 24), orden=0.83)
                ANCLAS.append([list(np.round(CUELLO + (q + n * 5 - CUELLO) * ESC_CABEZA, 1)), list(np.round((n + np.array([0, 0, 1.6])) / np.linalg.norm(n + np.array([0, 0, 1.6])), 3)), 4.5, 'nuca'])
        pz('placa_' + nom, 'placa del cráneo', pl, m_, 'cabeza', bisel=0.9, seg=3, montaje=tuple((ecr((p0 + p1) / 2, (e0 + e1) / 2) - CS) / 3), orden=0.78)
    al = np.radians(np.linspace(38, 172, 26))                                              # arco sagital: frente → coronilla → nuca
    pts = np.array([CS + np.array([0, (RS[1] + 3) * math.cos(a), (RS[2] + 3) * math.sin(a)]) for a in al])
    cr = None
    for a_, b_ in zip(pts[:-1], pts[1:]):
        na = (a_ - CS) / np.linalg.norm(a_ - CS); nb = (b_ - CS) / np.linalg.norm(b_ - CS)
        h = Manifold.hull_points(np.array([a_ + (-5, 0, 0), a_ + (5, 0, 0), b_ + (-5, 0, 0), b_ + (5, 0, 0), a_ + na * 15, b_ + nb * 15]))
        cr = h if cr is None else cr + h
    pz('cresta', 'cresta', cr, 'pintura_titanio_b', 'cabeza', bisel=0.6, seg=3, montaje=(0, 0, 40), orden=0.86)
    pz('cuello_anillo', 'anillo del cuello', torno([(34, 0), (58, 0), (60, 6), (58, 14), (34, 14)], 8).rotate((0, 0, 22.5)).translate((0, -45, -196)), 'aluminio_oscuro', 'cabeza', bisel=0.6, montaje=(0, 0, -20), orden=0.2)

ANCLAS = []; NUC = {}

# ---------------- escena ----------------
def materiales_cuerpo():
    def simple(n, col, met, rug, **kw):
        m = G.mat(n); b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = tuple(col) + (1,); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rug
        for k, v in kw.items(): b.inputs[k].default_value = v
        return m, b
    simple('piel', (0.62, 0.6, 0.58), 0.0, 0.42, **{'Subsurface Weight': 0.25, 'Subsurface Radius': (2.0, 1.2, 0.8), 'Coat Weight': 0.15})
    simple('esclerotica', (0.03, 0.032, 0.036), 0.0, 0.08, **{'Coat Weight': 1.0})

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
    torso(); cuello(); cabeza()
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
    # mazos del techo (espalda y nuca) y cables que caen de la cintura
    vacio('techo', 'cuerpo', (0, -120, 1400))
    def cable(nombre, ruta, r, mat_, lados=16, muestras=120, tipo='mazo trenzado', seccion='to'):
        me = bpy.data.meshes.new(nombre); ob = bpy.data.objects.new(nombre, me); S.collection.objects.link(ob)
        ob['ruta'] = json.dumps(ruta); ob['seccion'] = [r, r]; ob['lados'] = lados; ob['muestras'] = muestras; ob['tipo'] = tipo; ob['orden'] = 0.6; ob['ref'] = [0, 0, 1]; ob['dedo'] = seccion
        me.materials.append(G.mat(mat_))
    for i, (p, d, r, tipo) in enumerate(ANCLAS):
        marco = 'cabeza' if tipo == 'nuca' else 'torso'; d = np.array(d)
        for j, off in enumerate(((0, 0, 0), (7, 0, 5), (-7, 0, 5))):
            pj = np.array(p) + np.array(off) * (0.8 if tipo == 'nuca' else 1.0); p0 = (pj - CUELLO) / ESC_CABEZA if marco == 'cabeza' else pj
            q = pj + d * 140; arriba = np.array([pj[0] * 0.35 + off[0] * 3, -110 + (i % 3 - 1) * 30 + j * 12, 1500])
            cable(f'mazo_techo_{i}_{j}', [[marco, *p0], [marco, *(p0 + d * 40)], ['cuerpo' if marco == 'torso' else 'torso', *q], ['cuerpo', *(q * 0.5 + arriba * 0.5 + np.array([0, 0, 140]))], ['cuerpo', *arriba]],
                  r * (1.25 if j == 0 else 0.9), 'trenzado' if j == 0 else ('cable_negro' if j == 1 else 'manguera'), muestras=160, seccion='cb' if marco == 'cabeza' else 'to')
    for i, t in enumerate(np.linspace(0, 360, 28, endpoint=False)):
        p = env(t, -900, -8); q = env(t, -900, 14 + (i % 3) * 8)
        cable(f'cable_cintura_{i}', [['torso', *p], ['torso', *(q + np.array([0, 0, -40]))], ['torso', *(q * [1.05, 1.05, 1] + np.array([0, 0, -300 - (i % 5) * 60]))], ['torso', *(q * [1.1, 1.1, 1] + np.array([0, 0, -1400]))]],
              5.0 + (i % 4) * 1.2, ['cable_negro', 'trenzado', 'manguera', 'cable_rojo'][i % 4] if i % 7 else 'cable_amarillo', lados=12, muestras=80, tipo='cable', seccion='to')
    S['espejo'] = -1.0
    return BI, BD

POSES = {   # por brazo: hombro_x, rotación del húmero, codo, pronación, muñeca x, muñeca z, mano
    'ofrece': ((-68, -6, 84, 180, -14, 0, 'relajada'), (-68, -6, 84, 180, -14, 0, 'relajada')),
    'cuelga': ((-82, 0, 16, -78, 4, 0, 'relajada'), (-82, 0, 16, -78, 4, 0, 'relajada')),
    'guardia': ((-66, 0, 104, -84, 8, 0, 'puno'), (-74, 0, 96, -84, 6, 0, 'puno')),
    'canon': ((-8, 0, 8, 0, 78, 0, 'extendida'), (-80, 0, 30, -80, 0, 0, 'relajada')),
}

if __name__ == '__main__':
    BI, BD = construir()
    POSE = os.environ.get('POSE_CUERPO', 'ofrece')
    for M_, (hx, hb, co, an, mx, mz, _) in ((BI, POSES[POSE][0]), (BD, POSES[POSE][1])):
        M_['hombro_x'].rotation_euler = (rad(hx), 0, 0); M_['brazo'].rotation_euler = (0, rad(hb), 0); M_['codo'].rotation_euler = (rad(co), 0, 0)
        M_['antebrazo'].rotation_euler = (0, rad(an), 0); M_['muneca_x'].rotation_euler = (rad(mx), 0, 0); M_['muneca_z'].rotation_euler = (0, 0, rad(mz))
    G.rehacer_cables(primera=True)
    n_brazo = len([o for o in bpy.data.objects if o.type == 'MESH' and ('montaje' in o or 'ruta' in o) and o.users_collection and o.users_collection[0].name.startswith('brazo_')])
    total = len([o for o in bpy.data.objects if o.type == 'MESH' and ('montaje' in o or 'ruta' in o)])
    def tres(a_):                                                              # cada enchufe lleva tres cables (como en la escena)
        p_, d_, r_, t_ = a_; k_ = 0.8 if t_ == 'nuca' else 1.0
        return [[list(np.round(np.array(p_) + np.array(o_) * k_, 1)), d_, round(r_ * f_, 2), t_] for o_, f_ in (((0, 0, 0), 1.25), ((7, 0, 5), 0.9), ((-7, 0, 5), 0.9))]
    info = dict(piezas=total, cuerpo=total - n_brazo, brazos=n_brazo, anclas=[b_ for a_ in ANCLAS for b_ in tres(a_)], hombro=list(HOMBRO), cuello=list(CUELLO), nucleo=[0.0, NUC['y'], NUCLEO[2]],
                ojos=dict(hex=list(CUELLO + (np.array([31.6, -9.5, 0.8]) * ESC_CARA - CUELLO) * ESC_CABEZA), otro=list(CUELLO + (np.array([-31.6, -9.5, 0.8]) * ESC_CARA - CUELLO) * ESC_CABEZA)), poses=POSES)
    json.dump(info, open(os.path.splitext(OUT)[0] + '.json', 'w'), indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    print('OK', total, 'piezas (brazos', n_brazo, ')')
