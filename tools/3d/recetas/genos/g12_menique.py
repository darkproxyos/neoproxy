"""GENOS · 12: el dedo meñique, a nivel de película. Cada pieza es una pieza real que cumple una función, con su
material y cantos biselados que atrapan la luz; nada es una forma lisa con textura encima.
Mecánica: base de nudillo (abducción sobre un eje vertical + motorreductor con tren de engranajes y carrete del
tendón), tres falanges con chasis de placas laterales mecanizadas, articulaciones con perno, bujes de bronce,
arandelas, anillos E, resorte de torsión y encoder óptico; MCP y PIP movidas por actuadores lineales (motor +
husillo, vástago cromado, horquillas), DIP por el tendón (cable de acero en funda Bowden) con retorno por un
amortiguador con resorte; blindaje dorsal pintado en capas con tornillos avellanados, rejillas y marcas; almohadillas
de goma; placa de circuito con sus componentes; mazo de cables con precintos; cinta flexible de Kapton que cruza las
articulaciones; yema con sensor táctil de 20 taxeles bajo silicona y un LED de estado en la uña.
Ejes: el dedo apunta a +y, el dorso a +z, mm. La MCP está en el origen.
uso: python g12_menique.py SALIDA.blend  → .blend con piezas, materiales, rig, cables y calcos + SALIDA.json
Como módulo (g15, la mano): geometria() arma las piezas una vez, mallas() las hornea (bisel, normales, desgaste) y
instanciar(prefijo, escala, código) pone un dedo más en la escena compartiendo esas mallas."""
import sys, os, json, math
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from manifold3d import Manifold, CrossSection, JoinType

S = bpy.context.scene
rad = math.radians
# estilo: 'azul' (el meñique original: cáscaras redondas, pintura azul acero con laca) o 'militar' (cáscaras y cúpulas
# facetadas, acero pavonado casi negro satinado, LED ámbar). Se fija antes de geometria() y materiales().
ESTILO = os.environ.get('ESTILO', 'azul')
PINTURAS = {'pintura': (0.055, 0.07, 0.095), 'pintura_clara': (0.42, 0.44, 0.46)}
def militar(): return ESTILO == 'militar'

# ---------------- geometría (manifold3d) ----------------
SEG = 40
def circ(r, c=(0, 0), n=None): return CrossSection.circle(r, n or max(16, int(r * 14))).translate(c)
def rect(w, h, c=(0, 0)): return CrossSection.square((w, h), True).translate(c)
def poly(pts): return CrossSection([np.asarray(pts, float)])
def redondear(cs, r): return cs.offset(-r, JoinType.Round, 2.0, 24).offset(r, JoinType.Round, 2.0, 24) if r > 0 else cs
def hull(*cs): return CrossSection.batch_hull(list(cs))
def en_x(cs, x0, t):
    """perfil en (y, z) extruido de x0 a x0+t"""
    return cs.extrude(t).transform(np.array([[0, 0, 1, x0], [1, 0, 0, 0], [0, 1, 0, 0]], float))
def en_y(cs, y0, t):
    """perfil en (x, z) extruido de y0 a y0+t"""
    return cs.extrude(t).transform(np.array([[1, 0, 0, 0], [0, 0, 1, y0], [0, 1, 0, 0]], float))
def en_z(cs, z0, t): return cs.extrude(t).translate((0, 0, z0))
def torno(perfil, n=SEG):
    """perfil [(r, z)] (cerrado contra el eje) → sólido de revolución sobre z"""
    return CrossSection([np.asarray(perfil, float)]).revolve(n, 360.0)
def orientar(M, origen, eje, ref=(0, 0, 1)):
    """lleva el eje z local a 'eje' y el origen a 'origen'"""
    w = np.asarray(eje, float); w /= np.linalg.norm(w)
    r = np.asarray(ref, float)
    if abs(np.dot(r, w)) > 0.95: r = np.array([1.0, 0, 0]) if abs(w[0]) < 0.9 else np.array([0, 1.0, 0])
    u = np.cross(r, w); u /= np.linalg.norm(u); v = np.cross(w, u)
    T = np.c_[u, v, w, np.asarray(origen, float)]
    return M.transform(T)
def caja(a, b): a, b = np.asarray(a, float), np.asarray(b, float); return Manifold.cube(tuple(b - a)).translate(tuple(a))
def cil(r, a, b, n=None):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d)
    return orientar(Manifold.cylinder(L, r, r, n or max(16, int(r * 16))), a, d)
def hexagono(s): return CrossSection.circle(s / math.sqrt(3), 6)          # s = entre caras

# ---------------- registro de piezas ----------------
PIEZAS = []                 # dict(nombre, tipo, mat, marco, M o None, ...)
MARCOS = {}                 # nombre → objeto vacío
def pieza(nombre, tipo, M, mat, marco, bisel=0.15, seg=2, montaje=None, orden=0.5, giro=0.0):
    """montaje: dirección (en el marco) por la que la pieza entra al armarse; giro: vueltas al entrar (tornillos)"""
    PIEZAS.append(dict(nombre=nombre, tipo=tipo, M=M, mat=mat, marco=marco, bisel=bisel, seg=seg,
                       montaje=list(montaje) if montaje is not None else None, orden=orden, giro=giro))

# ---------------- tornillería ----------------
def tornillo_allen(d=1.6, largo=4.0, cabeza=None):
    """tornillo de cabeza cilíndrica con hexágono interior (ISO 4762), eje +z, apoyo de la cabeza en z=0"""
    dk, k = cabeza or (d * 1.65, d * 1.0)
    cab = torno([(0, 0), (dk / 2 - 0.12, 0), (dk / 2, 0.12), (dk / 2, k - 0.15), (dk / 2 - 0.15, k), (0, k)])
    s = d * 0.5 * 1.15
    hexa = en_z(hexagono(s), k - d * 0.55, d)
    cono = torno([(0, k - d * 0.75), (s * 0.4, k - d * 0.55), (0, k - d * 0.55)], 12)
    vas = Manifold.cylinder(largo, d / 2 * 0.92, d / 2 * 0.92, 16).translate((0, 0, -largo))
    return (cab - hexa - cono) + vas
def tornillo_avellanado(d=1.4, largo=3.0):
    """cabeza avellanada a 90° con hexágono interior: la cara queda al ras (z=0), eje +z hacia afuera"""
    dk = d * 2.0; h = (dk - d) / 2
    cab = torno([(0, -h), (d / 2, -h), (dk / 2, 0), (dk / 2 - 0.05, 0.04), (0, 0.04)])
    hexa = en_z(hexagono(d * 0.6), -d * 0.5, d)
    vas = Manifold.cylinder(largo, d / 2 * 0.92, d / 2 * 0.92, 16).translate((0, 0, -h - largo))
    return cab - hexa + vas
def tornillo_boton(d=1.6, largo=3.0):
    dk = d * 1.9; k = d * 0.55
    pts = [(0, 0), (dk / 2, 0)] + [(dk / 2 * math.cos(a), k * math.sin(a)) for a in np.linspace(0.05, math.pi / 2, 8)]
    cab = torno(pts)
    hexa = en_z(hexagono(d * 0.6), k - d * 0.4, d)
    vas = Manifold.cylinder(largo, d / 2 * 0.92, d / 2 * 0.92, 16).translate((0, 0, -largo))
    return cab - hexa + vas
def arandela(di, de, t): return torno([(di / 2, 0), (de / 2, 0), (de / 2, t), (di / 2, t)])
def anillo_e(d_eje):
    """anillo de retención tipo E: arco abierto con tres dientes hacia el eje"""
    de = d_eje * 2.1; c = circ(de / 2, n=40) - circ(d_eje * 0.62, n=40)
    c = c - rect(d_eje * 1.2, de, (0, -de / 2))                        # abertura
    for a in (90, 210, 330): c = c + rect(d_eje * 0.22, d_eje * 0.45).translate((0, d_eje * 0.5)).rotate(a - 90)
    return en_z(c, 0, 0.25)
def resorte(r, alambre, vueltas, largo, n=14):
    """resorte helicoidal: tubo barrido por una hélice (mallado directo, no manifold)"""
    t = np.linspace(0, vueltas * 2 * math.pi, int(vueltas * 28) + 1)
    P = np.c_[r * np.cos(t), r * np.sin(t), np.linspace(0, largo, len(t))]
    return ('tubo', P, alambre, n)

# ---------------- dimensiones ----------------
L1, L2, L3 = 38.0, 25.0, 21.0                    # MCP→PIP, PIP→DIP, DIP→punta
PL = {  # x interior de las placas laterales, espesor, radio de oreja proximal, radio distal, medio alto del cuerpo
    'p1': dict(a=5.1, t=1.4, rp=4.2, rd=4.0, h=3.6, L=L1),
    'p2': dict(a=3.6, t=1.3, rp=3.6, rd=3.3, h=3.1, L=L2),
    'p3': dict(a=2.2, t=1.2, rp=3.0, rd=0.0, h=2.7, L=L3),
}
PIN = {'mcp': 2.4, 'pip': 2.0, 'dip': 1.6}       # diámetros de perno
ACT = {  # anclaje en el segmento proximal, manivela en el distal
    'mcp': dict(ancla=('base', (-20.0, -4.6)), mani=('p1', (4.0, -5.4)), cuerpo=10.0, r=1.9, vastago=16.0),
    'pip': dict(ancla=('p1', (10.0, -4.0)), mani=('p2', (3.5, -4.6)), cuerpo=12.0, r=1.7, vastago=20.0),
}
AMORT = dict(ancla=('p2', (6.0, -3.0)), mani=('p3', (3.0, -3.5)))
RESORTE_L = 16.0                                 # largo libre del resorte del amortiguador entre asientos (2,4 y d − 2,6)

# ---------------- chasis: placas laterales mecanizadas ----------------
def perfil_placa(k):
    d = PL[k]; L = d['L']
    cs = hull(circ(d['rp']), rect(L * 0.55, d['h'] * 2, (L * 0.35, 0)), circ(d['rd'], (L, 0)) if d['rd'] else circ(2.2, (L - 8.5, -0.3)))
    cs = cs - circ(60, (L * 0.5, d['h'] + 60 - 0.35)) - circ(60, (L * 0.5, -d['h'] - 60 + 0.35))   # cintura suave
    # lóbulos de anclaje / manivela (los actuadores tiran de acá)
    for nom, a in ACT.items():
        for lado in ('ancla', 'mani'):
            m, (y, z) = a[lado]
            if m == k: cs = cs + hull(circ(1.7, (y, z)), circ(1.7, (y + (2.5 if lado == 'mani' else 0), max(z + 1.8, -d['h'] + 0.3))))
    for lado in ('ancla', 'mani'):
        m, (y, z) = AMORT[lado]
        if m == k: cs = cs + hull(circ(1.4, (y, z)), circ(1.4, (y + 1.5, z + 1.4)))
    cs = redondear(cs, 0.4)
    return cs
def bolsillos(k):
    """bolsillos de alivianado: dejan almas de material donde van los separadores y los anclajes"""
    if k == 'p1': return [redondear(rect(9.5, 3.0, (13.25, 0.1)), 0.9), redondear(rect(9.5, 3.0, (25.75, 0.1)), 0.9)]
    if k == 'p2': return [redondear(rect(7.8, 2.5, (9.7, 0.05)), 0.8), redondear(rect(3.8, 2.1, (17.5, 0.05)), 0.7)]
    return [redondear(rect(5.0, 2.2, (8.5, 0.1)), 0.9)]
def chasis(k):
    d = PL[k]; cs = perfil_placa(k)
    for b in bolsillos(k): cs = cs - b
    agujeros = [circ(PIN['mcp' if k == 'p1' else 'pip' if k == 'p2' else 'dip'] / 2 + 0.05)]          # perno chavetado
    if d['rd']: agujeros.append(circ(PIN['pip' if k == 'p1' else 'dip'] / 2 + 0.35, (d['L'], 0)))      # alojamiento del buje
    for nom, a in ACT.items():
        for lado in ('ancla', 'mani'):
            m, (y, z) = a[lado]
            if m == k: agujeros.append(circ(0.65, (y, z)))
    for lado in ('ancla', 'mani'):
        m, (y, z) = AMORT[lado]
        if m == k: agujeros.append(circ(0.55, (y, z)))
    for p in SEPARADORES[k]: agujeros.append(circ(0.45, p))
    for ag in agujeros: cs = cs - ag
    for s in (1, -1):
        x0 = d['a'] if s > 0 else -d['a'] - d['t']
        M = en_x(cs, x0, d['t'])
        # rebaje (cajeado) de 0,35 mm en la cara exterior alrededor de los bolsillos: el mecanizado se lee
        reb = CrossSection()
        for b in bolsillos(k): reb = reb + b.offset(0.7, JoinType.Round, 2.0, 24)
        M = M - en_x(reb, (x0 + d['t'] - 0.35) if s > 0 else x0 - 0.01, 0.36)
        pieza(f'{k}_placa_{"r" if s > 0 else "u"}', 'placa lateral', M, 'aluminio', k, bisel=0.12, montaje=(s * 14, 0, 0), orden=0.05)
SEPARADORES = {'p1': [(6.2, 1.8), (19.5, 2.3), (19.5, -0.4), (33.4, 1.6)], 'p2': [(14.6, 1.7), (21.0, 1.3)], 'p3': [(12.4, -0.2), (8.0, -1.8)]}
def separadores(k):
    """separadores roscados entre las placas (en P3 el núcleo de la yema hace de separador: sólo tornillos)"""
    d = PL[k]
    for i, (y, z) in enumerate(SEPARADORES[k]):
        if k != 'p3':
            M = cil(0.9, (-d['a'], y, z), (d['a'], y, z), 20) - cil(0.35, (-d['a'] - 1, y, z), (d['a'] + 1, y, z), 12)
            pieza(f'{k}_separador_{i}', 'separador', M, 'anodizado', k, bisel=0.12, montaje=(0, 0, 16 if z > 0 else -16), orden=0.08)
        for s in (1, -1):
            T = orientar(tornillo_allen(0.8, 2.0, (1.45, 0.8)), (s * (d['a'] + d['t']), y, z), (s, 0, 0))
            pieza(f'{k}_separador_{i}_tornillo_{"r" if s > 0 else "u"}', 'tornillo allen M0.8', T, 'tornillo', k, bisel=0.05, montaje=(s * 9, 0, 0), orden=0.9, giro=3)

# ---------------- articulaciones ----------------
def articulacion(nom, marco_prox, y_eje, marco_dist, x_ext, x_pin, x_int, t_dist, d_pin):
    """perno a lo largo de x, chavetado al segmento distal (gira con él) y apoyado en bujes de bronce en las orejas
    del proximal (de x_pin a x_ext). Arandelas de empuje en el juego entre orejas, anillo E del lado cubital (x<0),
    disco de encoder + tapa del lado radial (x>0) con su cabezal de lectura fijo al proximal, resorte de torsión
    entre las orejas del distal (x_int)"""
    y = y_eje; r = d_pin / 2
    largo_u, largo_r = x_ext + 0.55, x_ext + 0.5
    pin = torno([(0, -largo_u), (r - 0.1, -largo_u), (r, -largo_u + 0.1), (r, largo_r), (0, largo_r)], 28)
    pin = pin - torno([(r - 0.18, 0), (r + 0.1, 0), (r + 0.1, 0.25), (r - 0.18, 0.25)], 28).translate((0, 0, -(x_ext + 0.32)))
    pieza(f'{nom}_perno', 'perno', orientar(pin, (0, 0, 0), (1, 0, 0)), 'cromo', marco_dist, bisel=0.05, montaje=(26, 0, 0), orden=0.32)
    for s in (1, -1):
        b = torno([(r, -0.2), (r + 0.55, -0.2), (r + 0.55, 0.0), (r + 0.32, 0.0), (r + 0.32, x_ext - x_pin), (r, x_ext - x_pin)], 32)
        pieza(f'{nom}_buje_{"r" if s > 0 else "u"}', 'buje de bronce', orientar(b, (s * x_pin, y, 0), (s, 0, 0)), 'bronce', marco_prox, bisel=0.03, montaje=(s * 10, 0, 0), orden=0.28)
        w = arandela(d_pin + 0.1, d_pin + 1.7, 0.16)
        pieza(f'{nom}_arandela_{"r" if s > 0 else "u"}', 'arandela de empuje', orientar(w, (s * (x_int + t_dist + 0.01), 0, 0), (s, 0, 0)), 'acero', marco_dist, bisel=0.0, montaje=(s * 12, 0, 0), orden=0.3)
    e = anillo_e(d_pin * 0.86)
    pieza(f'{nom}_anillo_e', 'anillo E', orientar(e, (-(x_ext + 0.32), 0, 0), (-1, 0, 0), ref=(0, 0, 1)), 'acero_negro', marco_dist, bisel=0.0, montaje=(-8, 0, 3), orden=0.95)
    xe = x_ext + 0.12
    disco = circ(r + 2.6, n=72) - circ(r + 0.05, n=32)
    for i in range(36): disco = disco - rect(0.22, 1.0, (0, r + 1.9)).rotate(i * 10)
    disco = disco - circ(r + 0.9, n=40) + (circ(r + 0.9, n=40) - circ(r + 0.05, n=32))
    pieza(f'{nom}_encoder_disco', 'disco de encoder', orientar(en_z(disco, 0, 0.12), (xe, 0, 0), (1, 0, 0)), 'encoder', marco_dist, bisel=0.0, montaje=(9, 0, 0), orden=0.6)
    tapa = torno([(0, 0), (r + 0.9, 0), (r + 0.9, 0.45), (r + 0.65, 0.8), (r * 0.6, 0.95), (0, 0.95)], 36) - en_z(hexagono(d_pin * 0.55), 0.5, 1)
    pieza(f'{nom}_tapa', 'tuerca tapa', orientar(tapa, (xe + 0.14, 0, 0), (1, 0, 0)), 'anodizado', marco_dist, bisel=0.05, montaje=(10, 0, 0), orden=0.93, giro=2)
    # cabezal de lectura del encoder: U de plástico negro abrazando el borde del disco, atornillado al proximal
    rr = r + 2.0; a = rad(150); yc, zc = y + rr * math.cos(a), rr * math.sin(a)
    cab = caja((x_ext, yc - 0.9, zc - 0.7), (x_ext + 0.95, yc + 0.9, zc + 0.7)) - caja((x_ext + 0.05, yc - 1.0, zc - 0.25), (x_ext + 0.28, yc + 1.0, zc + 0.25))
    pieza(f'{nom}_encoder_cabezal', 'cabezal de encoder', cab, 'plastico_negro', marco_prox, bisel=0.06, montaje=(8, 0, 4), orden=0.62)
    pieza(f'{nom}_encoder_tornillo', 'tornillo allen M0.6', orientar(tornillo_allen(0.6, 1.2, (1.1, 0.5)), (x_ext + 0.95, yc, zc), (1, 0, 0)), 'tornillo', marco_prox, bisel=0.02, montaje=(6, 0, 0), orden=0.91, giro=3)
    # resorte de torsión sobre el perno, entre las orejas del distal
    pieza(f'{nom}_resorte', 'resorte de torsión', orientar_tubo(resorte(r + 0.45, 0.22, 5.5, x_int * 2 - 1.2), (-x_int + 0.6, 0, 0), (1, 0, 0)), 'acero_resorte', marco_dist, bisel=0.0, montaje=(0, 0, 10), orden=0.27)

def orientar_tubo(t, origen, eje):
    _, P, r, n = t
    w = np.asarray(eje, float); w /= np.linalg.norm(w); ref = np.array([0, 0, 1.0]) if abs(w[2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(ref, w); u /= np.linalg.norm(u); v = np.cross(w, u)
    Q = np.asarray(origen, float) + P[:, :1] * u + P[:, 1:2] * v + P[:, 2:3] * w
    return ('tubo', Q, r, n)

# ---------------- actuadores lineales y amortiguador ----------------
def actuador(nom, a):
    """cuerpo (eje +z desde el ojo trasero) + vástago (eje +z desde su ojo, hacia el cuerpo); el rig los apunta"""
    R, Lb, Lv = a['r'], a['cuerpo'], a['vastago']
    motor = torno([(0, -0.1), (R * 0.92, -0.1), (R * 0.92, 3.6), (0, 3.6)], 40).translate((0, 0, 0.9))
    for zz in np.linspace(1.4, 3.1, 5): motor = motor - torno([(R * 0.86, 0), (R, 0), (R, 0.18), (R * 0.86, 0.18)], 40).translate((0, 0, zz))
    cuerpo = torno([(R * 0.45, 4.3), (R, 4.3), (R, Lb - 1.2), (R * 0.82, Lb - 0.6), (R * 0.55, Lb - 0.6), (R * 0.55, Lb), (R * 0.45, Lb)], 48)
    for zz in (5.8, 7.0): cuerpo = cuerpo - torno([(R - 0.15, 0), (R + 0.1, 0), (R + 0.1, 0.3), (R - 0.15, 0.3)], 48).translate((0, 0, zz))
    cuerpo = cuerpo + torno([(R * 0.6, 3.6), (R * 1.05, 3.6), (R * 1.05, 4.4), (R * 0.6, 4.4)], 6)        # brida hexagonal
    ojo = en_x(redondear(hull(circ(1.15, (0, 0)), rect(1.8, 0.6, (0, 1.0))), 0.1), -0.9, 1.8) - cil(0.58, (-2, 0, 0), (2, 0, 0), 16)
    trasero = motor + ojo
    pieza(f'act_{nom}_cuerpo', 'cuerpo de actuador', cuerpo, 'aluminio_oscuro', f'act_{nom}_c', bisel=0.06, montaje=(0, -8, -10), orden=0.4)
    pieza(f'act_{nom}_motor', 'motor del actuador', trasero, 'anodizado', f'act_{nom}_c', bisel=0.06, montaje=(0, -8, -10), orden=0.4)
    pieza(f'act_{nom}_prensaestopa', 'prensaestopa', torno([(R * 0.36, Lb), (R * 0.62, Lb), (R * 0.62, Lb + 0.5), (R * 0.5, Lb + 0.7), (R * 0.36, Lb + 0.7)], 32), 'bronce', f'act_{nom}_c', bisel=0.0, montaje=(0, -8, -10), orden=0.42)
    # etiqueta del motor (banda) y cables de alimentación salen del costado
    pieza(f'act_{nom}_banda', 'etiqueta', torno([(R * 0.925, 1.6), (R * 0.945, 1.6), (R * 0.945, 3.0), (R * 0.925, 3.0)], 48), 'etiqueta', f'act_{nom}_c', bisel=0.0, montaje=(0, -8, -10), orden=0.41)
    vas = torno([(0, 1.2), (0.62, 1.2), (0.62, Lv - 0.1), (0.55, Lv), (0, Lv)], 28)
    hor = en_x(redondear(hull(circ(1.05), rect(1.6, 0.8, (0, 1.3))), 0.1), -0.95, 1.9) - cil(0.52, (-2, 0, 0), (2, 0, 0), 16)
    hor = hor + torno([(0, 1.0), (0.95, 1.0), (0.95, 1.9), (0, 1.9)], 6)  # tuerca de la horquilla
    pieza(f'act_{nom}_vastago', 'vástago', vas, 'cromo', f'act_{nom}_v', bisel=0.0, montaje=(0, 8, -10), orden=0.45)
    pieza(f'act_{nom}_horquilla', 'horquilla', hor, 'acero', f'act_{nom}_v', bisel=0.06, montaje=(0, 8, -10), orden=0.45)

def amortiguador():
    cuerpo = torno([(0, 0.8), (1.0, 0.8), (1.0, 9.0), (0.8, 9.4), (0, 9.4)], 32)
    ojo = en_x(redondear(hull(circ(0.95), rect(1.4, 0.6, (0, 0.8))), 0.1), -0.7, 1.4) - cil(0.48, (-2, 0, 0), (2, 0, 0), 16)
    asiento = torno([(0.9, 2.0), (1.55, 2.0), (1.55, 2.4), (0.9, 2.4)], 6)
    pieza('amort_cuerpo', 'cuerpo de amortiguador', cuerpo + ojo + asiento, 'anodizado_azul', 'amort_c', bisel=0.05, montaje=(0, -6, -8), orden=0.5)
    vas = torno([(0, 0.8), (0.4, 0.8), (0.4, 14.0), (0, 14.0)], 20) + en_x(redondear(hull(circ(0.85), rect(1.2, 0.6, (0, 0.8))), 0.1), -0.6, 1.2) - cil(0.42, (-2, 0, 0), (2, 0, 0), 16)
    vas = vas + torno([(0.35, 2.2), (1.5, 2.2), (1.5, 2.6), (0.35, 2.6)], 6)
    pieza('amort_vastago', 'vástago de amortiguador', vas, 'cromo', 'amort_v', bisel=0.03, montaje=(0, 6, -8), orden=0.52)
    pieza('amort_resorte', 'resorte', resorte(1.3, 0.2, 7, RESORTE_L), 'acero_resorte', 'amort_r', bisel=0.0, montaje=(0, 0, -8), orden=0.53)   # el rig lo escala entre asientos

# ---------------- pernos de actuadores ----------------
def perno_clevis(nom, marco, y, z, x, d):
    p = torno([(0, -x - 0.35), (d / 2 + 0.35, -x - 0.35), (d / 2 + 0.35, -x), (d / 2, -x), (d / 2, x + 0.25), (0, x + 0.25)], 24)
    pieza(f'{nom}_perno', 'perno de horquilla', orientar(p, (0, y, z), (1, 0, 0)), 'acero', marco, bisel=0.04, montaje=(-12, 0, 0), orden=0.6)
    e = anillo_e(d * 0.85)
    pieza(f'{nom}_anillo_e', 'anillo E', orientar(e, (x + 0.05, y, z), (1, 0, 0)), 'acero_negro', marco, bisel=0.0, montaje=(8, 0, 0), orden=0.96)

# ---------------- base del nudillo ----------------
def octogono(w, h, ch, c=(0, 0)):
    return poly([(-w + ch, -h), (w - ch, -h), (w, -h + ch), (w, h - ch), (w - ch, h), (-w + ch, h), (-w, h - ch), (-w, -h + ch)]).translate(c)
def base():
    """módulo de metacarpo: carcasa octogonal que se angosta hacia el nudillo (y −24 … −9,6), estrías arriba, tren de
    engranajes del lado radial, disipador del lado cubital, motorreductor del tendón en abrazaderas debajo"""
    cs = octogono(8.6, 6.6, 2.6, (0, 0.0))
    blq = cs.extrude(14.4, 8, 0.0, (0.93, 0.95)).transform(np.array([[1, 0, 0, 0], [0, 0, 1, -24.0], [0, 1, 0, -0.4]], float))
    for x in (-3.2, 0.0, 3.2): blq = blq - caja((x - 0.45, -22.5, 5.75), (x + 0.45, -11.5, 7.0))                  # estrías
    blq = blq - caja((7.7, -22.8, -3.9), (9.5, -11.6, 3.4))                                                     # cajeado del tren
    blq = blq - caja((-9.5, -22.6, -3.6), (-7.4, -12.0, 3.2))                                                   # cajeado del disipador
    blq = blq - caja((-2.6, -25.0, -10), (2.6, -5.0, -2.2))                                                     # canal del actuador MCP
    blq = blq + caja((-8.0, -9.8, -7.0), (8.0, -6.0, -4.0)) + caja((-8.0, -9.8, 3.6), (8.0, -6.0, 6.0))         # mordazas del cubo
    blq = blq - cil(4.25, (0, -6.0, -10), (0, -6.0, 10), 48) - caja((-2.6, -10.0, -10), (2.6, -5.0, -2.2))
    pieza('base_bloque', 'carcasa del metacarpo', blq, 'aluminio', 'base', bisel=0.3, seg=3, montaje=(0, -30, 0), orden=0.0)
    for i in range(7):                                                                                         # aletas del disipador
        z = -3.0 + i * 0.95
        pieza(f'base_aleta_{i}', 'aleta de disipador', caja((-8.9, -22.2, z - 0.18), (-7.35, -12.4, z + 0.18)), 'aluminio_oscuro', 'base', bisel=0.06, montaje=(-8, 0, 0), orden=0.18)
    for j, y in enumerate((-22.9, -11.7)):
        pieza(f'base_aleta_marco_{j}', 'marco de aletas', caja((-8.9, y - 0.35, -3.5), (-7.35, y + 0.35, 3.1)), 'aluminio_oscuro', 'base', bisel=0.06, montaje=(-8, 0, 0), orden=0.18)
    # abrazaderas del motor del tendón (dos cinchas atornilladas a la panza de la carcasa)
    for j, y in enumerate((-22.0, -13.2)):
        cin = en_y(circ(3.55, n=56) - circ(3.05, n=56) + rect(9.6, 0.7, (0, 3.2)) - rect(10, 4, (0, 5.6)), y - 1.0, 2.0).translate((0, 0, -10.2))
        pieza(f'base_abrazadera_{j}', 'abrazadera', cin, 'acero_negro', 'base', bisel=0.06, montaje=(0, 0, -10), orden=0.17)
        for sx in (-1, 1):
            pieza(f'base_abrazadera_{j}_tornillo_{"r" if sx > 0 else "u"}', 'tornillo allen M1', orientar(tornillo_allen(0.9, 2.0, (1.5, 0.8)), (sx * 4.3, y, -7.35), (0, 0, -1)), 'tornillo', 'base', bisel=0.02, montaje=(0, 0, -7), orden=0.89, giro=3)
    fl = en_y(redondear(octogono(9.4, 7.6, 3.0, (0, -0.4)), 0.6), -26.0, 2.0)
    for x in (-6.6, 6.6):
        for zz in (-5.4, 4.6): fl = fl - cil(0.85, (x, -27, zz), (x, -23, zz), 16)
    fl = fl - en_y(redondear(rect(7.0, 4.0, (0, 1.2)), 0.8), -27, 3)                                           # paso de cables
    pieza('base_brida', 'brida trasera', fl, 'anodizado', 'base', bisel=0.25, seg=3, montaje=(0, -24, 0), orden=0.02)
    for i, x in enumerate((-6.6, 6.6)):
        for j, zz in enumerate((-5.4, 4.6)):
            T = orientar(tornillo_allen(1.6, 5.0), (x, -26.0, zz), (0, -1, 0))
            pieza(f'base_brida_tornillo_{i}{j}', 'tornillo allen M1.6', T, 'tornillo', 'base', bisel=0.05, montaje=(0, -9, 0), orden=0.88, giro=4)
            W = orientar(arandela(1.75, 3.4, 0.3), (x, -26.0, zz), (0, -1, 0))
            pieza(f'base_brida_arandela_{i}{j}', 'arandela', W.translate((0, -0.0, 0)), 'acero', 'base', bisel=0.0, montaje=(0, -7, 0), orden=0.86)
    # pasacables de goma y conector
    gro = torno([(1.6, -0.6), (2.4, -0.6), (2.4, -0.1), (2.0, 0.0), (2.0, 2.0), (2.4, 2.1), (2.4, 2.6), (1.6, 2.6)], 40)
    pieza('base_pasacables', 'pasacables', orientar(gro, (0, -26.6, 0), (0, 1, 0)).scale((1.55, 1, 0.85)).translate((0, 0, 1.2)), 'goma', 'base', bisel=0.0, montaje=(0, -8, 0), orden=0.7)
    con = caja((-3.2, -30.5, -1.0), (3.2, -26.0, 2.6)) - caja((-2.8, -31.0, -0.6), (2.8, -28.5, 2.2))
    for i in range(6): con = con + caja((-2.4 + i * 0.95 - 0.15, -30.0, 0.6), (-2.4 + i * 0.95 + 0.15, -28.0, 0.9))
    pieza('base_conector', 'conector', con, 'plastico_blanco', 'base', bisel=0.08, montaje=(0, -10, 0), orden=0.72)
    # motorreductor del tendón bajo el bloque: lata, reductora con anillos, carrete
    mot = torno([(0, -24.6), (2.7, -24.6), (3.0, -24.3), (3.0, -17.5), (0, -17.5)], 48)
    for zz in np.linspace(-23.6, -19, 6): mot = mot - torno([(2.85, 0), (3.1, 0), (3.1, 0.22), (2.85, 0.22)], 48).translate((0, 0, zz))
    red = torno([(0, -17.5), (2.9, -17.5), (2.9, -11.2), (2.4, -10.8), (0, -10.8)], 48)
    for zz in (-16.0, -14.4, -12.8): red = red - torno([(2.7, 0), (3.0, 0), (3.0, 0.35), (2.7, 0.35)], 48).translate((0, 0, zz))
    T = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, -10.2]], float)       # eje del motor a lo largo de y, bajo el bloque
    pieza('base_motor', 'motor del tendón', mot.transform(T), 'anodizado', 'base', bisel=0.06, montaje=(0, 0, -12), orden=0.15)
    pieza('base_reductora', 'reductora planetaria', red.transform(T), 'aluminio_oscuro', 'base', bisel=0.06, montaje=(0, 0, -12), orden=0.16)
    car = torno([(0, -10.8), (2.6, -10.8), (2.6, -10.4), (1.8, -10.1), (1.8, -8.3), (2.6, -8.0), (2.6, -7.6), (0, -7.6)], 48)
    pieza('base_carrete', 'carrete del tendón', car.transform(T), 'aluminio', 'base', bisel=0.04, montaje=(0, 0, -12), orden=0.2)
    pieza('base_tendon_enrollado', 'tendón enrollado', ('tubo', np.c_[1.95 * np.cos(np.linspace(0, 8 * math.pi, 260)), np.linspace(-10.0, -8.4, 260), -10.2 + 1.95 * np.sin(np.linspace(0, 8 * math.pi, 260))], 0.18, 8), 'cable_acero', 'base', bisel=0.0, montaje=(0, 0, -12), orden=0.62)
    # tren de engranajes visible del lado radial (abducción): piñón + dos ruedas con sus ejes
    # piñón (14) → rueda (24) → rueda (17): distancias entre centros = suma de radios primitivos
    G = [(-21.5, -1.6, 2.2, 14, 0.0)]
    for r, n, ang in ((3.4, 24, 31), (2.6, 17, -30)):
        y0, z0, r0 = G[-1][:3]; dc = (r0 - 0.45) + (r - 0.45)
        G.append((y0 + dc * math.cos(rad(ang)), z0 + dc * math.sin(rad(ang)), r, n, 180.0 / n))
    for i, (y, z, r, n, fase) in enumerate(G):
        g = engranaje(r, n, 0.9).rotate(fase) - circ(0.5)
        if r > 3:
            g = g - (circ(r * 0.62, n=48) - circ(r * 0.3))
            for a in (0, 120, 240): g = g + rect(0.7, r * 0.42, (0, r * 0.46)).rotate(a)
        pieza(f'base_engranaje_{i}', 'engranaje', en_x(g.translate((y, z)), 8.0, 0.85), 'bronce' if i == 1 else 'acero', 'base', bisel=0.03, montaje=(10, 0, 0), orden=0.5)
        ej = torno([(0, 0), (0.48, 0), (0.48, 2.2), (0.75, 2.2), (0.75, 2.6), (0, 2.6)], 20)
        pieza(f'base_eje_{i}', 'eje de engranaje', orientar(ej, (7.2, y, z), (1, 0, 0)), 'cromo', 'base', bisel=0.0, montaje=(8, 0, 0), orden=0.48)
    # tapa parcial del tren (deja ver la mitad de los dientes) con tres tornillos
    tp = en_x(redondear(poly([(-23.4, -4.0), (-11.0, -4.0), (-11.0, -1.0), (-15.0, 3.6), (-23.4, 3.6)]), 1.2) - circ(1.6, (G[1][0], G[1][1])) - redondear(rect(4.4, 2.6, (-13.6, -2.2)), 0.8), 8.95, 0.6)
    pieza('base_tapa_engranajes', 'tapa de engranajes', tp, 'anodizado', 'base', bisel=0.12, montaje=(10, 0, 0), orden=0.8)
    for i, (y, z) in enumerate(((-22.4, -3.0), (-22.4, 2.6), (-11.9, -3.0))):
        pieza(f'base_tapa_tornillo_{i}', 'tornillo botón M1', orientar(tornillo_boton(1.0, 2.4), (9.55, y, z), (1, 0, 0)), 'tornillo', 'base', bisel=0.03, montaje=(7, 0, 0), orden=0.9, giro=3)
        pieza(f'base_tapa_separador_{i}', 'separador', orientar(torno([(0.5, 0), (0.75, 0), (0.75, 1.2), (0.5, 1.2)], 6), (7.75, y, z), (1, 0, 0)), 'bronce', 'base', bisel=0.0, montaje=(7, 0, 0), orden=0.79)
    # yugo (gira en z para la abducción): cubo + orejas externas de la MCP
    cub = cil(4.1, (0, -6.0, -4.0), (0, -6.0, 3.6), 48) - cil(1.3, (0, -6, -9), (0, -6, 9), 24)
    ojs = en_x(redondear(hull(circ(4.6, (0, 0)), rect(5, 8.6, (-3.5, -0.3))), 0.5) - circ(PIN['mcp'] / 2 + 0.05), 0, 1.6)
    yugo_M = cub + caja((-8.3, -8.2, -4.0), (8.3, -4.0, 3.6))
    for s in (1, -1): yugo_M = yugo_M + ojs.translate((6.7 if s > 0 else -8.3, 0, 0))
    yugo_M = yugo_M - caja((-6.65, -4.0, -6), (6.65, 6, 6)) - cil(PIN['mcp'] / 2 + 0.05, (-10, 0, 0), (10, 0, 0), 24)
    yugo_M = yugo_M - caja((-3.2, -8.5, -4.5), (3.2, -2.0, -1.5))                                             # paso del actuador
    pieza('yugo', 'yugo de abducción', yugo_M, 'aluminio', 'yugo', bisel=0.2, seg=3, montaje=(0, 0, 18), orden=0.1)
    ejeZ = torno([(0, -8.0), (1.25, -8.0), (1.25, 7.6), (0, 7.6)], 32)
    pieza('yugo_eje', 'eje de abducción', ejeZ.translate((0, -6.0, 0)), 'cromo', 'base', bisel=0.04, montaje=(0, 0, 20), orden=0.12)
    for s in (1, -1):
        tapa = torno([(0, 0), (2.2, 0), (2.2, 0.6), (1.7, 1.1), (0, 1.1)], 40) - en_z(hexagono(1.2), 0.6, 1)
        pieza(f'yugo_tapa_{"s" if s > 0 else "i"}', 'tapa del eje', orientar(tapa, (0, -6.0, s * (6.6 if s > 0 else 7.2)), (0, 0, s)), 'anodizado', 'base', bisel=0.05, montaje=(0, 0, s * 9), orden=0.92, giro=2)
    # soporte del actuador MCP en la base (orejas bajo el bloque)
    sop = en_x(redondear(hull(circ(1.7, (-20.0, -4.6)), rect(6, 2, (-21, -3.6))), 0.3) - circ(0.65, (-20.0, -4.6)), -2.5, 0.9)
    sop = sop + en_x(redondear(hull(circ(1.7, (-20.0, -4.6)), rect(6, 2, (-21, -3.6))), 0.3) - circ(0.65, (-20.0, -4.6)), 1.6, 0.9)
    pieza('base_soporte_act', 'soporte del actuador', sop, 'acero', 'base', bisel=0.06, montaje=(0, 0, -10), orden=0.3)

def engranaje(r, dientes, m_alto):
    pts = []
    for i in range(dientes * 4):
        a = 2 * math.pi * i / (dientes * 4); rr = r if (i % 4) in (1, 2) else r - m_alto
        pts.append((rr * math.cos(a + (0.05 if i % 4 == 1 else -0.05 if i % 4 == 2 else 0)), rr * math.sin(a)))
    return poly(pts)

# ---------------- blindaje dorsal ----------------
BLINDAJE = {}
def concha(y0, y1, ax0, ax1, az0, az1, t, ang=65, n=96):
    """cáscara elíptica de y0 a y1: semiejes interiores ax/az que se angostan linealmente; cubre ±ang desde +z.
    En estilo militar, facetas de ~20°"""
    if militar(): n = max(3, int(round(2 * ang / 20.0)) + 1)
    A = np.linspace(rad(90 - ang), rad(90 + ang), n)
    ext = [((ax0 + t) * math.cos(a), (az0 + t) * math.sin(a)) for a in A]
    inn = [(ax0 * math.cos(a), az0 * math.sin(a)) for a in A[::-1]]
    cs = poly(ext + inn)
    return cs.extrude(y1 - y0, 12, 0.0, (ax1 / ax0, az1 / az0)).transform(np.array([[1, 0, 0, 0], [0, 0, 1, y0], [0, 1, 0, 0]], float))
def superficie(c, x, y):
    """punto y normal de la cara exterior de una concha c = (y0, y1, ax0, ax1, az0, az1, t) en (x, y); la uña (dict)
    pasa del tubo al casquete elipsoidal en y > c['y']"""
    if isinstance(c, dict):
        if y <= c['y']: return superficie(c['c'], x, y)
        ax, ay, az = c['ext']; q = 1 - (x / ax) ** 2 - ((y - c['y']) / ay) ** 2
        z = az * math.sqrt(max(q, 0.0)); n = np.array([x / ax ** 2, (y - c['y']) / ay ** 2, z / az ** 2]); n /= np.linalg.norm(n)
        return np.array([x, y, z]), n
    y0, y1, ax0, ax1, az0, az1, t = c; f = (y - y0) / (y1 - y0)
    s_x = 1 + f * (ax1 / ax0 - 1); s_z = 1 + f * (az1 / az0 - 1)
    ax, az = (ax0 + t) * s_x, (az0 + t) * s_z
    z = az * math.sqrt(max(0.0, 1 - (x / ax) ** 2))
    n = np.array([x / ax ** 2, 0, z / az ** 2]); n /= np.linalg.norm(n)
    return np.array([x, y, z]), n
def avellanar(Mp, c, puntos, k, d=1.2):
    """agujeros avellanados normales a la cáscara + los tornillos que van en ellos"""
    for (x, y) in puntos:
        P, N = superficie(c, x, y)
        cut = orientar(torno([(0, -3), (d / 2 + 0.05, -3), (d / 2 + 0.05, -d / 2 - 0.05), (d + 0.05, 0.02), (d + 0.05, 3), (0, 3)], 28), P, N)
        Mp = Mp - cut
        i = len([p for p in PIEZAS if p['nombre'].startswith(k + '_blindaje_tornillo')])
        pieza(f'{k}_blindaje_tornillo_{i}', 'tornillo avellanado M1.2', orientar(tornillo_avellanado(d, 2.5), P - N * 0.03, N), 'tornillo', k, bisel=0.03, montaje=tuple(N * 7), orden=0.97, giro=4)
    return Mp

def remaches(c, k, ys, frac=0.83):
    """remaches de cabeza redonda en dos filas a lo largo de los flancos de la cáscara"""
    y0, y1, ax0, ax1, az0, az1, t = c
    for y in ys:
        f = (y - y0) / (y1 - y0); ax = (ax0 + t) * (1 + f * (ax1 / ax0 - 1))
        for sx in (1, -1):
            P, N = superficie(c, sx * ax * frac, y)
            i = len([p for p in PIEZAS if p['nombre'].startswith(k + '_remache')])
            pieza(f'{k}_remache_{i}', 'remache', orientar(Manifold.sphere(0.3, 16).scale((1, 1, 0.55)), P - N * 0.04, N), 'acero', k, bisel=0.0, montaje=tuple(N * 5), orden=0.99)
def recortar_planta(M, pts, z0=-20, z1=20):
    """intersección con un prisma vertical (planta en x, y)"""
    return M ^ en_z(poly(pts), z0, z1 - z0)

def blindaje():
    # P1: placa principal (empieza bajo la guarda del nudillo), chaflanes, ranura de panel, rejilla, 4 avellanados
    c = (4.6, 34.2, 7.2, 6.6, 6.6, 6.1, 1.0); BLINDAJE['p1'] = c
    pl = recortar_planta(concha(*c, ang=70), [(-9, 6.2), (-6.8, 4.6), (6.8, 4.6), (9, 6.2), (9, 31.8), (6.6, 34.2), (-6.6, 34.2), (-9, 31.8)])
    for i in range(4): pl = pl - caja((-3.8 + i * 2.5 - 0.35, 25.6, 3), (-3.8 + i * 2.5 + 0.35, 31.0, 9))
    pl = pl - caja((-0.3, 7.0, 3), (0.3, 22.5, 9))
    pl = avellanar(pl, c, ((-5.0, 6.8), (5.0, 6.8), (-4.8, 32.0), (4.8, 32.0)), 'p1')
    pieza('p1_blindaje', 'placa de blindaje', pl, 'pintura', 'p1', bisel=0.18, seg=3, montaje=(0, 0, 14), orden=0.75)
    remaches(c, 'p1', (10.0, 13.5, 17.0, 20.5, 24.0, 27.5))
    # placa de identificación en capa sobre la principal
    ci = (10.5, 21.5, 7.25, 7.0, 6.95, 6.75, 0.6); BLINDAJE['p1_id'] = ci
    sup = recortar_planta(concha(*ci, ang=24), [(-3.6, 10.5), (3.6, 10.5), (3.6, 20.2), (2.3, 21.5), (-3.6, 21.5)])
    for i, (x, y) in enumerate(((-2.6, 11.6), (2.6, 20.3))):
        P, N = superficie(ci, x, y); sup = sup - orientar(Manifold.cylinder(6, 0.5, 0.5, 16).translate((0, 0, -3)), P, N)
        pieza(f'p1_placa_id_tornillo_{i}', 'tornillo botón M1', orientar(tornillo_boton(1.0, 2.0), P, N), 'tornillo', 'p1', bisel=0.02, montaje=tuple(N * 6), orden=0.98, giro=3)
    pieza('p1_placa_id', 'placa de identificación', sup, 'pintura_clara', 'p1', bisel=0.12, montaje=(0, 0, 10), orden=0.8)
    # guardas de nudillo: bandas cilíndricas sobre cada eje, por encima de la placa del segmento que cubren
    pieza('p1_guarda', 'cúpula de nudillo', cupula((8.4, 6.6, 8.9), 0.9, -5.4, 4.2, 4.9) - cil(0.5, (0, 0.6, 5), (0, 0.6, 12), 16), 'pintura', 'p1', bisel=0.16, seg=3, montaje=(0, -4, 12), orden=0.74)
    tornillo_cupula('p1', (8.4, 6.6, 8.9), 0.6)
    c2 = (4.2, 21.6, 6.0, 5.6, 5.7, 5.3, 0.9); BLINDAJE['p2'] = c2
    p2 = recortar_planta(concha(*c2, ang=70), [(-8, 5.4), (-5.8, 4.2), (5.8, 4.2), (8, 5.4), (8, 20.2), (6.6, 21.6), (-6.6, 21.6), (-8, 20.2)])
    p2 = p2 - caja((-4.2, 15.5, 2), (4.2, 16.1, 9))
    p2 = avellanar(p2, c2, ((-4.0, 6.0), (4.0, 6.0), (-3.8, 19.4), (3.8, 19.4)), 'p2')
    pieza('p2_blindaje', 'placa de blindaje', p2, 'pintura', 'p2', bisel=0.16, seg=3, montaje=(0, 0, 12), orden=0.76)
    remaches(c2, 'p2', (8.6, 11.4, 17.6))
    pieza('p2_guarda', 'cúpula de nudillo', cupula((7.1, 5.8, 7.9), 0.8, -2.6, 3.8, 4.3) - cil(0.5, (0, 0.5, 4), (0, 0.5, 12), 16), 'pintura', 'p2', bisel=0.14, seg=3, montaje=(0, -4, 10), orden=0.74)
    tornillo_cupula('p2', (7.1, 5.8, 7.9), 0.5)
    c3 = (3.8, 12.0, 4.8, 4.38, 4.6, 4.12, 0.9); BLINDAJE['p3'] = c3
    UNA = dict(c=c3, y=12.0, ext=(5.28, 6.4, 5.02), t=0.9)
    BLINDAJE['p3_una'] = UNA
    tubo_ = concha(*c3, ang=70)
    ax, ay, az = UNA['ext']
    k = 12 if militar() else 128
    cas = (Manifold.sphere(1.0, k).scale((ax, ay, az)) - Manifold.sphere(1.0, k).scale((ax - 0.9, ay - 0.9, az - 0.9))).translate((0, 12.0, 0))
    cas = cas ^ caja((-8, 12.0, az * math.cos(rad(70)) * 0.98), (8, 30, 10))
    p3 = recortar_planta(tubo_, [(-7, 4.8), (-5.6, 3.8), (5.6, 3.8), (7, 4.8), (7, 12.2), (-7, 12.2)]) + cas
    p3 = p3 - caja((-0.55, 8.4, 2), (0.55, 13.2, 9))
    p3 = avellanar(p3, c3, ((-3.4, 5.2), (3.4, 5.2)), 'p3')
    pieza('p3_una', 'uña blindada', p3, 'pintura', 'p3', bisel=0.16, seg=3, montaje=(0, 0, 10), orden=0.77)
    pieza('p3_guarda', 'cúpula de nudillo', cupula((6.0, 5.0, 6.7), 0.75, -2.4, 3.4, 3.5) - cil(0.5, (0, 0.4, 3), (0, 0.4, 12), 16), 'pintura', 'p3', bisel=0.12, seg=3, montaje=(0, -4, 9), orden=0.74)
    tornillo_cupula('p3', (6.0, 5.0, 6.7), 0.4)

def tornillo_cupula(k, semi, y):
    ax, ay, az = semi; z = az * math.sqrt(max(0.0, 1 - (y / ay) ** 2)); N = np.array([0, y / ay ** 2, z / az ** 2]); N /= np.linalg.norm(N)
    pieza(f'{k}_cupula_tornillo', 'tornillo botón M1', orientar(tornillo_boton(1.0, 1.6), (0, y, z), N), 'tornillo', k, bisel=0.02, montaje=tuple(N * 6), orden=0.98, giro=3)
def cupula(semi, t, y0, y1, z0):
    """cúpula de nudillo: cáscara de elipsoide centrada en el eje, recortada en y0…y1 y por encima de z0"""
    ax, ay, az = semi
    k = 10 if militar() else 96                                               # militar: cúpula facetada
    ext = Manifold.sphere(1.0, k).scale((ax, ay, az)); inn = Manifold.sphere(1.0, k).scale((ax - t, ay - t, az - t))
    return (ext - inn) ^ caja((-ax - 1, y0, z0), (ax + 1, y1, az + 1))
# ---------------- almohadillas ----------------
def almohadilla(k, y0, y1, w, z0, grosor, pestanas):
    """respaldo de acero con pestañas que suben por las caras exteriores de las placas, goma con estrías"""
    d = PL[k]; xo = d['a'] + d['t']
    base = en_z(redondear(rect(2 * (xo + 0.35), y1 - y0, (0, (y0 + y1) / 2)), 1.0), z0 - 0.5, 0.5)
    for (ya, yb) in pestanas:
        for s in (1, -1):
            x0 = xo if s > 0 else -xo - 0.35
            base = base + caja((x0, ya, z0 - 0.5), (x0 + 0.35, yb, -d['h'] + 1.0))
    pieza(f'{k}_respaldo', 'respaldo de almohadilla', base, 'acero_negro', k, bisel=0.08, montaje=(0, 0, -10), orden=0.55)
    g = en_z(redondear(rect(w * 2, y1 - y0 - 0.6, (0, (y0 + y1) / 2)), 1.4), z0 - 0.5 - grosor, grosor)
    for yy in np.arange(y0 + 1.6, y1 - 1.2, 1.25): g = g - caja((-w - 1, yy - 0.22, z0 - 0.5 - grosor - 1), (w + 1, yy + 0.22, z0 - 0.5 - grosor + 0.45))
    pieza(f'{k}_almohadilla', 'almohadilla de goma', g, 'goma', k, bisel=0.2, seg=3, montaje=(0, 0, -12), orden=0.85)
    for j, (ya, yb) in enumerate(pestanas):
        for s in (1, -1):
            T = orientar(tornillo_boton(1.0, 2.0), (s * (xo + 0.35), (ya + yb) / 2, (z0 - 0.5 - d['h'] + 1.0) / 2), (s, 0, 0))
            pieza(f'{k}_almohadilla_tornillo_{j}{"r" if s > 0 else "u"}', 'tornillo botón M1', T, 'tornillo', k, bisel=0.02, montaje=(s * 6, 0, 0), orden=0.9, giro=3)

# ---------------- electrónica ----------------
def placa_circuito():
    x0 = PL['p1']['a'] + PL['p1']['t']; y0, y1, z0, z1 = 13.0, 25.0, -3.2, 1.6
    pcb = en_x(redondear(rect(y1 - y0, z1 - z0, ((y0 + y1) / 2, (z0 + z1) / 2)), 0.5) - circ(0.5, (y0 + 1.0, z0 + 1.0)) - circ(0.5, (y1 - 1.0, z1 - 1.0)), x0 + 0.25, 0.6)
    pieza('p1_pcb', 'placa de circuito', pcb, 'pcb', 'p1', bisel=0.03, montaje=(10, 0, 0), orden=0.5)
    xs = x0 + 0.85
    comp = [('qfn', 'chip QFN', (19.0, -0.6), (3.0, 3.0, 0.75), 'chip'), ('xtal', 'cristal', (15.6, 0.6), (2.0, 1.2, 0.6), 'cromo'),
            ('reg', 'regulador SOT-23', (22.8, -1.6), (1.6, 2.9, 0.9), 'chip'), ('mosfet', 'puente H', (15.6, -1.8), (2.0, 2.0, 0.8), 'chip')]
    for i, (y, z) in enumerate(((17.3, 1.0), (17.9, 1.0), (20.9, 1.1), (21.5, 1.1), (23.6, 0.9), (22.6, 0.9), (17.3, -2.7), (17.9, -2.7))):
        comp.append((f'r{i}', 'resistencia 0402' if i % 2 else 'condensador 0402', (y, z), (1.0, 0.5, 0.35), 'smd_r' if i % 2 else 'smd_c'))
    for nom, tipo, (y, z), (dy, dz, h), mat in comp:
        M = caja((xs, y - dy / 2, z - dz / 2), (xs + h, y + dy / 2, z + dz / 2))
        pieza(f'p1_pcb_{nom}', tipo, M, mat, 'p1', bisel=0.04 if h > 0.5 else 0.02, montaje=(6, 0, 0), orden=0.52)
        if nom in ('qfn', 'reg', 'mosfet'):
            n = 4 if nom == 'qfn' else 3
            for j in range(n):
                for sgn in (-1, 1):
                    zz = z + (j - (n - 1) / 2) * (dz / n)
                    pieza(f'p1_pcb_{nom}_pata_{j}{"a" if sgn > 0 else "b"}', 'pata', caja((xs, y + sgn * dy / 2 - 0.12 + sgn * 0.12, zz - 0.13), (xs + 0.18, y + sgn * dy / 2 + 0.12 + sgn * 0.12, zz + 0.13)), 'estano', 'p1', bisel=0.0, montaje=(6, 0, 0), orden=0.52)
    # LED de estado de la placa y conector de 6 vías donde entra el mazo
    pieza('p1_pcb_led', 'LED 0603', caja((xs, 24.0 - 0.4, -2.8), (xs + 0.45, 24.0 + 0.4, -2.4)), 'led_verde', 'p1', bisel=0.02, montaje=(6, 0, 0), orden=0.52)
    con = caja((xs, 13.4, -2.9), (xs + 1.6, 14.6, 1.3)) - caja((xs + 0.4, 13.0, -2.6), (xs + 1.7, 14.2, 1.0))
    pieza('p1_pcb_conector', 'conector JST 6 vías', con, 'plastico_blanco', 'p1', bisel=0.04, montaje=(6, 0, 0), orden=0.53)
    for i in range(6):
        pieza(f'p1_pcb_pin_{i}', 'pin', caja((xs + 0.2, 13.7, -2.35 + i * 0.66 - 0.09), (xs + 1.4, 13.88, -2.35 + i * 0.66 + 0.09)), 'oro', 'p1', bisel=0.0, montaje=(6, 0, 0), orden=0.53)
    for i, (y, z) in enumerate(((y0 + 1.0, z0 + 1.0), (y1 - 1.0, z1 - 1.0))):
        pieza(f'p1_pcb_tornillo_{i}', 'tornillo allen M1', orientar(tornillo_allen(0.9, 1.6, (1.5, 0.7)), (x0 + 0.85, y, z), (1, 0, 0)), 'tornillo', 'p1', bisel=0.02, montaje=(6, 0, 0), orden=0.9, giro=3)
        pieza(f'p1_pcb_separador_{i}', 'separador', orientar(torno([(0.48, 0), (0.75, 0), (0.75, 0.25), (0.48, 0.25)], 6), (x0, y, z), (1, 0, 0)), 'bronce', 'p1', bisel=0.0, montaje=(6, 0, 0), orden=0.49)

def yema():
    # bloque de la yema entre las placas de P3, aro biselado y almohadilla de silicona sobre 20 taxeles
    nuc = caja((-2.2, 4.0, -3.4), (2.2, 15.5, 2.2))
    nuc = nuc - cil(0.35, (-3, 12.4, -0.2), (3, 12.4, -0.2), 12) - cil(0.35, (-3, 8.0, -1.8), (3, 8.0, -1.8), 12)
    pieza('p3_nucleo', 'núcleo de yema', nuc, 'anodizado', 'p3', bisel=0.15, montaje=(0, 0, 8), orden=0.2)
    pul = Manifold.sphere(1.0, 128).scale((4.3, 6.9, 4.3)).translate((0, 11.2, 0.6)) ^ caja((-5, 6.6, -6), (5, 20, 1.25))
    pul = pul - en_z(redondear(rect(5.6, 9.8, (0, 10.6)), 1.8), -7, 3.3)                                     # ventana del sensor
    pul = pul - cil(0.35, (-5, 8.0, -1.8), (5, 8.0, -1.8), 12)
    pieza('p3_pulpa', 'pulpa de la yema', pul, 'aluminio', 'p3', bisel=0.08, montaje=(0, 4, -10), orden=0.6)
    aro = en_z(redondear(rect(6.6, 10.8, (0, 10.6)), 2.2) - redondear(rect(5.0, 9.2, (0, 10.6)), 1.6), -4.05, 0.5)
    pieza('p3_aro_sensor', 'aro del sensor', aro, 'aluminio', 'p3', bisel=0.1, montaje=(0, 0, -8), orden=0.58)
    for i in range(5):
        for j in range(4):
            y = 7.0 + i * 1.75; x = -1.95 + j * 1.3
            pieza(f'p3_taxel_{i}{j}', 'taxel', Manifold.sphere(0.42, 16).scale((1, 1, 0.55)).translate((x, y, -4.2)), 'taxel', 'p3', bisel=0.0, montaje=(0, 0, -6), orden=0.56)
    sil = Manifold.sphere(1.0, 48).scale((2.7, 4.7, 1.6)).translate((0, 10.6, -3.9)) ^ caja((-4, 4, -9), (4, 17, -3.4))
    pieza('p3_silicona', 'silicona del sensor', sil, 'silicona', 'p3', bisel=0.0, montaje=(0, 0, -9), orden=0.6)
    lente = Manifold.sphere(0.45, 24).scale((1.0, 3.6, 0.55)).translate((0, 10.8, 4.3))
    pieza('p3_led', 'LED de estado', lente, 'led_azul', 'p3', bisel=0.0, montaje=(0, 0, 6), orden=0.78)

# ---------------- montaje de todo ----------------
def construir():
    base()
    for k in ('p1', 'p2', 'p3'):
        chasis(k); separadores(k)
    p1, p2, p3 = PL['p1'], PL['p2'], PL['p3']
    articulacion('mcp', 'yugo', 0.0, 'p1', 8.3, 6.7, p1['a'], p1['t'], PIN['mcp'])
    articulacion('pip', 'p1', L1, 'p2', p1['a'] + p1['t'], p1['a'], p2['a'], p2['t'], PIN['pip'])
    articulacion('dip', 'p2', L2, 'p3', p2['a'] + p2['t'], p2['a'], p3['a'], p3['t'], PIN['dip'])
    for nom, a in ACT.items():
        actuador(nom, a)
        m, (y, z) = a['ancla']; perno_clevis(f'act_{nom}_ancla', m, y, z, 2.6 if m == 'base' else PL[m]['a'] + PL[m]['t'], 1.2)
        m, (y, z) = a['mani']; perno_clevis(f'act_{nom}_mani', m, y, z, PL[m]['a'] + PL[m]['t'], 1.2)
    amortiguador()
    for lado in ('ancla', 'mani'):
        m, (y, z) = AMORT[lado]; perno_clevis(f'amort_{lado}', m, y, z, PL[m]['a'] + PL[m]['t'], 1.0)
    blindaje()
    almohadilla('p1', 9.0, 31.0, 5.3, -7.0, 1.6, ((9.6, 12.0), (27.2, 29.8)))
    almohadilla('p2', 6.5, 20.5, 4.3, -5.9, 1.4, ((7.4, 9.4), (17.2, 19.4)))
    placa_circuito()
    yema()

# ---------------- cables (rutas ancladas a marcos) y piezas que se apoyan en ellas ----------------
# mazo de 6 hilos por el lado radial: conector trasero → canal superior de la carcasa → lazo sobre la MCP → conector de la PCB
MAZO = [('base', 0.0, -27.2, 1.4), ('base', 0.8, -24.0, 5.4), ('base', 3.2, -19.0, 6.75), ('base', 5.6, -13.0, 6.6), ('base', 8.0, -8.4, 5.6),
        ('base', 9.7, -3.2, 4.6), ('p1', 9.5, 2.8, 3.8), ('p1', 8.9, 8.6, 2.0), ('p1', 8.7, 11.4, 0.4), ('p1', 8.5, 12.8, -0.5)]
# tendón: funda Bowden del tope en la base al tope en P2, cable desnudo hasta el anclaje en P3 (cruza la DIP por abajo)
FUNDA = [('base', -4.6, -8.6, -7.2), ('base', -6.4, -3.2, -6.4), ('p1', -7.6, 3.0, -4.4), ('p1', -7.6, 18.0, -3.0), ('p1', -7.5, 33.0, -3.0), ('p2', -5.8, 1.5, -2.2), ('p2', -5.7, 9.4, -1.5)]
CABLES_DEF = []
def cable_def(nombre, ruta, a, b=None, mat_=None, lados=8, muestras=90, tipo='cable', orden=0.65):
    CABLES_DEF.append(dict(nombre=nombre, ruta=[list(p) for p in ruta], a=a, b=b if b is not None else a, mat=mat_, lados=lados, muestras=muestras, tipo=tipo, orden=orden))
def definir_cables():
    CABLES_DEF.clear()
    for i, (dx, dz, col_) in enumerate(((-0.34, 0.6, 'cable_rojo'), (0.34, 0.6, 'cable_negro'), (-0.34, 0.0, 'cable_amarillo'), (0.34, 0.0, 'cable_azul'), (-0.34, -0.6, 'cable_blanco'), (0.34, -0.6, 'cable_verde'))):
        cable_def(f'mazo_hilo_{i}', [[m, x + dx * (0.5 if m == 'base' and y < -20 else 1), y, z + dz * (0.5 if m == 'base' and y < -20 else 1)] for m, x, y, z in MAZO], 0.3, mat_=col_, lados=8, muestras=140)
    cable_def('act_pip_hilo_r', [['act_pip_c', 1.2, 0.5, 2.4], ['act_pip_c', 1.8, 1.4, 3.8], ['p1', 3.6, 14.2, 0.4], ['p1', 5.6, 16.0, 0.0], ['p1', 6.6, 16.6, -0.3]], 0.17, mat_='cable_rojo', lados=6, muestras=50)
    cable_def('act_pip_hilo_n', [['act_pip_c', 1.2, -0.5, 2.4], ['act_pip_c', 1.8, -0.9, 3.9], ['p1', 3.6, 14.6, -0.2], ['p1', 5.6, 16.4, -0.6], ['p1', 6.6, 16.9, -0.9]], 0.17, mat_='cable_negro', lados=6, muestras=50)
    cable_def('act_mcp_hilo_r', [['act_mcp_c', 1.3, 0.5, 2.4], ['act_mcp_c', 1.9, 1.0, 3.4], ['base', 1.9, -16.5, -3.2], ['base', 2.0, -19.5, -2.6]], 0.17, mat_='cable_rojo', lados=6, muestras=40)
    cable_def('act_mcp_hilo_n', [['act_mcp_c', 1.3, -0.5, 2.4], ['act_mcp_c', 1.9, -1.0, 3.5], ['base', 1.5, -16.8, -2.9], ['base', 1.5, -19.8, -2.5]], 0.17, mat_='cable_negro', lados=6, muestras=40)
    cable_def('tendon_funda', FUNDA, 0.52, mat_='funda', lados=12, muestras=120, tipo='funda Bowden')
    cable_def('tendon', [['base', -4.2, -10.2, -7.3]] + [list(p) for p in FUNDA] + [['p2', -5.65, 13.0, -1.6], ['p2', -5.5, 22.4, -2.5], ['p3', -3.9, 2.4, -2.6], ['p3', -3.75, 5.6, -2.4]], 0.16, mat_='cable_acero', lados=8, muestras=220, tipo='tendón')
    # cinta flexible de Kapton: de la PCB al dorso, bajo el blindaje, cruzando PIP y DIP hasta la yema
    cable_def('kapton', [['p1', 7.1, 23.4, 1.3], ['p1', 6.2, 24.8, 3.6], ['p1', 3.0, 26.6, 5.1], ['p1', 0.0, 29.0, 5.3], ['p1', 0.0, 34.6, 5.5],
                         ['p2', 0.0, -0.6, 5.7], ['p2', 0.0, 4.6, 4.95], ['p2', 0.0, 20.5, 4.5], ['p3', 0.0, -0.4, 4.45], ['p3', 0.0, 4.8, 3.75], ['p3', 0.0, 9.6, 3.25]],
              0.95, 0.055, mat_='kapton', lados=10, muestras=160, tipo='cinta flexible')

def sobre_ruta(ruta, marco, y):
    pts = np.array([(x, yy, z) for m, x, yy, z in ruta if m == marco]); i = int(np.argmin(abs(pts[:, 1] - y)))
    j = min(i + 1, len(pts) - 1); k = max(i - 1, 0); return pts[i], (pts[j] - pts[k]) / (np.linalg.norm(pts[j] - pts[k]) + 1e-9)
def extras():
    """precintos del mazo, topes de la funda, ojal guía y anclaje del tendón"""
    for i, (m, y) in enumerate((('base', -19.0), ('base', -12.6), ('p1', 8.6))):
        p, t = sobre_ruta(MAZO, m, y); r = 1.05
        banda = torno([(r, -0.45), (r + 0.25, -0.45), (r + 0.25, 0.45), (r, 0.45)], 32); cab = caja((-0.7, r - 0.1, -0.7), (0.7, r + 1.0, 0.7))
        pieza(f'mazo_precinto_{i}', 'precinto', orientar(banda + cab, p, t, ref=(0, 0, 1)), 'plastico_negro', m, bisel=0.05, montaje=(0, 0, 6), orden=0.98)
    for i, (m, y) in enumerate((('base', -8.6), ('p2', 9.4))):
        p, t = sobre_ruta(FUNDA, m, y)
        tope = torno([(0.0, -0.6), (0.95, -0.6), (0.95, 0.2), (0.7, 0.6), (0.0, 0.6)], 6) - Manifold.cylinder(3, 0.25, 0.25, 12).translate((0, 0, -1.5))
        pieza(f'funda_tope_{i}', 'tope de funda', orientar(tope, p, t), 'bronce', m, bisel=0.04, montaje=(0, 0, -6), orden=0.66)
    oj = torno([(0.3, -0.5), (0.75, -0.5), (0.75, 0.5), (0.3, 0.5)], 24)
    pieza('tendon_ojal', 'ojal guía', orientar(oj, (-5.5, 22.4, -2.5), (0, 1, 0)) + caja((-5.2, 21.6, -2.6), (-4.9, 23.2, -1.2)), 'acero', 'p2', bisel=0.04, montaje=(-6, 0, 0), orden=0.64)
    pieza('tendon_anclaje', 'tornillo allen M1', orientar(tornillo_allen(1.0, 2.0, (1.7, 0.9)), (-3.4, 5.6, -2.4), (-1, 0, 0)), 'tornillo', 'p3', bisel=0.03, montaje=(-6, 0, 0), orden=0.95, giro=3)
    pieza('tendon_anclaje_arandela', 'arandela', orientar(arandela(1.1, 2.6, 0.25), (-3.4, 5.6, -2.4), (-1, 0, 0)), 'acero', 'p3', bisel=0.0, montaje=(-6, 0, 0), orden=0.94)

def geometria():
    """todas las piezas de un dedo en coordenadas de sus marcos (se arma una vez y se instancia)"""
    PIEZAS.clear(); BLINDAJE.clear(); construir(); extras(); definir_cables()
    return PIEZAS

# ---------------- a Blender ----------------
MAT = {}
def mat(nombre):
    if nombre not in MAT:
        m = bpy.data.materials.new(nombre); m.use_nodes = True; MAT[nombre] = m
    return MAT[nombre]

def mesh_de(nombre, V, F):
    me = bpy.data.meshes.new(nombre)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    return me

def tubo_malla(P, r, n):
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = np.array([0, 0, 1.0]) if abs(T[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    N = np.zeros_like(P); N[0] = np.cross(T[0], ref); N[0] /= np.linalg.norm(N[0])
    for i in range(1, len(P)):
        v = N[i - 1] - (N[i - 1] @ T[i]) * T[i]; N[i] = v / (np.linalg.norm(v) + 1e-12)
    B = np.cross(T, N); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    V = (P[:, None] + r * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * B[:, None])).reshape(-1, 3)
    m = len(P); idx = np.arange(m * n).reshape(m, n)
    F = np.concatenate([np.stack([idx[:-1], np.roll(idx[:-1], -1, 1), np.roll(idx[1:], -1, 1)], -1).reshape(-1, 3), np.stack([idx[:-1], np.roll(idx[1:], -1, 1), idx[1:]], -1).reshape(-1, 3)])
    V = np.vstack([V, P[0], P[-1]]); c0, c1 = len(V) - 2, len(V) - 1
    F = np.vstack([F, [[c0, idx[0, (j + 1) % n], idx[0, j]] for j in range(n)], [[c1, idx[-1, j], idx[-1, (j + 1) % n]] for j in range(n)]])
    return V, F

MALLAS = {}
def mallas(piezas=None):
    """cada pieza a una malla de Blender con el bisel y las normales aplicados (horneados una vez, compartidos por
    todas las instancias); en las pintadas, 'canto' por esquina de cara = las caras que creó el bisel"""
    tmp = []
    for p in (piezas if piezas is not None else PIEZAS):
        if p['nombre'] in MALLAS: continue
        if isinstance(p['M'], tuple):
            V, F = tubo_malla(p['M'][1], p['M'][2], p['M'][3]); me = mesh_de(p['nombre'], V, F); plano = False
        else:
            mm = p['M'].to_mesh(); V = np.asarray(mm.vert_properties)[:, :3]; F = np.asarray(mm.tri_verts)
            if len(F) == 0: print('  vacía:', p['nombre']); continue
            me = mesh_de(p['nombre'], V, F); plano = True
        bm = bmesh.new(); bm.from_mesh(me)
        if plano:
            bmesh.ops.dissolve_degenerate(bm, dist=2e-4, edges=bm.edges)
            if not p['mat'].startswith('pintura'):                            # las cáscaras curvas quedan en triángulos
                bmesh.ops.dissolve_limit(bm, angle_limit=rad(0.6), verts=bm.verts, edges=bm.edges, delimit=set())
        for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(32))
        for f in bm.faces: f.smooth = True
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('_h_' + p['nombre'], me); S.collection.objects.link(ob)
        me.materials.append(mat(p['mat'])); pintada = p['mat'].startswith('pintura')
        if pintada: me.materials.append(mat(p['mat']))                      # 2º hueco: marca las caras del bisel
        if p['bisel'] > 0:
            b = ob.modifiers.new('bisel', 'BEVEL'); b.width = p['bisel']; b.segments = p['seg']; b.limit_method = 'ANGLE'; b.angle_limit = rad(32)
            b.harden_normals = True; b.use_clamp_overlap = True; b.miter_outer = 'MITER_ARC'; b.profile = 0.6
            if pintada: b.material = 1
        w = ob.modifiers.new('normales', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
        tmp.append((p, ob))
    dg = bpy.context.evaluated_depsgraph_get()
    for p, ob in tmp:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        if p['mat'].startswith('pintura'):
            mi = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi)
            tot = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', tot)
            c = np.repeat((mi == 1).astype(np.float32), tot)
            me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), np.int32)); me.materials.pop(index=1)
            at = me.attributes.new('canto', 'FLOAT', 'CORNER'); at.data.foreach_set('value', c)
        MALLAS[p['nombre']] = me
    for p, ob in tmp:
        vieja = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(vieja)
    for p, ob in tmp: MALLAS[p['nombre']].name = p['nombre']

class _Escalado:
    """envoltorio: deja usar tc.outputs['Object'] con la salida de un nodo de escala"""
    def __init__(self, n): self.outputs = {'Object': n.outputs['Vector']}
def materiales():
    def nodos(m):
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; return nt, b
    def lin(c): return tuple(float(x) for x in c) + (1.0,)
    def simple(nombre, color, metal, rug, **kw):
        m = mat(nombre); nt, b = nodos(m)
        b.inputs['Base Color'].default_value = lin(color); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rug
        for k, v in kw.items(): b.inputs[k].default_value = v
        return m, nt, b
    def nuevo(nt, tipo, **kw):
        n = nt.nodes.new(tipo)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def mezcla_rugosa(nt, b, base, amp, escala):
        tc = nuevo(nt, 'ShaderNodeTexCoord'); nz = nuevo(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = escala; nz.inputs['Detail'].default_value = 6
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        mr = nuevo(nt, 'ShaderNodeMapRange'); mr.inputs['To Min'].default_value = base - amp; mr.inputs['To Max'].default_value = base + amp
        nt.links.new(nz.outputs['Fac'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
        return tc
    def mugre(nt, b, color_entrada, dist=1.2, k=0.65):
        """oclusión: oscurece y vuelve mate lo que queda en los rincones"""
        ao = nuevo(nt, 'ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = dist; ao.only_local = True
        mx = nuevo(nt, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
        nt.links.new(ao.outputs['AO'], mx.inputs['Factor'])
        mx.inputs['A'].default_value = (1, 1, 1, 1)
        if isinstance(color_entrada, tuple): mx.inputs['B'].default_value = color_entrada
        else: nt.links.new(color_entrada, mx.inputs['B'])
        inv = nuevo(nt, 'ShaderNodeMath', operation='SUBTRACT'); inv.inputs[0].default_value = 1.0; nt.links.new(ao.outputs['AO'], inv.inputs[1])
        mf = nuevo(nt, 'ShaderNodeMix'); mf.data_type = 'RGBA'; mf.blend_type = 'MIX'
        nt.links.new(inv.outputs[0], mf.inputs['Factor']); mf.inputs['B'].default_value = (0.03, 0.025, 0.02, 1)
        if isinstance(color_entrada, tuple): mf.inputs['A'].default_value = color_entrada
        else: nt.links.new(color_entrada, mf.inputs['A'])
        fk = nuevo(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(inv.outputs[0], fk.inputs[0]); fk.inputs[1].default_value = k
        nt.links.new(fk.outputs[0], mf.inputs['Factor'])
        nt.links.new(mf.outputs['Result'], b.inputs['Base Color'])
        return ao
    # metales mecanizados, con mugre en los rincones y rugosidad manchada
    for nombre, color, metal, rug, esc in (('aluminio', (0.78, 0.79, 0.81), 1.0, 0.27, 0.9), ('aluminio_oscuro', (0.22, 0.23, 0.25), 1.0, 0.3, 0.9),
                                           ('anodizado', (0.022, 0.023, 0.027), 0.9, 0.36, 1.2), ('anodizado_azul', (0.03, 0.12, 0.5), 1.0, 0.28, 1.0),
                                           ('acero', (0.6, 0.61, 0.63), 1.0, 0.3, 1.5), ('acero_negro', (0.05, 0.05, 0.055), 1.0, 0.42, 1.5),
                                           ('tornillo', (0.045, 0.045, 0.05), 1.0, 0.33, 3.0), ('bronce', (0.78, 0.5, 0.26), 1.0, 0.28, 2.0)):
        m, nt, b = simple(nombre, color, metal, rug)
        mezcla_rugosa(nt, b, rug, 0.045, esc * 5); mugre(nt, b, lin(color))
    simple('cromo', (0.92, 0.92, 0.94), 1.0, 0.05); simple('acero_resorte', (0.24, 0.24, 0.26), 1.0, 0.3);
    simple('cable_acero', (0.62, 0.62, 0.64), 1.0, 0.35); simple('encoder', (0.82, 0.83, 0.86), 1.0, 0.12); simple('oro', (1.0, 0.76, 0.36), 1.0, 0.18)
    simple('estano', (0.78, 0.78, 0.8), 1.0, 0.22); simple('plastico_negro', (0.02, 0.02, 0.022), 0.0, 0.5); simple('plastico_blanco', (0.72, 0.7, 0.64), 0.0, 0.42)
    simple('chip', (0.02, 0.02, 0.024), 0.0, 0.45); simple('smd_r', (0.015, 0.015, 0.015), 0.0, 0.4); simple('smd_c', (0.42, 0.31, 0.18), 0.0, 0.4)
    simple('taxel', (0.7, 0.72, 0.76), 0.0, 0.35)
    m, nt, b = simple('pcb', (0.008, 0.05, 0.028), 0.0, 0.22); b.inputs['Coat Weight'].default_value = 0.5
    m, nt, b = simple('goma', (0.016, 0.016, 0.018), 0.0, 0.72)
    tc = nuevo(nt, 'ShaderNodeTexCoord'); nz = nuevo(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 14; nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    bu = nuevo(nt, 'ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.25; bu.inputs['Distance'].default_value = 0.02; nt.links.new(nz.outputs['Fac'], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], b.inputs['Normal'])
    m, nt, b = simple('silicona', (0.8, 0.88, 1.0), 0.0, 0.18, **{'Transmission Weight': 0.88, 'IOR': 1.41})
    for nombre, col, k in (('led_azul', (1.0, 0.42, 0.06) if militar() else (0.15, 0.5, 1.0), 6.0 if militar() else 3.5), ('led_verde', (0.3, 1.0, 0.45), 10.0)):
        m, nt, b = simple(nombre, col, 0.0, 0.1, **{'Transmission Weight': 0.6})
        b.inputs['Emission Color'].default_value = lin(col); b.inputs['Emission Strength'].default_value = k
    # etiqueta del motor: franjas de peligro amarillo/negro
    m, nt, b = simple('etiqueta', (0.8, 0.55, 0.03), 0.0, 0.45)
    tc = nuevo(nt, 'ShaderNodeTexCoord'); wv = nuevo(nt, 'ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'DIAGONAL'; wv.inputs['Scale'].default_value = 0.9
    nt.links.new(tc.outputs['Object'], wv.inputs['Vector'])
    cr = nuevo(nt, 'ShaderNodeValToRGB'); cr.color_ramp.interpolation = 'CONSTANT'; cr.color_ramp.elements[0].color = (0.8, 0.55, 0.03, 1); cr.color_ramp.elements[1].position = 0.5; cr.color_ramp.elements[1].color = (0.01, 0.01, 0.01, 1)
    nt.links.new(wv.outputs['Fac'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], b.inputs['Base Color'])
    # pintura del blindaje: azul acero de Genos, laca, desgaste en los cantos (bisel del sombreador contra la normal
    # real), rayas finas, mugre en los rincones
    laca = 0.08 if militar() else 0.35                                          # militar: satinado, menos laca
    for nombre, valor in PINTURAS.items():
        # valor: color, o (color, escala): la escala agranda desgaste, rayas y manchas para piezas grandes (el brazo)
        color, escala = (valor, 1.0) if len(valor) == 3 else valor
        rp = 0.5 if militar() else 0.36                                          # militar: pavonado mate satinado
        m, nt, b = simple(nombre, color, 0.0, rp)
        b.inputs['Coat Weight'].default_value = laca; b.inputs['Coat Roughness'].default_value = 0.3 if militar() else 0.22
        tc0 = mezcla_rugosa(nt, b, rp, 0.1, 1.1 / escala)
        tc = nuevo(nt, 'ShaderNodeVectorMath', operation='SCALE'); tc.inputs['Scale'].default_value = 1.0 / escala
        nt.links.new(tc0.outputs['Object'], tc.inputs[0]); tc = _Escalado(tc)
        atc = nuevo(nt, 'ShaderNodeAttribute'); atc.attribute_type = 'GEOMETRY'; atc.attribute_name = 'canto'
        canto = nuevo(nt, 'ShaderNodeMapRange'); canto.inputs['From Min'].default_value = 0.25; canto.inputs['From Max'].default_value = 0.9
        nt.links.new(atc.outputs['Fac'], canto.inputs['Value'])
        nz = nuevo(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 10; nz.inputs['Roughness'].default_value = 0.7
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        mul = nuevo(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(canto.outputs['Result'], mul.inputs[0])
        nzr = nuevo(nt, 'ShaderNodeMapRange'); nzr.inputs['From Min'].default_value = 0.42; nzr.inputs['From Max'].default_value = 0.6
        nt.links.new(nz.outputs['Fac'], nzr.inputs['Value']); nt.links.new(nzr.outputs['Result'], mul.inputs[1])
        # rayas finas: curvas de nivel de un ruido estirado a lo largo del dedo (líneas, no manchas)
        estira = nuevo(nt, 'ShaderNodeVectorMath', operation='MULTIPLY'); estira.inputs[1].default_value = (2.2, 0.12, 2.2)
        nt.links.new(tc.outputs['Object'], estira.inputs[0])
        vor = nuevo(nt, 'ShaderNodeTexNoise'); vor.inputs['Scale'].default_value = 1.0; vor.inputs['Detail'].default_value = 1
        nt.links.new(estira.outputs['Vector'], vor.inputs['Vector'])
        dif = nuevo(nt, 'ShaderNodeMath', operation='SUBTRACT'); nt.links.new(vor.outputs['Fac'], dif.inputs[0]); dif.inputs[1].default_value = 0.5
        ab_ = nuevo(nt, 'ShaderNodeMath', operation='ABSOLUTE'); nt.links.new(dif.outputs[0], ab_.inputs[0])
        raya = nuevo(nt, 'ShaderNodeMapRange'); raya.inputs['From Min'].default_value = 0.006; raya.inputs['From Max'].default_value = 0.0; raya.inputs['To Max'].default_value = 0.55
        nt.links.new(ab_.outputs[0], raya.inputs['Value'])
        nz2 = nuevo(nt, 'ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 0.25; nt.links.new(tc.outputs['Object'], nz2.inputs['Vector'])
        rm = nuevo(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(raya.outputs['Result'], rm.inputs[0])
        g2 = nuevo(nt, 'ShaderNodeMapRange'); g2.inputs['From Min'].default_value = 0.5; g2.inputs['From Max'].default_value = 0.6; nt.links.new(nz2.outputs['Fac'], g2.inputs['Value']); nt.links.new(g2.outputs['Result'], rm.inputs[1])
        des = nuevo(nt, 'ShaderNodeMath', operation='MAXIMUM'); des.use_clamp = True; nt.links.new(mul.outputs[0], des.inputs[0]); nt.links.new(rm.outputs[0], des.inputs[1])
        oi = nuevo(nt, 'ShaderNodeObjectInfo'); var = nuevo(nt, 'ShaderNodeMapRange'); var.inputs['To Min'].default_value = 0.85; var.inputs['To Max'].default_value = 1.15
        nt.links.new(oi.outputs['Random'], var.inputs['Value'])
        tinte = nuevo(nt, 'ShaderNodeVectorMath', operation='SCALE'); tinte.inputs[0].default_value = color; nt.links.new(var.outputs['Result'], tinte.inputs['Scale'])
        pint = nuevo(nt, 'ShaderNodeMix'); pint.data_type = 'RGBA'; nt.links.new(tinte.outputs['Vector'], pint.inputs['A']); pint.inputs['B'].default_value = (0.62, 0.63, 0.65, 1)
        nt.links.new(des.outputs[0], pint.inputs['Factor'])
        mugre(nt, b, pint.outputs['Result'], 1.0, 0.7)
        nt.links.new(des.outputs[0], b.inputs['Metallic'])
        cw = nuevo(nt, 'ShaderNodeMath', operation='SUBTRACT'); cw.inputs[0].default_value = laca; nt.links.new(des.outputs[0], cw.inputs[1]); cw.use_clamp = True
        nt.links.new(cw.outputs[0], b.inputs['Coat Weight'])
def materiales_cables():

    def lin(c): return tuple(float(x) for x in c) + (1.0,)
    for nombre, col_, rug in (('cable_rojo', (0.5, 0.02, 0.015), 0.32), ('cable_negro', (0.012, 0.012, 0.014), 0.35), ('cable_amarillo', (0.65, 0.42, 0.02), 0.32),
                              ('cable_azul', (0.02, 0.1, 0.45), 0.32), ('cable_blanco', (0.7, 0.7, 0.68), 0.35), ('cable_verde', (0.03, 0.3, 0.06), 0.32),
                              ('calco_oscuro', (0.015, 0.016, 0.02), 0.5), ('calco_blanco', (0.75, 0.76, 0.74), 0.45), ('calco_amarillo', (0.75, 0.48, 0.02), 0.45), ('calco_naranja', (0.85, 0.25, 0.02), 0.5)):
        m = mat(nombre); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(col_); b.inputs['Roughness'].default_value = rug
        if nombre.startswith('cable'): b.inputs['Coat Weight'].default_value = 0.3
    # Kapton: ámbar translúcido con pistas de cobre a lo largo (u alrededor del tubo plano)
    m = mat('kapton'); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.75, 0.32, 0.03, 1); b.inputs['Roughness'].default_value = 0.2; b.inputs['Coat Weight'].default_value = 0.6
    b.inputs['Subsurface Weight'].default_value = 0.3; b.inputs['Subsurface Radius'].default_value = (0.4, 0.15, 0.05)
    uvn = nt.nodes.new('ShaderNodeUVMap'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uvn.outputs['UV'], sp.inputs[0])
    mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = 40.0; nt.links.new(sp.outputs['X'], mm.inputs[0])
    sn = nt.nodes.new('ShaderNodeMath'); sn.operation = 'SINE'; nt.links.new(mm.outputs[0], sn.inputs[0])
    gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.35; nt.links.new(sn.outputs[0], gt.inputs[0])
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (0.75, 0.32, 0.03, 1); mx.inputs['B'].default_value = (0.9, 0.45, 0.2, 1)
    nt.links.new(gt.outputs[0], mx.inputs['Factor']); nt.links.new(mx.outputs['Result'], b.inputs['Base Color']); nt.links.new(gt.outputs[0], b.inputs['Metallic'])
    # funda Bowden: espiral de alambre bajo un forro negro mate (franjas a lo largo en v)
    m = mat('funda'); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.02, 0.02, 0.022, 1); b.inputs['Roughness'].default_value = 0.55
    uvn = nt.nodes.new('ShaderNodeUVMap'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uvn.outputs['UV'], sp.inputs[0])
    ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 0.0; nt.links.new(sp.outputs['Y'], ad.inputs[0])
    tot = nt.nodes.new('ShaderNodeMath'); tot.operation = 'ADD'; nt.links.new(sp.outputs['Y'], tot.inputs[0]); m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = 0.35
    nt.links.new(sp.outputs['X'], m2.inputs[0]); nt.links.new(m2.outputs[0], tot.inputs[1])
    m3 = nt.nodes.new('ShaderNodeMath'); m3.operation = 'MULTIPLY'; m3.inputs[1].default_value = 2 * math.pi / 0.35; nt.links.new(tot.outputs[0], m3.inputs[0])
    sn = nt.nodes.new('ShaderNodeMath'); sn.operation = 'SINE'; nt.links.new(m3.outputs[0], sn.inputs[0])
    bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.4; bu.inputs['Distance'].default_value = 0.03; nt.links.new(sn.outputs[0], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], b.inputs['Normal'])

# ---------------- calcos pintados sobre el blindaje (texto, franjas, marcas de torque) ----------------
FUENTE = None
def texto_2d(txt, alto, negrita=False):
    global FUENTE
    if FUENTE is None: FUENTE = bpy.data.fonts.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'fonts', 'DejaVuSansMono.woff2'))
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.font = FUENTE; cu.size = alto; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.offset_x = 0; cu.resolution_u = 4; cu.fill_mode = 'BOTH'
    if negrita: cu.offset = 0.04 * alto
    ob = bpy.data.objects.new('t', cu); S.collection.objects.link(ob); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces)
    V = np.array([v.co[:2] for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)
    return V, F
def subdividir(V, F, veces):
    for _ in range(veces):
        V = list(map(tuple, V)); idx = {}; NF = []
        def medio(a, b):
            k = (min(a, b), max(a, b))
            if k not in idx: V.append(tuple((np.array(V[a]) + np.array(V[b])) / 2)); idx[k] = len(V) - 1
            return idx[k]
        for a, b, c in F:
            ab, bc, ca = medio(a, b), medio(b, c), medio(c, a); NF += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
        V, F = np.array(V), np.array(NF)
    return V, F
def rect2d(w, h, c=(0, 0)):
    V = np.array([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]) + c; return V, np.array([(0, 1, 2), (0, 2, 3)])
def malla_calco(clave, V2, F, concha_c, x0, y0, ang, alto=0.012):
    """figura 2D (s, t) pegada sobre la cáscara (s a lo largo del ángulo 'ang', grados desde +x), en coords del marco"""
    if clave in MALLAS: return MALLAS[clave]
    a = rad(ang); X = x0 + V2[:, 0] * math.cos(a) - V2[:, 1] * math.sin(a); Y = y0 + V2[:, 0] * math.sin(a) + V2[:, 1] * math.cos(a)
    P = np.array([superficie(concha_c, x, y)[0] + superficie(concha_c, x, y)[1] * alto for x, y in zip(X, Y)])
    me = mesh_de(clave, P, F); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); MALLAS[clave] = me; return me
def calcos(codigo):
    """(nombre, malla, marco, material) de todos los calcos de un dedo; sólo el código cambia de dedo a dedo"""
    out = []
    def c(nombre, txt, alto, neg, sub, conc, x0, y0, ang, marco, mat_, clave=None):
        clave = clave or nombre; V = F = None
        if clave not in MALLAS: V, F = texto_2d(txt, alto, neg); V, F = subdividir(V, F, sub)
        out.append((nombre, malla_calco(clave, V, F, BLINDAJE[conc], x0, y0, ang), marco, mat_))
    c('calco_nombre', 'G∃NOS', 2.1, True, 2, 'p1_id', -0.5, 15.9, 90, 'p1', 'calco_oscuro')
    c('calco_codigo', codigo, 0.62, False, 1, 'p1_id', 1.9, 15.6, 90, 'p1', 'calco_oscuro', clave='calco_codigo_' + codigo)
    c('calco_001', '0.01%', 0.8, True, 3, 'p3_una', 0.0, 14.6, 90, 'p3', 'calco_blanco')
    c('calco_par', 'MCP 2.4Nm', 0.55, False, 2, 'p1', 5.1, 22.0, 90, 'p1', 'calco_blanco')
    c('calco_dip', 'DIP', 0.7, True, 2, 'p2', -3.4, 11.0, 90, 'p2', 'calco_blanco')
    for i in range(7):                                                        # franjas de peligro en P2
        q = np.array([(-0.32, -0.9), (0.32, -0.9), (0.32 + 0.6, 0.9), (-0.32 + 0.6, 0.9)]) + (i * 1.15 - 3.6, 0)
        V, F = subdividir(q, np.array([(0, 1, 2), (0, 2, 3)]), 3); out.append((f'calco_franja_{i}', malla_calco(f'calco_franja_{i}', V, F, BLINDAJE['p2'], 0.0, 13.9, 0), 'p2', 'calco_amarillo'))
    for k, puntos in (('p1', ((-5.0, 6.8), (5.0, 6.8), (-4.8, 32.0), (4.8, 32.0))), ('p2', ((-4.0, 6.0), (4.0, 6.0), (-3.8, 19.4), (3.8, 19.4))), ('p3', ((-3.4, 5.2), (3.4, 5.2)))):
        for j, (x, y) in enumerate(puntos):                                    # marcas de torque sobre cada tornillo
            V, F = rect2d(2.6, 0.2, (0.4, 0)); V, F = subdividir(V, F, 3)
            out.append((f'{k}_torque_{j}', malla_calco(f'{k}_torque_{j}', V, F, BLINDAJE[k], x, y, 90 + 25 * (1 if x > 0 else -1), alto=0.09), k, 'calco_naranja'))
    return out

# ---------------- un dedo en la escena ----------------
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g_cables
def instanciar(pref='', escala=1.0, codigo='NPX-G05  L5', coleccion=None):
    """un dedo: marcos con el prefijo (base → yugo → p1 → p2 → p3, actuadores y amortiguador apuntados), las piezas
    compartiendo MALLAS, el resorte escalado por driver, los cables con su ruta prefijada y los calcos. El marco
    'base' lleva la escala; devuelve el diccionario de marcos (claves sin prefijo)"""
    col = coleccion or S.collection
    M = {}
    def vacio(nombre, padre=None, loc=(0, 0, 0)):
        e = bpy.data.objects.new(pref + nombre, None); e.empty_display_size = 2; col.objects.link(e)
        if padre: e.parent = M[padre]
        e.location = loc; M[nombre] = e; return e
    vacio('base'); vacio('yugo', 'base', (0, -6.0, 0)); vacio('p1', 'yugo', (0, 6.0, 0)); vacio('p2', 'p1', (0, L1, 0)); vacio('p3', 'p2', (0, L2, 0))
    for nom, a in ACT.items():
        m0, (y0, z0) = a['ancla']; m1, (y1, z1) = a['mani']
        vacio(f'act_{nom}_ancla', m0, (0, y0, z0)); vacio(f'act_{nom}_mani', m1, (0, y1, z1))
        vacio(f'act_{nom}_c', f'act_{nom}_ancla'); vacio(f'act_{nom}_v', f'act_{nom}_mani')
    m0, (y0, z0) = AMORT['ancla']; m1, (y1, z1) = AMORT['mani']
    vacio('amort_ancla', m0, (0, y0, z0)); vacio('amort_mani', m1, (0, y1, z1)); vacio('amort_c', 'amort_ancla'); vacio('amort_v', 'amort_mani'); vacio('amort_r', 'amort_ancla')
    for nom in list(ACT) + ['amort']:
        k_ = 'amort' if nom == 'amort' else f'act_{nom}'
        k = M[f'{k_}_c'].constraints.new('DAMPED_TRACK'); k.target = M[f'{k_}_mani']; k.track_axis = 'TRACK_Z'
        k = M[f'{k_}_v'].constraints.new('DAMPED_TRACK'); k.target = M[f'{k_}_ancla']; k.track_axis = 'TRACK_Z'
    k = M['amort_r'].constraints.new('DAMPED_TRACK'); k.target = M['amort_mani']; k.track_axis = 'TRACK_Z'
    for p in PIEZAS:
        if p['nombre'] not in MALLAS: continue
        ob = bpy.data.objects.new(pref + p['nombre'], MALLAS[p['nombre']]); col.objects.link(ob); ob.parent = M[p['marco']]
        if p['marco'] == 'yugo': ob.location = (0, 6.0, 0)                  # el yugo está definido en coordenadas de la base
        ob['tipo'] = p['tipo']; ob['material'] = p['mat']; ob['orden'] = p['orden']; ob['giro'] = p['giro']; ob['dedo'] = pref
        if p['montaje'] is not None: ob['montaje'] = p['montaje']
    ob = bpy.data.objects.get(pref + 'amort_resorte')
    if ob:                                                                    # el resorte se escala con la distancia entre ojos
        ob.location = (0, 0, 2.4)
        dr = ob.driver_add('scale', 2).driver; dr.type = 'SCRIPTED'
        v = dr.variables.new(); v.name = 'd'; v.type = 'LOC_DIFF'; v.targets[0].id = M['amort_ancla']; v.targets[1].id = M['amort_mani']
        dr.expression = f'(d / {escala} - 5.0) / {RESORTE_L}'
    for c in CABLES_DEF:
        me = bpy.data.meshes.new(pref + c['nombre']); ob = bpy.data.objects.new(pref + c['nombre'], me); col.objects.link(ob)
        ob['ruta'] = json.dumps([[pref + m, x, y, z] for m, x, y, z in c['ruta']]); ob['seccion'] = [c['a'] * escala, c['b'] * escala]
        ob['lados'] = c['lados']; ob['muestras'] = c['muestras']; ob['tipo'] = c['tipo']; ob['orden'] = c['orden']; ob['ref'] = [0, 0, 1]; ob['dedo'] = pref
        me.materials.append(mat(c['mat']))
    for nombre, me, marco, mat_ in calcos(codigo):
        ob = bpy.data.objects.new(pref + nombre, me); col.objects.link(ob); ob.parent = M[marco]
        if not me.materials: me.materials.append(mat(mat_))
        ob['tipo'] = 'calco'; ob['orden'] = 0.99; ob['montaje'] = [0, 0, 5]; ob['dedo'] = pref
    M['base'].scale = (escala, escala, escala)
    return M

def pose(M, mcp=10, pip=22, dip=14, abd=0):
    M['yugo'].rotation_euler = (0, 0, rad(abd))
    M['p1'].rotation_euler = (rad(-mcp), 0, 0); M['p2'].rotation_euler = (rad(-pip), 0, 0); M['p3'].rotation_euler = (rad(-dip), 0, 0)

def rehacer_cables(primera=False):
    marcos = {o.name: o for o in bpy.data.objects if o.type == 'EMPTY'}; bpy.context.view_layer.update()
    for ob in bpy.data.objects:
        if 'ruta' in ob: g_cables.rehacer(ob, marcos, primera=primera)

def conteo():
    r = {}
    for p in PIEZAS: r[p['tipo']] = r.get(p['tipo'], 0) + 1
    for c in CABLES_DEF: r[c['tipo']] = r.get(c['tipo'], 0) + 1
    return r

if __name__ == '__main__':
    OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/menique.blend'
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    geometria(); materiales(); materiales_cables(); mallas()
    col = bpy.data.collections.new('menique'); S.collection.children.link(col)
    M = instanciar('', 1.0, 'NPX-G05  L5', col)
    pose(M); rehacer_cables(primera=True)
    resumen = conteo(); ncalcos = len([o for o in bpy.data.objects if o.get('tipo') == 'calco'])
    json.dump(dict(piezas=sum(resumen.values()), calcos=ncalcos, por_tipo=dict(sorted(resumen.items(), key=lambda x: -x[1])), largo_mm=L1 + L2 + L3 + 28,
                   falanges=dict(p1=L1, p2=L2, p3=L3), pernos=PIN, actuadores={k: dict(cuerpo=v['cuerpo'], vastago=v['vastago']) for k, v in ACT.items()}),
              open(os.path.splitext(OUT)[0] + '.json', 'w'), indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    print('OK', sum(resumen.values()), 'piezas,', ncalcos, 'calcos')
