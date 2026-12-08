"""FAZ 4c · cortes de precisión sobre la máscara pulida + piezas de resina:
6 ojos LED (3 mm) en rombo alrededor de cada ventana de visión, Δ con glitch (ventana + bolsillo + inserto), ranuras de
correa 26×4 mm en las orejas, dos tomas de aire bajo el hocico."""
import sys, os, json, numpy as np, trimesh, manifold3d as m3d
from scipy.spatial import cKDTree
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
from nucleo.cabeza import write_stl_t
OUT = f'{SP}/faz/final'; os.makedirs(OUT, exist_ok=True)
tf = json.load(open(f'{SP}/faz/tf.json')); s, a = tf['s'], np.radians(tf['pitch'])
def W(p):
    x, y, z = p; y2 = y * np.cos(a) - z * np.sin(a); z2 = y * np.sin(a) + z * np.cos(a)
    return np.array([(x - tf['x0']) * s, y2 * s + tf['oy'], z2 * s + tf['oz']])
import os as _os
_src = next(f'{SP}/faz/{n}.npz' for n in ('mask3f', 'mask3e', 'mask3d', 'mask3') if _os.path.exists(f'{SP}/faz/{n}.npz')); d = np.load(_src); V, F = d['V'], d['T']; M = VS.to_m(V, F)
D7 = _src.endswith('mask3f.npz') and _os.path.exists(f'{SP}/faz/ojos.json')
mesh = trimesh.Trimesh(V, F, process=False); kd = cKDTree(mesh.triangles_center); FN = mesh.face_normals
def hit(x, z):
    loc, ir, it = mesh.ray.intersects_location([[x, 400.0, z]], [[0, -1.0, 0]], multiple_hits=False)
    if not len(loc): return None, None
    p = loc[0]; n0 = FN[it[0]]; near = np.array(kd.query_ball_point(p, 3.0)); near = near[FN[near] @ n0 > 0.2]
    n = FN[near].mean(0); return p, n / np.linalg.norm(n)
def frame(a_):
    a_ = a_ / np.linalg.norm(a_); up = np.array([0, 0, 1.0]) if abs(a_[2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(up, a_); u /= np.linalg.norm(u); return u, np.cross(a_, u), a_
def place(Mx, p, ax, t0):
    u, v, w = frame(ax); return Mx.transform(np.hstack([np.c_[u, v, w], (p + w * t0)[:, None]]))
def campo(fn, lo, hi, h):
    """malla de campo (contorno dual) sin cruces propios: si los trae, se regenera con otra grilla (C45)"""
    import bpy, mathutils
    for (hh, off) in ((h, 0.0), (h * 0.95, 0.071), (h * 1.05, 0.137), (h * 0.9, 0.049), (h * 1.1, 0.19)):
        V_, T_ = VS.mesh_field(fn, tuple(np.asarray(lo) + off), tuple(np.asarray(hi) + off), hh); T_ = np.asarray(T_)
        b_ = mathutils.bvhtree.BVHTree.FromPolygons(np.asarray(V_).tolist(), T_.tolist(), all_triangles=True)
        p_ = np.array(b_.overlap(b_), dtype=np.int64).reshape(-1, 2); p_ = p_[p_[:, 0] != p_[:, 1]]
        if len(p_): p_ = p_[~(T_[p_[:, 0]][:, :, None] == T_[p_[:, 1]][:, None, :]).any((1, 2))]
        if len(p_) == 0: return VS.to_m(V_, T_)
        print('campo con cruces', len(p_), 'reintento', flush=True)
    return VS.to_m(V_, T_)
cyl = lambda r, L, seg=40: m3d.Manifold.cylinder(L, r, r, seg)
rep = dict(transformacion=tf, ojos_led=[]); cuts = []; L1 = 2.5
OJOS = [(55, 57, 6.5), (55, 25, 6.5), (68, 42, 6.0)]
if D7:                                                                              # D7: LED de 5 mm al fondo de cada ojo LED
    _oj = [o for o in json.load(open(f'{SP}/faz/ojos.json'))['ojos'] if o['led']]
    _lista = [(np.array(o['fondo']), -np.array(o['normal']), 5.0) for o in _oj]
else:
    _lista = []
    for (x, z, D) in OJOS:
        for sx in (1, -1):
            q = W(np.array([tf['x0'] + sx * x, 107.0, z])); p, n = hit(q[0], q[2])
            if p is None: print('sin superficie', x, z); continue
            ax = -n; ax[1] = min(ax[1], -0.4); ax /= np.linalg.norm(ax); _lista.append((p, ax, D))
for (p, ax, D) in _lista:
    if True:
        hole = cyl(D / 2 + 0.12, L1 + 5.3)
        for k_ in range(3):
            rib = m3d.Manifold.cube([0.8, 0.5, L1 + 5]).translate([-0.4, D / 2 + 0.12 - 0.25, 0]).rotate([0, 0, 120 * k_])
            hole = hole - rib
        import sys as _s2; _s2.path.insert(0, SP + '/faz'); from cav import cav as _cv
        Lt = next((t_ for t_ in np.arange(L1, 45, 0.5) if _cv(*(p + ax * t_)) < 0), 30.0) + 1.5 - L1   # túnel hasta la cavidad
        cuts.append(place(hole, p, ax, -5) + place(cyl((D + 3) / 2 + 0.25, Lt), p, ax, L1))
        rep['ojos_led'].append(dict(centro=p.round(1).tolist(), eje=ax.round(3).tolist(), lente_mm=D))
def lente(D):
    fl = cyl((D + 3) / 2, 1.0); body = cyl(D / 2, L1 + 0.05).translate([0, 0, 0.95])
    cap = m3d.Manifold.sphere(1.0, 48).scale([D / 2, D / 2, 0.32 * D]).trim_by_plane([0, 0, 1.0], 0).translate([0, 0, 1.0 + L1])
    return (fl + body + cap) - cyl(1.65, 4.2, 24).translate([0, 0, -0.01])
lentes = {}
for o in rep['ojos_led']: lentes[o['lente_mm']] = lentes.get(o['lente_mm'], 0) + 1
if D7:                                                                              # domos de ojo (piezas aparte) en lugar de lentes
    _ojs = json.load(open(f'{SP}/faz/ojos.json'))['ojos']; _nv = sum(o['tipo'] == 'vision' for o in _ojs); _nl = len(_ojs) - _nv
    for nm_, k_ in (('vision', _nv), ('led', _nl)):
        _z = np.load(f'{SP}/faz/domo_{nm_}.npz'); write_stl_t(f'{OUT}/domo_ojo_{nm_}_x{k_}.stl', _z['V'], _z['T'])
        if _os.path.exists(f'{SP}/faz/iris_{nm_}.npz'): _z = np.load(f'{SP}/faz/iris_{nm_}.npz'); write_stl_t(f'{OUT}/iris_{nm_}_x{k_}.stl', _z['V'], _z['T'])
    _z = np.load(f'{SP}/faz/ojos_domos.npz'); np.savez(f'{OUT}/lentes_puestas.npz', V=_z['V'], T=_z['T'])
    for _f in __import__('glob').glob(f'{OUT}/lente_ojo_*.stl'): _os.remove(_f)
else:
    for D_, k in lentes.items():
        Vl, Tl = VS.from_m(lente(D_)); write_stl_t(f'{OUT}/lente_ojo_{D_:g}mm_x{k}.stl', Vl, Tl)
    Ls = [place(lente(o['lente_mm']).mirror([0, 0, 1]).translate([0, 0, 1.0 + L1]), np.array(o['centro']), np.array(o['eje']), 0.0) for o in rep['ojos_led']]
    Vl, Tl = VS.from_m(m3d.Manifold.batch_boolean(Ls, m3d.OpType.Add)); np.savez(f'{OUT}/lentes_puestas.npz', V=Vl, T=Tl)
# Δ
q = W(np.array([tf['x0'], 101.4, 81.2])); p, n = hit(0.0, q[2]); ax = -n
B = 24.0 * s; Hh = B * 0.866
def tri(inset=0.0):
    c = np.array([[-B / 2, -Hh / 3], [B / 2, -Hh / 3], [0, 2 * Hh / 3]]); cs = m3d.CrossSection([c.tolist()])
    return cs.offset(-inset, m3d.JoinType.Miter) if inset else cs
BANDAS = [(-0.05, 0.12, 1.4), (0.40, 0.47, -1.1), (0.66, 0.71, 0.8)]
def glitch(cs):
    out = cs
    for (f0, f1, dx) in BANDAS:
        z0, z1 = -Hh / 3 + f0 * Hh, -Hh / 3 + f1 * Hh; band = m3d.CrossSection.square([B * 2, z1 - z0]).translate([-B, z0])
        out = (out - band) + (cs ^ band).translate([dx, 0])
    return out
win = glitch(tri()); inner = glitch(tri(2.4)); u, v, w = frame(ax); R = np.c_[u, v, w]
ext = lambda cs, h: m3d.Manifold.extrude(cs, h)
put = lambda Mx, t0: Mx.transform(np.hstack([R, (p + w * t0)[:, None]]))
cuts.append(put(ext(win, 9.8), -6.0) + put(ext(win.offset(2.2, m3d.JoinType.Round), 45), 3.5))
ins = put(ext(win.offset(-0.18, m3d.JoinType.Miter), 4.0), -0.5) - put(ext(inner, 1.0), -0.6) + put(ext(win.offset(2.0, m3d.JoinType.Round), 1.6), 3.45)
pint = put(ext(inner.offset(-0.05, m3d.JoinType.Miter), 0.3), 0.1)
for nm, Mx in (('delta_inserto', ins), ('delta_pintura', pint)):
    Vx, Tx = VS.from_m(Mx); np.savez(f'{OUT}/{nm}.npz', V=Vx, T=Tx)
    if nm == 'delta_inserto': write_stl_t(f'{OUT}/{nm}.stl', Vx, Tx)
rep['delta'] = dict(centro=p.round(1).tolist(), normal=n.round(3).tolist(), base_mm=round(B, 1), trazo_mm=2.4, glitch=BANDAS)
# ranuras de correa (en las orejas) y tomas de aire bajo el hocico
for sx in (1, -1):
    for zc_ in (17.0, -21.0):                                                         # dos ranuras tipo estadio (22 × 4,2 mm)
        ca = m3d.Manifold.cylinder(60, 2.1, 2.1, 24).rotate([0, 90, 0]).translate([(40 if sx > 0 else -100), 40.0, zc_ - 8.9])
        cb = m3d.Manifold.cylinder(60, 2.1, 2.1, 24).rotate([0, 90, 0]).translate([(40 if sx > 0 else -100), 40.0, zc_ + 8.9])
        cuts.append(m3d.Manifold.hull(ca + cb))
    o = np.array([sx * 11.0, 96.0, -36.0]); dv = np.array([0, 0.55, -0.83]); dv /= np.linalg.norm(dv)
    cuts.append(place(cyl(3.2, 45, 32), o, dv, 0.0))
rep['correa'] = dict(ranuras_por_lado=2, ranura_mm=[4.2, 22], centro_y=40, z_centros=[17, -21], cinta='2 elásticos de 20 mm: sobre y bajo la oreja'); rep['aire'] = dict(tomas=2, diametro_mm=6.4)
import sys as _s; _s.path.insert(0, SP + '/faz'); from cav import cav as _cav
def proj(p, it=12):                                                                  # proyecta sobre la superficie de la cavidad
    p = np.array(p, float)
    for _ in range(it):
        g = np.array([(_cav(*(p + dd)) - _cav(*(p - dd))) / 0.4 for dd in np.eye(3) * 0.2]); p = p - _cav(*p) * g / (g @ g)
    return p, g / np.linalg.norm(g)
def canal(a_, b_, r=1.3, prof=0.15):
    pts = [proj(a_ + (b_ - a_) * t) for t in np.linspace(0, 1, max(4, int(np.linalg.norm(b_ - a_) / 2.5)))]
    sp = [m3d.Manifold.sphere(r, 16).translate((p_ + n_ * prof).tolist()) for p_, n_ in pts]
    return m3d.Manifold.batch_boolean([m3d.Manifold.hull(x_ + y_) for x_, y_ in zip(sp[:-1], sp[1:])], m3d.OpType.Add)
hub, hn = proj(np.array([0.0, 96.0, rep['delta']['centro'][2]]))                  # C19: el bolsillo de la Δ es el centro de conexiones
for o in rep['ojos_led']:
    pe = np.array(o['centro']) + np.array(o['eje']) * 14.0; pe, _ = proj(pe); cuts.append(canal(pe, hub))
tabp, _ = proj(np.array([-62.0, 52.0, 0.0])); cuts.append(canal(hub, tabp, 1.3, 0.15))
cuts.append(m3d.Manifold.cylinder(30, 2.3, 2.3, 24).rotate([0, 90, 0]).translate([-100, 44.0, 0.0]))
rep['electronica'] = dict(centro_conexiones='bolsillo de la Δ (detrás del inserto)', centro=hub.round(1).tolist(), canales_mm='2,6 ancho × 1,45 hondo (cable 28 AWG)', salida_cable_mm=4.6, salida='oreja izquierda')
for sx in (1, -1):
    o = np.array([sx * 18.0, 93.0, -74.0]); cuts.append(place(cyl(2.4, 40, 28), o, np.array([sx * 0.12, 0.30, -0.95]), 0.0))
rep['aire']['tomas_menton'] = 2
cuts.append((m3d.Manifold.sphere(1.0, 64).scale([13.0, 5.5, 8.0]).translate([0, 110.0, -52.0])) - campo(lambda X, Y, Z: np.maximum(_cav(X, Y, Z) - 3.2, np.maximum(np.maximum(np.abs(X) - 36, np.abs(Y - 105) - 31), np.abs(Z + 55) - 41)), (-40, 70, -100), (40, 140, -10), 0.8))
rep['boca'] = 'cavidad oscura detrás de los colmillos, pared ≥ 3,2 mm a la cara'
_s.path.insert(0, SP + '/npx5'); _s.path.insert(0, SP + '/npx5/anat')
from estilo import text_strokes
for txt, zc_, hgt in (('NPX-D4', -64.0, 5.0), ('D', -72.5, 5.0)):
    for st in text_strokes(txt, hgt):
        sp = []
        for (xx, zz) in st:
            p_, n_ = proj(np.array([xx, 100.0, zc_ + zz])); sp.append(m3d.Manifold.sphere(0.45, 10).translate((p_ - n_ * 0.15 + n_ * 0.0).tolist()))
        for x_, y_ in zip(sp[:-1], sp[1:]): cuts.append(m3d.Manifold.hull(x_ + y_))
rep['grabado'] = 'NPX-D4 / D en el mentón interior (0,45 mm)'
TDt = np.load(f'{SP}/faz/T_detalle.npz'); from scipy.spatial import cKDTree as _K; kdt = _K(TDt['P'])
def es_placa(h):
    u = (h - [0, tf['oy'], tf['oz']]) / s; yy = u[1] * np.cos(a) + u[2] * np.sin(a); zz = -u[1] * np.sin(a) + u[2] * np.cos(a)
    xx = tf['x0'] - abs(u[0]); _, i_ = kdt.query([xx, yy, zz], k=6); c_ = TDt['C'][i_].mean(0); v_ = c_.max(); mn_ = c_.min()
    rojo_ = c_[0] > 1.4 * c_[1] and c_[0] > 1.15 * c_[2]; azul_ = c_[2] > 1.2 * c_[0] and c_[2] > 1.2 * c_[1]
    return (v_ - mn_) < 0.35 * v_ and not rojo_ and not azul_
pd_ = np.array(rep['delta']['centro']); nd_ = np.array(rep['delta']['normal']); Ud = np.cross([0, 0, 1.0], nd_); Ud /= np.linalg.norm(Ud); Vd = np.cross(nd_, Ud)
TRAZAS = [[(-11, 2), (-13, 4), (-13, 13), (-10, 16)], [(11, 2), (13, 4), (13, 13), (10, 16)], [(-5, -8), (-5, -12), (-8, -15), (-8, -20)],
          [(5, -8), (5, -12), (8, -15), (8, -20)], [(-2.5, 13), (-2.5, 18), (-5, 21)], [(2.5, 13), (2.5, 18), (5, 21)], [(-11, -4), (-12.5, -6), (-12.5, -12)], [(11, -4), (12.5, -6), (12.5, -12)]]
ntr = 0
for tr in TRAZAS:
    pts = []
    for (u0, v0), (u1, v1) in zip(tr[:-1], tr[1:]):
        for t_ in np.linspace(0, 1, max(2, int(np.hypot(u1 - u0, v1 - v0) / 0.8))): pts.append((u0 + (u1 - u0) * t_, v0 + (v1 - v0) * t_))
    sp = []
    for (uu, vv) in pts:
        o_ = pd_ + Ud * uu + Vd * vv + nd_ * 12; loc_, ir_, it_ = mesh.ray.intersects_location([o_], [-nd_], multiple_hits=False)
        if not len(loc_) or not es_placa(loc_[0]): sp.append(None); continue
        sp.append(m3d.Manifold.sphere(0.38, 10).translate(loc_[0].tolist()))
    for x_, y_ in zip(sp[:-1], sp[1:]):
        if x_ is not None and y_ is not None: cuts.append(m3d.Manifold.hull(x_ + y_))
    if sp[-1] is not None: cuts.append(m3d.Manifold.sphere(0.9, 16).translate(np.asarray(sp[-1].bounding_box()).reshape(2, 3).mean(0).tolist())); ntr += 1
rep['trazas_circuito'] = dict(trazas=len(TRAZAS), con_via=ntr, ancho_mm=0.76, hondo_mm=0.38)
CF = m3d.Manifold.batch_boolean(cuts, m3d.OpType.Add); Mf = M - CF
rv = []
for (dx, dz) in ((-11.5, 7.5), (11.5, 7.5), (-13.5, -5.0), (13.5, -5.0), (-8.5, -15.0), (8.5, -15.0)):
    pr, nr = hit(dx, rep['delta']['centro'][2] + dz)
    if pr is None: continue
    rv.append(place(cyl(1.3, 1.3, 20) + m3d.Manifold.sphere(1.3, 20).scale([1, 1, 0.55]).translate([0, 0, 1.3]), pr, nr, -0.6))
if rv: Mf = Mf + m3d.Manifold.batch_boolean(rv, m3d.OpType.Add); rep['remaches'] = len(rv)
GLITCH = [(-24.0, -21.5, -1.8), (-31.0, -29.0, 1.4), (-40.0, -36.5, -2.4)]
Mcav = campo(lambda X, Y, Z: _cav(X, Y, Z) - 0.5, (-100, 40, -60), (-10, 140, -10), 0.6)
for (z0, z1, dx) in GLITCH:
    slab = m3d.Manifold.cube([67, 90, z1 - z0]).translate([-95, 65, z0]); slab2 = m3d.Manifold.cube([67, 90, z1 - z0 + 0.6]).translate([-95, 65, z0 - 0.3])
    piece = (Mf ^ slab2).translate([dx, 0, 0]) - Mcav                                 # solo la franja corrida pierde lo que invade la cara
    Mf = (Mf - slab) + piece
rep['glitch'] = dict(lado='mejilla izquierda', franjas=GLITCH)
ps = sorted(Mf.decompose(), key=lambda q_: -q_.volume()); Mf = ps[0]
Mf = Mf.simplify(0.005)                                                            # limpieza: astillas de las booleanas
Vf, Tf = VS.from_m(Mf)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from sanea import sin_astillas
Vf, Tf, n_ast = sin_astillas(Vf, Tf); rep['astillas_sueltas_quitadas'] = int(n_ast)   # C47: el simplify deja colgajos de área nula
np.savez(f'{OUT}/mascara.npz', V=Vf, T=Tf); write_stl_t(f'{OUT}/mascara_D.stl', Vf, Tf)
tm = trimesh.Trimesh(Vf, Tf, process=False); ext_ = (Vf.max(0) - Vf.min(0)).round(1).tolist()
rep['mascara'] = dict(tris=len(Tf), volumen_cm3=round(Mf.volume() / 1000, 1), estanca=bool(tm.is_watertight), islas_descartadas=len(ps) - 1, caja_mm=ext_,
                      entra_en_la_cama=bool(np.all(np.sort(ext_) <= np.sort([300, 300, 330]))), peso_estimado_g=round(Mf.volume() / 1000 * 1.24 * 0.6))
rep['lentes'] = {f'{k:g} mm': c for k, c in lentes.items()}
if D7: rep['lentes'] = {'LED rojo 5 mm': len(rep['ojos_led'])}; rep['ojos_d7'] = json.load(open(f'{SP}/faz/ojos.json'))
json.dump(rep, open(f'{OUT}/piezas.json', 'w'), indent=1, ensure_ascii=False); print(json.dumps(rep['mascara']), rep['lentes'])
