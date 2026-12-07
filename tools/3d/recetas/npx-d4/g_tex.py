"""FAZ · textura de TRELLIS → muestras en la superficie (coordenadas de escultura) con color y detalle (pasa-altos de la
luminancia en el espacio de la textura: las pinceladas de fibra de la IA, listas para ser relieve)."""
import sys, json, numpy as np, trimesh
from scipy import ndimage
SP = sys.argv[1]
M = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float); A = np.array(json.load(open(f'{SP}/fusion/alineacion.json'))['A'])
g = list(trimesh.load(f'{SP}/trellis_in/d_trellis.glb').geometry.values())[0]
V = g.vertices @ M.T; V = (np.c_[V, np.ones(len(V))] @ A.T)[:, :3] * 300.0
m = trimesh.Trimesh(V, g.faces, process=False)
tex = np.asarray(g.visual.material.baseColorTexture.convert('RGB')).astype(np.float32) / 255.0
lum = tex @ np.array([0.3, 0.59, 0.11], np.float32)
hp1 = lum - ndimage.gaussian_filter(lum, 1.6); hp2 = ndimage.gaussian_filter(lum, 1.2) - ndimage.gaussian_filter(lum, 5.0)
P, fi = trimesh.sample.sample_surface(m, 3500000, seed=3)
bc = trimesh.triangles.points_to_barycentric(m.triangles[fi], P); uv = (g.visual.uv[g.faces[fi]] * bc[:, :, None]).sum(1)
h, w = tex.shape[:2]; xf = (uv[:, 0] % 1) * (w - 1); yf = (1 - uv[:, 1] % 1) * (h - 1)
def samp(img):
    if img.ndim == 2: return ndimage.map_coordinates(img, [yf, xf], order=1, mode='nearest')
    return np.stack([ndimage.map_coordinates(img[..., k], [yf, xf], order=1, mode='nearest') for k in range(img.shape[2])], -1)
C = samp(tex); d1 = samp(hp1); d2 = samp(hp2)
np.savez(f'{SP}/faz/T_detalle.npz', P=P.astype(np.float32), C=C.astype(np.float32), hp1=d1.astype(np.float32), hp2=d2.astype(np.float32))
print('muestras', len(P), 'hp1 std', float(d1.std()), 'hp2 std', float(d2.std()))
