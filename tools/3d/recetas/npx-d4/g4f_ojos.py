"""FAZ 4f · D7 CYBORG — ocho ojos en dos racimos en rombo (como la imagen principal de D) y costuras de fibra luminosa.
Por lado: ojo de visión (sobre el ojo del usuario; domo de resina transparente teñida roja, se ve a través; anillo de
fibra luminosa en el bisel) + 3 ojos LED (interior junto al puente nasal, superior en la ceja, exterior en el pómulo;
domo de vidrio rojo, iris mecánico con anillos calados y pupila vertical, LED de 5 mm detrás).
Cada ojo va en un bisel metálico de un solo perfil de revolución (chaflanes; tornillos en los LED) unido a la escultura.
La carne reacciona al implante: hinchazón que abraza el bisel y pliegues radiales de tensión (desplazamiento con
reparación de cruces por BVH). La cuenca vieja de la almendra se rellena: solo queda el túnel de visión.
Costuras: ranuras de 1,9 × 1,3 mm para fibra óptica de brillo lateral de 1,5 mm, con agujero al interior para la luz.
Entra: mask3e.npz. Sale: mask3f.npz, ojos.json, biseles.npz, ojos_domos.npz, iris_puestos.npz, luz_ojos.npz,
anillos_fibra.npz, fibras.npz, domo_vision.npz, domo_led.npz, iris_vision.npz, iris_led.npz."""
import sys, json, numpy as np, trimesh, manifold3d as m3d
import scipy.sparse as sps
from scipy.spatial import cKDTree
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); sys.path.insert(0, SP + '/faz')
import vestir as VS; from cav import cav
def log(*a): print(*a, flush=True)
d = np.load(f'{SP}/faz/mask3e.npz'); V, F = d['V'].astype(float), d['T']
mesh = trimesh.Trimesh(V, F, process=False); kd = cKDTree(mesh.triangles_center); FN = mesh.face_normals
fa = json.load(open(f'{SP}/faz/funcional_a.json'))
def hit(x, z, r=5.0):
    loc, ir, it = mesh.ray.intersects_location([[x, 400.0, z]], [[0, -1.0, 0]], multiple_hits=False)
    if not len(loc): return None, None
    p = loc[0]; n0 = FN[it[0]]; near = np.array(kd.query_ball_point(p, r)); near = near[FN[near] @ n0 > 0.2]
    n = FN[near].mean(0); return p, n / np.linalg.norm(n)
def frame(a_):
    a_ = a_ / np.linalg.norm(a_); up = np.array([0, 0, 1.0]) if abs(a_[2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(up, a_); u /= np.linalg.norm(u); return u, np.cross(a_, u), a_
def place(Mx, p, ax):
    u, v, w = frame(np.asarray(ax, float)); return Mx.transform(np.hstack([np.c_[u, v, w], np.asarray(p, float)[:, None]]))
cyl = lambda r0, r1, z0, z1, seg=72: m3d.Manifold.cylinder(z1 - z0, r0, r1, seg).translate([0, 0, z0])
U = lambda xs: m3d.Manifold.batch_boolean(xs, m3d.OpType.Add) if xs else m3d.Manifold()
def toro(R, r, z):
    return m3d.Manifold.revolve(m3d.CrossSection.circle(r, 24).translate([R, z]), 128)
def bisel(a, w, L, tornillos, ranura=None):
    """anillo a lo largo de +z con el frente en z=0 (un solo perfil de revolución: sin caras coincidentes)"""
    R = a + w; perfil = [(a - 0.25, -L), (R, -L), (R, -0.7), (R - 0.7, 0.0), (a + 0.6, 0.0), (a - 0.25, -0.85)]
    body = m3d.Manifold.revolve(m3d.CrossSection([perfil]), 96)
    r_in, r_out = a + 0.6, R - 0.7; rs = (r_in + r_out) / 2; rt = min(0.62, (r_out - r_in) / 2 - 0.18); ts = []
    for k in range(tornillos):
        ang = np.radians(90 + 360 * k / tornillos); c = [rs * np.cos(ang), rs * np.sin(ang)]
        cab = cyl(rt, rt * 0.85, -0.3, 0.32, 20).translate([c[0], c[1], 0]); ran = m3d.Manifold.cube([rt * 2.4, 0.22, 0.3]).translate([-rt * 1.2, -0.11, 0.15]).rotate([0, 0, np.degrees(ang) + 35]).translate([c[0], c[1], 0])
        ts.append(cab - ran)
    if ts: body = body + U(ts)
    if ranura: body = body - toro(ranura, 0.8, -0.25)
    return body
def domo(a, t=1.3):
    """orbe: casquete de esfera Ro=1,12·a (borde = abertura en z=0) + tapón cilíndrico de 3 mm; cáscara de t mm"""
    Ro = 1.12 * a; zc = -0.45 * Ro
    out = (m3d.Manifold.sphere(Ro, 96).translate([0, 0, zc]).trim_by_plane([0, 0, 1.0], 0.0)) + cyl(a - 0.15, a - 0.15, -3.0, 0.02)
    inn = m3d.Manifold.sphere(Ro - t, 96).translate([0, 0, zc]).trim_by_plane([0, 0, 1.0], 0.0) + cyl(a - 0.15 - t, a - 0.15 - t, -3.2, 0.05)
    return out - inn
def iris_led(a):
    """disco de 0,8 mm detrás del tapón: tres anillos calados con puentes y pupila vertical de demonio"""
    r = a - 0.35; disco = cyl(r, r, -3.95, -3.15, 72); cortes = []
    for (r0, r1) in ((1.25, 1.65), (2.25, 2.65), (3.25, 3.6)):
        if r1 < r - 0.3: cortes.append(cyl(r1, r1, -4.2, -2.9, 72) - cyl(r0, r0, -4.3, -2.8, 72))
    pu = [m3d.Manifold.cube([0.55, r + 0.5, 1.8]).translate([-0.275, 0, -4.4]).rotate([0, 0, 120 * k + 60]) for k in range(3)]
    an = U(cortes) - U(pu); rend = m3d.Manifold.cube([0.75, 2.6, 1.8]).translate([-0.375, -1.3, -4.4])
    return disco - an - rend
def iris_vision(a):
    """anillo de diafragma (centro libre para mirar) con 12 hojas en molinete grabadas en el frente"""
    r0, r1 = 0.82 * a, a - 0.35; an = cyl(r1, r1, -3.95, -3.15, 96) - cyl(r0, r0, -4.1, -3.0, 96); g = []
    for k in range(12):
        g.append(m3d.Manifold.cube([0.3, r1 - r0 + 1.0, 0.5]).translate([-0.15, r0 - 0.5, -3.45]).rotate([0, 0, 30 * k + 22]))
    return an - U(g)
# ---------------- ojos (posiciones sobre mask3e) ----------------
OJ = []
for v in fa['vision']:                                                  # visión: eje +y (mirada al frente)
    e = np.array(v['ojo_D'], float); sx = np.sign(e[0]); ys = []
    for th in np.linspace(0, 2 * np.pi, 24, endpoint=False):
        p, n = hit(e[0] + 12.8 * np.cos(th), e[2] + 12.8 * np.sin(th))
        if p is not None and abs(p[1] - e[1]) < 14: ys.append(p[1])
    yr = float(np.median(ys)); fr = np.array([e[0], yr + 0.5, e[2]])
    OJ.append(dict(tipo='vision', lado=int(sx), frente=fr, sup=np.array([e[0], yr, e[2]]), n=np.array([0, 1.0, 0]), a=10.5, w=3.4, L=7.0, tornillos=0, bore=None))
LED = [('interior', 12.0, 10.0), ('superior', 32.0, 24.0), ('exterior', 57.0, 11.0)]
for nm, x, z in LED:
    for sx in (1, -1):
        p, n = hit(sx * x, z, r=6.0); n = n.copy(); n[1] = max(n[1], 0.55); n /= np.linalg.norm(n)
        OJ.append(dict(tipo=nm, lado=sx, frente=p + n * 1.8, sup=p, n=n, a=4.6, w=2.8, L=5.6, tornillos=3, bore=4.8))
# ---------------- la carne abraza el implante ----------------
N_ = mesh.vertex_normals.copy(); Dd = np.zeros(len(V)); inner = cav(*V.T) < 0.8
for o in OJ:
    ax = o['n']; R = o['a'] + o['w']; rel = V - o['sup']; h = rel @ ax; rad = rel - np.outer(h, ax); rho = np.linalg.norm(rad, axis=1)
    sel = (rho < R + 10) & (np.abs(h) < 10) & ~inner
    u_, v_, _ = frame(ax); phi = np.arctan2(rad[sel] @ v_, rad[sel] @ u_); rs_ = rho[sel]; esc = 1.0 if o['tipo'] == 'vision' else 0.75
    hinch = 1.25 * esc * np.exp(-((rs_ - (R + 1.0)) / (1.5 * esc)) ** 2)
    pl = -0.5 * esc * np.maximum(0, np.cos(9 * phi + 0.7 * o['lado'])) ** 3 * np.exp(-((rs_ - (R + 4.2 * esc)) / (2.6 * esc)) ** 2)
    Dd[sel] += (hinch + pl) * np.clip(1 - np.abs(h[sel]) / 10, 0, 1)
e_ = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e_ = np.concatenate([e_, e_[:, ::-1]])
A_ = sps.coo_matrix((np.ones(len(e_)), (e_[:, 0], e_[:, 1])), shape=(len(V), len(V))).tocsr(); A_.data[:] = 1.0
Wl = sps.diags(1 / np.maximum(np.asarray(A_.sum(1)).ravel(), 1)) @ A_
def suave(x, it):
    for _ in range(it): x = 0.5 * x + 0.5 * (Wl @ x)
    return x
Dd = suave(Dd, 2)
import bpy, mathutils
def cruces(Vx):
    b = mathutils.bvhtree.BVHTree.FromPolygons(Vx.tolist(), F.tolist(), all_triangles=True)
    pr = np.array(b.overlap(b), dtype=np.int64).reshape(-1, 2); pr = pr[pr[:, 0] != pr[:, 1]]
    if len(pr) == 0: return pr
    comp = (F[pr[:, 0]][:, :, None] == F[pr[:, 1]][:, None, :]).any((1, 2)); return pr[~comp]
rep_cr = []
for it in range(6):
    V2 = V + N_ * Dd[:, None]; pr = cruces(V2); rep_cr.append(int(len(pr))); log('cruces carne', it, len(pr))
    if len(pr) == 0: break
    m_ = np.zeros(len(V)); m_[F[np.unique(pr.ravel())].ravel()] = 1.0; m_ = suave(m_, 4 + 2 * it); Dd *= 1 - np.clip(m_ * 6, 0, 1)
M = VS.to_m(V2, F)
# ---------------- piezas de los ojos ----------------
bis, bor, dom_, iri, luz, anf, rel_ = [], [], [], [], [], [], []
for o in OJ:
    vis = o['tipo'] == 'vision'; R = o['a'] + o['w']; ran = (o['a'] + 0.6 + R - 0.7) / 2 if vis else None
    bis.append(place(bisel(o['a'], o['w'], o['L'], o['tornillos'], ran), o['frente'], o['n']))
    bor.append(place(cyl(o['a'], o['a'], -(o['bore'] or 60.0), 1.5), o['frente'], o['n']))
    dom_.append(place(domo(o['a']), o['frente'], o['n']))
    iri.append(place(iris_vision(o['a']) if vis else iris_led(o['a']), o['frente'], o['n']))
    if vis:
        anf.append(place(toro(ran, 0.7, -0.15), o['frente'], o['n']))
        lo_, hi_ = o['frente'] - 46, o['frente'] + 46
        caja = lambda X, Y, Z, lo=lo_, hi=hi_: np.maximum.reduce([lo[0] + 1 - X, X - hi[0] + 1, lo[1] + 1 - Y, Y - hi[1] + 1, lo[2] + 1 - Z, Z - hi[2] + 1])
        Mc = VS.to_m(*VS.mesh_field(lambda X, Y, Z: np.maximum(cav(X, Y, Z) - 1.2, caja(X, Y, Z)), lo_, hi_, 0.6))
        rel_.append(place(cyl(R - 0.3, R - 0.3, -40.0, -o['L'] + 0.6), o['frente'], o['n']) - Mc)          # relleno de la cuenca vieja
    else:
        luz.append(place(cyl(o['a'] - 0.4, o['a'] - 0.4, -4.65, -4.45, 48), o['frente'], o['n']))
# manga de carne: cono orgánico que sube por el costado del bisel donde la cara cae (la carne crece sobre el implante)
mangas = []
_rg = np.random.default_rng(23); ONDAS = [(d_ / np.linalg.norm(d_), f_, p_) for d_, f_, p_ in zip(_rg.normal(size=(7, 3)), _rg.uniform(0.7, 2.4, 7), _rg.uniform(0, 6.3, 7))]
_cel = 2.4; _g = np.stack(np.meshgrid(*[np.arange(-120, 160, _cel)] * 3, indexing='ij'), -1).reshape(-1, 3); _sem = cKDTree(_g + _rg.uniform(-0.45, 0.45, _g.shape) * _cel)
for o in OJ:
    R = o['a'] + o['w']; n_ = o['n']; f_ = o['frente']; L_ = o['L']; u_, v_, _ = frame(n_); k_ = 0.5 if o['tipo'] == 'vision' else 0.42
    def sdf(X, Y, Z, R=R, n_=n_, f_=f_, L_=L_, k_=k_, a_=o['a']):
        P_ = np.stack([X - f_[0], Y - f_[1], Z - f_[2]], -1); h = P_ @ n_; rho = np.linalg.norm(P_ - h[..., None] * n_, axis=-1)
        rs = R + 0.35 + np.minimum(k_ * np.clip(-1.0 - h, 0, None), 4.0)
        Q_ = np.stack([X, Y, Z], -1); ruido = sum(0.09 * np.sin(f_w * (Q_ @ d_w) + p_w) for d_w, f_w, p_w in ONDAS)
        dv_, _ = _sem.query(Q_.reshape(-1, 3), k=2, workers=-1); f21 = (dv_[:, 1] - dv_[:, 0]).reshape(X.shape); ruido = ruido + 0.22 * np.exp(-(f21 / 0.32) ** 2)
        g = np.maximum.reduce([(rho - rs) * 0.75 + ruido, (a_ + 0.3) - rho, h + 1.0, -L_ - 4.5 - h])
        return np.maximum(g, 1.6 - cav(X, Y, Z))                                     # nunca más cerca de 1,6 mm de la cara
    ext = R + 0.35 + k_ * (L_ + 4) + 2.0; lo_ = f_ - ext - 2; hi_ = f_ + ext + 2
    for (hh, off) in ((0.35, 0.0), (0.33, 0.071), (0.37, 0.137), (0.31, 0.049), (0.39, 0.19)):      # malla de la manga sin cruces propios
        Vm_, Tm_ = VS.mesh_field(sdf, lo_ + off, hi_ + off, hh); Tm_ = np.asarray(Tm_)
        bm_ = mathutils.bvhtree.BVHTree.FromPolygons(np.asarray(Vm_).tolist(), Tm_.tolist(), all_triangles=True)
        pm_ = np.array(bm_.overlap(bm_), dtype=np.int64).reshape(-1, 2); pm_ = pm_[pm_[:, 0] != pm_[:, 1]]
        if len(pm_): pm_ = pm_[~(Tm_[pm_[:, 0]][:, :, None] == Tm_[pm_[:, 1]][:, None, :]).any((1, 2))]
        if len(pm_) == 0: break
        log('manga con cruces', o['tipo'], o['lado'], len(pm_), 'reintento')
    mangas.append(VS.to_m(Vm_, Tm_))
log('ojos', len(OJ), 'mangas', len(mangas))
# ---------------- costuras de fibra ----------------
mesh2 = trimesh.Trimesh(V2, F, process=False); kd2 = cKDTree(mesh2.triangles_center); FN2 = mesh2.face_normals
def hit2(x, z, r=3.0):
    loc, ir, it = mesh2.ray.intersects_location([[x, 400.0, z]], [[0, -1.0, 0]], multiple_hits=False)
    if not len(loc): return None, None
    p = loc[0]; n0 = FN2[it[0]]; near = np.array(kd2.query_ball_point(p, r)); near = near[FN2[near] @ n0 > 0.2]
    n = FN2[near].mean(0); return p, n / np.linalg.norm(n)
CAM = {'pomulo': [(24, -19.5), (36, -20.5), (47, -20.0), (55, -17.5)], 'mejilla': [(36, -40), (41, -47), (45, -55), (48, -64)]}   # C44: sin fibras de ceja (jerarquía de luces)
def ruta(pts2, sx):
    P2 = np.array(pts2, float); Ls = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P2, axis=0), axis=1))]; ts = np.arange(0, Ls[-1] + 1e-6, 1.1)
    out = []
    for t in ts:
        x = np.interp(t, Ls, P2[:, 0]); z = np.interp(t, Ls, P2[:, 1]); p, n = hit2(sx * x, z)
        if p is not None: out.append((p, n))
    return out
rutas = [(f'{k}_{"der" if sx > 0 else "izq"}', ruta(v, sx)) for k, v in CAM.items() for sx in (1, -1)]
rutas.append(('espina', ruta([(0, 21), (0, 12), (0, 2), (0, -6)], 1)))
gro, fib, fjs = [], [], []
for nm, pts in rutas:
    if len(pts) < 3: log('sin ruta', nm); continue
    sg = [m3d.Manifold.sphere(0.95, 16).translate((p - n * 0.3).tolist()) for p, n in pts]
    sf = [m3d.Manifold.sphere(0.75, 16).translate((p - n * 0.55).tolist()) for p, n in pts]
    gro += [m3d.Manifold.hull(a_ + b_) for a_, b_ in zip(sg[:-1], sg[1:])]; fib += [m3d.Manifold.hull(a_ + b_) for a_, b_ in zip(sf[:-1], sf[1:])]
    p0, n0 = pts[0]; Lt = next((t_ for t_ in np.arange(1.0, 40, 0.5) if cav(*(p0 - n0 * t_)) < 0), 25.0) + 1.0
    gro.append(place(cyl(0.95, 0.95, -Lt, 0.5, 20), p0 - n0 * 0.3, n0))
    fjs.append(dict(nombre=nm, largo_mm=round(float(sum(np.linalg.norm(pts[i + 1][0] - pts[i][0]) for i in range(len(pts) - 1))), 1),
                    inicio=p0.round(1).tolist(), agujero_al_interior_mm=round(float(Lt), 1)))
log('fibras', len(fjs))
B = U(bis); C = U(bor + gro)
_cj = lambda X, Y, Z: np.maximum.reduce([-86 - X, X - 86, 58 - Y, Y - 142, -42 - Z, Z - 52])                      # C47: biseles a ≥ 1,8 mm de la cara
B = B - VS.to_m(*VS.mesh_field(lambda X, Y, Z: np.maximum(cav(X, Y, Z) - 1.8, _cj(X, Y, Z)), (-88, 56, -44), (88, 144, 54), 0.6))
M2 = ((M + U(rel_) + U(mangas)) + B) - C
ps = sorted(M2.decompose(), key=lambda q_: -q_.volume()); M2 = ps[0]
log('islas', [round(q_.volume(), 1) for q_ in ps[1:] if q_.volume() > 0.5])
Vf, Tf = VS.from_m(M2); np.savez(f'{SP}/faz/mask3f.npz', V=Vf, T=Tf)
for nm, mm in (('biseles', B), ('ojos_domos', U(dom_)), ('iris_puestos', U(iri)), ('luz_ojos', U(luz)), ('anillos_fibra', U(anf)), ('fibras', U(fib)),
               ('domo_vision', domo(10.5)), ('domo_led', domo(4.6)), ('iris_vision', iris_vision(10.5)), ('iris_led', iris_led(4.6))):
    v_, t_ = VS.from_m(mm); np.savez(f'{SP}/faz/{nm}.npz', V=v_, T=t_)
ojs = [dict(tipo=o['tipo'], lado=int(o['lado']), frente=o['frente'].round(2).tolist(), normal=o['n'].round(3).tolist(), abertura_mm=round(2 * o['a'], 1),
            bisel_ext_mm=round(2 * (o['a'] + o['w']), 1), led=o['bore'] is not None,
            fondo=(o['frente'] - o['n'] * o['bore']).round(2).tolist() if o['bore'] else None) for o in OJ]
json.dump(dict(ojos=ojs, domo=dict(radio_esfera='1,12 × abertura/2', tapon_mm=3.0, holgura_mm=0.15, cascara_mm=1.3,
                                   vision='resina transparente teñida roja, pulida (se mira a través)', led='resina transparente roja; el iris va detrás'),
               iris=dict(espesor_mm=0.8, led='tres anillos calados (0,4 mm) con puentes y pupila vertical 0,75 × 2,6 mm, resina negra',
                         vision='anillo de diafragma 0,82·a → a, 12 hojas grabadas; centro libre para mirar'),
               anillo_fibra_vision=dict(radio_mm=round(float((10.5 + 0.6 + 13.9 - 0.7) / 2), 2), fibra_mm=1.5, ranura_mm=1.6),
               carne=dict(hinchazon_mm=1.25, pliegues=9, cruces_por_pasada=rep_cr),
               fibras=fjs, fibra=dict(tipo='fibra óptica de brillo lateral', diametro_mm=1.5, ranura_mm=[1.9, 1.3])), open(f'{SP}/faz/ojos.json', 'w'), indent=1, ensure_ascii=False)
log('ojos listo', len(Tf), 'tris', round(M2.volume() / 1000, 1), 'cm3', 'islas descartadas', len(ps) - 1)
