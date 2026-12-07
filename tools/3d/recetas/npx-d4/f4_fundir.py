"""FUSIÓN 4 · une las dos esculturas en un solo sólido cerrado (mm, ejes del taller, escala de Hunyuan ×300).
Hunyuan: busto completo estanco, se corta en el cuello con tapa (manifold) y se le quitan los escalones de vóxel (Taubin).
TRELLIS: se queda la pieza principal sobre el cuello, sin astillas sueltas; Solidify le da espesor a sus láminas.
Blender: une ambos y rehace todo con vóxeles (unión volumétrica: una sola piel, sin autointersecciones)."""
import sys, json, numpy as np, trimesh, manifold3d as m3d, bpy
import scipy.sparse as sps
SP = sys.argv[1]; VOX = float(sys.argv[2]) if len(sys.argv) > 2 else 0.5; META = int(sys.argv[3]) if len(sys.argv) > 3 else 1400000
al = json.load(open(f'{SP}/fusion/alineacion.json')); zc = al['zH'] * 300.0
# Hunyuan completo y estanco -> corte con tapa en el cuello
d = np.load(f'{SP}/fusion/H_raw.npz'); H = trimesh.Trimesh(d['V'] * 300.0, d['F'], process=True)
parts = sorted(H.split(only_watertight=False), key=lambda p: -p.volume if p.is_watertight else 0)
print('Hunyuan partes', [(len(p.faces), p.is_watertight) for p in parts])
Hm = m3d.Manifold(m3d.Mesh(vert_properties=np.ascontiguousarray(parts[0].vertices, np.float32), tri_verts=np.ascontiguousarray(parts[0].faces, np.uint32)))
print('manifold H', Hm.status())
Hm = Hm.trim_by_plane([0, 0, 1.0], zc)
Hm = max(Hm.decompose(), key=lambda m: m.volume())
me = Hm.to_mesh(); Vh, Th = np.asarray(me.vert_properties[:, :3], float), np.asarray(me.tri_verts, np.int64)
def taubin(V, F, it=24, lam=0.5, mu=-0.53):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = sps.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))).tocsr(); A.data[:] = 1.0
    deg = np.asarray(A.sum(1)).ravel(); W = sps.diags(1 / np.maximum(deg, 1)) @ A
    for _ in range(it):
        for f in (lam, mu): V = V + f * (W @ V - V)
    return V
Vh = taubin(Vh, Th)
print('H cortado y suavizado', len(Th), 'caja', Vh.min(0).round(1), Vh.max(0).round(1))
# TRELLIS: pieza principal sobre el cuello
d = np.load(f'{SP}/fusion/T_al.npz'); T = trimesh.Trimesh(d['V'] * 300.0, d['F'], process=True)
keep = T.vertices[T.faces].min(axis=1)[:, 2] > zc + 0.5
T = T.submesh([np.nonzero(keep)[0]], append=True)
ps = [p for p in T.split(only_watertight=False) if len(p.faces) > 800]; T = trimesh.util.concatenate(ps)
T.update_faces(T.nondegenerate_faces(height=1e-4)); T.remove_unreferenced_vertices(); T.merge_vertices()
print('TRELLIS sobre el cuello', len(T.faces), 'piezas', len(ps))
# Blender
bpy.ops.wm.read_factory_settings(use_empty=True)
def obj(name, V, F):
    m = bpy.data.meshes.new(name); m.from_pydata(np.asarray(V, float).tolist(), [], np.asarray(F, int).tolist()); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
oT = obj('T', T.vertices, T.faces); oH = obj('H', Vh, Th)
bpy.context.view_layer.objects.active = oT; oT.select_set(True)
s = oT.modifiers.new('sol', 'SOLIDIFY'); s.thickness = 1.6; s.offset = 0.0; s.use_rim = True; s.use_even_offset = False; s.thickness_clamp = 1.0
bpy.ops.object.modifier_apply(modifier='sol')
oH.select_set(True); bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active
r = ob.modifiers.new('vox', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = VOX; r.use_smooth_shade = False
bpy.ops.object.modifier_apply(modifier='vox')
nt = sum(len(p.vertices) - 2 for p in ob.data.polygons); print('tras vóxel', nt)
if nt > META:
    dm = ob.modifiers.new('dec', 'DECIMATE'); dm.ratio = META / nt; bpy.ops.object.modifier_apply(modifier='dec')
me = ob.data; me.calc_loop_triangles()
V = np.array([v.co[:] for v in me.vertices], np.float64); F = np.array([t.vertices[:] for t in me.loop_triangles], np.int64)
# quedarse con la pieza mayor (por si quedaron islas) y revisar que sea variedad cerrada
M = m3d.Manifold(m3d.Mesh(vert_properties=np.ascontiguousarray(V, np.float32), tri_verts=np.ascontiguousarray(F, np.uint32)))
print('manifold fusión', M.status())
pz = sorted(M.decompose(), key=lambda m: -m.volume()); print('islas', len(pz), [round(p.volume() / 1000, 1) for p in pz[:6]])
M = pz[0]
for p in pz[1:]:
    if p.volume() > 2000: M = M + p
lo = np.minimum(T.vertices.min(0), Vh.min(0)) - 3; hi = np.maximum(T.vertices.max(0), Vh.max(0)) + 3
fuera = (M - m3d.Manifold.cube((hi - lo).tolist()).translate(lo.tolist())).volume(); print('volumen fuera de la caja de entrada (cm3)', round(fuera / 1000, 2), flush=True)
me = M.to_mesh(); V, F = np.asarray(me.vert_properties[:, :3], float), np.asarray(me.tri_verts, np.int64)
np.savez(f'{SP}/fusion/fusion.npz', V=V, T=F)
np.savez(f'{SP}/fusion/H_liso.npz', V=Vh, T=Th)
info = dict(voxel_mm=VOX, triangulos=len(F), caja_min=V.min(0).round(1).tolist(), caja_max=V.max(0).round(1).tolist(), volumen_cm3=round(M.volume() / 1000, 1))
json.dump(info, open(f'{SP}/fusion/fusion.json', 'w'), indent=1); print(info)
