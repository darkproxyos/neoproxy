"""PROMO NEOPROXY · LA SEÑAL (Blender/Cycles): filamentos de luz que nacen del ruido, fluyen por un campo de corriente
y convergen hasta formar la Δ, que luego late. Solo emisión (rápido en CPU); el resplandor va en la posproducción.
uso: python g14_senal.py salida cuadros ancho muestras"""
import sys, os, math, random, numpy as np, bpy
from mathutils import Vector
OUT, NF, W, SAMP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; rng = np.random.default_rng(7); random.seed(7)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
def emis(name, col, e):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*col, 1); em.inputs['Strength'].default_value = e
    nt.links.new(em.outputs['Emission'], nt.nodes['Material Output'].inputs['Surface']); return m, em
# Δ: triángulo de lado 9 en el plano xz, centro en el origen
L = 9.0; h = L * math.sqrt(3) / 2; TRI = np.array([[-L / 2, 0, -h / 3], [L / 2, 0, -h / 3], [0, 0, 2 * h / 3]])
def en_tri(u):
    k = int(u * 3) % 3; t = u * 3 - int(u * 3); return TRI[k] * (1 - t) + TRI[(k + 1) % 3] * t
def campo(p, t):
    x, y, z = p; return np.array([math.sin(0.21 * y + 1.3 + t) + math.cos(0.17 * z), math.sin(0.19 * z + 0.4) + math.cos(0.23 * x - t), math.sin(0.25 * x + 2.1) + math.cos(0.15 * y)])
PAL = [((0.42, 0.16, 1.0), 2.6), ((1.0, 0.07, 0.03), 3.2), ((0.62, 0.5, 1.0), 1.6), ((0.25, 0.08, 0.85), 2.2)]
mats = [emis(f'f{i}', c, e)[0] for i, (c, e) in enumerate(PAL)]
FIL = []
for i in range(64):
    d = rng.normal(size=3); d /= np.linalg.norm(d); p = d * rng.uniform(28, 46); p[1] = abs(p[1]) * 0.6 - 8
    tgt = en_tri(rng.uniform()); pts = [p.copy()]
    for k in range(70):
        w = (k / 69) ** 1.4; v = campo(p, i * 0.1) * (1 - w) * 0.45; dirv = tgt - p; dist = np.linalg.norm(dirv) + 1e-6
        p = p + (dirv / dist) * min(dist, 0.9 + 0.6 * w) * (0.35 + 0.65 * w) + v; pts.append(p.copy())
    pts.append(tgt)
    cu = bpy.data.curves.new(f'c{i}', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = rng.uniform(0.010, 0.028); cu.bevel_resolution = 2
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for j, q in enumerate(pts): sp.points[j].co = (q[0], q[1], q[2], 1)
    sp.order_u = 4; sp.use_endpoint_u = True
    ob = bpy.data.objects.new(f'c{i}', cu); S.collection.objects.link(ob); ob.data.materials.append(mats[i % len(mats)])
    t0 = int(rng.uniform(0, NF * 0.42)); dur = int(rng.uniform(NF * 0.25, NF * 0.42))
    cu.bevel_factor_end = 0.0; cu.keyframe_insert('bevel_factor_end', frame=t0); cu.bevel_factor_end = 1.0; cu.keyframe_insert('bevel_factor_end', frame=min(t0 + dur, int(NF * 0.62)))
    cu.bevel_factor_start = 0.0; cu.keyframe_insert('bevel_factor_start', frame=int(NF * 0.62)); cu.bevel_factor_start = 1.0; cu.keyframe_insert('bevel_factor_start', frame=int(NF * 0.8))
    FIL.append(ob)
# Δ que se enciende y late
cu = bpy.data.curves.new('delta', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.12; cu.bevel_resolution = 3
sp = cu.splines.new('POLY'); sp.points.add(3)
for j, q in enumerate([TRI[0], TRI[1], TRI[2], TRI[0]]): sp.points[j].co = (q[0], q[1], q[2], 1)
od = bpy.data.objects.new('delta', cu); S.collection.objects.link(od); md, emd = emis('delta', (1.0, 0.1, 0.05), 0.0); od.data.materials.append(md)
cu.bevel_factor_end = 0.0; cu.keyframe_insert('bevel_factor_end', frame=int(NF * 0.5)); cu.bevel_factor_end = 1.0; cu.keyframe_insert('bevel_factor_end', frame=int(NF * 0.62))
for f in range(0, NF + 1, 2):
    e = 0.0 if f < NF * 0.5 else 7.0 * (0.5 + 0.5 * math.exp(-((f / 24.0 * 1.25) % 1.0) * 5))   # latido (75 lpm)
    emd.inputs['Strength'].default_value = e; emd.inputs['Strength'].keyframe_insert('default_value', frame=f)
# polvo de datos
me = bpy.data.meshes.new('p'); import bmesh; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0); bm.to_mesh(me); bm.free()
mp = emis('polvo', (0.6, 0.45, 1.0), 1.2)[0]; me.materials.append(mp)
for i in range(260):
    ob = bpy.data.objects.new('p', me); S.collection.objects.link(ob); r = rng.uniform(0.02, 0.07); ob.scale = (r, r, r)
    a = rng.uniform([-26, -20, -40], [26, 30, 40]); b = a + rng.normal(0, 1, 3) * 3 + np.array([0, 0, 4])
    ob.location = a; ob.keyframe_insert('location', frame=0); ob.location = b; ob.keyframe_insert('location', frame=NF)
# cámara: empuje lento hacia la Δ con giro leve
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); S.collection.objects.link(co); S.camera = co; cam.lens = 32; cam.clip_end = 1000
cam.dof.use_dof = True; cam.dof.aperture_fstop = 2.2
for f, (pos, foc) in ((0, ((6, -62, 9), 62)), (NF, ((-1.5, -23, 1.5), 23))):
    co.location = pos; co.rotation_euler = (Vector((0, 0, 0.6)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_euler', frame=f)
    cam.dof.focus_distance = foc; cam.dof.keyframe_insert('focus_distance', frame=f)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True; S.cycles.max_bounces = 0
S.render.resolution_x = W; S.render.resolution_y = int(W * 16 / 9); S.render.fps = 24; S.frame_start = 0; S.frame_end = NF
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - High Contrast'; S.render.use_persistent_data = True
S.render.use_motion_blur = True; S.render.motion_blur_shutter = 0.5
S.render.image_settings.file_format = 'PNG'; S.render.filepath = f'{OUT}/s_'
bpy.ops.render.render(animation=True); print('OK')
