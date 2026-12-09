"""GENOS · 3: render de las piezas de g2 con su luz (Cycles) y resplandor en posproducción.
Piel azul translúcida que brilla desde adentro, costuras casi blancas, ojos de luz, la brasa cálida.
uso: python g3_render.py CARPETA_g2 PREFIJO MUESTRAS ANCHO VISTAS   (vistas: frente, tres4, perfil, cara, caraf, carap, espalda, pecho)
env: EMIS (escala de emisión, 6) · EXPO · ABRIR=1 compuertas abiertas · FONDO=r,g,b · BLOOM (0.9)"""
import sys, os, math, glob
import numpy as np, bpy
from mathutils import Vector
from PIL import Image, ImageFilter
DIR, PRE, SAMP, RES, VIEWS = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5].split(',')
env = os.environ.get
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S = bpy.context.scene
EM = float(env('EMIS', 6.0))

def mesh_obj(name, V, F, attrs):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    for k, v in attrs.items():
        if v.ndim == 2:
            a = me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[v, np.ones(len(v))].astype(np.float32).ravel())
        else:
            a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', v.astype(np.float32))
    ob = bpy.data.objects.new(name, me); S.collection.objects.link(ob); return ob

def material(name, piel=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def at(nm, out='Fac'):
        n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_type = 'GEOMETRY'; n.attribute_name = nm; return n.outputs[out]
    c = at('C', 'Color'); nt.links.new(c, b.inputs['Base Color'])
    nt.links.new(at('MT'), b.inputs['Metallic']); nt.links.new(at('R'), b.inputs['Roughness'])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = EM
    nt.links.new(at('E'), mul.inputs[0]); nt.links.new(c, b.inputs['Emission Color']); nt.links.new(mul.outputs[0], b.inputs['Emission Strength'])
    if piel:                                                        # piel de luz: subsuperficie azul + barniz + borde y retícula que brillan
        b.inputs['Subsurface Weight'].default_value = 0.5; b.inputs['Subsurface Radius'].default_value = (0.3, 0.65, 1.0)
        b.inputs['Subsurface Scale'].default_value = 8.0
        b.inputs['Coat Weight'].default_value = 0.4; b.inputs['Coat Roughness'].default_value = 0.15
        b.inputs['Specular IOR Level'].default_value = 0.6
        lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
        rim = nt.nodes.new('ShaderNodeMath'); rim.operation = 'POWER'; rim.inputs[1].default_value = 2.2
        nt.links.new(lw.outputs['Facing'], rim.inputs[0])
        tc = nt.nodes.new('ShaderNodeTexCoord'); vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.feature = 'DISTANCE_TO_EDGE'
        vo.inputs['Scale'].default_value = float(env('RETICULA', 0.075)); nt.links.new(tc.outputs['Object'], vo.inputs['Vector'])
        mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = float(env('RETW', 0.06))
        mr.inputs['To Min'].default_value = 1.0; mr.inputs['To Max'].default_value = 0.0; nt.links.new(vo.outputs['Distance'], mr.inputs['Value'])
        ret = nt.nodes.new('ShaderNodeMath'); ret.operation = 'MULTIPLY'; ret.inputs[1].default_value = float(env('RETK', 0.5))
        nt.links.new(mr.outputs['Result'], ret.inputs[0])
        rim3 = nt.nodes.new('ShaderNodeMath'); rim3.operation = 'ADD'; rim3.inputs[1].default_value = 0.3
        nt.links.new(rim.outputs[0], rim3.inputs[0])
        ret2 = nt.nodes.new('ShaderNodeMath'); ret2.operation = 'MULTIPLY'
        nt.links.new(ret.outputs[0], ret2.inputs[0]); nt.links.new(rim3.outputs[0], ret2.inputs[1])
        rk = nt.nodes.new('ShaderNodeMath'); rk.operation = 'MULTIPLY_ADD'; rk.inputs[1].default_value = float(env('RIMK', 2.2))
        nt.links.new(rim.outputs[0], rk.inputs[0]); nt.links.new(ret2.outputs[0], rk.inputs[2])
        tot = nt.nodes.new('ShaderNodeMath'); tot.operation = 'ADD'
        nt.links.new(mul.outputs[0], tot.inputs[0]); nt.links.new(rk.outputs[0], tot.inputs[1])
        nt.links.new(tot.outputs[0], b.inputs['Emission Strength'])
    return m

ABRIR = float(env('ABRIR', 0))
for f in sorted(glob.glob(f'{DIR}/*.npz')):
    nm = os.path.basename(f)[:-4]; z = np.load(f)
    V = z['V'].copy()
    if nm.startswith('compuerta') and ABRIR: V[:, 0] += (11 if nm.endswith('_d') else -11) * ABRIR
    ob = mesh_obj(nm, V, z['T'], {k: z[k] for k in ('C', 'E', 'MT', 'R')})
    ob.data.materials.append(material('m_' + nm, piel=nm in ('cabeza', 'torso', 'brazo_d', 'brazo_i')))

def area(loc, size, energy, color, tgt=(0, 0, -120)):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = energy; d.color = color
    o = bpy.data.objects.new('a', d); o.location = loc; S.collection.objects.link(o)
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0))
area((-300, 700, 700), 600, 9e6 * K, (0.80, 0.90, 1.0))            # llave alta y suave
area((700, -500, 200), 300, 8e6 * K, (0.25, 0.55, 1.0))            # recortes azules
area((-700, -500, 100), 300, 7e6 * K, (0.30, 0.50, 1.0))
area((0, 900, -600), 700, 1.5e6 * K, (0.6, 0.8, 1.0))              # relleno bajo
fondo = tuple(float(x) for x in env('FONDO', '0.002,0.004,0.010').split(','))
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (*fondo, 1)
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co; cd.clip_end = 20000
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 1.0)))
VIS = {'frente': (0, 4, (0, 30, -280), 50, 2100), 'tres4': (-32, 8, (0, 30, -280), 50, 2100), 'perfil': (-90, 4, (0, 30, -280), 50, 2100), 'mano': (-25, 30, (150, 270, -545), 70, 650),
       'espalda': (160, 10, (0, 0, -170), 50, 1600), 'cara': (-25, 4, (0, 0, -15), 70, 620), 'caraf': (0, 2, (0, 0, -15), 70, 600),
       'carap': (-90, 2, (0, -40, -15), 70, 620), 'pecho': (-12, 4, (0, 60, -292), 70, 420), 'ojo': (-18, 2, (31.6, 0, 0.8), 90, 170)}

def resplandor(path, k=float(env('BLOOM', 0.9))):
    im = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
    luz = np.clip(im - 0.55, 0, 1) / 0.45
    acc = np.zeros_like(im)
    for r, w in ((4, 0.5), (14, 0.35), (40, 0.25)):
        b = Image.fromarray((luz * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * RES / 1000))
        acc += np.asarray(b, np.float32) / 255 * w
    out = 1 - (1 - im) * (1 - np.clip(acc * k * np.array([0.75, 0.9, 1.0]), 0, 1))
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(path)

for v in VIEWS:
    az, el, tgt, lens, dist = VIS[v]
    a, e = math.radians(az), math.radians(el); t = Vector(tgt); cd.lens = lens
    co.location = t + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.filepath = f'{PRE}_{v}.png'; bpy.ops.render.render(write_still=True); resplandor(S.render.filepath)
print('OK')
