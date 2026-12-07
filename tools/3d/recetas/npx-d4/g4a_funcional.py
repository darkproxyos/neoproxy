"""FAZ 4a · antes del pulido: ventanas de visión (tronco de cono por los ojos principales de D, almendra exterior →
almendra interior más ancha hacia el ojo del usuario) y orejas para la correa (lengüetas que siguen la sien)."""
import sys, json, numpy as np, manifold3d as m3d
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
tf = json.load(open(f'{SP}/faz/tf.json')); s, a = tf['s'], np.radians(tf['pitch'])
def W(p):                                                                          # escultura -> cabeza
    x, y, z = p; y2 = y * np.cos(a) - z * np.sin(a); z2 = y * np.sin(a) + z * np.cos(a)
    return np.array([(x - tf['x0']) * s, y2 * s + tf['oy'], z2 * s + tf['oz']])
d = np.load(f'{SP}/faz/mask1.npz'); M = VS.to_m(d['V'], d['T'])
c = np.load(f'{SP}/faz/cara_cav.npz'); Mc = VS.to_m(c['V'], c['T'])
def almendra(rx, rz, n=64):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False); x = rx * np.cos(t); z = rz * np.sin(t) * (1 - 0.18 * np.cos(t))   # almendra leve
    return m3d.CrossSection([np.c_[x, z].tolist()])
rep = dict(vision=[])
for sx in (1, -1):
    e = W(np.array([tf['x0'] + sx * 41.4, 107.6, 40.0]))
    out = m3d.Manifold.extrude(almendra(11.5, 8.6), 1.0).rotate([-90, 0, 0])            # placa en xz, espesor hacia +y
    inn = m3d.Manifold.extrude(almendra(18.0, 13.5), 1.0).rotate([-90, 0, 0])
    lid = m3d.Manifold.extrude(almendra(11.5, 8.6).offset(3.4, m3d.JoinType.Round), 6.5).rotate([-90, 0, 0]).translate([e[0], e[1] - 4.0, e[2] + 1.0])
    M = M + (lid - Mc)                                                                   # párpado: collar que asoma donde la piel se hunde
    o1 = out.translate([e[0], e[1] + 14, e[2] + 1.0]); i1 = inn.translate([sx * 32.0, 80.0, 1.5])
    tilt = out.translate([e[0], e[1] + 4, e[2] + 0.5])
    port = m3d.Manifold.hull(o1 + tilt) + m3d.Manifold.hull(tilt + i1)
    M = M - port; rep['vision'].append(dict(ojo_D=e.round(1).tolist(), almendra_ext_mm=[23, 17], almendra_int_mm=[36, 30], parpado_mm=3.4))
# orejas para correa: lengüeta que sigue la cabeza (+5 → +9 mm) detrás del borde, a la altura de la sien
Vl, Tl = VS.mesh_field(lambda X, Y, Z: np.maximum(VS.head(X, Y, Z) - 9.4, -(VS.head(X, Y, Z) - 5.0)), (-100, 10, -50), (100, 90, 60), 0.8)
shell = VS.to_m(Vl, Tl)
for sx in (1, -1):
    yb = tf['YC'] + 22 * ((12 + 15) / 90) ** 2                                       # borde trasero a z≈12
    tab = shell ^ m3d.Manifold.cube([40, 26, 66]).translate([(0 if sx > 0 else -40), yb - 22, -34])
    tab = tab ^ m3d.Manifold.cube([200, 200, 200]).translate([-100 + sx * 140, 0, -100])
    M = M + tab
rep['orejas_correa'] = dict(z=[-34, 32], y=[round(yb - 22, 1), round(yb + 4, 1)], ranuras=2, ranura_mm=[4.2, 22])
ps = sorted(M.decompose(), key=lambda p: -p.volume()); M = m3d.Manifold.batch_boolean([p for p in ps if p.volume() > 300], m3d.OpType.Add) if len(ps) > 1 else ps[0]
me = M.to_mesh(); np.savez(f'{SP}/faz/mask2.npz', V=np.asarray(me.vert_properties[:, :3], float), T=np.asarray(me.tri_verts, np.int64))
json.dump(rep, open(f'{SP}/faz/funcional_a.json', 'w'), indent=1); print(rep, round(M.volume() / 1000, 1), [round(p.volume() / 1000, 2) for p in ps[:4]])
