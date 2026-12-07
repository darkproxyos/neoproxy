"""FUSIÓN 2 · corta bases/postes, deja la pieza principal y alinea TRELLIS sobre Hunyuan (ICP con escala)."""
import sys, json, numpy as np, trimesh
SP = sys.argv[1]
def mk(p):
    d = np.load(p); return trimesh.Trimesh(d['V'], d['F'], process=False), (d['C'] if 'C' in d else None)
H, _ = mk(f'{SP}/fusion/H_raw.npz'); T, C = mk(f'{SP}/fusion/T_raw.npz')
def neck_cut(m, name):
    zs = np.linspace(m.bounds[0][2], m.bounds[1][2], 200); w = []
    for z in zs:
        s = trimesh.intersections.mesh_plane(m, [0, 0, 1.0], [0, 0, z]); p = s.reshape(-1, 3)
        w.append(np.ptp(p[:, 0]) if len(p) else 0.0)
    w = np.array(w); top = int(np.argmax(w[len(w) // 3:])) + len(w) // 3
    # el cuello: primer z (desde abajo hacia la cabeza) donde el ancho supera el 30 % del ancho de la cabeza
    head_w = w[top]; i = top
    while i > 0 and w[i] > 0.30 * head_w: i -= 1
    z_cut = zs[i]; print(name, 'cuello en z', round(float(z_cut), 3), 'ancho cabeza', round(float(head_w), 3))
    return z_cut
def keep_above(m, z, C=None):
    keep = m.vertices[m.faces].min(axis=1)[:, 2] > z
    sub = m.submesh([np.nonzero(keep)[0]], append=True)
    if C is not None:
        # recuperar colores por vértice de la submalla (mismo orden de vértices referenciados)
        idx = np.unique(m.faces[keep]); Cs = C[idx]
    else: Cs = None
    parts = sub.split(only_watertight=False); big = max(parts, key=lambda p: p.area)
    return big, sub, Cs
zH = neck_cut(H, 'Hunyuan'); zT = neck_cut(T, 'TRELLIS')
Hh, _, _ = keep_above(H, zH); _, Th_all, _ = keep_above(T, zT)
print('H cabeza', Hh.bounds.round(3).tolist(), len(Hh.faces)); print('T cabeza', Th_all.bounds.round(3).tolist(), len(Th_all.faces))
# inicial: centros y escala por alto de la cabeza (sin cuernos: percentil 90 de z)
def stats(m):
    v = m.vertices; return np.array([np.median(v[:, 0]), np.median(v[:, 1]), np.percentile(v[:, 2], 50)]), np.percentile(v[:, 2], 92) - v[:, 2].min()
cH, hH = stats(Hh); cT, hT = stats(Th_all); s0 = hH / hT
A0 = np.eye(4); A0[:3, :3] *= s0; A0[:3, 3] = cH - s0 * cT
pts = Th_all.sample(20000)
A, tr, cost = trimesh.registration.icp(pts, Hh, initial=A0, threshold=1e-6, max_iterations=60, reflection=False, translation=True, scale=True)
print('escala inicial', round(float(s0), 3), 'ICP costo', round(float(cost), 5), 'escala final', round(float(np.cbrt(np.linalg.det(A[:3, :3]))), 3))
T2 = T.copy(); T2.apply_transform(A)
np.savez(f'{SP}/fusion/H_cabeza.npz', V=Hh.vertices, F=Hh.faces)
np.savez(f'{SP}/fusion/T_al.npz', V=T2.vertices, F=T2.faces, C=C, zcut=zH)
json.dump(dict(A=A.tolist(), zH=float(zH), zT=float(zT)), open(f'{SP}/fusion/alineacion.json', 'w'))
# distancias: qué tan pegadas quedan
d = np.abs(trimesh.proximity.signed_distance(Hh, T2.sample(4000)))
print('distancia T->H: mediana', round(float(np.median(d)), 4), 'p90', round(float(np.percentile(d, 90)), 4), '(unidades de Hunyuan; la cabeza mide', round(float(np.ptp(Hh.vertices[:, 0])), 3), 'de ancho)')
