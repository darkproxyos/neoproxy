"""GENOS · 24: ¿las rastas atraviesan el torso cuando la web gira la cabeza? Gira la cabeza en los nueve extremos de la web
(yaw ±0,32 rad alrededor de z, inclinación ±0,3 alrededor de x, pivote = cuello del JSON de g21) y mide, para cada rasta, la
distancia con signo de sus vértices al torso (BVH de las piezas del marco torso, sin brazos ni cables; negativa = adentro).
uso: python g24_rastas_check.py k.blend   (lee k.json al lado)"""
import bpy, sys, json, math, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1])
info = json.load(open(sys.argv[-1][:-6] + '.json')); piv = Vector(info['cuello'])
M = {o.name: o for o in bpy.data.objects}
def bajo(o, n):
    p = o.parent
    while p is not None:
        if p.name == n: return True
        p = p.parent
    return False
dg = bpy.context.evaluated_depsgraph_get()
V, F = [], []
for o in bpy.data.objects:
    if o.type != 'MESH' or not o.name.startswith('cuerpo_') or bajo(o, 'cabeza') or 'raiz_brazo' in str(o.parent): continue
    if not bajo(o, 'torso') or o.name.startswith('cuerpo_cable'): continue
    me = o.evaluated_get(dg).to_mesh(); W = o.matrix_world; k = len(V)
    V += [tuple(W @ v.co) for v in me.vertices]; F += [tuple(k + i for i in p.vertices) for p in me.polygons]
    o.evaluated_get(dg).to_mesh_clear()
bvh = BVHTree.FromPolygons(V, F)
rastas = [o for o in bpy.data.objects if o.name.startswith('cabeza_rasta_') and o.type == 'MESH' and '_casquillo' not in o.name and '_enchufe' not in o.name]
peor = (1e9, None)
for yaw in (-0.32, 0.0, 0.32):
    for pit in (-0.3, 0.0, 0.3):
        R = Matrix.Translation(piv) @ (Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pit, 4, 'X')) @ Matrix.Translation(-piv)
        mins = []
        for o in rastas:
            W = R @ o.matrix_world; dmin = 1e9
            for i in range(0, len(o.data.vertices), 3):
                v = o.data.vertices[i]
                p = W @ v.co; h = bvh.find_nearest(p)
                if h[0] is None: continue
                d = (p - h[0]).length; dentro = (p - h[0]).dot(h[1]) < 0
                dmin = min(dmin, -d if dentro else d)
            mins.append((dmin, o.name))
        m = min(mins); peor = min(peor, (m[0], (yaw, pit, m[1])))
        print(f'yaw {yaw:+.2f} incl {pit:+.2f}: mínima {m[0]:7.1f} mm ({m[1]})  ·  rastas que tocan: {sum(1 for d, _ in mins if d < 0.5)}')
print('PEOR', peor)
