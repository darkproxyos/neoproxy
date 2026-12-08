import sys, json, numpy as np, bpy, mathutils
from scipy.spatial import cKDTree
def cruces(V, F):
    b = mathutils.bvhtree.BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True)
    pr = np.array(b.overlap(b), dtype=np.int64).reshape(-1, 2); pr = pr[pr[:, 0] != pr[:, 1]]
    comp = (F[pr[:, 0]][:, :, None] == F[pr[:, 1]][:, None, :]).any((1, 2)); return pr[~comp]
oj = json.load(open('ojos.json'))['ojos']; P = np.array([o['frente'] for o in oj])
for f in sys.argv[1:]:
    d = np.load(f); V, F = d['V'].astype(float), d['T']; pr = cruces(V, F)
    c = V[F[pr[:, 0]]].mean(1) if len(pr) else np.zeros((0, 3))
    print(f, 'pares', len(pr))
    if len(pr):
        dd, ii = cKDTree(P).query(c); lab = [f"{oj[i]['tipo']}{'+' if oj[i]['lado'] > 0 else '-'}" if d_ < 16 else 'otro' for d_, i in zip(dd, ii)]
        u, k = np.unique(lab, return_counts=True); print(dict(zip(u, k.tolist())))
        o = c[np.array(lab) == 'otro']
        if len(o): print('otros', np.unique(np.round(o / 5) * 5, axis=0)[:12].tolist())
        # tamaño de los triángulos implicados
        e = np.linalg.norm(V[F[pr[:, 0], 0]] - V[F[pr[:, 0], 1]], axis=1); print('arista mediana mm', round(float(np.median(e)), 3))
