"""FAZ 4d · pase DEMONIO (después del pulido, antes de los cortes), en mm y ejes de la cabeza:
A pliegues de gruñido en el puente de la nariz · B surco nasolabial + músculo · C fosas nasales hondas
D ceño en V (arco superciliar afilado y caído) · E cuenca inferior hundida + patas de gallo
F mandíbula: línea del labio inferior, mentón partido, mentonianos · G enfoque de malla (unsharp) en la piel
→ remesh 0,25 mm → H colmillos nítidos (sección de lente con aristas, curvos, punta 0,6 mm) + encías, sin suavizar."""
import sys, json, numpy as np, trimesh, bpy, manifold3d as m3d
import scipy.sparse as sps
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); sys.path.insert(0, SP + '/faz')
import vestir as VS; from cav import cav
def log(*a): print(*a, flush=True)
d = np.load(f'{SP}/faz/mask3.npz'); V, F = d['V'].astype(float), d['T']
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
A = sps.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))).tocsr(); A.data[:] = 1.0
Wl = sps.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def suave(x, it):
    for _ in range(it): x = 0.5 * x + 0.5 * (Wl @ x)
    return x
N = trimesh.Trimesh(V, F, process=False).vertex_normals; X, Y, Z = V.T
dcav = cav(X, Y, Z); fuera = np.clip((dcav - 1.0) / 2.0, 0, 1) * (Y > 85)              # solo la piel de adelante
def seg_dist(px, pz, a, b):
    a, b = np.array(a, float), np.array(b, float); ab = b - a; t = np.clip(((px - a[0]) * ab[0] + (pz - a[1]) * ab[1]) / (ab @ ab), 0, 1)
    return np.hypot(px - (a[0] + t * ab[0]), pz - (a[1] + t * ab[1])), t
def pliegue(a, b, prof, ancho, cresta=0.45, lado=1):
    """surco a lo largo del segmento (x,z) con cresta a un lado (pliegue de piel), afinado en los extremos"""
    dd, t = seg_dist(X, Z, a, b); taper = np.sin(np.pi * np.clip(t, 0, 1)) ** 0.7
    ab = np.array(b, float) - np.array(a, float); nrm = np.array([-ab[1], ab[0]]) / np.linalg.norm(ab)
    sgn = np.sign((X - a[0]) * nrm[0] + (Z - a[1]) * nrm[1]) * lado
    return taper * (-prof * np.exp(-(dd / ancho) ** 2) + cresta * prof * np.exp(-((dd - 1.6 * ancho) / (0.9 * ancho)) ** 2) * (sgn > 0))
D = np.zeros(len(V))
for sx in (1, -1):
    for k in range(7):                                                                     # A gruñido (D8: 7 pliegues, más hondos)
        a = (sx * (4.5 + 1.0 * k), 12.0 - 5.2 * k); b = (sx * (16.0 + 2.4 * k), 16.5 - 4.0 * k)
        D += (Y > 114) * pliegue(a, b, 2.6 - 0.18 * k, 1.05, 0.7, lado=1)
    D += pliegue((sx * 13.0, -24.0), (sx * 32.0, -52.0), 2.5, 1.4, 0.8, lado=sx)                    # B nasolabial (D8 más hondo)
    D += pliegue((sx * 2.0, -44.5), (sx * 27.0, -49.0), 1.6, 1.0, 1.1, lado=1)                     # D8 labio superior recogido: surco + rodete
    D -= 2.2 * np.exp(-(((X - sx * 30.0) / 3.2) ** 2 + ((Z + 62.0) / 4.5) ** 2)) * (Y > 105)      # D8 comisura profunda
    r2 = ((X - sx * 30.0) / 9.0) ** 2 + ((Z + 30.0) / 11.0) ** 2; D += 1.3 * np.exp(-r2) * (Y > 105)  # músculo de la mejilla
    D -= 3.0 * np.exp(-(((X - sx * 9.0) / 3.4) ** 2 + ((Z + 37.5) / 1.8) ** 2)) * (Y > 125)        # C fosas nasales (alargadas)
    for sgn_, prof_ in ((1, 1.0),):
        pass
    dd, t = seg_dist(X, Z, (sx * 13.0, 6.5), (sx * 50.0, 21.0))                              # D ceño en V: cresta afilada
    D += (Y > 100) * np.sin(np.pi * t) ** 0.5 * (3.3 * np.exp(-(dd / 2.3) ** 2) - 0.9 * np.exp(-((dd - 4.5) / 1.6) ** 2) * (Z > 8.0 + 12.0 / 37.0 * (np.abs(X) - 13)))
    D -= 1.6 * np.exp(-(((X - sx * 33.0) / 11.0) ** 2 + ((Z + 11.0) / 3.5) ** 2)) * (Y > 100)       # E cuenca inferior
    da = np.sqrt(((X - sx * 34.4) / 11.5) ** 2 + ((Z - 1.0) / 8.6) ** 2)                            # párpado: reborde bajo la ventana
    D += (Y > 100) * 1.5 * np.exp(-((da - 1.22) / 0.12) ** 2) * np.clip(-(Z - 1.0) / 6.0 + 0.3, 0, 1)
    for k, ang in enumerate((-18, 2, 22)):                                                 # patas de gallo
        a_ = np.radians(ang); o = np.array([sx * 46.0, 0.0]); b = o + np.array([sx * np.cos(a_), np.sin(a_)]) * 11
        D += (Y > 95) * pliegue(o, b, 0.8, 0.6, 0.5)
    D += pliegue((sx * 2.0, -81.0), (sx * 26.0, -77.0), 3.3, 1.3, 1.0, lado=-1)                # F línea del labio inferior (D8)
    dd, t = seg_dist(X, Z, (sx * 9.0, -106.0), (sx * 31.0, -84.0))                               # arista de la mandíbula
    D += np.sin(np.pi * t) ** 0.6 * (1.9 * np.exp(-(dd / 1.8) ** 2) - 0.9 * np.exp(-((dd - 3.6) / 1.4) ** 2))
    D += 1.7 * np.exp(-(((X - sx * 8.5) / 5.0) ** 2 + ((Z + 93.0) / 5.5) ** 2))                 # mentonianos
D += pliegue((0.0, -85.0), (0.0, -108.0), 2.4, 1.2, 0.0)                                   # mentón partido
dd, t = seg_dist(X, Z, (0.0, 22.0), (0.0, -30.0)); D += (Y > 118) * np.sin(np.pi * t) ** 0.5 * 1.8 * np.exp(-(dd / 1.3) ** 2)   # cresta nasal
for sx in (1, -1):
    ca, sa = np.cos(np.radians(28 * sx)), np.sin(np.radians(28 * sx)); dx_, dz_ = X - sx * 9.0, Z + 36.5
    u_ = ca * dx_ + sa * dz_; v_ = -sa * dx_ + ca * dz_; ra = np.sqrt((u_ / 5.6) ** 2 + (v_ / 3.0) ** 2)           # ala en gota, inclinada
    D += (Y > 122) * 1.5 * np.exp(-((ra - 1.0) / 0.22) ** 2) * np.clip(0.6 + v_ / 3.0, 0, 1)                           # abierta abajo
D *= fuera; D = suave(D, 2)
V = V + N * D[:, None]
# G enfoque (unsharp) de la piel: realza las formas medias
S = V.copy()
for _ in range(5): S = 0.5 * S + 0.5 * (Wl @ S)
S2 = S.copy()
for _ in range(22): S2 = 0.5 * S2 + 0.5 * (Wl @ S2)
w = suave(fuera.astype(float), 3)[:, None]; V = V + w * (0.30 * (V - S) + 0.45 * (S - S2))          # fino moderado, formas medias fuertes
log('pase demonio: desplazamiento', round(float(D.min()), 2), round(float(D.max()), 2))
def remesh(V, F, vox, meta):
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update(calc_edges=True)
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    r = o.modifiers.new('v', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox; bpy.ops.object.modifier_apply(modifier='v')
    n = len(o.data.polygons) * 2
    if n > meta: dm = o.modifiers.new('d', 'DECIMATE'); dm.ratio = meta / n; bpy.ops.object.modifier_apply(modifier='d')
    o.data.calc_loop_triangles(); m = o.data
    V2 = np.zeros(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', V2); F2 = np.zeros(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', F2)
    return V2.reshape(-1, 3).astype(float), F2.reshape(-1, 3).astype(np.int64)
Vd0, Fd0 = V, F                                                                       # piel desplazada (se une con los dientes en Blender)
# H colmillos: barrido de secciones de lente (dos aristas cortantes) a lo largo de una curva de Bézier
def lente_pts(w, dp, n=32):
    """vesica exacta (dos arcos) con n puntos, en orden antihorario; puntas en ±x"""
    r = (w * w / 4 + dp * dp / 4) / dp; off = r - dp / 2; f0 = np.arcsin(np.clip(off / r, -1, 1)); h = n // 2
    up = [(r * np.cos(f), r * np.sin(f) - off) for f in np.linspace(f0, np.pi - f0, h, endpoint=False)]
    lo = [(-x, -y) for (x, y) in up]
    return np.array(up + lo)
def circ_pts(rr, n=32):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.c_[rr * np.cos(a), rr * np.sin(a)]
def loft(P3, frames, secs, punta=None):
    """barrido cerrado: anillos (secciones 2D en el marco u,v de cada estación) + tapas; malla manifold por construcción"""
    n = len(secs[0]); V = []
    for p, (u, v), sc in zip(P3, frames, secs): V.extend([p + u * x + v * y for x, y in sc])
    V = list(V); T = []; m = len(P3)
    for i in range(m - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n; c, d = a + n, b + n; T += [(a, b, d), (a, d, c)]
    c0 = len(V); V.append(np.mean(V[:n], axis=0)); T += [(c0, (k + 1) % n, k) for k in range(n)]
    c1 = len(V); V.append(punta if punta is not None else np.mean(V[(m - 1) * n:m * n], axis=0))
    T += [(c1, (m - 1) * n + k, (m - 1) * n + (k + 1) % n) for k in range(n)]
    Mx = m3d.Manifold(m3d.Mesh(vert_properties=np.ascontiguousarray(np.array(V), np.float32), tri_verts=np.ascontiguousarray(np.array(T), np.uint32)))
    if Mx.volume() < 0 or Mx.status() != m3d.Error.NoError:
        Mx = m3d.Manifold(m3d.Mesh(vert_properties=np.ascontiguousarray(np.array(V), np.float32), tri_verts=np.ascontiguousarray(np.array(T)[:, ::-1], np.uint32)))
    return Mx
def colmillo(p0, p1, p2, w0, d0, wt=1.0, dt=0.8, n=18, jaw=np.array([1.0, 0, 0])):
    p0, p1, p2 = map(lambda q: np.array(q, float), (p0, p1, p2)); P3, FR, SC = [], [], []
    for t in np.linspace(0, 1, n):
        p = (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t ** 2 * p2; tg = 2 * (1 - t) * (p1 - p0) + 2 * t * (p2 - p1); tg /= np.linalg.norm(tg)
        u = jaw - (jaw @ tg) * tg; u /= np.linalg.norm(u); v = np.cross(tg, u)
        k = (1 - t ** 1.6) * (1 - t) ** 0.35; w = wt + (w0 - wt) * k; dp = dt + (d0 - dt) * k
        P3.append(p); FR.append((u, v)); SC.append(lente_pts(w, dp))
    tg_end = 2 * (p2 - p1); tg_end /= np.linalg.norm(tg_end)
    return loft(P3, FR, SC, punta=p2 + tg_end * 0.5)
def tubo(pts, r):
    pts = np.array(pts, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    tt = np.linspace(0, L[-1], max(8, int(L[-1] / 1.0))); Q = np.c_[[np.interp(tt, L, pts[:, k]) for k in range(3)]].T
    for _ in range(3): Q[1:-1] = 0.25 * Q[:-2] + 0.5 * Q[1:-1] + 0.25 * Q[2:]
    FR, SC = [], []
    for i in range(len(Q)):
        tg = Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]; tg /= np.linalg.norm(tg); up = np.array([0, 0, 1.0]) if abs(tg[2]) < 0.9 else np.array([1.0, 0, 0])
        u = np.cross(up, tg); u /= np.linalg.norm(u); v = np.cross(tg, u); taper = min(1.0, (i + 1) / 3, (len(Q) - i) / 3)
        FR.append((u, v)); SC.append(circ_pts(max(0.6, r * taper)))
    return loft(list(Q), FR, SC)
D_ = []; rep = dict(colmillos=[])
for sx in (1, -1):
    jaw = np.array([1.0, 0.0, 0.0])
    D_.append(colmillo((sx * 17.5, 125.0, -52.0), (sx * 17.5, 137.0, -62.0), (sx * 13.0, 138.0, -79.0), 9.2, 7.2, jaw=jaw))      # canino superior
    D_.append(colmillo((sx * 24.0, 120.5, -49.5), (sx * 28.0, 123.0, -59.0), (sx * 29.0, 119.0, -69.0), 7.0, 5.6, jaw=jaw))      # canino exterior
    D_.append(colmillo((sx * 21.0, 121.5, -79.5), (sx * 22.5, 131.5, -70.0), (sx * 20.5, 136.5, -56.5), 8.6, 7.0, jaw=jaw))      # colmillo inferior (orco)
    for x, ln in ((3.6, 9.5), (8.6, 10.5)):                                                                                       # incisivos sup.
        D_.append(colmillo((sx * x, 130.5, -53.5), (sx * x, 133.0, -58.0), (sx * x * 0.93, 132.5, -53.5 - ln), 4.4, 3.4, wt=0.9, dt=0.7, n=12))
    D_.append(colmillo((sx * 21.0, 123.5, -47.0), (sx * 21.0, 126.5, -52.0), (sx * 20.0, 126.5, -57.5), 4.2, 3.4, wt=0.9, dt=0.7, n=12))  # premolar
    for x in (4.6, 10.0, 15.0):                                                                                                   # incisivos inf.
        D_.append(colmillo((sx * x, 127.0, -76.5), (sx * x, 130.0, -71.0), (sx * x * 0.96, 130.0, -66.0), 4.0, 3.2, wt=0.9, dt=0.7, n=12))
ENC = []
for sx in (1, -1):
    for z0, yb, xs in ((-51.5, 129.0, (0, 6, 12, 18, 23, 27)), (-77.5, 126.0, (0, 6, 12, 17, 22, 25))):                           # encías
        pts = [np.array([sx * x, yb - 0.018 * x * x, z0 - 0.02 * x]) for x in xs]; ENC.append(tubo(pts, 2.9))    # D8: encía más visible
rep['colmillos'] = dict(caninos_sup_mm=29, raiz_canino_mm=[9.2, 7.2], caninos_ext_mm=21, colmillos_inf_orco_mm=25, incisivos=10, premolares=2, encias=4, punta_mm=1.0)
DT = m3d.Manifold.batch_boolean(D_, m3d.OpType.Add); EN = m3d.Manifold.batch_boolean(ENC, m3d.OpType.Add) - DT
# D8 · cuernos mayores y corona: barridos cúbicos de sección elíptica con quilla, punta afilada
def seccion(r, ar=0.8, quilla=0.14, n=40):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); k = 1 + quilla * np.exp(-((np.angle(np.exp(1j * (a - np.pi / 2)))) / 0.45) ** 2)
    return np.c_[r * k * np.cos(a), r * ar * k * np.sin(a)]
def cuerno(P, r0, rt=0.7, n=40, ar=0.8, giro=0.0, arriba=np.array([0, 0, 1.0])):
    P = [np.array(p, float) for p in P]; Q, FR, SC = [], [], []
    for i, t in enumerate(np.linspace(0, 1, n)):
        p = (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t ** 2 * P[2] + t ** 3 * P[3]
        tg = 3 * (1 - t) ** 2 * (P[1] - P[0]) + 6 * (1 - t) * t * (P[2] - P[1]) + 3 * t ** 2 * (P[3] - P[2]); tg /= np.linalg.norm(tg)
        u = arriba - (arriba @ tg) * tg; u /= np.linalg.norm(u); v = np.cross(tg, u); g = giro * t; u, v = u * np.cos(g) + v * np.sin(g), -u * np.sin(g) + v * np.cos(g)
        k = (1 - t ** 1.35) * (1 - t) ** 0.28; Q.append(p); FR.append((u, v)); SC.append(seccion(rt + (r0 - rt) * k, ar))
    tge = P[3] - P[2]; tge /= np.linalg.norm(tge); return loft(Q, FR, SC, punta=P[3] + tge * 0.8)
HO = []; rep['cuernos'] = []
for sx in (1, -1):
    Pm = [(sx * 56.0, 70.0, 46.0), (sx * 80.0, 66.0, 62.0), (sx * 98.0, 36.0, 96.0), (sx * 88.0, 6.0, 126.0)]
    HO.append(cuerno(Pm, 12.5, giro=0.5 * sx)); rep['cuernos'].append(dict(tipo='mayor', base=Pm[0], punta=Pm[3], radio_base_mm=12.5))
    for x, y_, z_, L_, r_, lean in ((14.0, 79.0, 74.0, 31.0, 6.2, 0.30), (31.0, 72.5, 72.0, 23.0, 5.4, 0.75)):   # C47: corona orgánica
        r0 = np.array([sx * x, y_, z_]); up_ = np.array([0, -0.18, 1.0]); up_ /= np.linalg.norm(up_); lado_ = np.array([sx * 1.0, 0, 0]); atras = np.array([0, -1.0, 0])
        Pc = [r0, r0 + up_ * 0.35 * L_ + np.array([0, 0.08 * L_, 0]), r0 + up_ * 0.75 * L_ + lado_ * lean * 0.25 * L_ + atras * 0.12 * L_,
              r0 + up_ * L_ + lado_ * lean * 0.42 * L_ + atras * 0.38 * L_]
        HO.append(cuerno(Pc, r_, n=28, ar=0.85, giro=0.4 * sx)); rep['cuernos'].append(dict(tipo='corona', base=r0.round(1).tolist(), largo_mm=L_))
r0 = np.array([0.0, 81.0, 74.0]); dv = np.array([0.0, -0.55, 1.0]); dv /= np.linalg.norm(dv)
HO.append(cuerno([r0, r0 + dv * 14 + np.array([0, 3, 0]), r0 + dv * 30 + np.array([0, -6, 0]), r0 + dv * 40 + np.array([0, -15, -3])], 7.2, n=30, ar=0.85)); rep['cuernos'].append(dict(tipo='corona central', base=r0.tolist(), largo_mm=40))
HOm = m3d.Manifold.batch_boolean(HO, m3d.OpType.Add)
cajaH = lambda X, Y, Z: np.maximum.reduce([-112 - X, X - 112, -40 - Y, Y - 100, 28 - Z, Z - 145])
McH = VS.to_m(*VS.mesh_field(lambda X, Y, Z: np.maximum(cav(X, Y, Z) - 1.5, cajaH(X, Y, Z)), (-114, -42, 26), (114, 102, 147), 0.8))
HOm = HOm - McH; log('cuernos', len(HO), round(HOm.volume() / 1000, 1), 'cm3')
Mc = VS.to_m(*VS.mesh_field(lambda X, Y, Z: cav(X, Y, Z) - 1.5, (-60, 70, -120), (60, 150, -20), 0.7))
Vt, Tt = VS.from_m(((DT + EN) - Mc) + HOm)
V, F = remesh(np.vstack([Vd0, Vt]), np.vstack([Fd0, Tt + len(Vd0)]), 0.20, 4000000); log('remesh único (piel + dientes + cuernos)', len(F))
M = max(VS.to_m(V, F).decompose(), key=lambda p: p.volume())
V, F = VS.from_m(max(M.decompose(), key=lambda p: p.volume()))
np.savez(f'{SP}/faz/mask3d.npz', V=V, T=F); Vd, Td = VS.from_m(DT); np.savez(f'{SP}/faz/dientes.npz', V=Vd, T=Td); Ve, Te = VS.from_m(EN); np.savez(f'{SP}/faz/encias.npz', V=Ve, T=Te)
json.dump(rep, open(f'{SP}/faz/demonio.json', 'w'), indent=1, ensure_ascii=False); log('listo', len(F), round(M.volume() / 1000, 1), 'cm3')
