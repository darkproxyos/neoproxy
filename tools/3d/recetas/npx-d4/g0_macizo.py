"""FAZ 0 · D macizo: rellena el cuenco abierto de Hunyuan (detrás de la cara) para que la máscara sea sólida entre la piel
esculpida y la cara del usuario. Vóxeles de 1 mm, relleno por cortes horizontales, solo detrás de la boca (y < 95),
erosionado 2 mm para no tocar la superficie esculpida; se une a D con manifold."""
import sys, numpy as np, trimesh, manifold3d as m3d
from scipy import ndimage
from scipy.interpolate import RegularGridInterpolator
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
d = np.load(f'{SP}/faz/sim_izq.npz'); V, F = d['V'], d['T']; m = trimesh.Trimesh(V, F, process=False)
P = 1.0; vg = m.voxelized(P).fill(); A = vg.matrix.copy(); org = vg.translation                # A[i,j,k] -> org + (i,j,k)*P
print('vóxeles', A.shape, A.sum())
fill = A.copy()
for k in range(A.shape[2]): fill[:, :, k] = ndimage.binary_fill_holes(A[:, :, k])
ys = org[1] + np.arange(A.shape[1]) * P
add = fill & ~A; add[:, ys >= 95, :] = False
add = ndimage.binary_erosion(add | A, iterations=2) & add | (ndimage.binary_erosion(add, iterations=0) & False)
core = ndimage.binary_erosion(fill, iterations=2) & (ys[None, :, None] < 95)
print('relleno', add.sum(), 'núcleo', core.sum())
sdf = ndimage.distance_transform_edt(~core) - ndimage.distance_transform_edt(core)
gx = [org[i] + np.arange(A.shape[i]) * P for i in range(3)]
fi = RegularGridInterpolator(gx, sdf, bounds_error=False, fill_value=50.0)
fn = lambda X, Y, Z: fi(np.stack([X, Y, Z], -1).reshape(-1, 3)).reshape(np.shape(X)) - 0.0
Vc, Tc = VS.mesh_field(fn, [g[0] for g in gx], [g[-1] for g in gx], 1.0)
Mc = VS.to_m(Vc, Tc); Md = VS.to_m(V, F); U = Md + Mc
print('núcleo cm3', round(Mc.volume() / 1000, 1), 'D', round(Md.volume() / 1000, 1), '→', round(U.volume() / 1000, 1), U.status())
me = U.to_mesh(); np.savez(f'{SP}/faz/D_macizo.npz', V=np.asarray(me.vert_properties[:, :3], float), T=np.asarray(me.tri_verts, np.int64))
