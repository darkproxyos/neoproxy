"""GENOS · render de prueba de piezas npz (V, T, C, E, MT, R) con materiales por atributo en Cycles (derivado de snake/s_render.py).
uso: python s_render.py carpeta salida_prefijo muestras ancho vistas [pieza,pieza…]
vistas: frente, tres4, perfil, espalda, cara, caraf, carap  · ARCILLA=1 gris · EXTRA=archivo.py se ejecuta antes de renderizar"""
import sys, os, math, glob
import numpy as np, bpy
from mathutils import Vector
DIR, PRE, SAMP, RES, VIEWS = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5].split(',')
SOLO = sys.argv[6].split(',') if len(sys.argv) > 6 and sys.argv[6] else None
env = os.environ.get
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S = bpy.context.scene

def mesh_obj(name, V, F, attrs, smooth=True):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.full(len(F), smooth, bool))
    for k, v in attrs.items():
        if v.ndim == 2:
            a = me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[v, np.ones(len(v))].astype(np.float32).ravel())
        else:
            a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', v.astype(np.float32))
    ob = bpy.data.objects.new(name, me); S.collection.objects.link(ob); return ob

def mat_attr(name, emis=6.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def at(nm, out='Fac'):
        n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_type = 'GEOMETRY'; n.attribute_name = nm; return n.outputs[out]
    if env('ARCILLA'): b.inputs['Base Color'].default_value = (0.4, 0.4, 0.4, 1); b.inputs['Roughness'].default_value = 0.6; return m
    c = at('C', 'Color'); nt.links.new(c, b.inputs['Base Color'])
    nt.links.new(at('MT'), b.inputs['Metallic']); nt.links.new(at('R'), b.inputs['Roughness'])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = emis
    nt.links.new(at('E'), mul.inputs[0]); nt.links.new(c, b.inputs['Emission Color']); nt.links.new(mul.outputs[0], b.inputs['Emission Strength'])
    b.inputs['Coat Weight'].default_value = 0.25; b.inputs['Coat Roughness'].default_value = 0.2
    return m

for f in sorted(glob.glob(f'{DIR}/*.npz')):
    nm = os.path.basename(f)[:-4]
    if SOLO and nm not in SOLO: continue
    z = np.load(f)
    if 'C' not in z: continue
    ob = mesh_obj(nm, z['V'], z['T'], {k: z[k] for k in ('C', 'E', 'MT', 'R')}, smooth=nm not in ('lengua',))
    ob.data.materials.append(mat_attr('m_' + nm, float(env('EMIS', 6.0))))
# luces: llave cálida, contraluces verde y violeta, relleno suave
def area(loc, size, energy, color, tgt=(0, 30, 0)):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = energy; d.color = color
    o = bpy.data.objects.new('a', d); o.location = loc; S.collection.objects.link(o)
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0))
area((-500, 600, 400), 500, 1.4e7 * K, (0.85, 0.92, 1.0), (0, 0, -100))
area((600, -400, 100), 300, 6e6 * K, (0.35, 0.65, 1.0), (0, 0, -100))
area((-600, -500, 0), 300, 4e6 * K, (0.4, 0.5, 1.0), (0, 0, -100))
area((0, 900, -300), 600, 2e6 * K, (0.8, 0.9, 1.0), (0, 0, -100))
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.006, 0.006, 1)
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co; cd.clip_end = 20000
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 0.75)))
VIS = {"frente": (0, 4, (0, 30, -300), 50, 2000), "tres4": (-35, 10, (0, 30, -300), 50, 2000), "perfil": (-90, 4, (0, 30, -300), 50, 2000), "mano": (-20, 35, (150, 270, -560), 70, 700), "cara": (-25, 4, (0, 0, -20), 70, 650), "caraf": (0, 2, (0, 0, -20), 70, 620), "carap": (-90, 2, (0, -40, -20), 70, 650), "espalda": (160, 10, (0, 0, -150), 50, 1500)}
if env('EXTRA'): exec(open(env('EXTRA')).read())
for v in VIEWS:
    az, el, tgt, lens, dist = VIS[v]
    a, e = math.radians(az), math.radians(el); t = Vector(tgt); cd.lens = lens
    co.location = t + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.filepath = f'{PRE}_{v}.png'; bpy.ops.render.render(write_still=True)
print('OK')
