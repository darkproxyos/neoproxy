"""FAZ 4b · pase de escultura (Blender + numpy), en mm y ejes de la cabeza:
1 remesh por vóxel 0,3 mm (malla pareja); 2 bordes: se redondea la franja entre la cara interior y la piel (borde, ventanas);
3 suavizado por material (piel fuerte: borra facetas de IA; placa/dientes/cables leve); 4 relieve: pinceladas de la textura
de TRELLIS (pasa-altos fino y medio) + fibra procedural donde TRELLIS no llega + corrugado en los cables de mejilla;
5 remesh 0,3 mm final (sin autointersecciones) y decimado. Guarda clases por vértice para el render."""
import sys, json, numpy as np, trimesh, bpy
import scipy.sparse as sps
from scipy.spatial import cKDTree
SP = sys.argv[1]; VOX = 0.3; META = int(sys.argv[2]) if len(sys.argv) > 2 else 1400000
sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
tf = json.load(open(f'{SP}/faz/tf.json')); s, a = tf['s'], np.radians(tf['pitch'])
def log(*x): print(*x, flush=True)
def blender_remesh(V, F, vox, meta=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('m'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32))
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update(calc_edges=True)
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    r = o.modifiers.new('v', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox; bpy.ops.object.modifier_apply(modifier='v')
    if meta:
        n = len(o.data.polygons) * 2
        if n > meta: dm = o.modifiers.new('d', 'DECIMATE'); dm.ratio = meta / n; bpy.ops.object.modifier_apply(modifier='d')
    o.data.calc_loop_triangles(); m = o.data
    V2 = np.zeros(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', V2)
    F2 = np.zeros(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', F2)
    return V2.reshape(-1, 3).astype(np.float64), F2.reshape(-1, 3).astype(np.int64)
d = np.load(f'{SP}/faz/mask2.npz'); V, F = blender_remesh(d['V'], d['T'], VOX); log('remesh', len(F))
def lap(V, F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = sps.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))).tocsr(); A.data[:] = 1.0
    return sps.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
Wl = lap(V, F)
def taubin(V, w, it, lam=0.5, mu=-0.53):
    w = w[:, None]
    for _ in range(it):
        for f in (lam, mu): V = V + w * f * (Wl @ V - V)
    return V
# ---- datos por vértice ----
def to_sculpt(P):
    u = (P - [0, tf['oy'], tf['oz']]) / s; y = u[:, 1] * np.cos(a) + u[:, 2] * np.sin(a); z = -u[:, 1] * np.sin(a) + u[:, 2] * np.cos(a)
    x = u[:, 0] + tf['x0']; x = tf['x0'] - np.abs(x - tf['x0'])                        # simetría: mitad conservada
    return np.c_[x, y, z]
TD = np.load(f'{SP}/faz/T_detalle.npz'); kdT = cKDTree(TD['P'])
cab = json.load(open(f'{SP}/faz/cables_mejilla.json')); AX = np.vstack([np.array(c['eje']) for c in cab])
RR = np.concatenate([[c['radio']] * len(c['eje']) for c in cab]); IDX = np.concatenate([np.arange(len(c['eje'])) for c in cab]); kdC = cKDTree(AX)
def campos(V):
    q = to_sculpt(V); dT, iT = kdT.query(q, k=6, workers=-1); wT = 1 / (dT + 0.25); wT /= wT.sum(1, keepdims=True)
    C = (TD['C'][iT] * wT[..., None]).sum(1); h1 = (TD['hp1'][iT] * wT).sum(1); h2 = (TD['hp2'][iT] * wT).sum(1)
    dc_, ic_ = kdC.query(V, workers=-1)
    sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); from cav import cav as _cav
    dcav = _cav(V[:, 0], V[:, 1], V[:, 2])
    return dict(dT=dT[:, 0], C=C, h1=h1, h2=h2, dcab=dc_ - RR[ic_], icab=ic_, dcav=dcav)
f = campos(V)
r_, g_, b_ = f['C'].T; v_ = f['C'].max(1); mn = f['C'].min(1)
near = np.clip((3.5 - f['dT']) / 2.0, 0, 1)
rojo = ((r_ > 1.4 * g_) & (r_ > 1.15 * b_)).astype(float); azul = ((b_ > 1.2 * r_) & (b_ > 1.2 * g_)).astype(float)
boca = (V[:, 2] < -24) & (V[:, 1] > 92); neutro = ((v_ - mn) < 0.35 * v_) & (rojo < 0.5) & (azul < 0.5)
gris = (neutro & boca & (v_ >= 0.10)).astype(float); negro = (neutro & ~(neutro & boca & (v_ >= 0.10))).astype(float)
cable = (f['dcab'] < 1.0).astype(float)
duro = np.clip(near * (negro + gris + azul) + cable, 0, 1)
inner = (f['dcav'] < 0.45).astype(float)
def suave(x, it):
    for _ in range(it): x = 0.5 * x + 0.5 * (Wl @ x)
    return x
duro = suave(duro, 3); inner_s = suave(inner, 1)
# ---- 2 bordes redondeados ----
band = ((f['dcav'] > 0.45) & (f['dcav'] < 2.3)).astype(float)
for _ in range(6): V = V + (band * 0.5)[:, None] * (Wl @ V - V)
# ---- 3 suavizado por material ----
wS = (1 - duro) * 1.0 + duro * 0.22; wS = wS * (1 - inner_s * 0.8)
V = taubin(V, wS, 14)
# ---- 4 relieve ----
m = trimesh.Trimesh(V, F, process=False); N = m.vertex_normals
f = campos(V); near = np.clip((3.5 - f['dT']) / 2.0, 0, 1)
piel = np.clip(1 - duro, 0, 1) * (1 - inner_s)
def W_(p):
    x, y, z = p; y2 = y * np.cos(a) - z * np.sin(a); z2 = y * np.sin(a) + z * np.cos(a)
    return np.array([(x - tf['x0']) * s, y2 * s + tf['oy'], z2 * s + tf['oz']])
pd = W_(np.array([tf['x0'], 101.4, 81.2])); dd = np.linalg.norm(V - pd, axis=1)
piel = piel * np.clip((dd - 15) / 4, 0, 1)                                          # sin relieve donde va la Δ real
s1, s2 = TD['hp1'].std(), TD['hp2'].std()
tex = 0.22 * np.clip(f['h1'] / s1, -2.2, 1.2) + 0.30 * np.clip(f['h2'] / s2, -2.2, 1.2)
X, Y, Z = V.T; zc = -28.0; th = np.arctan2(Z - zc, X); rp = np.hypot(X, Z - zc)
noise = np.sin(0.06 * X + 1.3) * np.sin(0.05 * Y + 0.4) + np.sin(0.073 * Z + 0.7) * np.sin(0.04 * X - 0.9)
th = th + 0.10 * np.sin(0.045 * Y + 0.035 * Z + 0.6) + 0.06 * np.sin(0.09 * Z - 0.02 * X)           # flujo deformado
clump = 0.55 + 0.45 * np.sin(17 * th + 1.7 * noise + 0.03 * Z)                                     # manojos
p1 = 3.0 + 1.6 * np.sin(31 * th + 0.8 * noise)                                                     # ancho variable
fib = -0.62 * clump * ((0.5 + 0.5 * np.cos(118 * th + 2.6 * noise + 0.02 * Y)) ** p1 + 0.30 * (0.5 + 0.5 * np.cos(263 * th + 3.4 * noise)) ** 4
       + 0.18 * (0.5 + 0.5 * np.cos(57 * th - 1.9 * noise)) ** 6) * np.clip((rp - 8) / 14, 0, 1)
corr = np.where(f['dcab'] < 0.6, -0.22 * (0.5 + 0.5 * np.cos(2 * np.pi * IDX[f['icab']] * 1.6 / 2.2)), 0.0)
D = piel * (near * tex + (1 - near) * fib) + corr * (1 - inner_s)
# C7 arco superciliar: banda en arco sobre cada ventana (+1,4 mm) con surco debajo
for sx in (1, -1):
    xa = np.abs(X) ; t_ = np.clip((xa - 16) / 38, 0, 1); zb = 13 + 9 * np.sin(np.pi * t_) * 0.8
    on = (np.sign(X) == sx) & (xa > 12) & (xa < 60)
    dz = Z - zb; band_ = np.exp(-(dz / 4.2) ** 2) * np.sin(np.pi * t_) ** 0.6; groove = np.exp(-((dz + 6.5) / 2.0) ** 2) * np.sin(np.pi * t_) ** 0.8
    D = D + on * piel * (1.4 * band_ - 0.55 * groove)
# C8 pómulos: masa + surco inferior
for sx in (1, -1):
    r2 = ((X - sx * 46) / 13) ** 2 + ((Z + 16) / 9) ** 2; D = D + piel * (1.3 * np.exp(-r2) - 0.6 * np.exp(-(((X - sx * 44) / 14) ** 2 + ((Z + 29) / 3.2) ** 2)))
# C9 línea de panel alrededor de la placa (borde de la clase negra) + bisel interior leve
kn = suave(np.clip(near * negro, 0, 1), 4); D = D - 0.65 * np.exp(-((kn - 0.5) / 0.13) ** 2) * (1 - inner_s) + 0.25 * np.clip((kn - 0.75) / 0.25, 0, 1)
D = suave(D, 1)
V = V + N * D[:, None]
X2, Y2, Z2 = V.T; cuerno = ((Z2 > 55) | (np.abs(X2) > 72)).astype(float); colm = ((Z2 < -30) & (Y2 > 100)).astype(float)
infl = suave(np.clip(cuerno + colm, 0, 1), 3) * (1 - inner_s)
V = V + trimesh.Trimesh(V, F, process=False).vertex_normals * (0.30 * infl)[:, None]
V = taubin(V, (1 - inner_s * 0.9), 2)
log('relieve: min', round(float(D.min()), 2), 'max', round(float(D.max()), 2))
# ---- 5 remesh final ----
V, F = blender_remesh(V, F, VOX, META); log('final', len(F))
M = VS.to_m(V, F); ps = sorted(M.decompose(), key=lambda p: -p.volume()); log('islas', [round(p.volume() / 1000, 2) for p in ps[:4]], M.status())
M = ps[0]; me = M.to_mesh(); V, F = np.asarray(me.vert_properties[:, :3], float), np.asarray(me.tri_verts, np.int64)
np.savez(f'{SP}/faz/mask3.npz', V=V, T=F); log('volumen', round(M.volume() / 1000, 1))
