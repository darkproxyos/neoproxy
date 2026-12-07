"""FAZ 1 · simetría de escultor: cada mitad de la fusión espejada sobre el eje de la cara (x0 = 1,8) → dos versiones."""
import sys, numpy as np, manifold3d as m3d
SP = sys.argv[1]; X0 = 1.8
d = np.load(f'{SP}/fusion/fusion.npz'); V, F = d['V'], d['T']
M = m3d.Manifold(m3d.Mesh(vert_properties=np.ascontiguousarray(V, np.float32), tri_verts=np.ascontiguousarray(F, np.uint32)))
for nm, nrm in (('der', [1.0, 0, 0]), ('izq', [-1.0, 0, 0])):
    half = M.trim_by_plane(nrm, X0 * nrm[0])
    mir = half.translate([-X0, 0, 0]).mirror([1, 0, 0]).translate([X0, 0, 0])
    S = half + mir; me = S.to_mesh()
    np.savez(f'{SP}/faz/sim_{nm}.npz', V=np.asarray(me.vert_properties[:, :3], float), T=np.asarray(me.tri_verts, np.int64))
    print(nm, S.status(), round(S.volume() / 1000, 1), 'cm3', len(S.decompose()), 'islas')
