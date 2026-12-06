"""VESTIR 1/2 · prepara una malla esculpida (GLB/GLTF/OBJ/FBX/STL) con Blender: une todo, aplica transformaciones,
la rehace con voxeles (malla cerrada, sin agujeros ni autointersecciones) y la guarda como npz (V, T) + informe.
uso: python prep.py entrada salida.npz [voxel_mm=0.6] [escala_previa=1] [triangulos=500000]"""
import sys, os, json
import numpy as np
import bpy
src, dst = sys.argv[1], sys.argv[2]
vox = float(sys.argv[3]) if len(sys.argv) > 3 else 0.6
pre = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
bpy.ops.wm.read_factory_settings(use_empty=True)
ext = os.path.splitext(src)[1].lower()
if ext in ('.glb', '.gltf'): bpy.ops.import_scene.gltf(filepath=src)
elif ext == '.obj': bpy.ops.wm.obj_import(filepath=src)
elif ext == '.fbx': bpy.ops.import_scene.fbx(filepath=src)
elif ext == '.stl': bpy.ops.wm.stl_import(filepath=src)
else: raise SystemExit('formato no soportado: ' + ext)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not objs: raise SystemExit('el archivo no trae mallas')
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data; V0 = np.array([v.co[:] for v in me.vertices]); info = dict(entrada=os.path.basename(src), mallas=len(objs),
    vertices_originales=len(V0), caja_original=(V0.max(0) - V0.min(0)).round(4).tolist())
# escala previa (los GLB vienen en metros, normalizados a ~1-2 unidades): la dejamos en mm aproximados
ext_max = float((V0.max(0) - V0.min(0)).max())
if pre == 1.0 and ext_max < 20: pre = 300.0 / ext_max                             # supone ~300 mm la medida mayor; se ajusta luego
ob.scale = (pre, pre, pre); bpy.ops.object.transform_apply(scale=True)
mod = ob.modifiers.new('vox', 'REMESH'); mod.mode = 'VOXEL'; mod.voxel_size = vox; mod.use_smooth_shade = False
bpy.ops.object.modifier_apply(modifier='vox')
meta = int(sys.argv[5]) if len(sys.argv) > 5 else 500000                            # triángulos objetivo
nt = sum(len(p.vertices) - 2 for p in ob.data.polygons)
if nt > meta:
    dm = ob.modifiers.new('dec', 'DECIMATE'); dm.ratio = meta / nt; bpy.ops.object.modifier_apply(modifier='dec')
me = ob.data; me.calc_loop_triangles()
V = np.array([v.co[:] for v in me.vertices], np.float32)
T = np.array([t.vertices[:] for t in me.loop_triangles], np.int64)
np.savez(dst, V=V, T=T)
info.update(escala_previa=pre, voxel_mm=vox, vertices=len(V), triangulos=len(T), caja_mm=(V.max(0) - V.min(0)).round(1).tolist())
json.dump(info, open(os.path.splitext(dst)[0] + '_prep.json', 'w'), indent=1); print(json.dumps(info))
