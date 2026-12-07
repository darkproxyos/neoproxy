"""FAZ 2 · calce de máscara de cara: escala, inclinación (rot x) y avance tal que los ojos principales de D caigan sobre
los del usuario (x=±32, z=0) y la cara de referencia (luz 5 + pared 2,4) quede dentro de D en la zona de la máscara."""
import sys, json, itertools, numpy as np, manifold3d as m3d, bpy
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
X0 = 1.8; EYE = np.array([41.4, 107.6, 40.0])
d = np.load(f'{SP}/faz/D_macizo.npz'); V, F = d['V'], d['T']
bpy.ops.wm.read_factory_settings(use_empty=True)
m = bpy.data.meshes.new('f'); m.from_pydata(V.tolist(), [], F.tolist()); m.update()
o = bpy.data.objects.new('f', m); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
dm = o.modifiers.new('d', 'DECIMATE'); dm.ratio = 140000 / len(F); bpy.ops.object.modifier_apply(modifier='d')
o.data.calc_loop_triangles(); Vl = np.array([v.co[:] for v in o.data.vertices]); Fl = np.array([t.vertices[:] for t in o.data.loop_triangles])
Vm, Tm = VS.mesh_field(lambda X, Y, Z: VS.head(X, Y, Z) - 5.0 - 2.4, (-90, -20, -120), (90, 130, 110), 1.6)
zona = VS.to_m(Vm, Tm) ^ m3d.Manifold.cube([120, 110, 162]).translate([-60, 55, -90])
vz = zona.volume()
def T(P, s, ph, oy):
    a = np.radians(ph); y = P[..., 1] * np.cos(a) - P[..., 2] * np.sin(a); z = P[..., 1] * np.sin(a) + P[..., 2] * np.cos(a)
    return np.stack([(P[..., 0] - X0) * s, y * s, z * s], -1)
res = []
for s, ph in itertools.product((0.74, 0.77, 0.80, 0.83), (0, -8, -14, -20, -26)):
    e = T(EYE, s, ph, 0); oz = -e[2]
    W0 = T(Vl, s, ph, 0); W0[:, 2] += oz
    for oy in range(-8, 52, 4):
        eye_y = e[1] + oy; prof = eye_y - 82.0
        if not (10 <= prof <= 40): continue
        W = W0 + [0, oy, 0]
        fuera = (zona - VS.to_m(W, Fl)).volume() / vz * 100
        res.append(dict(fuera=round(fuera, 2), s=s, pitch=ph, oy=oy, oz=round(float(oz), 1), ojo_x=round(float(e[0]), 1), prof_ojo=round(float(prof), 1)))
res.sort(key=lambda r: r['fuera'] + 0.15 * abs(r['ojo_x'] - 32) + 0.05 * max(0, r['prof_ojo'] - 22))
for r in res[:12]: print(r)
json.dump(res[:40], open(f'{SP}/faz/calce.json', 'w'), indent=1)
