"""SNAKE · modo serpiente · 1: cabeza de pitón cyborg por campos de distancia.
Ejes: x derecha, y adelante (el hocico mira a +y), z arriba; mm. Piezas separadas para animar en la web:
cabeza (cráneo + maxilar + placas + collar), mandíbula (gira en la bisagra), ojos, pupilas, fosetas (sensores térmicos),
colmillos, lengua bífida, monóculo (cuerpo + lente) y cable. Cada pieza lleva color por vértice (C, lineal) y emisión (E).
uso: python s1_cabeza.py SALIDA [h]"""
import sys, os, json, math
import numpy as np
sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..')))
import vestir as VS
from nucleo.engine import smin, smax, ell, rbox, cyl, torus, unit
from scipy.spatial import cKDTree
import trimesh
OUT = sys.argv[1]; H = float(sys.argv[2]) if len(sys.argv) > 2 else 0.7
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)

def zl(Y):                      # línea del labio: sube un poco hacia el hocico
    return -5.0 + 0.04 * Y
def top(Y):                     # tabla del cráneo: baja hacia el hocico
    return 14.5 - 0.105 * np.clip(Y, 0, None)

EYE = 19.0, 30.0, 5.5           # centro de la cuenca (x, y, z)
PITS = (38, 44.5, 51, 57.5, 64)  # fosetas térmicas a lo largo del labio
def pit(s, y):
    return np.array([s * (14.6 - (y - 38) * 0.2), y, zl(y) + 2.5])

def mitad_ancho(Y):             # medio ancho de la tabla del cráneo vista desde arriba
    return np.interp(Y, [-12, 0, 14, 28, 40, 52, 64, 72], [19, 22.5, 23.5, 21.5, 15.5, 11.5, 8.5, 5.0])

def region_tabla(X, Y):
    return np.maximum(np.abs(X) - (mitad_ancho(Y) - 3.2), np.maximum(-12 - Y, Y - 68))

def costuras(X, Y):
    """distancia 2D a las costuras entre escudos: internasales, prefrontales, frontal, supraoculares, parietales"""
    ax = np.abs(X); d = np.full(X.shape, 1e3, np.float32)
    d = np.minimum(d, np.where((Y > 42) | (Y < 16), ax, 1e3))                    # línea media (salvo el frontal)
    for y0 in (55, 42, 16): d = np.minimum(d, np.where(ax < mitad_ancho(y0) - 1, np.abs(Y - y0), 1e3))
    d = np.minimum(d, np.where((Y > 16) & (Y < 42), np.abs(ax - (6.2 - 0.06 * (Y - 16))), 1e3))   # bordes del frontal (se angosta)
    d = np.minimum(d, np.where((Y > -12) & (Y < 16), np.abs(ax - 11.5 - 0.12 * (16 - Y)), 1e3))    # parietal / temporal
    return d

def craneo(X, Y, Z):
    a = ell(X, Y, Z, (0, 4, 3), (27, 30, 15))
    b = ell(X, Y, Z, (0, 40, 0), (15, 35, 10.5))
    f = smin(a, b, 13)
    for s in (1, -1):
        f = smin(f, ell(X, Y, Z, (s * 19.5, -3, -3), (12, 17, 11.5)), 7)           # músculo de la mordida: cabeza triangular
        f = smin(f, ell(X, Y, Z, (s * 16, 31, 10.5), (6.5, 10, 3.4)), 3.0)         # ceja supraocular
    f = smax(f, Z - top(Y), 3.0)
    f = smax(f, zl(Y) - Z, 1.0)
    f = smax(f, Y - 76, 4)
    f = smin(f, ell(X, Y, Z, (0, 72, 0.0), (8.5, 5.5, 5)), 4)                  # rostral
    return f

def cabeza(X, Y, Z):
    f = craneo(X, Y, Z)
    reg = np.maximum(region_tabla(X, Y), (top(Y) - 4.5) - Z)                       # blindaje solo en la tabla
    P = smax(f - 1.25, reg, 0.6); f = smin(f, P, 0.3)
    seam = np.maximum(costuras(X, Y) - 0.42, np.maximum(region_tabla(X, Y) - 0.5, (top(Y) - 4.5) - Z))
    f = smax(f, -np.maximum(seam, -(f + 0.9)), 0.25)                               # ranura de 0,9 mm entre escudos
    for s in (1, -1):
        f = smax(f, -ell(X, Y, Z, (s * EYE[0], EYE[1], EYE[2]), (7.2, 7.8, 6.6)), 1.0)   # cuenca
        f = smax(f, -ell(X, Y, Z, (s * 4.8, 73.5, 2.2), (1.7, 2.3, 1.5)), 0.5)          # fosa nasal
        for y in PITS:
            f = smax(f, -ell(X, Y, Z, pit(s, y), (2.1, 1.9, 1.6)), 0.4)
    # collar del cuello: anillo segmentado ceñido
    c0 = (0, -22, 0)
    col = smax(cyl(X, Y, Z, c0, (0, 1, 0), 24.5, 5.5), -cyl(X, Y, Z, c0, (0, 1, 0), 19, 9), 0.5)
    col = smax(col, -torus(X, Y, Z, c0, (0, 1, 0), 24.6, 0.9), 0.25)
    f = smin(f, col, 1.6)
    f = smin(f, ell(X, Y, Z, (0, -13, 0), (22, 13, 14)), 6)                       # nuca que entra al collar
    f = smin(f, rbox(X, Y, Z, (22.5, 12, 11), (2.2, 6, 2.0), 0.9), 1.4)          # soporte del monóculo
    return f

def mandibula(X, Y, Z):
    f = ell(X, Y, Z, (0, 26, -8.5), (21, 46, 6.5))
    f = smin(f, ell(X, Y, Z, (0, -2, -7), (19, 15, 7.5)), 6)
    f = smax(f, Z - (zl(Y) - 0.5), 0.8)
    f = smax(f, Y - 71, 5)
    f = smax(f, -ell(X, Y, Z, (0, 32, zl(32) - 0.5), (13.5, 33, 3.0)), 1.0)
    return f

lo, hi = (-34, -32, -20), (34, 82, 22)
print('cabeza…', flush=True)
Vc, Tc = VS.mesh_field(cabeza, lo, hi, H)
print('  ', len(Tc), 'caras', flush=True)
Vm, Tm = VS.mesh_field(mandibula, (-28, -20, -20), (28, 76, 2), H)
print('mandíbula', len(Tm), 'caras', flush=True)

# ---------- microdetalle: escamas (Voronoi sobre la superficie) fuera de las placas y del metal ----------
def escamas(V, T, paso, prof, mask):
    m = trimesh.Trimesh(V, T, process=False); N = m.vertex_normals
    P, _ = trimesh.sample.sample_surface_even(m, int(m.area / (paso * paso * 0.87)), seed=3)
    d2, _ = cKDTree(P).query(V, k=2, workers=-1); edge = d2[:, 1] - d2[:, 0]       # 0 en el borde entre escamas
    dom = np.clip(edge / (paso * 0.55), 0, 1)
    disp = -prof * (1 - dom) ** 2 + 0.25 * prof * dom                    # surco en el borde, domo al centro
    return V + N * (disp * mask)[:, None], dom

Xc, Yc, Zc = Vc.T
en_placa = (region_tabla(Xc, Yc) < 0.6) & (Zc > top(Yc) - 4.6)
metal = en_placa | (np.abs(Yc + 22) < 6.0) & (np.hypot(Xc, Zc) > 18.5) | ((Xc > 19.5) & (np.abs(Yc - 12) < 6.5) & (Zc > 8))
boca_sup = (Zc < zl(Yc) + 0.7) & (np.abs(Xc) < 14.5)
mask = (~metal & ~boca_sup).astype(float)
Vc, dom_c = escamas(Vc, Tc, 3.2, 0.45, mask)
Xm, Ym, Zm = Vm.T
boca_inf = Zm > zl(Ym) - 2.2
Vm, dom_m = escamas(Vm, Tm, 3.0, 0.4, (~boca_inf).astype(float))

# ---------- color por vértice (lineal) y emisión ----------
def mezcla(*pares):
    C = np.zeros((len(pares[0][1]), 3))
    for col, w in pares: C += np.asarray(col)[None] * w[:, None]
    return C
lin = lambda c: np.asarray(c) ** 2.2
VERDE, VERDE_OSC, LABIO, NEGRO, METAL, BOCA = lin((0.10, 0.42, 0.17)), lin((0.03, 0.14, 0.06)), lin((0.55, 0.62, 0.30)), lin((0.015, 0.017, 0.016)), lin((0.06, 0.065, 0.07)), lin((0.18, 0.02, 0.05))
# cabeza: verde arriba de los costados con manchas oscuras (patrón de pitón), escamas labiales claras, placas negras
n1 = np.sin(Xc * 0.21 + 1.3) * np.sin(Yc * 0.17) + 0.6 * np.sin(Yc * 0.31 + Zc * 0.2)
mancha = np.clip((n1 - 0.25) * 2.5, 0, 1)
labial = np.clip((zl(Yc) + 5.5 - Zc) / 3.0, 0, 1) * (1 - boca_sup)
piel = VERDE * (1 - mancha[:, None]) + VERDE_OSC * mancha[:, None]
piel = piel * (1 - labial[:, None]) + LABIO * labial[:, None]
piel = piel * (0.55 + 0.45 * dom_c[:, None])                             # bordes de escama más oscuros
Cc = np.where(metal[:, None], np.where(en_placa[:, None], NEGRO, METAL), piel)
Cc = np.where(boca_sup[:, None], BOCA, Cc)
# costuras verdes entre placas: borde de la región de placas
Ec = np.where(en_placa & (costuras(Xc, Yc) < 0.48) & (region_tabla(Xc, Yc) < -0.4), 1.0, 0.0)
Ec = np.maximum(Ec, np.where((np.abs(np.hypot(Xc, Zc) - 24.6) < 1.2) & (np.abs(Yc + 22) < 1.1), 1.0, 0.0))   # ranura del collar
# fosetas: el fondo de cada foseta brilla
for s in (1, -1):
    for y in PITS:
        d = np.linalg.norm(Vc - pit(s, y), axis=1); Ec = np.maximum(Ec, np.clip((2.5 - d) / 1.0, 0, 1))
GLOW = lin((0.25, 1.0, 0.45))
Cc = np.where((Ec > 0)[:, None], GLOW, Cc)                              # lo que brilla lleva el color de la luz
Cm = mezcla((LABIO, np.clip((Zm - (zl(Ym) - 6)) / 3, 0, 1)), (VERDE * 0.8, 1 - np.clip((Zm - (zl(Ym) - 6)) / 3, 0, 1)))
Cm = Cm * (0.6 + 0.4 * dom_m[:, None]); Cm = np.where(boca_inf[:, None], BOCA, Cm)
Em = np.zeros(len(Vm))
MT_c = np.where(metal, 0.9, 0.0); R_c = np.where(metal, 0.35, np.where(boca_sup, 0.3, 0.55)) - 0.12 * dom_c * (~metal)
MT_m = np.zeros(len(Vm)); R_m = np.where(boca_inf, 0.3, 0.55 - 0.12 * dom_m)

def guarda(nombre, V, T, C, E=None, MT=None, R=None, **extra):
    n = len(V); np.savez(f'{OUT}/{nombre}.npz', V=V.astype(np.float32), T=T.astype(np.int32), C=np.clip(C, 0, 1).astype(np.float32),
                         E=(np.zeros(n) if E is None else E).astype(np.float32), MT=(np.zeros(n) if MT is None else MT).astype(np.float32),
                         R=(np.full(n, 0.5) if R is None else R).astype(np.float32), **extra)
    print(f'  {nombre}: {len(T)} caras', flush=True)
guarda('cabeza', Vc, Tc, Cc, Ec, MT_c, R_c)
guarda('mandibula', Vm, Tm, Cm, Em, MT_m, R_m, pivote=np.array([0, -6.0, -6.0]))

# ---------- piezas chicas con trimesh ----------
def esfera(c, r, sub=3):
    s = trimesh.creation.icosphere(sub, r); s.apply_translation(c); return s
ojos, pupilas = [], []
for s in (1, -1):
    o = esfera((s * (EYE[0] - 1.4), EYE[1], EYE[2]), 5.9); ojos.append(o)
    p = trimesh.creation.icosphere(3, 1.0); p.apply_scale([0.9, 0.9, 4.6]); p.apply_scale([1, 1, 1])
    n = unit((s * 0.9, 0.35, 0.18)); p.apply_translation(np.array([s * (EYE[0] - 1.4), EYE[1], EYE[2]]) + n * 5.55)
    pupilas.append(p)
O = trimesh.util.concatenate(ojos); Pp = trimesh.util.concatenate(pupilas)
guarda('ojos', O.vertices, O.faces, np.tile(lin((0.35, 1.0, 0.45)), (len(O.vertices), 1)), np.ones(len(O.vertices)), R=np.full(len(O.vertices), 0.08))
guarda('pupilas', Pp.vertices, Pp.faces, np.tile(NEGRO, (len(Pp.vertices), 1)), R=np.full(len(Pp.vertices), 0.1))
# fosetas: discos emisivos al fondo de cada foseta
fs = []
for s in (1, -1):
    for y in PITS:
        p_ = pit(s, y); fs.append(esfera(p_ - [s * 0.7, 0, 0], 1.25, 2))
F_ = trimesh.util.concatenate(fs); guarda('fosetas', F_.vertices, F_.faces, np.tile(lin((0.4, 1, 0.5)), (len(F_.vertices), 1)), np.ones(len(F_.vertices)))
# colmillos: conos curvos (barrido) colgando del maxilar, hacia atrás
def cuerno(p0, d, L, r0, curva, n=14, m=10):
    pts, rs = [], []
    for i in range(n + 1):
        t = i / n; pts.append(np.asarray(p0) + np.asarray(d) * L * t + np.array([0, -curva, 0]) * t * t); rs.append(r0 * (1 - t) ** 0.9 + 0.05)
    V, T = [], []
    for i, (p, r) in enumerate(zip(pts, rs)):
        tg = unit(pts[min(i + 1, n)] - pts[max(i - 1, 0)]); u = unit(np.cross(tg, [1, 0, 0])); w = np.cross(tg, u)
        for k in range(m):
            a = 2 * math.pi * k / m; V.append(p + r * (math.cos(a) * u + math.sin(a) * w))
    for i in range(n):
        for k in range(m):
            a, b, c, d_ = i * m + k, i * m + (k + 1) % m, (i + 1) * m + k, (i + 1) * m + (k + 1) % m
            T += [[a, c, b], [b, c, d_]]
    V.append(pts[0]); T += [[len(V) - 1, (k + 1) % m, k] for k in range(m)]
    return trimesh.Trimesh(np.array(V), np.array(T))
col = [cuerno((s * 7.0, 61, zl(61) + 0.6), (0, -0.25, -1), 9.0, 1.45, 2.4) for s in (1, -1)]
Co = trimesh.util.concatenate(col)
guarda('colmillos', Co.vertices, Co.faces, np.tile(lin((0.85, 0.86, 0.88)), (len(Co.vertices), 1)), MT=np.full(len(Co.vertices), 1.0), R=np.full(len(Co.vertices), 0.18))
# lengua bífida: cinta gruesa que sale del centro de la boca y se parte en dos puntas
def lengua():
    V, T = [], []; n = 28; w0 = 2.4
    pts = [np.array([0, 34 + 1.5 * i, zl(34) - 1.4 + 0.02 * i]) for i in range(17)]
    ramas = []
    for s in (1, -1):
        ramas.append([pts[-1] + np.array([s * 0.45 * j, 1.3 * j, 0.06 * j]) for j in range(1, 9)])
    def cinta(P, w_ini, w_fin):
        base = len(V)
        for i, p in enumerate(P):
            w = w_ini + (w_fin - w_ini) * i / (len(P) - 1)
            for dx, dz in ((-w, -0.45), (w, -0.45), (w, 0.45), (-w, 0.45)): V.append(p + [dx * 0.5, 0, dz])
        for i in range(len(P) - 1):
            for k in range(4):
                a, b = base + i * 4 + k, base + i * 4 + (k + 1) % 4; c, d_ = a + 4, b + 4
                T.extend([[a, b, d_], [a, d_, c]])
    cinta(pts, w0, 1.6)
    for r in ramas: cinta([pts[-1]] + r, 0.8, 0.12)
    return trimesh.Trimesh(np.array(V), np.array(T), process=True)
Lg = lengua()
guarda('lengua', Lg.vertices, Lg.faces, np.tile(lin((0.28, 0.03, 0.12)), (len(Lg.vertices), 1)), R=np.full(len(Lg.vertices), 0.25))
# monóculo táctico (guiño a las gafas de visión nocturna del canon), sobre el soporte del lado derecho
ax = unit((0.12, 1, 0.04)); c0 = np.array([25.8, 11, 12.4])
cu = trimesh.creation.cylinder(radius=5.2, height=15, sections=36); cu.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], ax)); cu.apply_translation(c0)
an = trimesh.creation.annulus(r_min=3.4, r_max=5.6, height=2.0, sections=36); an.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], ax)); an.apply_translation(c0 + ax * 7.8)
cuerpo = trimesh.util.concatenate([cu, an])
le = trimesh.creation.cylinder(radius=3.4, height=0.8, sections=36); le.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], ax)); le.apply_translation(c0 + ax * 8.2)
guarda('monoculo', cuerpo.vertices, cuerpo.faces, np.tile(METAL, (len(cuerpo.vertices), 1)), MT=np.full(len(cuerpo.vertices), 0.95), R=np.full(len(cuerpo.vertices), 0.3))
guarda('monoculo_lente', le.vertices, le.faces, np.tile(lin((0.3, 1, 0.45)), (len(le.vertices), 1)), np.ones(len(le.vertices)), R=np.full(len(le.vertices), 0.05))
# cable violeta del monóculo al collar
P0, P1 = c0 - ax * 7.5, np.array([20, -22, 7])
pts = [P0 + (P1 - P0) * t + np.array([4.5, 0, 6]) * math.sin(math.pi * t) for t in np.linspace(0, 1, 24)]
cab = trimesh.util.concatenate([trimesh.creation.cylinder(radius=1.3, segment=[a, b], sections=10) for a, b in zip(pts[:-1], pts[1:])])
guarda('cable', cab.vertices, cab.faces, np.tile(lin((0.42, 0.12, 0.75)), (len(cab.vertices), 1)), R=np.full(len(cab.vertices), 0.3))
json.dump(dict(h=H, labio='z = -5.5 + 0.035 y', pivote_mandibula=[0, -6, -6], collar=dict(y=-22, r_ext=24.5), ojos=[[EYE[0] - 1.4, EYE[1], EYE[2]], [-(EYE[0] - 1.4), EYE[1], EYE[2]]],
               escudos=['internasales', 'prefrontales', 'frontal', 'supraoculares', 'parietales']), open(f'{OUT}/cabeza.json', 'w'), indent=1)
print('OK')
