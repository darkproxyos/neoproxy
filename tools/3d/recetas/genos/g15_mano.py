"""GENOS · 15: la mano completa. Los cinco dedos son el módulo del meñique (g12) a distinta escala, como los haría
un fabricante: índice ×1,10, medio ×1,20, anular ×1,14, meñique ×1,00 y el pulgar ×1,15 montado de costado en
oposición (su carcasa es el motor de la CMC, su P1 el metacarpo). La palma: travesaño de nudillos con ventanas para
los conectores y separadores tubulares hasta la brida de cada dedo, rieles que se angostan hacia la muñeca, espina
central, placa de control con disipador, barras de cobre y capacitores; blindaje del dorso en paneles con una junta
central que deja ver los mazos; abajo, placa palmar con almohadillas y el emisor hexagrama de Genos; atrás, la muñeca
(brida, rodamiento, disco de acople con pernos, dos conectores circulares y el mazo trenzado que se va).
Ejes de la mano: dedos hacia +y, dorso +z, pulgar hacia +x: es la mano IZQUIERDA, palma abajo, porque el meñique
(g12) se diseñó con su lado radial en +x. La palma se construye como derecha (pulgar en −x) y al final se refleja
entera; los dedos no se reflejan (sus calcos quedarían en espejo): se colocan con x y abducción invertidas. Así los
textos, que corren hacia la punta, se leen derechos en las vistas de 3/4 desde el lado del pulgar. mm.
Estilo (env ESTILO): 'militar' (por defecto: blindaje facetado, acero pavonado, costuras y emisor ámbar) o 'azul'.
Es también un módulo: construir() arma la mano en la escena y devuelve sus marcos (lo usa el brazo, g18).
uso: python g15_mano.py SALIDA.blend"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from manifold3d import Manifold
import g12_menique as G
from manifold3d import JoinType
from g12_menique import circ, rect, poly, redondear, hull, en_x, en_y, en_z, torno, orientar, caja, cil, hexagono, tornillo_allen, tornillo_boton, arandela, octogono, concha, superficie
rad = math.radians
S = bpy.context.scene
ESTILO = os.environ.get('ESTILO', 'militar')
AMBAR = (1.0, 0.36, 0.05)

# ---------------- dedos ----------------
DEDOS = [  # prefijo, nombre, escala, x del eje, y de la MCP, z, abducción de reposo (+ hacia el pulgar), código
    dict(pref='i_', nombre='índice', s=1.10, x=-35.9, y=-3.0, z=0.0, abd=7, codigo='NPX-G05  L2'),
    dict(pref='m_', nombre='medio', s=1.20, x=-11.8, y=0.0, z=0.6, abd=1, codigo='NPX-G05  L3'),
    dict(pref='a_', nombre='anular', s=1.14, x=12.8, y=-2.0, z=0.0, abd=-4, codigo='NPX-G05  L4'),
    dict(pref='e_', nombre='meñique', s=1.00, x=35.5, y=-9.0, z=-1.6, abd=-10, codigo='NPX-G05  L5'),
]
# pulgar: origen del módulo, hacia dónde apunta (y local) y hacia dónde mira su dorso/uña (z local). Con la uña hacia
# afuera, su flexión lo cruza por debajo de la palma: eso es la oposición.
PULGAR = dict(pref='p_', nombre='pulgar', s=1.15, codigo='NPX-G05  L1', O=(-58.0, -62.0, -7.0), y=(-0.50, 0.84, -0.16), z=(-0.80, -0.30, 0.52))
ESPEJO = True; SX = -1.0 if ESPEJO else 1.0
def marco_pulgar(espejo=False):
    """marco del pulgar; reflejado es Sx·R·Sx (sigue siendo una rotación: el módulo no se refleja)"""
    from mathutils import Vector as V, Matrix as Mx
    k = -1.0 if espejo else 1.0; e = lambda v: V((k * v[0], v[1], v[2]))
    y = e(PULGAR['y']).normalized(); z = e(PULGAR['z']); z = (z - z.dot(y) * y).normalized(); x = y.cross(z)
    R = Mx((x, y, z)).transposed().to_4x4(); R.translation = e(PULGAR['O']); return R
Y_TRAV = (-44.0, -38.0)                 # travesaño de nudillos (y trasera, y delantera)

# ---------------- piezas de la palma ----------------
PALMA = []
def pz(nombre, tipo, M, mat, marco='mano', bisel=0.2, seg=2, montaje=(0, 0, 0), orden=0.1, giro=0.0):
    PALMA.append(dict(nombre='palma_' + nombre, tipo=tipo, M=M, mat=mat, marco=marco, bisel=bisel, seg=seg, montaje=list(montaje), orden=orden, giro=giro))

def pol(pts):
    """polígono antihorario (manifold sólo rellena los positivos)"""
    a = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]))
    return poly(pts if a > 0 else pts[::-1])
def riel_x(y, lado):
    """borde exterior de la palma: se angosta de los nudillos (y −38) a la muñeca (y −100)"""
    f = (y + 38) / -62.0
    return lado * (49.5 - 15.5 * f) if lado < 0 else lado * (50.5 - 16.5 * f)

def chasis():
    # travesaño de nudillos: barra mecanizada con una ventana por conector y alojamientos para los separadores
    y0, y1 = Y_TRAV
    tr = caja((-50.5, y0, -7.0), (51.5, y1, 4.0))
    for d in DEDOS:
        s = d['s']
        tr = tr - caja((d['x'] - 4.0 * s, y0 - 1, d['z'] - 1.6 * s), (d['x'] + 4.0 * s, y1 + 1, d['z'] + 3.4 * s))          # paso del conector
        for x in (-6.6, 6.6):
            for z in (-5.4, 4.6): tr = tr - cil(0.95 * s, (d['x'] + x * s, y0 - 1, d['z'] + z * s), (d['x'] + x * s, y1 + 1, d['z'] + z * s), 16)
    for x in np.linspace(-42, 44, 9): tr = tr - caja((x - 0.5, y0 + 1.2, 3.2), (x + 0.5, y1 - 1.2, 4.5))                  # ranuras superiores
    pz('travesano', 'travesaño de nudillos', tr, 'aluminio', bisel=0.35, seg=3, montaje=(0, -30, 0), orden=0.0)
    # separadores tubulares travesaño → brida de cada dedo, con el perno largo adentro y su cabeza atrás
    for d in DEDOS:
        s = d['s']; yb = d['y'] - 26.0 * s
        for x in (-6.6, 6.6):
            for z in (-5.4, 4.6):
                px, pz_ = d['x'] + x * s, d['z'] + z * s
                L = yb - y1
                if L > 0.3:
                    sep = torno([(1.6 * s, 0), (2.25 * s, 0), (2.25 * s, L), (1.6 * s, L)], 6)
                    pz(f'{d["pref"]}separador_{x:+.0f}{z:+.0f}', 'separador de brida', orientar(sep, (px, y1, pz_), (0, 1, 0)), 'aluminio_oscuro', bisel=0.1, montaje=(0, -12, 0), orden=0.12)
                pz(f'{d["pref"]}perno_{x:+.0f}{z:+.0f}', 'tornillo allen M2', orientar(tornillo_allen(1.8, 6.0), (px, y0, pz_), (0, -1, 0)), 'tornillo', bisel=0.06, montaje=(0, -10, 0), orden=0.92, giro=4)
    # rieles laterales (se angostan hacia la muñeca) con bolsillos y nervios
    for lado, nom in ((-1, 'radial'), (1, 'cubital')):
        xs_ext = [riel_x(y, lado) for y in (-38, -100)]
        pts = [(xs_ext[0], -38), (xs_ext[0] - lado * 5.5, -38), (xs_ext[1] - lado * 5.0, -100), (xs_ext[1], -100)]
        r = en_z(pol(pts), -7.0, 8.5)
        for k in range(4):
            yc = -50 - k * 13.5; xc = riel_x(yc, lado) - lado * 2.7
            r = r - caja((xc - 3.5, yc - 4.5, -4.8), (xc + 3.5, yc + 4.5, 0.4))
        pz(f'riel_{nom}', 'riel lateral', r, 'aluminio', bisel=0.3, seg=3, montaje=(lado * 25, 0, 0), orden=0.02)
    # espina central y puente de muñeca
    esp = caja((-5.0, -100.0, -7.0), (5.0, -44.0, -1.0))
    for k in range(5): esp = esp - caja((-3.6, -95 + k * 10.5, -5.5), (3.6, -88 + k * 10.5, -1.5))
    pz('espina', 'espina central', esp, 'aluminio', bisel=0.25, seg=3, montaje=(0, 0, -25), orden=0.03)
    pu = caja((riel_x(-96, -1) + 4.5, -100.0, -7.0), (riel_x(-96, 1) - 4.5, -94.0, 3.0)) - caja((-9, -101, -3), (9, -93, 4))
    pz('puente', 'puente de muñeca', pu, 'aluminio', bisel=0.3, seg=3, montaje=(0, -20, 0), orden=0.04)
    for k, y in enumerate((-58.0, -77.0)):                                           # cruces finos riel–espina
        for lado in (-1, 1):
            xa, xb = sorted((lado * 5.0, riel_x(y, lado) - lado * 5.0))
            pz(f'cruce_{k}_{"r" if lado < 0 else "c"}', 'cruce del chasis', caja((xa, y - 1.6, -5.5), (xb, y + 1.6, -3.0)), 'aluminio_oscuro', bisel=0.15, montaje=(0, 0, -15), orden=0.05)

def electronica():
    # placa de control sobre la espina: SoC con disipador, 5 drivers, capacitores, inductores, conectores de los mazos
    x0, x1, y0, y1, z = -17.0, 17.0, -84.0, -60.0, 1.2
    pcb = en_z(redondear(rect(x1 - x0, y1 - y0, ((x0 + x1) / 2, (y0 + y1) / 2)), 1.2), z, 1.0)
    for x in (x0 + 1.8, x1 - 1.8):
        for y in (y0 + 1.8, y1 - 1.8): pcb = pcb - cil(0.6, (x, y, z - 1), (x, y, z + 2), 12)
    pz('pcb', 'placa de control', pcb, 'pcb', bisel=0.06, montaje=(0, 0, 14), orden=0.3)
    for x in (x0 + 1.8, x1 - 1.8):
        for y in (y0 + 1.8, y1 - 1.8):
            pz(f'pcb_sep_{x:+.0f}{y:+.0f}', 'separador', orientar(torno([(0.6, 0), (1.1, 0), (1.1, z + 1.0), (0.6, z + 1.0)], 6), (x, y, -1.0), (0, 0, 1)), 'bronce', bisel=0.0, montaje=(0, 0, 12), orden=0.28)
            pz(f'pcb_tor_{x:+.0f}{y:+.0f}', 'tornillo allen M1', orientar(tornillo_allen(1.0, 2.0, (1.7, 0.9)), (x, y, z + 1.0), (0, 0, 1)), 'tornillo', bisel=0.02, montaje=(0, 0, 8), orden=0.9, giro=3)
    zs = z + 1.0
    pz('soc', 'SoC', caja((-5.5, -77.5, zs), (5.5, -66.5, zs + 1.1)), 'chip', bisel=0.08, montaje=(0, 0, 10), orden=0.32)
    dis = caja((-6.5, -78.5, zs + 1.1), (6.5, -65.5, zs + 2.0))
    for k in range(11): dis = dis + caja((-6.5, -78.0 + k * 1.2, zs + 2.0), (6.5, -77.5 + k * 1.2, zs + 5.0))
    pz('disipador', 'disipador', dis, 'aluminio_oscuro', bisel=0.05, montaje=(0, 0, 18), orden=0.34)
    for i, x in enumerate(np.linspace(-13.5, 13.5, 5)):                          # un driver por dedo, en fila
        pz(f'driver_{i}', 'driver de motor', caja((x - 1.7, -63.6, zs), (x + 1.7, -61.2, zs + 0.9)), 'chip', bisel=0.05, montaje=(0, 0, 8), orden=0.33)
        con = caja((x - 2.4, -84.6, zs), (x + 2.4, -81.4, zs + 2.6)) - caja((x - 2.0, -84.0, zs + 0.4), (x + 2.0, -81.0, zs + 2.3))
        pz(f'conector_{i}', 'conector de mazo', con, 'plastico_blanco', bisel=0.05, montaje=(0, -6, 6), orden=0.36)
    for i, (x, y) in enumerate(((-13.5, -70.0), (-13.5, -74.5), (13.5, -70.0), (13.5, -74.5))):
        cap = torno([(0, 0), (1.9, 0), (1.9, 4.2), (1.75, 4.45), (0, 4.45)], 32)
        pz(f'capacitor_{i}', 'capacitor electrolítico', cap.translate((x, y, zs)), 'capacitor', bisel=0.0, montaje=(0, 0, 12), orden=0.35)
        pz(f'capacitor_{i}_tapa', 'capacitor (tapa)', torno([(0, 4.45), (1.75, 4.45), (1.75, 4.5), (0, 4.5)], 32).translate((x, y, zs)), 'acero', bisel=0.0, montaje=(0, 0, 12), orden=0.35)
    for i, (x, y) in enumerate(((-9.0, -80.5), (9.0, -80.5))):
        pz(f'inductor_{i}', 'inductor', caja((x - 1.8, y - 1.8, zs), (x + 1.8, y + 1.8, zs + 2.0)), 'chip', bisel=0.1, montaje=(0, 0, 10), orden=0.34)
    # barras de cobre de potencia a los costados de la espina con sus terminales
    for lado in (-1, 1):
        b = caja((lado * 7.0 - 1.2, -96.0, -1.0), (lado * 7.0 + 1.2, -46.0, 0.6))
        pz(f'barra_{"r" if lado < 0 else "c"}', 'barra de cobre', b, 'cobre', bisel=0.12, montaje=(0, 0, 10), orden=0.25)
        for y in (-94.0, -48.0):
            pz(f'barra_{"r" if lado < 0 else "c"}_tor_{y:.0f}', 'tornillo allen M1.6', orientar(tornillo_allen(1.4, 2.0), (lado * 7.0, y, 0.6), (0, 0, 1)), 'tornillo', bisel=0.03, montaje=(0, 0, 6), orden=0.9, giro=3)

DORSO = {}
def dorso():
    """blindaje del dorso: cáscara elíptica que se ensancha hacia los nudillos, en paneles con juntas, rejillas,
    avellanados y una junta central que deja ver mazos y placa"""
    c = (-97.0, -40.0, 37.5, 51.0, 9.6, 12.2, 1.4); DORSO['c'] = c
    sh = concha(*c, ang=80)
    Y_C = -74.0                                                                  # junta entre la placa carpiana y las de metacarpo
    tras = sh ^ caja((-60, -97, -20), (60, Y_C - 0.8, 30))
    for k in range(5): tras = tras - caja((-12 + k * 6 - 0.6, -90, 0), (-12 + k * 6 + 0.6, -79, 30))
    tornillos = []
    def av(Mp, puntos, nombre):
        for (x, y) in puntos:
            P, N = superficie(c, x, y)
            Mp = Mp - orientar(torno([(0, -3), (0.8, -3), (0.8, -0.8), (1.6, 0.02), (1.6, 3), (0, 3)], 28), P, N)
            tornillos.append((P, N, nombre))
        return Mp
    tras = av(tras, ((-26, -94), (26, -94), (-32, -79), (32, -79)), 'tras')
    pz('dorso_carpo', 'placa carpiana', tras, 'pintura', marco='dorso', bisel=0.25, seg=3, montaje=(0, -8, 20), orden=0.82)
    # cuatro placas de metacarpo: tiras que convergen de los nudillos a la placa carpiana, con 1,6 mm de junta; la
    # punta de cada una avanza en cheurón hacia su dedo (la cáscara se prolonga con la misma conicidad hasta y −33)
    fr = [-60.0, -23.85, 0.5, 24.15, 60.0]; tr_ = [-60.0, -17.0, 0.0, 17.0, 60.0]; g = 0.8
    def borde(i, y): f = (y - Y_C) / (-40.0 - Y_C); return tr_[i] + (fr[i] - tr_[i]) * f
    k7 = 7.0 / 57.0; c_ext = (c[0], -33.0, c[2], c[3] + (c[3] - c[2]) * k7, c[4], c[5] + (c[5] - c[4]) * k7, c[6])
    sh_ext = concha(*c_ext, ang=80)
    c_nerv = c_ext[:6] + (c[6] + 0.9,)
    luz = concha(c_ext[0], c_ext[1], c_ext[2] - 1.0, c_ext[3] - 1.0, c_ext[4] - 1.0, c_ext[5] - 1.0, 0.5, ang=80)   # bajo las juntas
    for i in (1, 2, 3):                                                          # costuras de luz entre placas
        q = [(tr_[i] - 1.4, Y_C - 1.0), (tr_[i] + 1.4, Y_C - 1.0), (fr[i] + 1.4, -40.5), (fr[i] - 1.4, -40.5)]
        pz(f'dorso_luz_{i}', 'costura de luz', luz ^ en_z(pol(q), -20, 50), 'luz_ambar', marco='dorso', bisel=0.0, montaje=(0, 0, 14), orden=0.8)
    pz('dorso_luz_carpo', 'costura de luz', luz ^ caja((-60, Y_C - 1.6, -20), (60, Y_C + 0.8, 30)), 'luz_ambar', marco='dorso', bisel=0.0, montaje=(0, 0, 14), orden=0.8)
    for i, d in enumerate(DEDOS):
        xd = d['x']; punta = -40.0 + (6.0 if 0 < i < 3 else 4.5)
        pts = [(tr_[i] + g, Y_C), (tr_[i + 1] - g, Y_C), (fr[i + 1] - g, -40.0), (xd, punta), (fr[i] + g, -40.0)]
        if i == 0: pts = [(tr_[i] + g, Y_C), (tr_[i + 1] - g, Y_C), (fr[i + 1] - g, -40.0), (xd, punta), (xd - 10.0, -40.0), (-60.0, -44.0)]
        if i == 3: pts = [(tr_[i] + g, Y_C), (tr_[i + 1] - g, Y_C), (60.0, -44.0), (xd + 10.0, -40.0), (xd, punta), (fr[i] + g, -40.0)]
        tira = en_z(pol(pts), -20, 50)
        pl = sh_ext ^ tira
        xm = lambda y: (borde(i, y) + borde(i + 1, y)) / 2 if 0 < i < 3 else d['x'] * (y - Y_C) / (-40 - Y_C) + (-30.0 if i == 0 else 30.0) * (1 - (y - Y_C) / (-40 - Y_C))
        if d['pref'] != 'm_':                                                    # nervio central en relieve
            ner = concha(*c_nerv, ang=80) ^ en_z(pol([(xm(Y_C + 4) - 1.6, Y_C + 4), (xm(Y_C + 4) + 1.6, Y_C + 4), (xm(-40) + 1.6, -40), (d['x'], -37.0), (xm(-40) - 1.6, -40)]), -20, 50)
            pl = pl + ner
        if d['pref'] in ('i_', 'e_'):                                              # rejilla en las placas de los extremos
            for k in range(4):
                yy = -66 + k * 4.2; xx = xm(yy) + (-7.0 if i == 0 else 7.0)
                pl = pl - en_z(redondear(rect(9.0, 1.4, (xx, yy)), 0.6), -20, 50)
        ys = (Y_C + 3.5, -44.0)
        pl = av(pl, [((borde(i, y) + g + 3.2) if i > 0 else xm(y) - 8, y) for y in ys] + [((borde(i + 1, y) - g - 3.2) if i < 3 else xm(y) + 8, y) for y in ys], d['pref'])
        pz(f'dorso_{d["pref"]}metacarpo', 'placa de metacarpo', pl, 'pintura', marco='dorso', bisel=0.25, seg=3, montaje=((d['x'] * 0.35), 0, 20), orden=0.84 + i * 0.01)
    for i, (P, N, nombre) in enumerate(tornillos):
        pz(f'dorso_tornillo_{i}', 'tornillo avellanado M1.6', orientar(G.tornillo_avellanado(1.6, 3.0), P - N * 0.03, N), 'tornillo', marco='dorso', bisel=0.04, montaje=tuple(N * 8), orden=0.97, giro=4)
    # placa de identificación elevada sobre la placa del medio (copia la curva, 0,1 mm por encima)
    y0i, y1i = -66.0, -49.0; f0, f1 = (y0i + 97) / 57, (y1i + 97) / 57
    DORSO['id'] = (y0i, y1i, 38.9 * (1 + f0 * (51 / 37.5 - 1)) + 0.1, 38.9 * (1 + f1 * (51 / 37.5 - 1)) + 0.1, 11.0 * (1 + f0 * (12.2 / 9.6 - 1)) + 0.1, 11.0 * (1 + f1 * (12.2 / 9.6 - 1)) + 0.1, 0.7)
    idp = concha(*DORSO['id'], ang=24) ^ caja((-17, y0i, -20), (-4, y1i, 30))
    pz('dorso_placa_id', 'placa de identificación', idp, 'pintura_clara', marco='dorso', bisel=0.15, montaje=(0, 0, 10), orden=0.86)
    for i, (x, y) in enumerate(((-15.0, -64.0), (-6.0, -64.0), (-15.0, -51.0), (-6.0, -51.0))):
        P, N = superficie(DORSO['id'], x, y)
        pz(f'dorso_id_tornillo_{i}', 'tornillo botón M1', orientar(tornillo_boton(1.0, 1.6), P, N), 'tornillo', marco='dorso', bisel=0.02, montaje=tuple(N * 6), orden=0.98, giro=3)

def palmar():
    # placa palmar (anodizado) a la altura de las almohadillas, con la boca del emisor y dos ventanas
    z0 = -17.0
    pts = [(riel_x(-40, -1) + 1, -40), (riel_x(-40, 1) - 1, -40), (riel_x(-98, 1) - 1, -98), (riel_x(-98, -1) + 1, -98)]
    pl = en_z(redondear(pol(pts), 3.0), z0, 1.4) - cil(15.0, (-2, -68, z0 - 1), (-2, -68, z0 + 3), 64)
    for x in (-30.0, 30.0): pl = pl - en_z(redondear(rect(9, 22, (x, -70)), 2.5), z0 - 1, 4)
    pz('placa_palmar', 'placa palmar', pl, 'anodizado', bisel=0.3, seg=3, montaje=(0, 0, -24), orden=0.8)
    for lado in (-1, 1):                                                        # pilares de la placa palmar al chasis
        for y in (-50.0, -90.0):
            x = riel_x(y, lado) - lado * 3.2
            pz(f'pilar_{"r" if lado < 0 else "c"}_{-y:.0f}', 'pilar', cil(1.6, (x, y, z0 + 1.4), (x, y, -7.0), 20) - cil(0.6, (x, y, z0), (x, y, -6), 12), 'aluminio_oscuro', bisel=0.1, montaje=(0, 0, -18), orden=0.15)
            pz(f'pilar_{"r" if lado < 0 else "c"}_{-y:.0f}_tor', 'tornillo botón M1.6', orientar(tornillo_boton(1.6, 3.0), (x, y, z0), (0, 0, -1)), 'tornillo', bisel=0.03, montaje=(0, 0, -6), orden=0.93, giro=3)
    # almohadillas de goma: tenar, hipotenar y la de los nudillos (bajo los motores de los dedos)
    def almohadilla(nombre, pts, z, h, estrias=True):
        cs = redondear(pol(pts), 4.0)
        g = en_z(cs, z - h * 0.55, h * 0.55) + Manifold.batch_hull([en_z(cs.offset(-0.2, JoinType.Round), z - h * 0.6, 0.1), en_z(cs.offset(-2.0, JoinType.Round), z - h, 0.1)])
        if estrias:
            ys = [p[1] for p in pts]
            for yy in np.arange(min(ys) + 3, max(ys) - 2, 2.2): g = g - caja((-60, yy - 0.35, z - h - 1), (60, yy + 0.35, z - h + 0.5))
        pz(nombre, 'almohadilla de goma', g, 'goma', bisel=0.35, seg=3, montaje=(0, 0, -14), orden=0.88)
    almohadilla('almohadilla_tenar', [(-46, -96), (-22, -96), (-20, -74), (-30, -54), (-47, -52)], z0, 4.2)
    almohadilla('almohadilla_hipotenar', [(22, -97), (47, -96), (49, -52), (30, -50), (20, -74)], z0, 3.6)
    yk0, yk1 = -38.0, -8.0
    base_k = en_z(redondear(pol([(riel_x(-38, -1), yk0), (riel_x(-38, 1), yk0), (riel_x(-38, 1) - 1, yk1 - 6), (riel_x(-38, -1) + 4, yk1)]), 3.0), -18.6, 1.2)
    pz('placa_nudillos', 'placa de nudillos', base_k, 'anodizado', bisel=0.25, seg=3, montaje=(0, 0, -20), orden=0.78)
    almohadilla('almohadilla_nudillos', [(riel_x(-38, -1) + 2, yk0 + 2), (riel_x(-38, 1) - 2, yk0 + 2), (riel_x(-38, 1) - 4, yk1 - 7), (riel_x(-38, -1) + 6, yk1 - 2)], -18.6, 2.2)
    for lado in (-1, 1):                                                        # soportes de la placa de nudillos al travesaño
        x = lado * 40.0
        pz(f'soporte_nudillos_{"r" if lado < 0 else "c"}', 'soporte', caja((x - 2, -41.0, -18.0), (x + 2, -39.0, -7.0)), 'aluminio_oscuro', bisel=0.15, montaje=(0, 0, -16), orden=0.7)
    # el emisor hexagrama de Genos en el centro de la palma: copa, lente, hexagrama de luz, bisel con seis tornillos
    cx, cy = -2.0, -68.0
    copa = torno([(12.0, 0), (14.6, 0), (14.6, 5.6), (0, 5.6), (0, 4.4), (12.0, 4.4)], 96)     # copa abierta hacia la palma
    pz('emisor_copa', 'copa del emisor', copa.translate((cx, cy, z0)), 'anodizado', bisel=0.2, seg=3, montaje=(0, 0, -16), orden=0.6)
    tri = lambda r, a0: poly([(r * math.cos(a0 + k * 2 * math.pi / 3), r * math.sin(a0 + k * 2 * math.pi / 3)) for k in range(3)])
    hexa = (tri(10.0, math.pi / 2) - tri(8.6, math.pi / 2)) + (tri(10.0, -math.pi / 2) - tri(8.6, -math.pi / 2)) + (circ(11.4, n=96) - circ(10.9, n=96))
    pz('emisor_hexagrama', 'hexagrama de luz', en_z(hexa, 0, 0.6).translate((cx, cy, z0 + 3.8)), 'luz_emisor', bisel=0.0, montaje=(0, 0, -18), orden=0.62)
    lente = torno([(0, 0), (12.6, 0), (12.6, 0.6), (0, 2.4)], 96)
    pz('emisor_lente', 'lente del emisor', lente.rotate((180, 0, 0)).translate((cx, cy, z0 + 0.4)), 'vidrio', bisel=0.0, montaje=(0, 0, -20), orden=0.9)
    bis = torno([(12.6, 0), (16.2, 0), (16.2, 0.9), (15.6, 1.5), (12.6, 1.5)], 96).rotate((180, 0, 0))
    for k in range(6): bis = bis - cil(0.7, (14.6 * math.cos(k * math.pi / 3), 14.6 * math.sin(k * math.pi / 3), -3), (14.6 * math.cos(k * math.pi / 3), 14.6 * math.sin(k * math.pi / 3), 3), 12)
    pz('emisor_bisel', 'bisel del emisor', bis.translate((cx, cy, z0)), 'aluminio', bisel=0.1, montaje=(0, 0, -20), orden=0.92)
    for k in range(6):
        p = (cx + 14.6 * math.cos(k * math.pi / 3), cy + 14.6 * math.sin(k * math.pi / 3), z0 - 1.5)
        pz(f'emisor_tornillo_{k}', 'tornillo botón M1.2', orientar(tornillo_boton(1.2, 2.0), p, (0, 0, -1)), 'tornillo', bisel=0.02, montaje=(0, 0, -6), orden=0.96, giro=3)

def muneca():
    # brida ovalada, rodamiento, disco de acople con 12 pernos, dos conectores circulares con tuerca moleteada
    fl = en_y(redondear(octogono(33.5, 14.0, 7.0, (0, -1.0)), 1.5) - redondear(rect(22, 12, (0, 1.0)), 3.0), -104.0, 4.0)
    for k in range(8):
        a = k * math.pi / 4; fl = fl - cil(0.9, (28 * math.cos(a), -106, -1 + 11 * math.sin(a)), (28 * math.cos(a), -99, -1 + 11 * math.sin(a)), 12)
    pz('muneca_brida', 'brida de muñeca', fl, 'aluminio', bisel=0.3, seg=3, montaje=(0, -18, 0), orden=0.05)
    for k in range(8):
        a = k * math.pi / 4
        pz(f'muneca_brida_tor_{k}', 'tornillo allen M1.6', orientar(tornillo_allen(1.6, 4.0), (28 * math.cos(a), -104.0, -1 + 11 * math.sin(a)), (0, -1, 0)), 'tornillo', bisel=0.04, montaje=(0, -8, 0), orden=0.9, giro=4)
    T = lambda M: M.transform(np.array([[1, 0, 0, 0], [0, 0, -1, -104.0], [0, 1, 0, -1.0]], float))   # eje de la muñeca a lo largo de −y
    rod = torno([(11.0, 0), (19.0, 0), (19.0, 5.0), (11.0, 5.0)], 96) - torno([(14.2, 1.2), (16.0, 1.2), (16.0, 3.8), (14.2, 3.8)], 96) + torno([(14.6, 1.6), (15.6, 1.6), (15.6, 3.4), (14.6, 3.4)], 96)
    pz('muneca_rodamiento', 'rodamiento de muñeca', T(rod), 'acero', bisel=0.12, montaje=(0, -24, 0), orden=0.07)
    disco = torno([(10.5, 5.0), (21.0, 5.0), (21.0, 8.8), (20.0, 9.6), (10.5, 9.6)], 128)
    for k in range(12):
        a = k * math.pi / 6; disco = disco - cil(0.8, (18.0 * math.cos(a), 18.0 * math.sin(a), 4), (18.0 * math.cos(a), 18.0 * math.sin(a), 11), 12)
    pz('muneca_disco', 'disco de acople', T(disco), 'anodizado', bisel=0.2, seg=3, montaje=(0, -30, 0), orden=0.08)
    for k in range(12):
        a = k * math.pi / 6
        pz(f'muneca_disco_tor_{k}', 'tornillo allen M1.6', T(orientar(tornillo_allen(1.5, 4.0), (18.0 * math.cos(a), 18.0 * math.sin(a), 9.6), (0, 0, 1))), 'tornillo', bisel=0.03, montaje=(0, -10, 0), orden=0.91, giro=4)
    # prensaestopas del mazo trenzado en el centro del acople: cuerpo, tuerca y bota estriada
    pre = torno([(4.5, 9.6), (6.6, 9.6), (6.6, 12.4), (5.9, 13.0), (4.5, 13.0)], 6)
    pz('muneca_prensa', 'prensaestopas', T(pre), 'cromo', bisel=0.15, montaje=(0, -12, 0), orden=0.5)
    bota = torno([(4.4, 13.0), (5.8, 13.0), (5.8, 15.0), (5.2, 21.0), (4.4, 21.0)], 48)
    for k in range(5): bota = bota - torno([(5.0, 15.6 + k * 1.1), (6.0, 15.6 + k * 1.1), (6.0, 16.1 + k * 1.1), (5.0, 16.1 + k * 1.1)], 48)
    pz('muneca_bota', 'bota del mazo', T(bota), 'goma', bisel=0.1, montaje=(0, -14, 0), orden=0.52)
    for i, x in enumerate((-12.5, 12.5)):                                        # conectores circulares
        cuerpo = torno([(0, 9.6), (4.2, 9.6), (4.2, 15.0), (3.6, 15.6), (0, 15.6)], 48)
        tu = torno([(4.3, 11.0), (5.4, 11.0), (5.4, 14.4), (4.3, 14.4)], 48)
        for k in range(36): tu = tu - orientar(Manifold.cylinder(3.6, 0.22, 0.22, 6), (5.4 * math.cos(k * math.pi / 18), 5.4 * math.sin(k * math.pi / 18), 10.9), (0, 0, 1))
        pz(f'conector_circ_{i}', 'conector circular', T(cuerpo.translate((x, -7.5, 0))), 'aluminio_oscuro', bisel=0.1, montaje=(0, -16, 0), orden=0.55)
        pz(f'conector_circ_{i}_tuerca', 'tuerca moleteada', T(tu.translate((x, -7.5, 0))), 'cromo', bisel=0.05, montaje=(0, -18, 0), orden=0.57)

# ---------------- escena ----------------
def materiales_mano():
    def simple(n, col, met, rug, **kw):
        m = G.mat(n); b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = tuple(col) + (1,); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rug
        for k, v in kw.items(): b.inputs[k].default_value = v
        return m, b
    simple('cobre', (0.85, 0.42, 0.25), 1.0, 0.22)
    simple('capacitor', (0.02, 0.05, 0.18), 0.0, 0.3, **{'Coat Weight': 0.6})
    simple('vidrio', (0.85, 0.92, 1.0), 0.0, 0.03, **{'Transmission Weight': 1.0, 'IOR': 1.5})
    ce = AMBAR if ESTILO == 'militar' else (0.25, 0.6, 1.0)
    m, b = simple('luz_emisor', ce, 0.0, 0.2); b.inputs['Emission Color'].default_value = ce + (1,); b.inputs['Emission Strength'].default_value = 14.0
    m, b = simple('luz_ambar', AMBAR, 0.0, 0.3); b.inputs['Emission Color'].default_value = AMBAR + (1,); b.inputs['Emission Strength'].default_value = 9.0
    # funda trenzada: tejido cruzado (dos familias de franjas helicoidales en u, v)
    m = G.mat('trenzado'); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.02, 0.022, 0.026, 1); b.inputs['Roughness'].default_value = 0.45; b.inputs['Metallic'].default_value = 0.3
    uv = nt.nodes.new('ShaderNodeUVMap'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs['UV'], sp.inputs[0])
    hs = []
    for sg in (1, -1):
        mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = sg * 9.0
        nt.links.new(sp.outputs['X'], mu.inputs[0]); nt.links.new(sp.outputs['Y'], mu.inputs[2])
        k = nt.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 2 * math.pi / 0.8; nt.links.new(mu.outputs[0], k.inputs[0])
        sn = nt.nodes.new('ShaderNodeMath'); sn.operation = 'SINE'; nt.links.new(k.outputs[0], sn.inputs[0]); hs.append(sn)
    mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; nt.links.new(hs[0].outputs[0], mx.inputs[0]); nt.links.new(hs[1].outputs[0], mx.inputs[1])
    bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.5; bu.inputs['Distance'].default_value = 0.08; nt.links.new(mx.outputs[0], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], b.inputs['Normal'])

col = None; MAR = {}; DM = {}; CAB = []
def vacio(nombre, padre=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    e = bpy.data.objects.new(nombre, None); e.empty_display_size = 3; col.objects.link(e)
    if padre: e.parent = MAR[padre] if isinstance(padre, str) else padre
    e.location = loc; e.rotation_euler = tuple(rad(a) for a in rot); MAR[nombre] = e; return e
def soporte_pulgar():
    """soporte en ángulo del riel radial a la brida del pulgar: cuña maciza con alivianado y paso del mazo"""
    R = np.array(marco_pulgar())[:3, :]; s_ = PULGAR['s']
    aT = lambda M: M.transform(R)
    disco = aT(en_y(redondear(octogono(8.2 * s_, 6.6 * s_, 2.8 * s_, (0, -0.4 * s_)), 0.8), -35.5 * s_, 5.5 * s_))
    ys = (-99.0, -76.0); xr = [riel_x(y, -1) for y in ys]
    losa = Manifold.batch_hull([caja((xr[0] - 1.6, ys[0], -7.0), (xr[0], ys[0] + 0.1, 1.5)), caja((xr[1] - 1.6, ys[1] - 0.1, -7.0), (xr[1], ys[1], 1.5))])
    sop = Manifold.batch_hull([disco, losa]) + disco
    sop = sop - aT(cil(2.6 * s_, (0, -40 * s_, 1.2 * s_), (0, -27 * s_, 1.2 * s_), 24))                       # paso del mazo
    for x in (-6.6, 6.6):
        for z in (-5.4, 4.6): sop = sop - aT(cil(1.7 * s_, (x * s_, -40 * s_, z * s_), (x * s_, -29.9 * s_, z * s_), 20))   # cabezas de los pernos
    sop = sop - caja((-80, -93, -4.0), (xr[0] + 1.0, -82, -1.0))                                                     # alivianado
    pz('soporte_pulgar', 'soporte del pulgar', sop, 'anodizado', bisel=0.3, seg=3, montaje=(-18, -6, 0), orden=0.2)
    for j, y in enumerate((-95.0, -80.0)):
        for z in (-4.6, -0.6):
            x = riel_x(y, -1) - 1.6
            pz(f'soporte_pulgar_tor_{j}{z:+.0f}', 'tornillo allen M1.6', orientar(tornillo_allen(1.4, 3.0), (x - 0.4, y, z), (-1, 0, 0)), 'tornillo', bisel=0.03, montaje=(-8, 0, 0), orden=0.94, giro=4)
def calco_mano(nombre, txt, alto, neg, sub, x0, y0, ang, mat_):
    V, F = G.texto_2d(txt, alto, neg); V, F = G.subdividir(V, F, sub)
    me = G.malla_calco('palma_' + nombre, V, F, DORSO['id'], x0, y0, ang, alto=0.02); me.materials.append(G.mat(mat_))
    ob = bpy.data.objects.new('palma_' + nombre, me); col.objects.link(ob); ob.parent = MAR['dorso']
    ob['tipo'] = 'calco'; ob['orden'] = 0.99; ob['montaje'] = [0, 0, 10]; ob['dedo'] = 'palma'
def cable(nombre, ruta, r, mat_, lados=12, muestras=120, tipo='mazo trenzado', orden=0.5, dedo='palma'):
    me = bpy.data.meshes.new(nombre); ob = bpy.data.objects.new(nombre, me); col.objects.link(ob)
    ruta = [[m, SX * x if m in ('mano', 'dorso') else x, y, z] for m, x, y, z in ruta]
    ob['ruta'] = json.dumps(ruta); ob['seccion'] = [r, r]; ob['lados'] = lados; ob['muestras'] = muestras; ob['tipo'] = tipo; ob['orden'] = orden; ob['ref'] = [0, 0, 1]; ob['dedo'] = dedo
    me.materials.append(G.mat(mat_)); CAB.append(ob)

def construir(cables_sueltos=True):
    """arma la mano en la escena actual. cables_sueltos: el mazo de la muñeca y los de potencia caen al piso (mano
    sola); sin ellos, quien la monte (el brazo) sigue los cables desde los conectores. Devuelve los marcos."""
    global col
    G.ESTILO = ESTILO
    if ESTILO == 'militar':
        G.PINTURAS.update(pintura=(0.017, 0.018, 0.02), pintura_clara=(0.3, 0.31, 0.3), pintura_titanio=(0.12, 0.124, 0.128),
                          pintura_b=((0.017, 0.018, 0.02), 6.0), pintura_titanio_b=((0.12, 0.124, 0.128), 6.0))   # _b: las del brazo
    G.geometria(); G.materiales(); G.materiales_cables(); materiales_mano()
    G.mallas()
    col = bpy.data.collections.new('mano'); S.collection.children.link(col)
    vacio('mano'); vacio('dorso', 'mano', (0, 0, -1.5))
    for d in DEDOS:
        M = G.instanciar(d['pref'], d['s'], d['codigo'], col); M['base'].parent = MAR['mano']; M['base'].location = (SX * d['x'], d['y'], d['z'])
        G.pose(M, 6, 10, 6, SX * d['abd']); DM[d['pref']] = M; MAR[d['pref'] + 'base'] = M['base']
    vacio('pulgar_cmc', 'mano'); MAR['pulgar_cmc'].matrix_basis = marco_pulgar(ESPEJO)
    M = G.instanciar(PULGAR['pref'], PULGAR['s'], PULGAR['codigo'], col); M['base'].parent = MAR['pulgar_cmc']; M['base'].location = (0, 0, 0)
    G.pose(M, 8, 14, 10, SX * 6); DM['p_'] = M; MAR['p_base'] = M['base']
    chasis(); electronica(); dorso(); palmar(); muneca(); soporte_pulgar()
    if ESPEJO:
        for p in PALMA: p['M'] = p['M'].mirror((1, 0, 0)); p['montaje'][0] *= -1
    G.mallas(PALMA)
    for p in PALMA:
        if p['nombre'] not in G.MALLAS: continue
        ob = bpy.data.objects.new(p['nombre'], G.MALLAS[p['nombre']]); col.objects.link(ob); ob.parent = MAR[p['marco']]
        ob['tipo'] = p['tipo']; ob['material'] = p['mat']; ob['orden'] = p['orden']; ob['giro'] = p['giro']; ob['montaje'] = p['montaje']; ob['dedo'] = 'palma' if not p['marco'].endswith('base') else p['marco'][:2]
    xi = -SX * 10.5                                                              # centro de la placa de identificación
    calco_mano('calco_id_nombre', 'G∃NOS', 2.6, True, 2, xi - SX * 3.4, -57.5, 90, 'calco_oscuro')
    calco_mano('calco_id_modelo', 'NPX-G05 · MANO I', 0.78, False, 1, xi + SX * 0.6, -57.5, 90, 'calco_oscuro')
    calco_mano('calco_id_serie', 'SN 0001   0.01%', 0.7, False, 1, xi + SX * 2.6, -57.5, 90, 'calco_oscuro')
    calco_mano('calco_id_raya', '━━━━━━━━━━', 0.7, False, 1, xi + SX * 4.4, -57.5, 90, 'calco_naranja')
    S['espejo'] = SX
    # mazos trenzados: del conector trasero de cada dedo a la placa y de ahí a la muñeca
    for i, d in enumerate(DEDOS):
        xc = np.linspace(-13.5, 13.5, 5)[i + 1]
        cable(f'{d["pref"]}mazo_palma', [[d['pref'] + 'base', 0.0, -29.0, 0.8], [d['pref'] + 'base', 0.0, -33.0, 1.0], ['mano', d['x'], -46.0, 3.0],
                                           ['mano', d['x'] * 0.7 + xc * 0.3, -58.0, 5.0], ['mano', xc, -78.0, 4.6], ['mano', xc, -82.6, 2.9]], 1.15, 'trenzado', orden=0.5, dedo=d['pref'])
    cable('p_mazo_palma', [['p_base', 0.0, -29.0, 0.8], ['p_base', 0.0, -34.0, 1.2], ['mano', -36.0, -92.0, 4.0], ['mano', -20.0, -88.0, 5.0], ['mano', -13.5, -84.0, 4.6], ['mano', -13.5, -82.6, 2.9]], 1.15, 'trenzado', orden=0.5, dedo='p_')
    if cables_sueltos:
        cable('mazo_muneca', [['mano', 0.0, -84.0, 5.2], ['mano', 0.0, -94.0, 3.0], ['mano', 0.0, -104.0, -1.0], ['mano', 0.0, -122.0, -1.0], ['mano', 0.0, -140.0, -3.0],
                              ['mano', 0.0, -158.0, -16.0], ['mano', 0.0, -168.0, -38.0], ['mano', 0.0, -182.0, -54.0], ['mano', 0.0, -210.0, -55.6], ['mano', 2.0, -420.0, -55.6]], 4.2, 'trenzado', lados=24, muestras=200, orden=0.45)
        for i, x in enumerate((-12.5, 12.5)):
            cable(f'potencia_ext_{i}', [['mano', x, -119.6, -8.5], ['mano', x, -126.0, -8.5], ['mano', x * 1.1, -140.0, -14.0], ['mano', x * 1.25, -152.0, -32.0],
                                        ['mano', x * 1.35, -164.0, -55.0], ['mano', x * 1.5, -190.0, -57.6], ['mano', x * 1.8 + 3, -420.0, -57.6]], 2.2, 'cable_negro', lados=16, muestras=160, tipo='cable de potencia', orden=0.6)
    else:
        cable('mazo_muneca', [['mano', 0.0, -84.0, 5.2], ['mano', 0.0, -94.0, 3.0], ['mano', 0.0, -104.0, -1.0], ['mano', 0.0, -112.0, -1.0]], 4.2, 'trenzado', lados=24, muestras=60, orden=0.45)
    for lado in (-1, 1):                                                        # alimentación: barras → conectores circulares
        cable(f'potencia_{"r" if lado < 0 else "c"}', [['mano', lado * 7.0, -94.0, 1.4], ['mano', lado * 8.0, -98.0, 0.0], ['mano', lado * 9.0, -102.0, -3.0], ['mano', lado * 12.5, -112.0, -8.5]], 0.9, 'cable_rojo' if lado < 0 else 'cable_negro', lados=10, orden=0.4)
    return MAR

def conteo():
    por_tipo = {}
    for k, v in G.conteo().items(): por_tipo[k] = por_tipo.get(k, 0) + v * 5
    for p in PALMA: por_tipo[p['tipo']] = por_tipo.get(p['tipo'], 0) + 1
    for c in CAB: por_tipo[c['tipo']] = por_tipo.get(c['tipo'], 0) + 1
    return por_tipo

if __name__ == '__main__':
    OUT = sys.argv[1]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    construir()
    G.rehacer_cables(primera=True)
    por_tipo = conteo(); n_dedo = sum(G.conteo().values())
    ncalcos = len([o for o in bpy.data.objects if o.get('tipo') == 'calco'])
    json.dump(dict(piezas=sum(por_tipo.values()), piezas_por_dedo=n_dedo, piezas_palma=len(PALMA) + len(CAB), calcos=ncalcos, estilo=ESTILO,
                   dedos={d['nombre']: dict(escala=d['s'], codigo=d['codigo']) for d in DEDOS + [PULGAR]},
                   por_tipo=dict(sorted(por_tipo.items(), key=lambda x: -x[1]))), open(os.path.splitext(OUT)[0] + '.json', 'w'), indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    print('OK', sum(por_tipo.values()), 'piezas,', ncalcos, 'calcos')
