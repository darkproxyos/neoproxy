"""FUSIÓN 3 · ubica ojos rojos y la placa Δ en la textura de TRELLIS: rayos ortogonales desde el frente (y+) y desde
arriba-adelante, color de textura en cada impacto -> mapa de color con coordenadas 3D exactas (mm, ejes del taller)."""
import sys, json, numpy as np, trimesh
from PIL import Image
from scipy import ndimage
SP = sys.argv[1]
M = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)
A = np.array(json.load(open(f'{SP}/fusion/alineacion.json'))['A'])
s = trimesh.load(f'{SP}/trellis_in/d_trellis.glb'); geoms = list(s.geometry.values()) if hasattr(s, 'geometry') else [s]
g = geoms[0]; print('geoms', len(geoms), type(g.visual).__name__)
V = g.vertices @ M.T; V = (np.c_[V, np.ones(len(V))] @ A.T)[:, :3] * 300.0
uv = g.visual.uv; tex = np.asarray(g.visual.material.baseColorTexture.convert('RGB')).astype(float)
emi = getattr(g.visual.material, 'emissiveTexture', None)
emi = np.asarray(emi.convert('RGB')).astype(float) if emi is not None else None
print('tex', tex.shape, 'emisiva', None if emi is None else emi.shape)
m = trimesh.Trimesh(V, g.faces, process=False)
def sample(img, uvp):
    h, w = img.shape[:2]; x = np.clip((uvp[:, 0] % 1) * (w - 1), 0, w - 1).astype(int); y = np.clip((1 - uvp[:, 1] % 1) * (h - 1), 0, h - 1).astype(int)
    return img[y, x]
def shoot(direction, plane_axes, origin_fn, step=1.0, lim=((-120, 120), (-100, 160))):
    a = np.arange(lim[0][0], lim[0][1], step); b = np.arange(lim[1][0], lim[1][1], step)
    AA, BB = np.meshgrid(a, b[::-1]); O = origin_fn(AA.ravel(), BB.ravel()); D = np.tile(direction, (len(O), 1))
    loc, ir, it = m.ray.intersects_location(O, D, multiple_hits=False)
    img = np.zeros((len(b) * len(a), 3)); P = np.full((len(b) * len(a), 3), np.nan); E = np.zeros((len(b) * len(a), 3))
    bc = trimesh.triangles.points_to_barycentric(m.triangles[it], loc)
    uvp = (uv[g.faces[it]] * bc[:, :, None]).sum(1)
    img[ir] = sample(tex, uvp); P[ir] = loc
    if emi is not None: E[ir] = sample(emi, uvp)
    return img.reshape(len(b), len(a), 3), P.reshape(len(b), len(a), 3), E.reshape(len(b), len(a), 3)
img, P, E = shoot(np.array([0, -1.0, 0]), None, lambda x, z: np.c_[x, np.full_like(x, 400.0), z])
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((480, 520)).save(f'{SP}/fusion/tex_frente.png')
if emi is not None: Image.fromarray(np.clip(E, 0, 255).astype(np.uint8)).resize((480, 520)).save(f'{SP}/fusion/emi_frente.png')
np.savez(f'{SP}/fusion/frente_rayos.npz', img=img, P=P, E=E)
r, gg, b = img[..., 0], img[..., 1], img[..., 2]
glow = (r > 170) & (r > 1.7 * gg) & (r > 1.5 * b)
if emi is not None: glow = glow | (E.max(-1) > 80)
lab, n = ndimage.label(glow); out = []
for i in range(1, n + 1):
    k = lab == i
    if k.sum() < 3: continue
    q = P[k]; q = q[~np.isnan(q[:, 0])]
    if not len(q): continue
    out.append(dict(px=int(k.sum()), centro=q.mean(0).round(1).tolist(), caja=(q.max(0) - q.min(0)).round(1).tolist()))
out.sort(key=lambda d: -d['px'])
for o in out[:16]: print(o)
json.dump(out, open(f'{SP}/fusion/brillos_frente.json', 'w'), indent=1)
