"""SNAKE · 4: pose de prueba de la serpiente completa (cuello erguido, cuerpo en S) sobre un piso oscuro.
uso: python s4_pose.py salida_prefijo muestras ancho vistas [boca_grados]"""
import sys, os, math
import numpy as np, bpy
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from armar import camino, serpiente, mesh_obj
PRE, SAMP, RES, VIEWS = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4].split(',')
BOCA = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
env = os.environ.get
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S = bpy.context.scene
CTRL = [[0, 0], [0, -70], [12, -170], [60, -280], [95, -400], [45, -520], [-90, -585], [-235, -525], [-300, -390], [-255, -255],
        [-150, -200], [-60, -250], [-45, -360], [-120, -440], [-215, -430], [-280, -470]]
P = camino(CTRL, alto_cuello=float(env('CUELLO', 230)))
objs, M = serpiente(P, f'{HERE}/partes', f'{HERE}/cuerpo_p', f'{HERE}/tex', emis=float(env('EMIS', 4.0)), boca=BOCA)
# piso
g = bpy.data.meshes.new('piso'); import bmesh
bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=2500); bm.to_mesh(g); bm.free()
po = bpy.data.objects.new('piso', g); S.collection.objects.link(po)
mp = bpy.data.materials.new('piso'); mp.use_nodes = True; bp = mp.node_tree.nodes['Principled BSDF']
bp.inputs['Base Color'].default_value = (0.008, 0.012, 0.01, 1); bp.inputs['Roughness'].default_value = 0.35; po.data.materials.append(mp)
def area(loc, size, energy, color, tgt=(-80, -250, 60)):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = energy; d.color = color
    o = bpy.data.objects.new('a', d); o.location = loc; S.collection.objects.link(o)
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0))
area((-700, 500, 900), 700, 9e6 * K, (1.0, 0.95, 0.88))
area((900, -900, 350), 500, 5e6 * K, (0.3, 1.0, 0.55))
area((-1000, -1100, 300), 500, 4e6 * K, (0.55, 0.3, 1.0))
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.003, 0.005, 0.004, 1)
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co; cd.clip_end = 50000
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 0.625)))
VIS = {'tres4': (-35, 16, (-100, -270, 80), 50, 1550), 'cabeza': (-32, 6, (0, 30, 235), 85, 640), 'arriba': (-20, 62, (-100, -280, 0), 50, 2600),
       'perfil': (-90, 6, (-80, -260, 100), 50, 2400), 'frente': (8, 6, (-60, -250, 140), 50, 2300)}
for v in VIEWS:
    az, el, tgt, lens, dist = VIS[v]
    a, e = math.radians(az), math.radians(el); t = Vector(tgt); cd.lens = lens
    co.location = t + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.filepath = f'{PRE}_{v}.png'; bpy.ops.render.render(write_still=True)
print('OK')
