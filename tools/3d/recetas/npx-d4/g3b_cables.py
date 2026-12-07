"""FAZ 3b · cables de mejilla: de la sien a la mandíbula sobre los paneles laterales (como los cables violetas de la
referencia), semi-hundidos, con abrazaderas; después se vuelve a restar la cara para que nada entre a la cavidad."""
import sys, json, numpy as np, trimesh, manifold3d as m3d
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
d = np.load(f'{SP}/faz/mask0.npz'); V, F = d['V'], d['T']; mesh = trimesh.Trimesh(V, F, process=False)
c = np.load(f'{SP}/faz/cara_cav.npz'); Mc = VS.to_m(c['V'], c['T'])
def sph(p, r): return m3d.Manifold.sphere(r, 18).translate(p.tolist())
GUIAS = [(58.0, 3.6, 0.0, 34, -86), (65.0, 2.8, 1.3, 28, -92), (72.0, 3.3, 2.6, 22, -78)]   # y0, radio, fase, z inicio, z fin
parts, cables = [], []
for sx in (1, -1):
    for (y0, r, ph, za, zb) in GUIAS:
        pts = []
        for t in np.linspace(0, 1, 90):
            z = za + (zb - za) * t; y = y0 + 6 * np.sin(np.pi * t * 1.3 + ph) - 4 * t
            o = np.array([sx * 160.0, y, z]); dv = np.array([-sx * 1.0, 0, 0])
            loc, ir, it = mesh.ray.intersects_location([o], [dv], multiple_hits=False)
            if not len(loc) or abs(loc[0][0]) > 92: continue
            n = mesh.face_normals[it[0]]
            if n @ -dv < 0.25: continue
            pts.append(loc[0] + n * r * 0.4)
        if len(pts) < 15: continue
        P = np.array(pts)
        for _ in range(8): P[1:-1] = 0.25 * P[:-2] + 0.5 * P[1:-1] + 0.25 * P[2:]
        seg = np.linalg.norm(np.diff(P, axis=0), axis=1); keep = np.r_[True, seg < 9]; P = P[np.cumprod(keep).astype(bool)]
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.arange(0, L[-1], 1.6)
        Q = np.c_[[np.interp(t, L, P[:, k]) for k in range(3)]].T
        for a, b in zip(Q[:-1], Q[1:]): parts.append(m3d.Manifold.hull(sph(a, r) + sph(b, r)))
        for tc in np.arange(14, L[-1] - 8, 30):
            i = min(max(int(np.searchsorted(t, tc)), 1), len(Q) - 2); dv2 = (Q[i + 1] - Q[i - 1]); dv2 /= np.linalg.norm(dv2)
            parts.append(m3d.Manifold.hull(sph(Q[i] - dv2 * 1.8, r + 0.9) + sph(Q[i] + dv2 * 1.8, r + 0.9)))
        for i_end, j_end in ((0, 1), (-1, -2)):                                     # casquillo: anillo grueso + disco hundido
            tg = Q[i_end] - Q[j_end]; tg /= np.linalg.norm(tg); c0 = Q[i_end]
            parts.append(m3d.Manifold.hull(sph(c0 - tg * 3.2, r + 1.5) + sph(c0 + tg * 0.6, r + 1.5)))
            parts.append(m3d.Manifold.hull(sph(c0 - tg * 4.6, r + 0.6) + sph(c0 - tg * 3.6, r + 0.6)))
        cables.append(dict(eje=Q.round(2).tolist(), radio=r)); print('cable', sx, y0, round(float(L[-1])), 'mm')
CB = m3d.Manifold.batch_boolean(parts, m3d.OpType.Add)
M = (VS.to_m(V, F) + CB) - Mc
ps = sorted(M.decompose(), key=lambda p: -p.volume()); M = m3d.Manifold.batch_boolean([p for p in ps if p.volume() > 300], m3d.OpType.Add) if len(ps) > 1 else ps[0]
me = M.to_mesh(); np.savez(f'{SP}/faz/mask1.npz', V=np.asarray(me.vert_properties[:, :3], float), T=np.asarray(me.tri_verts, np.int64))
json.dump(cables, open(f'{SP}/faz/cables_mejilla.json', 'w')); print('listo', len(cables), round(M.volume() / 1000, 1), 'cm3', M.status())
