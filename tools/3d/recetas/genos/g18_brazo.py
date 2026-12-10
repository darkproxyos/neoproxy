"""GENOS · 18: el brazo izquierdo completo, en el estilo militar (lenguaje de Metal Gear Rising y del cyborg de One
Punch Man tomado como dirección de arte, no como copia: placas angulares en capas con cantos gastados, hidráulica a la
vista, costuras de luz ámbar, rejillas de calor, marcas de esténcil; la identidad es la de NPX-G05).
Montado en un banco de pruebas: hombro (tambor de flexión con corona dentada y tapa con anillo de luz, hombrera
facetada en láminas con cresta, esténcil, ranuras de luz y dos escapes), brazo (viga del húmero, rodamiento de rotación, dos cilindros de
bíceps y uno de tríceps que mueven el codo, músculos artificiales, placas lateral, medial y posterior), codo (horquilla
con dos tambores de motor de eje hueco, cubo, palancas y espolón facetado), antebrazo (rodamiento de pronación, dos
largueros que se angostan, mamparos, bomba y bloque hidráulico, intercambiador de calor incandescente bajo una rejilla,
dos cilindros de muñeca a la vista), muñeca (cardán hueco: anillo, horquillas, pernos; los cables pasan por el centro)
y la mano de g15. Cada pieza es una pieza (CSG en manifold3d, bisel horneado, desgaste en los cantos de lo pintado).
Marcos (todo con +y hacia la mano en reposo, +z el dorso): banco → hombro → hombro_x (flexión, eje x) → brazo (rotación,
eje y) → codo (flexión, eje x) → antebrazo (pronación, eje y) → muneca_x → muneca_z → mano. Los cilindros se apuntan
con Damped Track y los cables (g_cables) se rehacen desde sus anclas en cada pose. mm, z arriba en el banco.
uso: python g18_brazo.py SALIDA.blend"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from mathutils import Vector, Matrix
from manifold3d import Manifold, CrossSection, JoinType
import g15_mano as H
G = H.G
from g12_menique import circ, rect, poly, redondear, hull, en_x, en_y, en_z, torno, orientar, caja, cil, tornillo_allen, tornillo_boton, arandela
rad = math.radians
S = bpy.context.scene

LB, LA, Y_MANO = 330.0, 300.0, 140.0        # hombro → codo, codo → centro de la muñeca, muñeca → origen de la mano
ALTO = 560.0                                # centro del hombro sobre el piso del banco
SIN_BANCO = os.environ.get('SIN_BANCO') == '1'  # para montarlo en el cuerpo (g21): sin banco y el mazo entra al torso
X_COL, Y_COL = 150.0, -330.0               # columna del banco: detrás del hombro, del lado del cuerpo (+x)

# ---------------- registro ----------------
BRAZO = []
def bz(nombre, tipo, M, mat, marco, bisel=0.5, seg=2, montaje=(0, 0, 0), orden=0.5, giro=0.0, seccion=None):
    BRAZO.append(dict(nombre='brazo_' + nombre, tipo=tipo, M=M, mat=mat, marco=marco, bisel=bisel, seg=seg, montaje=[float(v) for v in montaje],   # floats: un np.int64 se guarda mal como propiedad
                      orden=orden, giro=giro, seccion=seccion or marco))
pol = H.pol
def eje_x(M): return M.transform(np.array([[0, 0, 1, 0], [1, 0, 0, 0], [0, 1, 0, 0]], float))    # eje de revolución z → x
def eje_y(M): return M.rotate((-90, 0, 0))                                                         # z → y
def espejo_x(M): return M.mirror((1, 0, 0))
def planta(pts): return en_z(pol(pts), -800, 1600)                                                 # corte visto desde arriba (x, y)
def perfil(pts): return en_x(pol(pts), -800, 1600)                                                 # corte visto de costado (y, z)

def interior(camino, t):
    """cara interior (a distancia t, hacia el eje) de un camino abierto (x, z): ingletes en cada vértice"""
    P = np.asarray(camino, float); N = []
    for i in range(len(P) - 1):
        d = P[i + 1] - P[i]; d = d / np.linalg.norm(d); nn = np.array([-d[1], d[0]])
        if np.dot(nn, -(P[i] + P[i + 1]) / 2) < 0: nn = -nn
        N.append(nn)
    Q = [P[0] + N[0] * t] + [P[i] + (N[i - 1] + N[i]) / (1 + np.dot(N[i - 1], N[i])) * t for i in range(1, len(P) - 1)] + [P[-1] + N[-1] * t]
    return np.array(Q)
def cascara(camino, t, y0, y1, esc=1.0):
    """placa facetada: el camino (x, z) es la cara exterior, se extruye de y0 a y1 angostándose (escala uniforme: las
    facetas siguen planas)"""
    P = np.asarray(camino, float); Q = interior(P, t)
    cs = pol([tuple(p) for p in P] + [tuple(q) for q in Q[::-1]])
    return cs.extrude(y1 - y0, 0, 0.0, (esc, esc)).transform(np.array([[1, 0, 0, 0], [0, 0, 1, y0], [0, 1, 0, 0]], float))
def faceta(camino, k, y0, y1, esc, y, f=0.5, h=0.25):
    """punto, eje a lo largo (+y), eje transversal y normal exterior de la faceta k de una cascara, a la altura y"""
    P = np.asarray(camino, float); s = lambda yy: 1 + (esc - 1) * (yy - y0) / (y1 - y0)
    def pt(yy, ff): q = (P[k] * (1 - ff) + P[k + 1] * ff) * s(yy); return np.array([q[0], yy, q[1]])
    A, B, C = pt(y, 0), pt(y, 1), pt(y + 10, 0); n = np.cross(B - A, C - A); n /= np.linalg.norm(n); O = pt(y, f)
    if np.dot(n, np.array([O[0], 0, O[2]])) < 0: n = -n
    U = C - A; U /= np.linalg.norm(U); W = np.cross(n, U)
    return O + n * h, U, W, n
def corona(r, dientes, alto_d, ancho, z0, t):
    """engranaje recto: círculo de raíz con dientes trapezoidales, extruido en z"""
    cs = circ(r, n=dientes * 4)
    for k in range(dientes):
        a = 2 * math.pi * k / dientes; ca, sa = math.cos(a), math.sin(a)
        q = [(-ancho / 2, r - 0.5), (ancho / 2, r - 0.5), (ancho * 0.32, r + alto_d), (-ancho * 0.32, r + alto_d)]
        cs = cs + poly([(x * ca - y * sa, x * sa + y * ca) for x, y in q])
    return en_z(cs, z0, t)
def circulo_pernos(marco, nombre, n, r, plano, centro, normal, d=3.0, largo=8.0, mat='tornillo', orden=0.95, montaje=8, a0=0.0, cabeza=None):
    """n tornillos allen en un círculo de radio r en el plano (u, v) alrededor de centro, cabezas hacia 'normal'"""
    u, v = np.asarray(plano[0], float), np.asarray(plano[1], float); c = np.asarray(centro, float); nn = np.asarray(normal, float)
    for k in range(n):
        a = a0 + 2 * math.pi * k / n; p = c + r * (math.cos(a) * u + math.sin(a) * v)
        bz(f'{nombre}_{k}', f'tornillo allen M{d:g}', orientar(tornillo_allen(d, largo, cabeza), p, nn), mat, marco, bisel=0.12 * d / 3, montaje=tuple(nn * montaje), orden=orden, giro=4)

# ---------------- banco de pruebas ----------------
def banco():
    """placa base, columna de tubo cuadrado con cartelas y franja de peligro, detrás del hombro (−y) y hacia el lado
    del cuerpo (+x); una pluma cajón la une a la placa de montaje del hombro"""
    base = en_z(redondear(rect(480, 480, (X_COL, Y_COL)), 18), 0, 24)
    anc = [(X_COL + sx * 200, Y_COL + sy * 200) for sx in (-1, 1) for sy in (-1, 1)] + [(X_COL, Y_COL + sy * 212) for sy in (-1, 1)] + [(X_COL + sx * 212, Y_COL) for sx in (-1, 1)]
    for x, y in anc: base = base - cil(9, (x, y, -1), (x, y, 30), 24)
    bz('banco_base', 'placa base', base, 'acero_banco', 'banco', bisel=2.0, montaje=(0, 0, -60), orden=0.0, seccion='banco')
    for i, (x, y) in enumerate(anc):
        tu = torno([(0, 24), (14, 24), (14, 26), (12, 34), (0, 34)], 6).translate((x, y, 0))
        bz(f'banco_tuerca_{i}', 'tuerca de anclaje M16', tu + cil(7.5, (x, y, 33), (x, y, 44), 24), 'acero_negro', 'banco', bisel=0.6, montaje=(0, 0, 30), orden=0.08, giro=3, seccion='banco')
        bz(f'banco_arandela_{i}', 'arandela', arandela(16, 36, 2.5).translate((x, y, 24)), 'acero', 'banco', bisel=0.3, montaje=(0, 0, 25), orden=0.06, seccion='banco')
    h1 = ALTO + 120
    col = caja((X_COL - 70, Y_COL - 70, 24), (X_COL + 70, Y_COL + 70, h1)) - caja((X_COL - 62, Y_COL - 62, 20), (X_COL + 62, Y_COL + 62, h1 + 4))
    for k in range(3): col = col - cil(22, (X_COL, Y_COL - 80, 150 + k * 110), (X_COL, Y_COL - 50, 150 + k * 110), 40)
    bz('banco_columna', 'columna', col, 'acero_banco', 'banco', bisel=1.5, montaje=(0, 0, -200), orden=0.02, seccion='banco')
    bz('banco_tapa', 'tapa de columna', caja((X_COL - 76, Y_COL - 76, h1), (X_COL + 76, Y_COL + 76, h1 + 10)), 'acero_banco', 'banco', bisel=1.2, montaje=(0, 0, 40), orden=0.1, seccion='banco')
    for i, (dx, dy) in enumerate(((1, 0), (-1, 0), (0, 1), (0, -1))):
        if dx: car = en_y(pol([(X_COL + dx * 70, 24), (X_COL + dx * 170, 24), (X_COL + dx * 70, 150)]), Y_COL - 6, 12)
        else: car = en_x(pol([(Y_COL + dy * 70, 24), (Y_COL + dy * 170, 24), (Y_COL + dy * 70, 150)]), X_COL - 6, 12)
        bz(f'banco_cartela_{i}', 'cartela', car, 'acero_banco', 'banco', bisel=1.0, montaje=(dx * 40, dy * 40, 0), orden=0.04, seccion='banco')
    bz('banco_franja', 'franja de peligro', caja((X_COL - 71, Y_COL - 71, 230), (X_COL + 71, Y_COL + 71, 300)) - caja((X_COL - 69, Y_COL - 69, 220), (X_COL + 69, Y_COL + 69, 310)), 'peligro', 'banco', bisel=0.3, montaje=(0, 0, 60), orden=0.12, seccion='banco')
    # pluma: viga cajón de la columna a la cara trasera de la placa de montaje
    xa, xb = 112.0, 176.0
    pl = caja((xa, Y_COL + 60, ALTO - 66), (xb, -40, ALTO + 66)) - caja((xa + 8, Y_COL + 56, ALTO - 58), (xb - 8, -36, ALTO + 58))
    for k in range(3): pl = pl - cil(20, (xa - 10, -90 - k * 50, ALTO), (xb + 10, -90 - k * 50, ALTO), 40)
    bz('banco_pluma', 'pluma', pl, 'acero_banco', 'banco', bisel=1.2, montaje=(0, -60, 0), orden=0.14, seccion='banco')
    for s in (-1, 1):
        bz(f'banco_pluma_cartela_{"a" if s > 0 else "b"}', 'cartela', en_x(pol([(Y_COL + 70, ALTO - 66), (Y_COL + 70, ALTO - 190), (Y_COL + 190, ALTO - 66)]), (xa + 4 if s < 0 else xb - 14), 10),
           'acero_banco', 'banco', bisel=0.8, montaje=(s * 30, 0, -30), orden=0.15, seccion='banco')

# ---------------- hombro ----------------
HOMBRERA = [(72, 58), (44, 90), (-16, 104), (-78, 94), (-120, 64), (-136, 22)]
LAMINAS = [[(-126, 44), (-146, 10), (-150, -22)], [(-140, -8), (-154, -38), (-154, -66)]]
def hombro():
    # placa de montaje (del lado del cuerpo) y su tornillería
    pm = en_x(redondear(pol([(-115, -70), (-70, -115), (70, -115), (115, -70), (115, 70), (70, 115), (-70, 115), (-115, 70)]), 4), 100, 12) - cil(44, (90, 0, 0), (120, 0, 0), 64)
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8; pm = pm - cil(5.5, (98, 92 * math.cos(a), 92 * math.sin(a)), (114, 92 * math.cos(a), 92 * math.sin(a)), 16)
    bz('placa_montaje', 'placa de montaje', pm, 'acero_negro', 'hombro', bisel=1.0, montaje=(40, 0, 0), orden=0.18, seccion='hombro')
    circulo_pernos('hombro', 'placa_montaje_perno', 8, 92, ((0, 1, 0), (0, 0, 1)), (112, 0, 0), (1, 0, 0), d=8, largo=14, a0=math.pi / 8, montaje=14, orden=0.9)
    # carcasa medial con nervios radiales
    med = eje_x(torno([(34, 44), (56, 44), (56, 47), (60, 51), (60, 90), (66, 94), (66, 100), (34, 100)], 96))
    for k in range(12): med = med + caja((50, -2.5, 56), (91, 2.5, 64)).rotate((k * 30 + 15, 0, 0))
    bz('carcasa_medial', 'carcasa del hombro', med, 'anodizado', 'hombro', bisel=0.8, seg=2, montaje=(30, 0, 0), orden=0.2, seccion='hombro')
    circulo_pernos('hombro', 'carcasa_medial_perno', 12, 63, ((0, 1, 0), (0, 0, 1)), (94, 0, 0), (-1, 0, 0), d=4, largo=10, montaje=10, orden=0.88)
    # motor lateral: carcasa pintada con ranuras de enfriamiento, corona dentada a la vista, tapa con anillo de luz
    lat = torno([(30, 44), (62, 44), (62, 50), (66, 54), (66, 92), (60, 98), (30, 98)], 128)
    for z in (62, 70, 78, 86): lat = lat - torno([(64.2, z), (67, z), (67, z + 2.2), (64.2, z + 2.2)], 128)
    bz('motor_hombro', 'motor del hombro', espejo_x(eje_x(lat)), 'pintura_b', 'hombro', bisel=0.8, seg=3, montaje=(-40, 0, 0), orden=0.22, seccion='hombro')
    bz('corona_hombro', 'corona dentada', espejo_x(eje_x(corona(50, 48, 4.2, 4.6, 36, 8) - Manifold.cylinder(10, 34, 34, 96).translate((0, 0, 35)))), 'acero', 'hombro_x', bisel=0.25, montaje=(-20, 0, 0), orden=0.26, seccion='hombro')
    tapa = torno([(0, 98), (58, 98), (60, 100), (60, 102), (56, 106), (0, 106)], 128) - torno([(39.5, 104.6), (44.5, 104.6), (44.5, 107), (39.5, 107)], 128)
    tapa = tapa - torno([(0, 104), (9, 104), (9, 107), (0, 107)], 48)
    bz('tapa_hombro', 'tapa del motor', espejo_x(eje_x(tapa)), 'pintura_titanio_b', 'hombro', bisel=0.6, seg=3, montaje=(-30, 0, 0), orden=0.86, seccion='hombro')
    bz('anillo_luz_hombro', 'anillo de luz', espejo_x(eje_x(torno([(40, 104.7), (44, 104.7), (44, 105.6), (40, 105.6)], 128))), 'luz_ambar', 'hombro', bisel=0.0, montaje=(-30, 0, 0), orden=0.87, seccion='hombro')
    bz('maza_hombro', 'maza central', espejo_x(eje_x(torno([(9.5, 106), (18, 106), (18, 110), (15, 113), (9.5, 113)], 6))), 'acero_negro', 'hombro', bisel=0.4, montaje=(-20, 0, 0), orden=0.9, seccion='hombro')
    circulo_pernos('hombro', 'tapa_hombro_perno', 16, 52, ((0, 1, 0), (0, 0, 1)), (-106, 0, 0), (-1, 0, 0), d=4, largo=8, montaje=10, orden=0.95)
    # rotor: cubo del húmero entre las carcasas, rodamientos, bloque raíz del brazo y rodamiento de rotación
    bz('cubo_hombro', 'cubo del hombro', eje_x(torno([(0, -36), (50, -36), (50, 36), (0, 36)], 96)), 'aluminio', 'hombro_x', bisel=0.6, montaje=(0, 0, 30), orden=0.24, seccion='hombro')
    bz('rodamiento_hombro', 'rodamiento', eje_x(torno([(40, 36), (54, 36), (54, 44), (40, 44)], 96)), 'acero', 'hombro_x', bisel=0.3, montaje=(16, 0, 0), orden=0.23, seccion='hombro')
    raiz = Manifold.batch_hull([caja((-32, 0, -32), (32, 12, 32)), eje_y(Manifold.cylinder(12, 42, 42, 96)).translate((0, 60, 0))])
    raiz = raiz - caja((-40, 20, -16), (40, 50, 16)) - cil(22, (0, -10, 0), (0, 80, 0), 48)
    bz('raiz_brazo', 'raíz del brazo', raiz, 'aluminio', 'hombro_x', bisel=0.8, seg=2, montaje=(0, 20, 0), orden=0.27, seccion='hombro')
    bz('rodamiento_humero', 'rodamiento de rotación', eje_y(torno([(30, 72), (44, 72), (44, 80), (30, 80)], 96)), 'acero', 'hombro_x', bisel=0.3, montaje=(0, 14, 0), orden=0.3, seccion='hombro')
    # hombrera: placa de sección facetada que cubre arriba y afuera, cantos delantero y trasero en chaflán, dos ranuras
    # de luz, cresta, dos láminas debajo del lado de afuera y dos escapes cortos atrás
    y0, y1 = -112.0, 140.0
    pl = cascara(HOMBRERA, 6.0, y0, y1) ^ planta([(-170, -84), (-118, -112), (64, -112), (98, -80), (98, 72), (44, 112), (-36, 138), (-128, 110), (-170, 84)])
    pl = pl ^ perfil([(-112, -80), (-112, 46), (-84, 140), (96, 140), (140, 60), (140, -80)])
    for xr in (-38.0, 8.0): pl = pl - planta([(xr - 2.2, -74), (xr + 2.2, -74), (xr + 2.2, 74), (xr - 2.2, 74)])
    bz('hombrera', 'hombrera', pl, 'pintura_b', 'hombro', bisel=1.0, seg=3, montaje=(0, 0, 60), orden=0.8, seccion='hombro')
    luz = cascara(interior(HOMBRERA, 6.5), 1.5, y0, y1)
    for i, xr in enumerate((-38.0, 8.0)):
        bz(f'hombrera_luz_{i}', 'costura de luz', luz ^ planta([(xr - 4, -76), (xr + 4, -76), (xr + 4, 76), (xr - 4, 76)]) ^ planta([(-300, -200), (300, -200), (300, 200), (-300, 200)]), 'luz_ambar', 'hombro', bisel=0.0, montaje=(0, 0, 55), orden=0.79, seccion='hombro')
    cres = cascara([(-30, 103.5), (-20, 118), (-10, 103.5)], 3.0, -96, 96) ^ perfil([(-96, 90), (-62, 122), (62, 122), (96, 90), (96, 80), (-96, 80)])
    bz('hombrera_cresta', 'cresta', cres, 'pintura_titanio_b', 'hombro', bisel=0.6, seg=3, montaje=(0, 0, 70), orden=0.82, seccion='hombro')
    for i, (cam, ya, m_) in enumerate(((LAMINAS[0], 104.0, 'pintura_titanio_b'), (LAMINAS[1], 92.0, 'pintura_b'))):
        lam = cascara(cam, 5.0, -ya, ya + 24) ^ planta([(-200, -ya + 26), (-150, -ya), (0, -ya), (0, ya + 24), (-120, ya + 24), (-200, ya - 10)])
        bz(f'hombrera_lamina_{i}', 'lámina de hombrera', lam, m_, 'hombro', bisel=0.9, seg=3, montaje=(-50, 0, -10), orden=0.76 - i * 0.02, seccion='hombro')
        for j, yy in enumerate((-ya + 34, ya - 34)):
            O, U, W, n = faceta(cam, 0, -ya, ya, 1.0, yy, 0.5, -1.6)
            bz(f'hombrera_lamina_{i}_remache_{j}', 'remache', orientar(Manifold.sphere(1.0, 16).scale((3.2, 3.2, 1.6)), O + n * 1.6, n), 'acero', 'hombro', bisel=0.0, montaje=tuple(n * 10), orden=0.98, seccion='hombro')
    for j, (k, yy) in enumerate(((1, -80), (1, 80), (3, -80), (3, 80), (4, -60), (4, 60))):
        O, U, W, n = faceta(HOMBRERA, k, y0, y1, 1.0, yy, 0.5, -1.8)   # (sin conicidad: esc 1)
        bz(f'hombrera_tornillo_{j}', 'tornillo avellanado M5', orientar(G.tornillo_avellanado(5, 10), O + n * 1.8, n), 'tornillo', 'hombro', bisel=0.12, montaje=tuple(n * 12), orden=0.97, giro=4, seccion='hombro')
    # escapes: dos cilindros cortos con aletas y tobera, atrás, casi horizontales, con brasa adentro
    for i, x in enumerate((-64.0, -16.0)):
        o = np.array([x, -108.0, 72.0]); d = np.array([0, -0.94, 0.34])
        cuerpo = torno([(0, 0), (13, 0), (13, 44), (15, 46), (15, 62), (11, 70), (8.5, 70), (8.5, 52), (0, 52)], 48)
        for k in range(4): cuerpo = cuerpo - torno([(12, 6 + k * 9), (14, 6 + k * 9), (14, 9 + k * 9), (12, 9 + k * 9)], 48)
        bz(f'escape_{i}', 'escape', orientar(cuerpo, o, d), 'acero_negro', 'hombro', bisel=0.5, montaje=tuple(d * 40), orden=0.88, seccion='hombro')
        bz(f'escape_{i}_brasa', 'brasa del escape', orientar(torno([(0, 54), (8.5, 54), (8.5, 56), (0, 56)], 32), o, d), 'luz_ambar', 'hombro', bisel=0.0, montaje=tuple(d * 40), orden=0.88, seccion='hombro')
        bz(f'escape_{i}_abrazadera', 'abrazadera', orientar(torno([(13, 16), (16, 16), (16, 26), (13, 26)], 48), o, d) + orientar(caja((-4, -30, 16), (4, -12, 26)), o, d), 'aluminio_oscuro', 'hombro', bisel=0.4, montaje=tuple(d * 30), orden=0.87, seccion='hombro')

# ---------------- brazo (húmero) ----------------
CAM_LAT = [(-34, 38), (-46, 26), (-52, 8), (-52, -8), (-46, -26), (-34, -38)]
CAM_DEL = [(-26, 50), (-50, 38), (-62, 14), (-62, -14), (-50, -36), (-32, -46)]
Y_LAT = (122.0, 264.0, 0.94)
def brazo():
    bz('brida_humero', 'brida del húmero', eje_y(torno([(28, 80), (46, 80), (46, 90), (28, 90)], 96)), 'aluminio', 'brazo', bisel=0.5, montaje=(0, -16, 0), orden=0.3, seccion='brazo')
    circulo_pernos('brazo', 'brida_humero_perno', 12, 38, ((1, 0, 0), (0, 0, 1)), (0, 90, 0), (0, 1, 0), d=4, largo=10, montaje=10, orden=0.9)
    nuc = en_y(pol([(-20, -11), (-14, -17), (14, -17), (20, -11), (20, 11), (14, 17), (-14, 17), (-20, 11)]), 90, 172)
    for y0, y1 in ((110, 150), (170, 210), (226, 248)):
        for s in (-1, 1): nuc = nuc - caja((s * 21 - 6, y0, -9), (s * 21 + 6, y1, 9))
    bz('humero', 'viga del húmero', nuc, 'aluminio', 'brazo', bisel=0.7, seg=2, montaje=(0, -40, 0), orden=0.32, seccion='brazo')
    # horquilla del codo
    yug = caja((-44, 250, -22), (44, 270, 22)) - cil(14, (0, 240, 0), (0, 280, 0), 40)
    for s in (-1, 1):
        oreja = en_x(hull(rect(20, 44, (260, 0)), circ(31, (LB, 0), 64)) - circ(12.5, (LB, 0), 40), 32 if s > 0 else -44, 12)
        yug = yug + oreja
    bz('horquilla_codo', 'horquilla del codo', yug, 'aluminio', 'brazo', bisel=0.8, seg=2, montaje=(0, -30, 0), orden=0.34, seccion='brazo')
    bz('eje_codo', 'eje del codo', cil(12, (-63, LB, 0), (63, LB, 0), 48), 'cromo', 'brazo', bisel=0.3, montaje=(60, 0, 0), orden=0.45, seccion='codo')
    # tambores de motor del codo (eje hueco) con tapa, anillo de luz y prensaestopas del lado lateral
    for s in (-1, 1):
        k = 'l' if s < 0 else 'm'
        tam = eje_x(torno([(12.5, 44), (34, 44), (34, 48), (37, 51), (37, 60), (34, 63), (12.5, 63)], 96)).translate((0, LB, 0))
        for z in (52.5, 56.5): tam = tam - eje_x(torno([(35.2, z), (38, z), (38, z + 1.6), (35.2, z + 1.6)], 96)).translate((0, LB, 0))
        tapa = eje_x(torno([(7, 63), (32, 63), (33, 64), (33, 66), (30, 67.5), (7, 67.5)], 96) - torno([(17.5, 66.4), (21.5, 66.4), (21.5, 68), (17.5, 68)], 96)).translate((0, LB, 0))
        luz = eje_x(torno([(18, 66.5), (21, 66.5), (21, 67.2), (18, 67.2)], 96)).translate((0, LB, 0))
        if s < 0: tam, tapa, luz = espejo_x(tam), espejo_x(tapa), espejo_x(luz)
        bz(f'tambor_codo_{k}', 'motor del codo', tam, 'anodizado', 'brazo', bisel=0.6, montaje=(s * 30, 0, 0), orden=0.46, seccion='codo')
        bz(f'tapa_codo_{k}', 'tapa del motor', tapa, 'pintura_titanio_b', 'brazo', bisel=0.5, seg=3, montaje=(s * 26, 0, 0), orden=0.86, seccion='codo')
        bz(f'anillo_luz_codo_{k}', 'anillo de luz', luz, 'luz_ambar', 'brazo', bisel=0.0, montaje=(s * 26, 0, 0), orden=0.87, seccion='codo')
        circulo_pernos('brazo', f'tapa_codo_{k}_perno', 8, 26.5, ((0, 1, 0), (0, 0, 1)), (s * 67.5, LB, 0), (s, 0, 0), d=3, largo=6, montaje=8, orden=0.96, a0=math.pi / 8)
        pre = eje_x(torno([(5, 67.5), (8, 67.5), (8, 71), (6.5, 73), (5, 73)], 6)).translate((0, LB, 0))
        bz(f'prensa_codo_{k}', 'prensaestopas', espejo_x(pre) if s < 0 else pre, 'cromo', 'brazo', bisel=0.2, montaje=(s * 14, 0, 0), orden=0.9, seccion='codo')
    # soportes de los cilindros (bíceps ×2 arriba, tríceps abajo) y bloque hidráulico
    for s in (-1, 1):
        for e in (-1, 1):
            x0 = s * 12 + e * 7.5 - 1.5
            bz(f'soporte_biceps_{s:+d}{e:+d}', 'oreja de anclaje', en_x(hull(rect(24, 4, (118, 18)), circ(6.5, (118, 30), 32)) - circ(2.6, (118, 30), 20), x0, 3), 'aluminio_oscuro', 'brazo', bisel=0.3, montaje=(0, 0, 14), orden=0.36, seccion='brazo')
    for e in (-1, 1):
        bz(f'soporte_triceps_{e:+d}', 'oreja de anclaje', en_x(hull(rect(24, 4, (112, -18)), circ(6.5, (112, -30), 32)) - circ(2.6, (112, -30), 20), e * 8.5 - 1.5, 3), 'aluminio_oscuro', 'brazo', bisel=0.3, montaje=(0, 0, -14), orden=0.36, seccion='brazo')
    bloque = caja((-14, 94, 17), (14, 108, 27)) + caja((-10, 94, -27), (10, 106, -17))
    bz('bloque_hidraulico_brazo', 'bloque hidráulico', bloque, 'aluminio', 'brazo', bisel=0.5, montaje=(0, -14, 0), orden=0.38, seccion='brazo')
    for i, (x, z, n) in enumerate(((-8, 27, (0, 0, 1)), (8, 27, (0, 0, 1)), (0, -27, (0, 0, -1)))):
        bz(f'racor_brazo_{i}', 'racor', orientar(torno([(0, 0), (4, 0), (4, 3), (3, 3), (3, 6), (0, 6)], 6), (x, 101, z), n), 'bronce', 'brazo', bisel=0.15, montaje=tuple(np.array(n) * 8), orden=0.62, seccion='brazo')
    # collar de blindaje junto al hombro (dos medias cáscaras facetadas)
    cam_c = [(-34, -6), (-34, 14), (-22, 30), (22, 30), (34, 14), (34, -6)]
    for s, m_ in ((1, 'pintura_b'), (-1, 'pintura_titanio_b')):
        cam = [(x, s * z) for x, z in cam_c]
        bz(f'collar_{"s" if s > 0 else "i"}', 'collar', cascara(cam, 3.0, 92, 106),
           m_, 'brazo', bisel=0.6, seg=3, montaje=(0, 0, s * 30), orden=0.74, seccion='brazo')
    # placas lateral (con esténcil), medial y posterior
    y0, y1, e = Y_LAT
    lat = cascara(CAM_LAT, 3.0, y0, y1, e) ^ perfil([(132, -40), (124, 0), (132, 40), (252, 40), (266, 0), (252, -40)])
    bz('placa_lateral', 'placa lateral del brazo', lat, 'pintura_b', 'brazo', bisel=0.8, seg=3, montaje=(-40, 0, 0), orden=0.8, seccion='brazo')
    med = espejo_x(cascara(CAM_LAT, 2.6, 140, 252, 0.95) ^ perfil([(150, -36), (142, 0), (150, 36), (244, 36), (252, 0), (244, -36)]))
    bz('placa_medial', 'placa medial del brazo', med, 'pintura_titanio_b', 'brazo', bisel=0.7, seg=3, montaje=(40, 0, 0), orden=0.8, seccion='brazo')
    # deltoides: placa gruesa arriba del brazo, del lado de afuera, por encima de la lateral
    dl = cascara(CAM_DEL, 4.0, 96, 182, 0.9) ^ perfil([(96, -50), (96, 52), (150, 52), (182, 30), (182, -50)])
    bz('deltoides', 'deltoides', dl, 'pintura_titanio_b', 'brazo', bisel=0.9, seg=3, montaje=(-46, 0, 0), orden=0.84, seccion='brazo')
    for j, (k, yy) in enumerate(((1, 110), (3, 110), (2, 160))):
        O, U, W, n = faceta(CAM_DEL, k, 96, 182, 0.9, yy, 0.5, -1.6)
        bz(f'deltoides_tornillo_{j}', 'tornillo avellanado M4', orientar(G.tornillo_avellanado(4, 8), O + n * 1.6, n), 'tornillo', 'brazo', bisel=0.1, montaje=tuple(n * 10), orden=0.97, giro=4)
    cam_f = [(-31, 38), (-20, 47), (20, 47), (31, 38)]                         # placa frontal: tapa la mitad alta de los bíceps
    fr = cascara(cam_f, 3.0, 126, 204, 0.96) ^ planta([(-40, 132), (0, 124), (40, 132), (40, 192), (0, 206), (-40, 192)])
    for k in range(3): fr = fr - planta([(-14 + k * 14 - 1.6, 146), (-14 + k * 14 + 1.6, 146), (-14 + k * 14 + 1.6, 180), (-14 + k * 14 - 1.6, 180)])
    bz('placa_frontal', 'placa frontal del brazo', fr, 'pintura_b', 'brazo', bisel=0.7, seg=3, montaje=(0, 0, 40), orden=0.81, seccion='brazo')
    for j, (k, yy) in enumerate(((0, 138), (2, 138), (0, 190), (2, 190))):
        O, U, W, n = faceta(cam_f, k, 126, 204, 0.96, yy, 0.5, -1.2)
        bz(f'placa_frontal_tornillo_{j}', 'tornillo avellanado M4', orientar(G.tornillo_avellanado(4, 8), O + n * 1.2, n), 'tornillo', 'brazo', bisel=0.1, montaje=tuple(n * 10), orden=0.97, giro=4)
    cam_p = [(-30, -36), (-17, -47), (17, -47), (30, -36)]
    pos = cascara(cam_p, 2.6, 128, 252, 0.95) ^ planta([(-40, 136), (0, 126), (40, 136), (40, 244), (0, 254), (-40, 244)])
    for k in range(4): pos = pos - planta([(-3, 150 + k * 22), (3, 150 + k * 22), (3, 164 + k * 22), (-3, 164 + k * 22)])
    bz('placa_posterior', 'placa posterior del brazo', pos, 'pintura_b', 'brazo', bisel=0.7, seg=3, montaje=(0, 0, -40), orden=0.8, seccion='brazo')
    for nom, cam, (ya, yb, ee), ks in (('placa_lateral', CAM_LAT, Y_LAT, ((1, 140), (4, 140), (1, 246), (4, 246))),
                                       ('placa_posterior', cam_p, (128, 252, 0.95), ((0, 142), (2, 142), (0, 238), (2, 238)))):
        for j, (k, yy) in enumerate(ks):
            O, U, W, n = faceta(cam, k, ya, yb, ee, yy, 0.5, -1.2)
            bz(f'{nom}_tornillo_{j}', 'tornillo avellanado M4', orientar(G.tornillo_avellanado(4, 8), O + n * 1.2, n), 'tornillo', 'brazo', bisel=0.1, montaje=tuple(n * 10), orden=0.97, giro=4)

# ---------------- codo (rotor) ----------------
def codo():
    cubo = eje_x(torno([(12.5, -31), (28, -31), (28, 31), (12.5, 31)], 96))
    blq = en_x(hull(circ(26, (0, 0), 64), rect(8, 52, (44, 0))), -26, 52) - cil(13, (0, 30, 0), (0, 60, 0), 40) - eje_x(torno([(0, -40), (13, -40), (13, 40), (0, 40)], 40))
    blq = blq - caja((-30, 14, -12), (30, 34, 12))
    bz('cubo_codo', 'cubo del codo', cubo + blq, 'aluminio', 'codo', bisel=0.7, montaje=(0, 30, 0), orden=0.48, seccion='codo')
    for s in (-1, 1):
        for e in (-1, 1):
            x0 = s * 12 + e * 7.5 - 1.5
            bz(f'palanca_biceps_{s:+d}{e:+d}', 'palanca', en_x(hull(rect(22, 4, (40, 24)), circ(6.5, (40, 34), 32)) - circ(2.6, (40, 34), 20), x0, 3), 'aluminio_oscuro', 'codo', bisel=0.3, montaje=(0, 0, 14), orden=0.5, seccion='codo')
    for e in (-1, 1):
        bz(f'olecranon_{e:+d}', 'palanca del olécranon', en_x(hull(circ(20, (0, 0), 48), circ(8, (-24, -32), 32)) - circ(2.6, (-24, -32), 20) - circ(13, (0, 0), 40), e * 7.5 - 2, 4), 'aluminio', 'codo', bisel=0.4, montaje=(0, -10, -10), orden=0.5, seccion='codo')
    # espolón del codo: lámina facetada bajo la palanca, con punta hacia atrás
    pts = np.array([(-24, 18, -30), (24, 18, -30), (-24, -16, -40), (24, -16, -40), (-14, -38, -50), (14, -38, -50), (0, -64, -62), (0, 20, -44)])
    esp = Manifold.hull_points(pts) - Manifold.hull_points(pts + np.array([0, 4, 6]))
    bz('espolon', 'espolón del codo', esp, 'pintura_b', 'codo', bisel=0.8, seg=3, montaje=(0, -20, -30), orden=0.82, seccion='codo')
    bz('espolon_filo', 'filo del espolón', Manifold.hull_points(np.array([(-3, -40, -51), (3, -40, -51), (0, -64, -62), (0, -44, -55)])) , 'pintura_titanio_b', 'codo', bisel=0.3, montaje=(0, -24, -30), orden=0.83, seccion='codo')
    bz('rodamiento_pronacion', 'rodamiento de pronación', eje_y(torno([(30, 46), (40, 46), (40, 54), (30, 54)], 96)), 'acero', 'codo', bisel=0.3, montaje=(0, 14, 0), orden=0.52, seccion='codo')

# ---------------- antebrazo ----------------
CAM_DOR = [(-38, 10), (-33, 34), (-14, 48), (14, 48), (33, 34), (38, 10)]
CAM_LAD = [(40, 2), (42, -8), (36, -18), (28, -22)]
Y_ANT = (60.0, 266.0, 0.78)
def antebrazo():
    bz('brida_antebrazo', 'brida del antebrazo', eje_y(torno([(26, 54), (42, 54), (42, 62), (26, 62)], 96)), 'aluminio', 'antebrazo', bisel=0.5, montaje=(0, -10, 0), orden=0.54, seccion='antebrazo')
    circulo_pernos('antebrazo', 'brida_antebrazo_perno', 12, 35, ((1, 0, 0), (0, 0, 1)), (0, 62, 0), (0, 1, 0), d=3, largo=8, montaje=8, orden=0.92)
    for s in (-1, 1):
        lar = Manifold.batch_hull([caja((s * 18 - 4, 62, -8), (s * 18 + 4, 64, 8)), caja((s * 14 - 3.5, 258, -7), (s * 14 + 3.5, 260, 7))])
        for k in range(5):
            yc = 84 + k * 36; xs = s * (18 - 4 * (yc - 62) / 196) + s * 3.6
            lar = lar - caja((xs - 1.6, yc - 13, -5), (xs + 1.6, yc + 13, 5))
        bz(f'larguero_{"m" if s > 0 else "l"}', 'larguero', lar, 'aluminio', 'antebrazo', bisel=0.5, montaje=(s * 30, 0, 0), orden=0.56, seccion='antebrazo')
    for i, (yb, rx, rz) in enumerate(((70, 34, 30), (162, 30, 26), (250, 26, 22))):
        an = CrossSection.circle(1.0, 48).scale((rx, rz)) - CrossSection.circle(1.0, 48).scale((rx - 9, rz - 9))
        bz(f'mamparo_{i}', 'mamparo', en_y(an, yb - 2.5, 5), 'aluminio_oscuro', 'antebrazo', bisel=0.4, montaje=(0, 0, 18), orden=0.57, seccion='antebrazo')
    hor = caja((-28, 256, -14), (28, 272, 14)) - cil(12, (0, 250, 0), (0, 280, 0), 40)
    for s in (-1, 1): hor = hor + en_x(hull(rect(16, 28, (264, 0)), circ(11, (LA, 0), 48)) - circ(4.2, (LA, 0), 24), 23 if s > 0 else -29, 6)
    bz('horquilla_muneca', 'horquilla de la muñeca', hor, 'aluminio', 'antebrazo', bisel=0.6, montaje=(0, 20, 0), orden=0.6, seccion='antebrazo')
    for s in (-1, 1):
        bz(f'perno_muneca_x_{"m" if s > 0 else "l"}', 'perno', cil(4, (s * 18, LA, 0), (s * 31, LA, 0), 24), 'cromo', 'antebrazo', bisel=0.2, montaje=(s * 12, 0, 0), orden=0.7, seccion='muneca')
        bz(f'perno_muneca_x_{"m" if s > 0 else "l"}_tapa', 'tapa', orientar(torno([(0, 0), (6, 0), (6, 1.6), (4.5, 2.6), (0, 2.6)], 6), (s * 31, LA, 0), (s, 0, 0)), 'acero_negro', 'antebrazo', bisel=0.15, montaje=(s * 8, 0, 0), orden=0.93, giro=2, seccion='muneca')
    # bomba y bloque hidráulico (entre los largueros), caja de empalme
    bomba = eje_y(torno([(0, 88), (9, 88), (10, 90), (10, 140), (9, 142), (0, 142)], 48)).translate((0, 0, -3))
    for k in range(7): bomba = bomba - eje_y(torno([(9.2, 96 + k * 6), (10.5, 96 + k * 6), (10.5, 98 + k * 6), (9.2, 98 + k * 6)], 48)).translate((0, 0, -3))
    bz('bomba', 'bomba hidráulica', bomba, 'anodizado', 'antebrazo', bisel=0.4, montaje=(0, 0, -30), orden=0.58, seccion='antebrazo')
    bz('bloque_hidraulico', 'bloque hidráulico', caja((-11, 143, -12), (11, 160, 5)), 'aluminio', 'antebrazo', bisel=0.5, montaje=(0, 0, -26), orden=0.59, seccion='antebrazo')
    for s in (-1, 1):
        bz(f'racor_antebrazo_{"m" if s > 0 else "l"}', 'racor', orientar(torno([(0, 0), (3.5, 0), (3.5, 2.5), (2.6, 2.5), (2.6, 5), (0, 5)], 6), (s * 6, 152, -12), (0, 0, -1)), 'bronce', 'antebrazo', bisel=0.12, montaje=(0, 0, -8), orden=0.63, seccion='antebrazo')
    for s in (-1, 1):                                                            # orejas de anclaje de los cilindros de la muñeca
        for e_ in (-1, 1):
            bz(f'soporte_muneca_{s:+d}{e_:+d}', 'oreja de anclaje', en_x(hull(rect(20, 4, (170, -21)), circ(5, (172, -26), 24)) - circ(2.1, (172, -26), 16), s * 13 + e_ * 5.5 - 1.5, 3),
               'aluminio_oscuro', 'antebrazo', bisel=0.3, montaje=(0, 0, -12), orden=0.58, seccion='antebrazo')
    bz('caja_empalme', 'caja de empalme', caja((-9, 222, -3), (9, 240, 7)) - caja((-7.5, 238, -1.5), (7.5, 242, 5.5)), 'plastico_negro', 'antebrazo', bisel=0.4, montaje=(0, 0, 18), orden=0.6, seccion='antebrazo')
    # intercambiador de calor: base de cobre, brasa, aletas y caños de calor
    bz('intercambiador_base', 'base del intercambiador', caja((-17, 80, 13), (17, 150, 16)), 'cobre', 'antebrazo', bisel=0.3, montaje=(0, 0, 20), orden=0.61, seccion='antebrazo')
    bz('intercambiador_brasa', 'brasa', caja((-16, 81, 16), (16, 149, 16.8)) + caja((-16.5, 81, 16.8), (-15.6, 149, 30)) + caja((15.6, 81, 16.8), (16.5, 149, 30)), 'luz_brasa', 'antebrazo', bisel=0.0, montaje=(0, 0, 22), orden=0.62, seccion='antebrazo')
    for k, y in enumerate(np.arange(82.0, 148.0, 4.4)):
        bz(f'aleta_{k}', 'aleta', caja((-16, y, 16.8), (16, y + 1.1, 31)), 'aluminio_oscuro', 'antebrazo', bisel=0.15, montaje=(0, 0, 24), orden=0.63, seccion='antebrazo')
    for k, x in enumerate((-10.0, 0.0, 10.0)):
        bz(f'cano_calor_{k}', 'caño de calor', cil(2.2, (x, 76, 20), (x, 154, 20), 20), 'cobre', 'antebrazo', bisel=0.1, montaje=(0, -30, 0), orden=0.64, seccion='antebrazo')
    # blindaje: placa dorsal facetada con rejilla sobre el intercambiador, nervio central, laterales
    y0, y1, e = Y_ANT
    dor = cascara(CAM_DOR, 2.6, y0, y1, e) ^ planta([(-50, 82), (-20, 78), (20, 78), (50, 82), (50, 254), (0, 266), (-50, 254)])
    dor = dor - planta([(-15, 86), (15, 86), (15, 146), (-15, 146)])
    bz('placa_dorsal', 'placa dorsal del antebrazo', dor, 'pintura_b', 'antebrazo', bisel=0.7, seg=3, montaje=(0, 0, 40), orden=0.8, seccion='antebrazo')
    for k, y in enumerate(np.arange(92.0, 144.0, 10.0)):                         # rejilla: lamas a 45° con luz entre ellas
        s_ = 1 + (e - 1) * (y - y0) / (y1 - y0)
        lama = orientar(caja((-15.5, -0.6, -2.6), (15.5, 0.6, 2.6)), (0, y, 47.5 * s_ - 2.0), (0, -0.707, 0.707))
        bz(f'lama_{k}', 'lama de rejilla', lama, 'pintura_b', 'antebrazo', bisel=0.2, montaje=(0, 0, 30), orden=0.82, seccion='antebrazo')
    cam_n = [(-6, 47.5), (-3.5, 52), (3.5, 52), (6, 47.5)]
    ner = cascara(cam_n, 6.0, y0, y1, e) ^ planta([(-10, 156), (10, 156), (10, 250), (0, 262), (-10, 250)])
    bz('nervio_dorsal', 'nervio dorsal', ner, 'pintura_titanio_b', 'antebrazo', bisel=0.5, seg=3, montaje=(0, 0, 36), orden=0.83, seccion='antebrazo')
    for s in (-1, 1):
        cam = [(s * x, z) for x, z in CAM_LAD]
        lad = cascara(cam, 2.4, y0, y1, e) ^ perfil([(84, 20), (72, -30), (100, -30), (244, -30), (256, 20)])
        bz(f'placa_lado_{"m" if s > 0 else "l"}', 'placa lateral del antebrazo', lad, 'pintura_b' if s < 0 else 'pintura_titanio_b', 'antebrazo', bisel=0.6, seg=3, montaje=(s * 36, 0, -6), orden=0.81, seccion='antebrazo')
        for j, yy in enumerate((96.0, 236.0)):
            O, U, W, n = faceta(cam, 1, y0, y1, e, yy, 0.5, -1.0)
            bz(f'placa_lado_{"m" if s > 0 else "l"}_tornillo_{j}', 'tornillo avellanado M3', orientar(G.tornillo_avellanado(3, 6), O + n * 1.0, n), 'tornillo', 'antebrazo', bisel=0.08, montaje=tuple(n * 8), orden=0.97, giro=4)
    for j, (k, yy) in enumerate(((0, 100), (4, 100), (0, 240), (4, 240), (1, 170), (3, 170))):
        O, U, W, n = faceta(CAM_DOR, k, y0, y1, e, yy, 0.5, -1.3)
        bz(f'placa_dorsal_tornillo_{j}', 'tornillo avellanado M3', orientar(G.tornillo_avellanado(3, 6), O + n * 1.3, n), 'tornillo', 'antebrazo', bisel=0.08, montaje=tuple(n * 8), orden=0.97, giro=4)

# ---------------- muñeca ----------------
def muneca():
    ani = eje_y(torno([(15, -6), (22, -6), (22, 6), (15, 6)], 96))
    for v in ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1)):
        ani = ani + cil(6, tuple(np.array(v) * 20), tuple(np.array(v) * 24.5), 24)
    bz('cardan', 'anillo del cardán', ani, 'acero', 'muneca_x', bisel=0.4, montaje=(0, 0, 20), orden=0.66, seccion='muneca')
    pl = en_y(circ(27, n=96) - circ(19.5, n=96), 21, 5.4)
    for s in (-1, 1):
        pl = pl + en_z(hull(rect(16, 6, (0, 18)), circ(9.5, (0, 0), 40)) - circ(4.2, (0, 0), 24), 24 if s > 0 else -30, 6)
        for e in (-1, 1):
            pl = pl + en_x(hull(rect(5.4, 4, (23.7, -21)), circ(4.5, (18, -27), 24)) - circ(2.1, (18, -27), 16), s * 14 + e * 5 - 1.5, 3)
    bz('horquilla_mano', 'horquilla de la mano', pl, 'aluminio', 'muneca_z', bisel=0.4, montaje=(0, 16, 0), orden=0.68, seccion='muneca')
    for s in (-1, 1):
        bz(f'perno_muneca_z_{"s" if s > 0 else "i"}', 'perno', cil(4, (0, 0, s * 18), (0, 0, s * 31), 24), 'cromo', 'muneca_z', bisel=0.2, montaje=(0, 0, s * 12), orden=0.71, seccion='muneca')
        bz(f'perno_muneca_z_{"s" if s > 0 else "i"}_tapa', 'tapa', orientar(torno([(0, 0), (6, 0), (6, 1.6), (4.5, 2.6), (0, 2.6)], 6), (0, 0, s * 31), (0, 0, s)), 'acero_negro', 'muneca_z', bisel=0.15, montaje=(0, 0, s * 8), orden=0.93, giro=2, seccion='muneca')
    circulo_pernos('muneca_z', 'horquilla_mano_perno', 8, 23.2, ((1, 0, 0), (0, 0, 1)), (0, 21, 0), (0, -1, 0), d=2, largo=6, montaje=6, orden=0.94, a0=math.pi / 8)

# ---------------- cilindros hidráulicos (apuntados por el rig) ----------------
ACT = {   # nombre: (marco ancla, punto, marco mano, punto, radio del cuerpo, largo del cuerpo, radio del vástago, largo del vástago)
    'biceps_m': ('brazo', (12, 118, 30), 'codo', (12, 40, 34), 9.0, 150.0, 4.2, 128.0),
    'biceps_l': ('brazo', (-12, 118, 30), 'codo', (-12, 40, 34), 9.0, 150.0, 4.2, 128.0),
    'triceps': ('brazo', (0, 112, -30), 'codo', (0, -24, -32), 9.0, 140.0, 4.2, 128.0),
    'muneca_m': ('antebrazo', (13, 172, -26), 'muneca_z', (14, 18, -27), 6.5, 80.0, 3.0, 72.0),
    'muneca_l': ('antebrazo', (-13, 172, -26), 'muneca_z', (-14, 18, -27), 6.5, 80.0, 3.0, 72.0),
}
def cilindros():
    for nom, (m0, p0, m1, p1, r, L, rv, Lv) in ACT.items():
        c, v = f'act_{nom}_c', f'act_{nom}_v'; sec = 'antebrazo' if nom.startswith('muneca') else 'codo'
        cue = torno([(0, 0), (r * 0.62, 0), (r * 0.62, 3), (r, 6), (r, L - 8), (r + 1.2, L - 6), (r + 1.2, L), (rv + 0.6, L), (rv + 0.6, L + 3), (0, L + 3)], 48)
        cue = cue - torno([(r - 0.4, L * 0.3), (r + 0.5, L * 0.3), (r + 0.5, L * 0.3 + 1.2), (r - 0.4, L * 0.3 + 1.2)], 48)
        ojo = en_x(hull(circ(r * 0.55, (0, 0), 24), rect(r * 1.1, 4, (0, 2))) - circ(2.6 if r > 7 else 2.1, (0, 0), 20), -r * 0.3, r * 0.6)   # ojo trasero, perno en x
        bz(f'{nom}_cuerpo', 'cilindro hidráulico', cue + ojo,
           'anodizado' if r > 7 else 'acero_negro', c, bisel=0.5, montaje=(0, 0, -20), orden=0.64, seccion=sec)
        bz(f'{nom}_collar', 'collar del cilindro', torno([(r, L * 0.62), (r + 1.0, L * 0.62), (r + 1.0, L * 0.62 + 5), (r, L * 0.62 + 5)], 48), 'pintura_titanio_b', c, bisel=0.3, montaje=(0, 0, -20), orden=0.65, seccion=sec)
        bz(f'{nom}_racor', 'racor', orientar(torno([(0, 0), (2.6, 0), (2.6, 2), (2, 2), (2, 4.5), (0, 4.5)], 6), (r - 0.3, 0, 12), (1, 0, 0)), 'bronce', c, bisel=0.1, montaje=(10, 0, 0), orden=0.66, seccion=sec)
        vas = torno([(0, 0), (rv, 0), (rv, Lv), (0, Lv)], 32)
        ojo_v = en_x(hull(circ(rv * 1.35, (0, 0), 24), rect(rv * 2.2, 4, (0, 2))) - circ(2.6 if r > 7 else 2.1, (0, 0), 20), -rv * 0.8, rv * 1.6)
        bz(f'{nom}_vastago', 'vástago cromado', vas, 'cromo', v, bisel=0.0, montaje=(0, 0, -14), orden=0.67, seccion=sec)
        bz(f'{nom}_horquilla', 'horquilla del vástago', ojo_v, 'acero', v, bisel=0.2, montaje=(0, 0, -14), orden=0.67, seccion=sec)
        for k_, (m_, p_) in enumerate(((m0, p0), (m1, p1))):                    # pernos de articulación
            bz(f'{nom}_perno_{k_}', 'perno', cil(2.5 if r > 7 else 2.0, (p_[0] - (9 if r > 7 else 7), p_[1], p_[2]), (p_[0] + (9 if r > 7 else 7), p_[1], p_[2]), 16), 'cromo', m_, bisel=0.1, montaje=(10, 0, 0), orden=0.7, seccion=sec)

# ---------------- materiales del brazo ----------------
def materiales_brazo():
    def simple(n, col, met, rug, **kw):
        m = G.mat(n); b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = tuple(col) + (1,); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rug
        for k, v in kw.items(): b.inputs[k].default_value = v
        return m, b
    simple('acero_banco', (0.06, 0.062, 0.058), 0.6, 0.55)
    m, b = simple('luz_brasa', H.AMBAR, 0.0, 0.4); b.inputs['Emission Color'].default_value = (1.0, 0.3, 0.04, 1); b.inputs['Emission Strength'].default_value = 24.0
    m, b = simple('manguera', (0.012, 0.012, 0.013), 0.0, 0.62)
    m, b = simple('luz_tubo', H.AMBAR, 0.0, 0.08, **{'Coat Weight': 0.8}); b.inputs['Emission Color'].default_value = H.AMBAR + (1,); b.inputs['Emission Strength'].default_value = 5.0
    # músculo artificial: haz de fibras rojo oscuro bajo una funda brillante (franjas a lo largo en u)
    m = G.mat('musculo'); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.12, 0.012, 0.008, 1); b.inputs['Roughness'].default_value = 0.35; b.inputs['Coat Weight'].default_value = 0.7
    uv = nt.nodes.new('ShaderNodeUVMap'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs['UV'], sp.inputs[0])
    mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 2 * math.pi * 14; nt.links.new(sp.outputs['X'], mu.inputs[0])
    sn = nt.nodes.new('ShaderNodeMath'); sn.operation = 'SINE'; nt.links.new(mu.outputs[0], sn.inputs[0])
    bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.6; bu.inputs['Distance'].default_value = 0.4; nt.links.new(sn.outputs[0], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], b.inputs['Normal'])
    # franjas de peligro grandes (amarillo/negro a 45°, ~25 mm)
    m = G.mat('peligro'); nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.5
    tc = nt.nodes.new('ShaderNodeTexCoord'); wv = nt.nodes.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'DIAGONAL'; wv.inputs['Scale'].default_value = 0.035
    nt.links.new(tc.outputs['Object'], wv.inputs['Vector'])
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.interpolation = 'CONSTANT'; cr.color_ramp.elements[0].color = (0.75, 0.5, 0.02, 1); cr.color_ramp.elements[1].position = 0.5; cr.color_ramp.elements[1].color = (0.01, 0.01, 0.01, 1)
    nt.links.new(wv.outputs['Fac'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], b.inputs['Base Color'])

# ---------------- escena ----------------
MAR = {}; CAB = []; col = None
def objeto(nombre, data):
    """bpy.data.objects.new falla de vez en cuando con MemoryError ("couldn't create BPy_rna object") para un nombre
    que acaba de liberarse (los '_h_' del horneado); con otro nombre y renombrado después, no"""
    try: return bpy.data.objects.new(nombre, data)
    except MemoryError:
        ob = bpy.data.objects.new(nombre + '~', data); ob.name = nombre; return ob
def vacio(nombre, padre=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(nombre, None); e.empty_display_size = 6; col.objects.link(e)
    if padre: e.parent = MAR[padre]
    e.location = loc; MAR[nombre] = e; return e
def cable(nombre, ruta, r, mat_, lados=12, muestras=120, tipo='cable', orden=0.7, seccion='brazo', b=None):
    me = bpy.data.meshes.new('brazo_' + nombre); ob = bpy.data.objects.new('brazo_' + nombre, me); col.objects.link(ob)
    ob['ruta'] = json.dumps([[m, float(x), float(y), float(z)] for m, x, y, z in ruta]); ob['seccion'] = [r, b or r]; ob['lados'] = lados; ob['muestras'] = muestras
    ob['tipo'] = tipo; ob['orden'] = orden; ob['ref'] = [0, 0, 1]; ob['dedo'] = seccion
    me.materials.append(G.mat(mat_)); CAB.append(ob)
def calco_plano(nombre, txt, alto, neg, marco, O, U, W, mat_, sub=1, seccion='brazo'):
    V2, F = G.texto_2d(txt, alto, neg); V2, F = G.subdividir(V2, F, sub)
    P = np.asarray(O) + V2[:, :1] * np.asarray(U) + V2[:, 1:2] * np.asarray(W)
    me = G.mesh_de('brazo_' + nombre, P, F); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.materials.append(G.mat(mat_))
    ob = bpy.data.objects.new('brazo_' + nombre, me); col.objects.link(ob); ob.parent = MAR[marco]
    ob['tipo'] = 'calco'; ob['orden'] = 0.99; ob['montaje'] = [0, 0, 10]; ob['dedo'] = seccion
def franjas(nombre, marco, O, U, W, largo, alto, n, seccion='brazo'):
    """franjas de peligro amarillas como calco (paralelogramos), centradas en O a lo largo de U"""
    V, F = [], []
    for i in range(n):
        x0 = (i - (n - 1) / 2) * largo / n; q = [(x0 - largo / n * 0.25, -alto / 2), (x0 + largo / n * 0.25, -alto / 2), (x0 + largo / n * 0.25 + alto * 0.6, alto / 2), (x0 - largo / n * 0.25 + alto * 0.6, alto / 2)]
        k = len(V); V += q; F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    V, F = G.subdividir(np.array(V), np.array(F), 2)
    P = np.asarray(O) + V[:, :1] * np.asarray(U) + V[:, 1:2] * np.asarray(W)
    me = G.mesh_de('brazo_' + nombre, P, F); me.materials.append(G.mat('calco_amarillo'))
    ob = bpy.data.objects.new('brazo_' + nombre, me); col.objects.link(ob); ob.parent = MAR[marco]
    ob['tipo'] = 'calco'; ob['orden'] = 0.99; ob['montaje'] = [0, 0, 10]; ob['dedo'] = seccion

def construir():
    global col
    H.construir(cables_sueltos=False)                                          # la mano (fija G.ESTILO y los materiales)
    materiales_brazo()
    col = bpy.data.collections.new('brazo'); S.collection.children.link(col)
    vacio('banco'); vacio('hombro', 'banco', (0, 0, ALTO)); vacio('hombro_x', 'hombro'); vacio('brazo', 'hombro_x')
    vacio('codo', 'brazo', (0, LB, 0)); vacio('antebrazo', 'codo'); vacio('muneca_x', 'antebrazo', (0, LA, 0)); vacio('muneca_z', 'muneca_x')
    H.MAR['mano'].parent = MAR['muneca_z']; H.MAR['mano'].location = (0, Y_MANO, 1.0); MAR['mano'] = H.MAR['mano']
    for nom, (m0, p0, m1, p1, *_ ) in ACT.items():
        a = vacio(f'act_{nom}_ancla', m0, p0); b = vacio(f'act_{nom}_mani', m1, p1)
        c = vacio(f'act_{nom}_c', f'act_{nom}_ancla'); v = vacio(f'act_{nom}_v', f'act_{nom}_mani')
        k = c.constraints.new('DAMPED_TRACK'); k.target = b; k.track_axis = 'TRACK_Z'
        k = v.constraints.new('DAMPED_TRACK'); k.target = a; k.track_axis = 'TRACK_Z'
    if not SIN_BANCO: banco()
    hombro(); brazo(); codo(); antebrazo(); muneca(); cilindros()
    G.mallas(BRAZO)
    for p in BRAZO:
        if p['nombre'] not in G.MALLAS: continue
        ob = objeto(p['nombre'], G.MALLAS[p['nombre']]); col.objects.link(ob); ob.parent = MAR[p['marco']]
        ob['tipo'] = p['tipo']; ob['material'] = p['mat']; ob['orden'] = p['orden']; ob['giro'] = p['giro']; ob['montaje'] = p['montaje']; ob['dedo'] = p['seccion']
    # calcos: esténcil en la placa lateral del brazo y en la hombrera, franjas, advertencias en el antebrazo
    y0, y1, e = Y_LAT
    O, U, W, n = faceta(CAM_LAT, 2, y0, y1, e, 196, 0.5, 0.06)
    calco_plano('calco_lateral_modelo', 'NPX-G05', 11.0, True, 'brazo', O + W * 1.5, -U, W, 'calco_blanco', 1)
    calco_plano('calco_lateral_serie', 'BRAZO I · SN 0001', 2.6, False, 'brazo', O - W * 6.4, -U, W, 'calco_blanco', 1)
    O, U, W, n = faceta(CAM_LAT, 1, y0, y1, e, 236, 0.5, 0.06); franjas('franjas_lateral', 'brazo', O, -U, W, 26, 6, 6)
    y0, y1, e = Y_ANT
    O, U, W, n = faceta(CAM_DOR, 1, y0, y1, e, 118, 0.5, 0.06)
    calco_plano('calco_temp', '▲ ALTA TEMP', 3.2, True, 'antebrazo', O, -U, W, 'calco_amarillo', 1, 'antebrazo')
    O, U, W, n = faceta(CAM_DOR, 3, y0, y1, e, 205, 0.5, 0.06)
    calco_plano('calco_presion', '400 BAR', 3.4, True, 'antebrazo', O, U, -W, 'calco_blanco', 1, 'antebrazo')
    O, U, W, n = faceta(CAM_DOR, 1, y0, y1, e, 212, 0.5, 0.06); franjas('franjas_antebrazo', 'antebrazo', O, -U, W, 22, 5, 5, 'antebrazo')
    O, U, W, n = faceta(HOMBRERA, 4, -112, 140, 1.0, 6, 0.55, 0.08)
    calco_plano('calco_hombrera_nombre', 'G∃NOS', 15.0, True, 'hombro', O, (0, -1, 0), W if W[2] > 0 else -W, 'calco_blanco', 1, 'hombro')
    O, U, W, n = faceta(HOMBRERA, 4, -112, 140, 1.0, 6, 0.12, 0.08)
    calco_plano('calco_hombrera_modelo', 'NPX-G05 · UNIDAD 05', 4.0, False, 'hombro', O, (0, -1, 0), W if W[2] > 0 else -W, 'calco_blanco', 1, 'hombro')
    O, U, W, n = faceta(LAMINAS[0], 0, -104, 104, 1.0, 0, 0.5, 0.08); franjas('franjas_hombrera', 'hombro', O, (0, -1, 0), W if W[2] > 0 else -W, 110, 10, 11, 'hombro')
    # cables: el mazo de la mano sube por el centro del cardán, el antebrazo y el eje hueco del codo, da la vuelta por
    # fuera del brazo, entra al hombro por el eje del motor lateral y sale por la placa de montaje hasta el piso
    cable('mazo', [['mano', 0, -112, -1], ['mano', 0, -124, -1], ['muneca_x', 0, 0, 0], ['antebrazo', 0, 282, 2], ['antebrazo', 0, 250, 9], ['antebrazo', 0, 180, 9.5],
                   ['antebrazo', 0, 100, 9.5], ['antebrazo', 0, 64, 6], ['codo', 0, 30, 0], ['codo', -16, 4, 0], ['brazo', -40, LB, 0], ['brazo', -74, LB, 0], ['brazo', -84, LB - 16, 2],
                   ['brazo', -64, 284, 8], ['brazo', -50, 220, 10], ['brazo', -50, 150, 10], ['brazo', -48, 104, 14], ['hombro_x', -60, 74, 32], ['hombro_x', -100, 52, 26],
                   ['hombro_x', -118, 16, 6], ['hombro', -110, 0, 0], ['hombro', 112, 0, 0]] + ([['hombro', 150, 0, 0]] if SIN_BANCO else [['banco', 126, -2, ALTO - 10], ['banco', 140, -14, ALTO - 90], ['banco', 162, -36, ALTO - 210],
                   ['banco', 172, -150, 210], ['banco', 160, -244, 64], ['banco', 140, -236, 28.4], ['banco', 40, -190, 28.4], ['banco', -70, -160, 28.4],
                   ['banco', -110, -150, 4.2], ['banco', -300, -200, 4.2], ['banco', -700, -330, 4.2]]), 4.2, 'trenzado', lados=24, muestras=420, tipo='mazo trenzado', orden=0.55, seccion='brazo')
    for s in (-1, 1):
        cable(f'potencia_{"m" if s > 0 else "l"}', [['mano', s * 12.5, -119.6, -8.5], ['mano', s * 11, -126, -6], ['muneca_x', s * 6, 0, -6], ['antebrazo', s * 6, 280, -3],
                                                   ['antebrazo', s * 5, 252, 1], ['antebrazo', s * 4, 240, 2]], 2.2, 'cable_negro', lados=14, muestras=80, tipo='cable de potencia', orden=0.6, seccion='muneca')
        # mangueras: bloque → cilindros de la muñeca, bloque del brazo → bíceps
        cable(f'manguera_muneca_{"m" if s > 0 else "l"}', [['antebrazo', s * 6, 152, -16], ['antebrazo', s * 8, 158, -22], ['antebrazo', s * 12, 164, -30], ['act_muneca_' + ('m' if s > 0 else 'l') + '_c', 9.0, 0, 12]],
              2.0, 'manguera', lados=12, muestras=50, tipo='manguera hidráulica', orden=0.7, seccion='antebrazo')
        cable(f'manguera_biceps_{"m" if s > 0 else "l"}', [['brazo', s * 8, 101, 32], ['brazo', s * 10, 106, 40], ['act_biceps_' + ('m' if s > 0 else 'l') + '_c', 11.0, 0, 12]],
              2.4, 'manguera', lados=12, muestras=40, tipo='manguera hidráulica', orden=0.7, seccion='brazo')
        # conductos de luz: antebrazo en la junta entre la placa dorsal y la lateral; brazo bajo la placa lateral/medial
        y0, y1, e = Y_ANT; sc = lambda yy: 1 + (e - 1) * (yy - y0) / (y1 - y0)
        cable(f'conducto_antebrazo_{"m" if s > 0 else "l"}', [['antebrazo', s * 22, 66, 6]] + [['antebrazo', s * 40.6 * sc(yy), yy, 6.0 * sc(yy)] for yy in (84, 130, 180, 230)] + [['antebrazo', s * 20, 262, 6]],
              1.7, 'luz_tubo', lados=12, muestras=80, tipo='conducto de luz', orden=0.78, seccion='antebrazo')
        cable(f'conducto_brazo_{"m" if s > 0 else "l"}', [['brazo', s * 26, 96, -26], ['brazo', s * 36, 130, -42], ['brazo', s * 37, 200, -43], ['brazo', s * 36, 262, -40], ['brazo', s * 46, 300, -24]],
              1.7, 'luz_tubo', lados=12, muestras=80, tipo='conducto de luz', orden=0.78, seccion='brazo')
        for k, z in enumerate((-15.0, -5.0, 5.0, 15.0)):                         # músculos artificiales
            cable(f'musculo_{"m" if s > 0 else "l"}_{k}', [['hombro_x', s * 24, 62, z], ['brazo', s * 27, 122, z * 1.05], ['brazo', s * 33, 186, z * 1.12], ['brazo', s * 29, 246, z * 1.05], ['brazo', s * 30, 262, z * 0.9]],
                  4.6, 'musculo', lados=14, muestras=60, tipo='músculo artificial', orden=0.4, seccion='brazo')
    cable('manguera_triceps', [['brazo', 0, 101, -32], ['brazo', 4, 106, -40], ['act_triceps_c', 11.0, 0, 12]], 2.4, 'manguera', lados=12, muestras=40, tipo='manguera hidráulica', orden=0.7)
    return MAR

POSES = {  # hombro_x, brazo (rotación), codo, antebrazo (pronación), muñeca x, muñeca z, pose de la mano
    'reposo': (-84, 0, 14, -70, 0, 0, 'relajada'),
    'guardia': (-70, 0, 102, -84, 8, 0, 'puno'),
    'canon': (-6, 0, 6, 0, 78, 0, 'extendida'),
    'recto': (0, 0, 0, 0, 0, 0, 'abierta'),
}
def posar(nombre):
    hx, hb, co, an, mx, mz, _ = POSES[nombre]
    MAR['hombro_x'].rotation_euler = (rad(hx), 0, 0); MAR['brazo'].rotation_euler = (0, rad(hb), 0)
    MAR['codo'].rotation_euler = (rad(co), 0, 0); MAR['antebrazo'].rotation_euler = (0, rad(an), 0)
    MAR['muneca_x'].rotation_euler = (rad(mx), 0, 0); MAR['muneca_z'].rotation_euler = (0, 0, rad(mz))

if __name__ == '__main__':
    OUT = sys.argv[1]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    construir(); posar(os.environ.get('POSE_BRAZO', 'guardia'))
    G.rehacer_cables(primera=True)
    por_tipo = H.conteo()
    for p in BRAZO: por_tipo[p['tipo']] = por_tipo.get(p['tipo'], 0) + 1
    for c in CAB: por_tipo[c['tipo']] = por_tipo.get(c['tipo'], 0) + 1
    ncalcos = len([o for o in bpy.data.objects if o.get('tipo') == 'calco'])
    total = sum(por_tipo.values()); nmano = sum(H.conteo().values())
    json.dump(dict(piezas=total, piezas_mano=nmano, piezas_brazo=total - nmano, calcos=ncalcos, estilo=H.ESTILO, poses=POSES,
                   por_tipo=dict(sorted(por_tipo.items(), key=lambda x: -x[1]))), open(os.path.splitext(OUT)[0] + '.json', 'w'), indent=1, ensure_ascii=False)
    S['brazo'] = 1
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    print('OK', total, 'piezas (mano', nmano, '),', ncalcos, 'calcos')
