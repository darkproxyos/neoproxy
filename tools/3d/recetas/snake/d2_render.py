"""DOMINIO DE SNAKE · 2: render en Cycles de la selva digital con la serpiente enroscada en el nido.
Niebla de distancia dentro de cada material (mezcla con emisión del color de la niebla según la profundidad).
uso: python d2_render.py salida_prefijo muestras ancho vistas"""
import sys, os, math, glob
import numpy as np, bpy
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from armar import camino, serpiente, mesh_obj
PRE, SAMP, RES, VIEWS = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4].split(',')
env = os.environ.get
SEL = f'{HERE}/selva'
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S = bpy.context.scene
NIEBLA = (0.004, 0.013, 0.010); DENS = float(env('NIEBLA', 0.05))
GLOW = {'suelo': (0.25, 1.0, 0.45), 'trazas': (0.25, 1.0, 0.45), 'troncos': (0.25, 1.0, 0.45), 'hojas': (0.3, 1.0, 0.5), 'lianas': (0.7, 0.3, 1.0), 'rocas': (0.25, 1.0, 0.45),
        'nucleo': (0.25, 1.0, 0.45), 'helecho': (0.3, 1.0, 0.5), 'planta': (0.3, 1.0, 0.5), 'hongo': (0.35, 1.0, 0.7)}

def con_niebla(m):
    nt = m.node_tree; out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]; src = out.inputs['Surface'].links[0].from_socket
    cam = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMath'); mr.operation = 'MULTIPLY'; mr.inputs[1].default_value = -DENS
    ex = nt.nodes.new('ShaderNodeMath'); ex.operation = 'EXPONENT'; inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    nt.links.new(cam.outputs['View Distance'], mr.inputs[0]); nt.links.new(mr.outputs[0], ex.inputs[0]); nt.links.new(ex.outputs[0], inv.inputs[1])
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*NIEBLA, 1); em.inputs['Strength'].default_value = 1.0
    mx = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(inv.outputs[0], mx.inputs['Fac']); nt.links.new(src, mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs['Surface'])

def mat_grupo(nombre, glow, rough=0.6, metal=0.0, doble=False, estr=5.0):
    m = bpy.data.materials.new(nombre); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def at(nm, out='Fac'):
        n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_type = 'GEOMETRY'; n.attribute_name = nm; return n.outputs[out]
    nt.links.new(at('C', 'Color'), b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = estr * (0.45 if nombre == 'm_trazas' else 1.0)
    nt.links.new(at('E'), mul.inputs[0]); nt.links.new(mul.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = (*glow, 1)
    if doble: b.inputs['Subsurface Weight'].default_value = 0.0
    con_niebla(m); return m

PROPS = {'suelo': (0.85, 0.0), 'trazas': (0.4, 0.0), 'troncos': (0.42, 0.55), 'hojas': (0.5, 0.0), 'lianas': (0.45, 0.2), 'rocas': (0.18, 0.4), 'nucleo': (0.3, 0.0)}
for f in sorted(glob.glob(f'{SEL}/g_*.npz')):
    k = os.path.basename(f)[2:-4]; z = np.load(f)
    o = mesh_obj(k, z['V'], z['T'], {'C': z['C'], 'E': z['E']}, smooth=k not in ('rocas',))
    o.data.materials.append(mat_grupo('m_' + k, GLOW[k], *PROPS[k], estr=float(env('EMIS_SELVA', 4.0))))
for f in sorted(glob.glob(f'{SEL}/p_*.npz')):
    k = os.path.basename(f)[2:-4]; z = np.load(f); base = k.split('_')[0]
    me = mesh_obj('proto_' + k, z['V'], z['T'], {'C': z['C'], 'E': z['E']}).data
    me.materials.append(mat_grupo('m_' + k, GLOW[base], 0.55, estr=float(env('EMIS_SELVA', 4.0)) * (1.6 if base == 'hongo' else 1)))
    bpy.data.objects.remove(bpy.data.objects['proto_' + k])
    for M in z['M']:
        o = bpy.data.objects.new(k, me); S.collection.objects.link(o)
        o.matrix_world = Matrix(((M[0], M[1], M[2], M[9]), (M[3], M[4], M[5], M[10]), (M[6], M[7], M[8], M[11]), (0, 0, 0, 1)))
# la serpiente enroscada en el nido (mm → m: 0,004)
ESC = 0.006
ctrl = [[300, -640], [300, -560], [320, -450]] + [[560 * math.cos(a), 560 * math.sin(a)] for a in np.radians(np.arange(-50, 230, 22))]
P = camino(ctrl, alto_cuello=float(env('CUELLO', 260)))
def _alt(x, y):                                                           # misma fórmula del terreno que d1_selva.py
    r = np.hypot(x, y); s_ = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    h = (0.45 * np.sin(0.23 * x + 0.4) * np.cos(0.19 * y - 0.7) + 0.3 * np.sin(0.13 * x - 0.11 * y + 1.3) + 0.18 * np.sin(0.41 * x + 0.37 * y)) * s_(3, 14, r)
    return h - 0.25 * (1 - s_(0, 6, r)) + 1.6 * s_(24, 42, r)
P[:, 2] += _alt(P[:, 0] * ESC, P[:, 1] * ESC) / ESC                      # el vientre apoya en el terreno
objs, M = serpiente(P, f'{HERE}/partes', f'{HERE}/cuerpo_p', f'{HERE}/tex', emis=float(env('EMIS', 4.0)), boca=float(env('BOCA', 0)))
for o in objs:                                                            # se arma en mm y se lleva a metros
    o.matrix_world = Matrix.Scale(ESC, 4)
    for m in o.data.materials: con_niebla(m)
# luz: luna fría desde arriba + relleno verde del nido
sun = bpy.data.lights.new('luna', 'SUN'); sun.energy = float(env('LUNA', 0.6)); sun.color = (0.55, 0.8, 1.0); sun.angle = math.radians(4)
so = bpy.data.objects.new('luna', sun); S.collection.objects.link(so); so.rotation_euler = (math.radians(35), math.radians(-20), math.radians(30))
for p, e, c in (((0, 0, 1.2), 900, (0.3, 1.0, 0.5)), ((-2.5, 1.5, 3.0), 500, (0.7, 0.4, 1.0)), ((-1.5, -7, 3), 700, (1.0, 0.95, 0.9))):
    d = bpy.data.lights.new('p', 'POINT'); d.energy = e * float(env('LUZ', 1.0)); d.color = c; d.shadow_soft_size = 0.6
    o = bpy.data.objects.new('p', d); o.location = p; S.collection.objects.link(o)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (*NIEBLA, 1)
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co; cd.clip_end = 500; cd.clip_start = 0.05
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.cycles.max_bounces = 4; S.cycles.diffuse_bounces = 2; S.cycles.glossy_bounces = 2; S.cycles.transmission_bounces = 2
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.4))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 0.5625)))
VIS = {'serpiente': ((3.2, -11.5, 1.5), (1.4, -3.0, 1.35), 34), 'cerca': ((3.4, -8.6, 1.05), (1.55, -3.35, 1.45), 42), 'dominio': ((-6, -21, 6.5), (0, 0, 2.0), 24), 'suelo': ((2.5, -5.5, 0.5), (0, -1.5, 0.8), 22),
       'vertical': ((2.6, -10.5, 1.2), (1.4, -3.0, 1.7), 28)}
for v in VIEWS:
    loc, tgt, lens = VIS[v]; co.location = loc; cd.lens = lens
    co.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cd.dof.use_dof = True; cd.dof.focus_distance = (Vector(tgt) - Vector(loc)).length; cd.dof.aperture_fstop = float(env('FSTOP', 2.8))
    if v == 'vertical': S.render.resolution_y = int(RES * 16 / 9)
    if v == 'vertical' and RES > 1100: S.render.resolution_x, S.render.resolution_y = 1080, 1920
    S.render.filepath = f'{PRE}_{v}.png'; bpy.ops.render.render(write_still=True); print('render', v, flush=True)
print('OK')
