"""FUSIÓN 1 · carga TRELLIS y Hunyuan en los ejes del taller (x der, y adelante, z arriba), quita base/poste/fragmentos,
y alinea TRELLIS sobre Hunyuan (cajas + ICP con escala). Guarda npz y colores de TRELLIS (para ubicar ojos y Δ)."""
import sys, json, numpy as np, trimesh
SP = sys.argv[1]
M = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)                     # glTF (x, y arriba, z frente) -> taller
def load(p):
    s = trimesh.load(p); m = s.dump(concatenate=True) if hasattr(s, 'dump') else s
    m.vertices = m.vertices @ M.T; return m
T = load(f'{SP}/trellis_in/d_trellis.glb'); H = load(f'{SP}/hunyuan_in/d_hunyuan.glb')
col = T.visual.to_color().vertex_colors[:, :3].astype(float) / 255.0          # colores de la textura por vértice
def head_only(m, keep_frac=0.002):
    parts = m.split(only_watertight=False)
    big = max(parts, key=lambda p: len(p.faces))
    return big, parts
# Hunyuan: el busto + poste + placa vienen juntos: cortar por debajo del mentón buscando el cuello (sección más angosta)
zs = np.linspace(H.bounds[0][2], H.bounds[1][2], 120); w = []
for z in zs:
    sec = trimesh.intersections.mesh_plane(H, [0, 0, 1.0], [0, 0, z]); pts = sec.reshape(-1, 3) if len(sec) else np.zeros((0, 3))
    w.append(np.ptp(pts[:, 0]) if len(pts) else 0)
w = np.array(w); i_top = int(np.argmax(w))
lower = np.where((np.arange(len(w)) < i_top) & (w > 0))[0]
print('Hunyuan alto', np.ptp(H.vertices[:, 2]).round(3), 'ancho max', w.max().round(3), 'en z', zs[i_top].round(3))
print('perfil de ancho (abajo->arriba):', [round(float(x), 2) for x in w[::8]])
json.dump(dict(zs=zs.tolist(), w=w.tolist()), open(f'{SP}/fusion/h_perfil.json', 'w'))
np.savez(f'{SP}/fusion/T_raw.npz', V=T.vertices, F=T.faces, C=col); np.savez(f'{SP}/fusion/H_raw.npz', V=H.vertices, F=H.faces)
print('TRELLIS caja', T.bounds.round(3).tolist()); print('Hunyuan caja', H.bounds.round(3).tolist())
