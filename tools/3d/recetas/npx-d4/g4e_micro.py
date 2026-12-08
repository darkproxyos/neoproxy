"""FAZ 4e · MICRODETALLE (sobre la máscara demonizada, remesh 0,2 mm), desplazamiento normal en mm:
a piel de cuero: grietas celulares (Voronoi F2−F1, celda ~2,2 mm, 0,22 mm de hondo)
b venas ramificadas (caminatas sobre la superficie, 3 niveles, 0,9→0,4 mm) en sienes, frente lateral y mejillas
c cuernos: anillos de crecimiento (isosuperficies de la distancia a la cabeza) + estrías longitudinales
d placa: rejilla hexagonal grabada (3 mm) + rayones finos
e colmillos: estrías verticales · f cables: trenza helicoidal
Clases como en g5_prep (textura TRELLIS, dientes, cables, interior)."""
import sys, json, numpy as np, trimesh
import scipy.sparse as sps
from scipy.spatial import cKDTree
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); sys.path.insert(0, SP + '/faz')
import vestir as VS; from cav import cav
def log(*a): print(*a, flush=True)
tf = json.load(open(f'{SP}/faz/tf.json')); s, a = tf['s'], np.radians(tf['pitch'])
d = np.load(f'{SP}/faz/mask3d.npz'); V, F = d['V'].astype(float), d['T']; m = trimesh.Trimesh(V, F, process=False); N = m.vertex_normals
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
A = sps.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))).tocsr(); A.data[:] = 1.0
Wl = sps.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def suave(x, it):
    for _ in range(it): x = 0.5 * x + 0.5 * (Wl @ x)
    return x
X, Y, Z = V.T; rng = np.random.default_rng(11)
# ---- clases ----
u = (V - [0, tf['oy'], tf['oz']]) / s; ys = u[:, 1] * np.cos(a) + u[:, 2] * np.sin(a); zs = -u[:, 1] * np.sin(a) + u[:, 2] * np.cos(a)
xs = tf['x0'] - np.abs(u[:, 0]); TD = np.load(f'{SP}/faz/T_detalle.npz'); dT, iT = cKDTree(TD['P']).query(np.c_[xs, ys, zs], k=4, workers=-1)
Cs = TD['C'][iT].mean(1); r_, g_, b_ = Cs.T; v_ = Cs.max(1) + 1e-6; mn = Cs.min(1); near = np.clip((3.5 - dT[:, 0]) / 2, 0, 1)
rojo = (r_ > 1.4 * g_) & (r_ > 1.15 * b_); azul = (b_ > 1.2 * r_) & (b_ > 1.2 * g_); neutro = ((v_ - mn) < 0.35 * v_) & ~rojo & ~azul
dn = np.load(f'{SP}/faz/dientes.npz'); dd_, _ = cKDTree(trimesh.Trimesh(dn['V'], dn['T'], process=False).sample(400000)).query(V, workers=-1)
cab = json.load(open(f'{SP}/faz/cables_mejilla.json')); AX = np.vstack([np.array(c['eje']) for c in cab]); RR = np.concatenate([[c['radio']] * len(c['eje']) for c in cab])
IDX = np.concatenate([np.arange(len(c['eje'])) for c in cab]); dc_, ic_ = cKDTree(AX).query(V, workers=-1)
dcav = cav(X, Y, Z); inner = dcav < 0.7
diente = dd_ < 0.5; cable = ((dc_ - RR[ic_]) < 1.0) | (near * azul > 0.5); placa = (near * neutro > 0.35) & ~diente & ~((Z < -24) & (Y > 92))
cuerno = (dcav > 11) & ((Z > 45) | (np.abs(X) > 66)) & ~cable
piel = ~(inner | diente | cable | placa)
k = lambda b: suave(b.astype(float), 2)
kp, kd, kc, kpl, kcu = k(piel & ~cuerno), k(diente), k(cable), k(placa), k(cuerno)
lejos_borde = np.clip((dcav - 0.8) / 1.5, 0, 1)
# zonas de descanso (como en la escultura profesional): el detalle fino se concentra en los focos (ojos, boca, Δ, ceño)
# y se calma en los planos amplios de mejillas y frente
import os as _os
FOC = [(0, 128, -64), (0, 112, 35), (0, 118, 18)] + [(sx * x, y, z) for sx in (1, -1) for (x, y, z) in ((34.4, 115, 0), (12, 124, 10), (32, 109, 24), (57, 93, 11))]
dfoc, _ = cKDTree(np.array(FOC, float)).query(V, workers=-1)
descanso = np.clip(1.0 - (dfoc - 24.0) / 40.0, float(_os.environ.get('DESCANSO_MIN', 0.3)), 1.0)
descanso = np.where(np.abs(X) > 70, np.maximum(descanso, 0.6), descanso)                    # sienes y cuernos conservan textura
D = np.zeros(len(V))
# a piel de cuero (Voronoi F2−F1)
cel = 2.2; lo, hi = V.min(0) - 3, V.max(0) + 3
g = np.stack(np.meshgrid(*[np.arange(lo[i], hi[i], cel) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
seeds = g + rng.uniform(-0.45, 0.45, g.shape) * cel
dv, _ = cKDTree(seeds).query(V, k=2, workers=-1); f21 = dv[:, 1] - dv[:, 0]
cel2 = 1.4; g2 = np.stack(np.meshgrid(*[np.arange(lo[i], hi[i], cel2) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
dv2, _ = cKDTree(g2 + rng.uniform(-0.45, 0.45, g2.shape) * cel2).query(V, k=2, workers=-1); f21b = dv2[:, 1] - dv2[:, 0]
ruido = 0.5 + 0.5 * np.sin(0.09 * X + 1.1) * np.sin(0.07 * Z - 0.4) * np.cos(0.05 * Y + 0.8)
fino = np.clip(np.exp(-(((np.abs(X) - 34) / 18) ** 2 + (Z / 16) ** 2)) + np.exp(-((X / 22) ** 2 + ((Z + 60) / 18) ** 2)) + 0.5 * (1 - ruido), 0, 1)
grieta = (1 - fino) * np.exp(-(f21 / 0.22) ** 2) + fino * np.exp(-(f21b / 0.16) ** 2)
prof = 0.16 + 0.14 * ruido; bulto = np.clip(dv[:, 0] / (0.6 * cel), 0, 1)
if _os.environ.get('CUERO'):
    D += kp * descanso * (-prof * grieta + 0.06 * (1 - bulto)); log('a cuero', round(float(seeds.shape[0])))
else:
    # a FIBRAS (Giger, D8): ruido convolucionado a lo largo de un campo anatómico de direcciones (integral de línea sobre la malla)
    sig = lambda x: 1 / (1 + np.exp(-x)); Xa = np.abs(X); Tn = np.zeros((len(V), 3, 3), np.float32)
    def acum(dv, w):
        dv = dv / (np.linalg.norm(dv, axis=1, keepdims=True) + 1e-9); Tn[:] += (w[:, None, None] * dv[:, :, None] * dv[:, None, :]).astype(np.float32)
    uno = np.ones_like(X)
    acum(np.c_[np.sign(X) * (0.25 + Xa / 80), -0.35 * uno, uno], sig((Z - 22) / 7))                  # frente → cuernos
    acum(np.c_[np.sign(X) * 0.75, -0.2 * uno, -uno], sig((-Z - 2) / 7) * sig((Xa - 16) / 5))           # mejillas: diagonal
    acum(np.c_[0 * X, 0 * X, uno], 1.5 * np.exp(-(X / 9) ** 2) * sig((Z + 38) / 5) * sig((24 - Z) / 5))  # puente nasal
    acum(np.c_[0 * X, -uno, 0.35 * uno], 1.2 * sig((Xa - 62) / 6))                                    # sienes → atrás
    for c_, R_, p_ in [((sx_ * 34.0, 113.0, 8.0), 26.0, 1.6) for sx_ in (1, -1)] + [((0.0, 128.0, -64.0), 34.0, 1.8)]:   # órbitas y boca
        r_ = V - np.array(c_); acum(np.cross(N, r_), p_ * np.exp(-(np.linalg.norm(r_, axis=1) / R_) ** 2))
    acum(np.c_[0 * X, 0 * X, uno], 0.05 * uno)
    dirs = np.linalg.eigh(Tn)[1][:, :, 2].astype(float); del Tn
    dirs -= (dirs * N).sum(1, keepdims=True) * N; dirs /= np.linalg.norm(dirs, axis=1, keepdims=True) + 1e-9
    ei, ej = e[:, 0], e[:, 1]; ev = V[ej] - V[ei]; ev /= np.linalg.norm(ev, axis=1, keepdims=True) + 1e-12
    wd = np.abs((ev * dirs[ei]).sum(1)) ** 8 + 1e-3
    Wd = sps.coo_matrix((wd, (ei, ej)), shape=(len(V), len(V))).tocsr(); Wd = sps.diags(1 / np.asarray(Wd.sum(1)).ravel()) @ Wd
    def lic(it_iso, it_dir, semilla):
        s = suave(np.random.default_rng(semilla).normal(size=len(V)), it_iso)
        for _ in range(it_dir): s = 0.5 * s + 0.5 * (Wd @ s)
        s = s - suave(s, 30); return np.tanh(1.7 * s / (s.std() + 1e-9))
    hebra = lic(3, 260, 5); haz = lic(22, 420, 6); log('fibras: hebras y haces')
    var_ = 0.7 + 0.3 * np.tanh(suave(np.random.default_rng(7).normal(size=len(V)), 60) * 8)
    f_grosor = np.clip((dcav - 2.0) / 3.5, 0.25, 1.0) * np.clip((dd_ - 2.0) / 6.0, 0.35, 1.0)                     # C47: menos surco donde la pared es fina y junto a la boca
    D += kp * np.maximum(descanso, 0.55) * var_ * f_grosor * (0.26 * hebra + 0.55 * haz)
# b venas: caminatas ramificadas sobre la superficie
kdV = cKDTree(V)
def caminata(p0, dir0, largo, r0, nivel, out):
    p = V[kdV.query(p0)[1]].copy(); dirv = np.array(dir0, float); dirv /= np.linalg.norm(dirv); pts = [p]
    for i in range(int(largo / 0.8)):
        nrm = N[kdV.query(p)[1]]; dirv = dirv - (dirv @ nrm) * nrm; dirv /= np.linalg.norm(dirv) + 1e-9
        rot = rng.normal(0, 0.28); ax = nrm; dirv = dirv * np.cos(rot) + np.cross(ax, dirv) * np.sin(rot)
        q = p + dirv * 0.8; j = kdV.query(q)[1]
        if inner[j] or diente[j] or placa[j]: break
        p = V[j]; pts.append(p)
        if nivel < 2 and rng.random() < 0.07 and i > 4:
            caminata(p, np.cross(nrm, dirv) * rng.choice([-1, 1]) + dirv * 0.6, largo * 0.5, r0 * 0.65, nivel + 1, out)
    if len(pts) > 3:
        P = np.array(pts); rr = r0 * np.linspace(1.0, 0.45, len(P)); out.append((P, rr))
venas = []
for sx in (1, -1):
    for (p0, dir0, L) in (((sx * 58, 80, 30), (0, -0.3, -1), 55), ((sx * 22, 100, 52), (sx * 0.6, -0.4, -0.7), 40),
                          ((sx * 44, 112, -22), (sx * 0.5, -0.5, -0.7), 38), ((sx * 63, 70, -10), (0, 0.2, -1), 40), ((sx * 34, 96, 30), (sx * 1, -0.5, 0.2), 30), ((sx * 12, 92, 62), (sx * 0.3, -0.5, 0.8), 28), ((sx * 50, 102, -45), (sx * 0.2, -0.3, -1), 30)):
        caminata(np.array(p0, float), dir0, L, 1.1, 0, venas)
VP = np.vstack([P for P, _ in venas]); VR = np.concatenate([rr for _, rr in venas])
dvv, iv = cKDTree(VP).query(V, workers=-1); rv = VR[iv]
vena = np.where(dvv < rv * 1.6, rv * 0.9 * np.sqrt(np.clip(1 - (dvv / (rv * 1.6)) ** 2, 0, 1)), 0.0)
D += 0.6 * vena * (1 - np.maximum(kd, kc)) * (1 - kpl); log('b venas', len(venas))
# c cuernos: anillos + estrías
anillo = 0.45 * np.sin(2 * np.pi * dcav / 3.0) ** 3; estria = 0.10 * np.sin(2 * np.pi * (np.arctan2(Y - 40, X) * 40))
D += kcu * (anillo + estria)
# d placa: rejilla hexagonal grabada + rayones
def hexdist(px, pz, sz):
    q = np.c_[px, pz] / sz; r3 = np.sqrt(3)
    a1 = np.c_[q[:, 0], q[:, 1]] @ np.array([[1, 0], [0.5, r3 / 2]]).T if False else None
    # distancia al borde de celda hexagonal (aprox. con tres direcciones)
    dirs = np.array([[1, 0], [0.5, r3 / 2], [-0.5, r3 / 2]])
    t = q @ dirs.T; frac = np.abs(t - np.round(t)); return frac.min(1) * sz
hx = hexdist(X, Z, 3.0); D -= kpl * 0.36 * np.exp(-(hx / 0.22) ** 2)
for _ in range(34):
    c0 = rng.uniform([-14, -6], [14, 60]); ang = rng.uniform(0, np.pi); ln = rng.uniform(3, 12)
    p1 = c0 + ln * np.array([np.cos(ang), np.sin(ang)]); ab = p1 - c0
    tt = np.clip(((X - c0[0]) * ab[0] + (Z - c0[1]) * ab[1]) / (ab @ ab), 0, 1); dd = np.hypot(X - (c0[0] + tt * ab[0]), Z - (c0[1] + tt * ab[1]))
    D -= kpl * 0.12 * np.exp(-(dd / 0.12) ** 2) * np.sin(np.pi * tt)
# e colmillos: estrías verticales
D += kd * 0.07 * np.cos(2 * np.pi * (X * 0.8 + Y * 0.6) / 0.9)
# f cables: trenza helicoidal
tg = AX[np.clip(ic_ + 1, 0, len(AX) - 1)] - AX[np.clip(ic_ - 1, 0, len(AX) - 1)]; tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9
rad = V - AX[ic_]; rad -= (rad * tg).sum(1, keepdims=True) * tg; up = np.where(np.abs(tg[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])
u1 = np.cross(up, tg); u1 /= np.linalg.norm(u1, axis=1, keepdims=True); u2 = np.cross(tg, u1)
th = np.arctan2((rad * u2).sum(1), (rad * u1).sum(1)); sarc = IDX[ic_] * 1.6
D += kc * 0.11 * np.cos(2 * np.pi * sarc / 1.5 + 3 * th) * np.cos(2 * np.pi * sarc / 1.5 - 3 * th)
D = D * lejos_borde * (1 - inner)
# reparación: el relieve no puede cruzar paredes (pliegues estrechos, base de cuernos) → BVH y atenuación local
import bpy, mathutils
def cruces(Vx):
    b = mathutils.bvhtree.BVHTree.FromPolygons(Vx.tolist(), F.tolist(), all_triangles=True)
    pr = np.array(b.overlap(b), dtype=np.int64).reshape(-1, 2); pr = pr[pr[:, 0] != pr[:, 1]]
    if len(pr) == 0: return pr
    comp = (F[pr[:, 0]][:, :, None] == F[pr[:, 1]][:, None, :]).any((1, 2)); return pr[~comp]
base = cruces(V); fb = set(base.ravel().tolist()); rep = []
for it in range(6):
    V2 = V + N * D[:, None]; pr = cruces(V2); nuevos = np.array([f for f in np.unique(pr.ravel()) if f not in fb], dtype=np.int64)
    rep.append(int(len(pr))); log('cruces', it, len(pr), 'base', len(base))
    if len(nuevos) == 0: break
    m_ = np.zeros(len(V)); m_[F[nuevos].ravel()] = 1.0; m_ = suave(m_, 4 + 2 * it)
    D *= 1 - np.clip(m_ * 6, 0, 1)
V2 = V + N * D[:, None]
np.savez(f'{SP}/faz/mask3e.npz', V=V2, T=F)
json.dump(dict(fibras=dict(hebras_mm=0.26, haces_mm=0.55, campo='frente→cuernos, mejillas en diagonal, puente nasal vertical, sienes hacia atrás, órbitas y boca concéntricas'), cuero=dict(celda_mm=[1.4, cel], grieta_mm=[0.16, 0.30], activo=bool(_os.environ.get('CUERO'))), venas=dict(ramas=len(venas), radio_mm=[0.5, 1.1]), cuernos=dict(anillo_mm=0.32, paso_mm=2.4),
               placa=dict(hex_mm=3.0, grabado_mm=0.36, rayones=34), colmillos=dict(estria_mm=0.07), cables=dict(trenza_mm=0.11), reparacion_cruces=dict(base=int(len(base)), por_pasada=rep)),
          open(f'{SP}/faz/micro.json', 'w'), indent=1)
log('micro listo: desplazamiento', round(float(D.min()), 2), round(float(D.max()), 2), 'vértices', len(V))
