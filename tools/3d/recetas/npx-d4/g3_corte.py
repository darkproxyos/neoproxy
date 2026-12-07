"""FAZ 3 · máscara bruta: D macizo en la cabeza (escala, rot x, avance; ojos en z=0)
  + base que abraza la cara (cabeza+5 → +8 mm, de la línea del pelo al mentón, hasta las sienes)
  ∩ frente (y > YC) − cara (cabeza + 5 mm); cuernos que cruzan el corte y quedan fuera de la cabeza: se rescatan."""
import sys, json, numpy as np, manifold3d as m3d
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
s, ph, oy = 0.83, -8.0, 18.0; YC, ZTOP, ZBOT = float(sys.argv[3]) if len(sys.argv) > 3 else 50.0, 66.0, -100.0
X0 = 1.8; EYE = np.array([41.4, 107.6, 40.0])
def T(P):
    a = np.radians(ph); y = P[..., 1] * np.cos(a) - P[..., 2] * np.sin(a); z = P[..., 1] * np.sin(a) + P[..., 2] * np.cos(a)
    return np.stack([(P[..., 0] - X0) * s, y * s, z * s], -1)
oz = -float(T(EYE)[2]); tf = dict(s=s, pitch=ph, oy=oy, oz=oz, x0=X0, YC=YC, ZTOP=ZTOP, ZBOT=ZBOT); json.dump(tf, open(f'{SP}/faz/tf.json', 'w'))
d = np.load(f'{SP}/faz/D_macizo.npz'); W = T(d['V']); W[:, 1] += oy; W[:, 2] += oz
np.savez(f'{SP}/faz/D_cabeza.npz', V=W, T=d['T']); Md = VS.to_m(W, d['T'])
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); from cav import cav
Vc, Tc = VS.mesh_field(cav, (-90, -20, -125), (90, 135, 130), 1.0); Mc = VS.to_m(Vc, Tc); np.savez(f'{SP}/faz/cara_cav.npz', V=Vc, T=Tc)
Vb, Tb = VS.mesh_field(lambda X, Y, Z: cav(X, Y, Z) - 3.6, (-95, -25, -130), (95, 140, 135), 1.0); Mb = VS.to_m(Vb, Tb)
zz = np.linspace(-140, 150, 120); yy = YC + 22 * ((zz + 15) / 90) ** 2
poly = [[float(y), float(z)] for y, z in zip(yy, zz)] + [[260.0, 150.0], [260.0, -140.0]]
cut = m3d.Manifold.extrude(m3d.CrossSection([poly[::-1]]), 300).translate([0, 0, -150])      # local (u=y, v=z, w=x)
cut = cut.transform(np.array([[0, 0, 1.0, 0], [1.0, 0, 0, 0], [0, 1.0, 0, 0]]))
# base orgánica: solo cerca de D (D dilatado R mm, por vóxeles), así su borde sigue las formas de la escultura
import trimesh
from scipy import ndimage
from scipy.interpolate import RegularGridInterpolator
R = float(sys.argv[2]) if len(sys.argv) > 2 else 10.0
fr = (Md ^ cut).to_mesh()
tm = trimesh.Trimesh(np.asarray(fr.vert_properties[:, :3], float), np.asarray(fr.tri_verts), process=False)
P = 1.0; vg = tm.voxelized(P).fill(); A = vg.matrix; org = vg.translation; pad = int(R) + 4
A = np.pad(A, pad); org = org - pad * P
dist = ndimage.distance_transform_edt(~A) * P
gx = [org[i] + np.arange(A.shape[i]) * P for i in range(3)]
fi = RegularGridInterpolator(gx, dist, bounds_error=False, fill_value=99.0)
Vr, Tr = VS.mesh_field(lambda X, Y, Z: fi(np.stack([X, Y, Z], -1).reshape(-1, 3)).reshape(np.shape(X)) - R, [g[0] for g in gx], [g[-1] for g in gx], 1.0)
Mr = VS.to_m(Vr, Tr)
base = (Mb ^ Mr) ^ cut ^ m3d.Manifold.cube([240, 260, 300]).translate([-120, 0, ZBOT])
Vh, Th = VS.mesh_field(lambda X, Y, Z: VS.head(X, Y, Z) - 12.0, (-100, -130, -135), (100, 145, 145), 1.5); Mh = VS.to_m(Vh, Th)
front = Md ^ cut
back = ((Md - cut) - Mh).decompose()
def toca_corte(p):
    v = np.asarray(p.to_mesh().vert_properties[:, :3]); f = YC + 22 * ((v[:, 2] + 15) / 90) ** 2
    return bool((np.abs(v[:, 1] - f) < 0.6).sum() > 6)
cuernos = [p for p in back if 200 < p.volume() < 60000 and toca_corte(p)]
print('rescatados', len(cuernos), [round(p.volume() / 1000, 1) for p in cuernos])
mask = front + base
for c in cuernos: mask = mask + c
mask = mask - Mc
ps = sorted(mask.decompose(), key=lambda p: -p.volume()); print('islas', [round(p.volume() / 1000, 2) for p in ps[:6]])
keep = [p for p in ps if p.volume() > 300]; M = m3d.Manifold.batch_boolean(keep, m3d.OpType.Add) if len(keep) > 1 else keep[0]
me = M.to_mesh(); np.savez(f'{SP}/faz/mask0.npz', V=np.asarray(me.vert_properties[:, :3], float), T=np.asarray(me.tri_verts, np.int64))
print('tf', tf, 'caja', [round(x) for x in M.bounding_box()], 'vol', round(M.volume() / 1000, 1))
