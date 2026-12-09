"""GENOS · 13: fotos del meñique (Cycles). Estudio oscuro de producto: HDRI del estudio sólo en los reflejos, llave
suave fría, recortes azul y ámbar, piso negro brillante, lente macro con profundidad de campo.
uso: python g13_menique_render.py ESCENA.blend PREFIJO MUESTRAS ANCHO VISTAS
vistas: heroe, radial, cubital, palmar, arriba, pip, yema, base, flexion, frente · anim (cuadros PREFIJO_0000.png…)
env: MODO=final|arcilla|alambre · DESPIECE=k (separa cada pieza k veces su vector de montaje) · POSE=mcp,pip,dip,abd
     ASPECTO=alto/ancho · EXPO · F=f-stop (0 = sin desenfoque)"""
import sys, os, math
import numpy as np, bpy
from mathutils import Vector
from PIL import Image, ImageFilter
BLEND, PRE, SAMP, RES, VISTAS = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5].split(',')
env = os.environ.get
bpy.ops.wm.open_mainfile(filepath=BLEND)
S = bpy.context.scene; rad = math.radians
MODO = env('MODO', 'final')
S.unit_settings.scale_length = 0.001                    # 1 unidad = 1 mm: la profundidad de campo sale física
M = {o.name: o for o in bpy.data.objects}

# pose
mcp, pip, dip, abd = [float(x) for x in env('POSE', '10,22,14,0').split(',')]
M['yugo'].rotation_euler = (0, 0, rad(abd)); M['p1'].rotation_euler = (rad(-mcp), 0, 0)
M['p2'].rotation_euler = (rad(-pip), 0, 0); M['p3'].rotation_euler = (rad(-dip), 0, 0)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g_cables
g_cables.rehacer_todos(S)
# despiece: cada pieza sale por su dirección de montaje (en su marco)
k = float(env('DESPIECE', 0))
if k:
    for o in bpy.data.objects:
        if 'montaje' in o: o.delta_location = Vector(o['montaje']) * k

# materiales de arcilla / alambre
if MODO in ('arcilla', 'alambre'):
    m = bpy.data.materials.new('arcilla'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.42, 0.42, 0.44, 1); b.inputs['Roughness'].default_value = 0.5
    if MODO == 'alambre':
        w = nt.nodes.new('ShaderNodeWireframe'); w.use_pixel_size = True; w.inputs['Size'].default_value = 0.6
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (0.42, 0.42, 0.44, 1); mx.inputs['B'].default_value = (0.02, 0.05, 0.09, 1)
        nt.links.new(w.outputs['Fac'], mx.inputs['Factor']); nt.links.new(mx.outputs['Result'], b.inputs['Base Color'])
    S.view_layers[0].material_override = m

# mundo: HDRI de estudio para los reflejos, fondo casi negro para la cámara
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; nt = W.node_tree
bg = nt.nodes['Background']; et = nt.nodes.new('ShaderNodeTexEnvironment')
hdri = os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights', 'world', env('HDRI', 'studio.exr'))
et.image = bpy.data.images.load(hdri)
mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value = (0, 0, rad(float(env('HDRI_ROT', 140))))
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], et.inputs['Vector']); nt.links.new(et.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = float(env('HDRI_K', 0.35))
lp = nt.nodes.new('ShaderNodeLightPath'); fondo = nt.nodes.new('ShaderNodeBackground'); fondo.inputs['Color'].default_value = (0.004, 0.005, 0.007, 1)
mix = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
nt.links.new(bg.outputs['Background'], mix.inputs[1]); nt.links.new(fondo.outputs['Background'], mix.inputs[2]); nt.links.new(mix.outputs['Shader'], nt.nodes['World Output'].inputs['Surface'])

# piso negro brillante
bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, float(env('PISO', -16))))
piso = bpy.context.object; pm = bpy.data.materials.new('piso'); pm.use_nodes = True; pb = pm.node_tree.nodes['Principled BSDF']
pb.inputs['Base Color'].default_value = (0.006, 0.006, 0.007, 1); pb.inputs['Roughness'].default_value = 0.22; piso.data.materials.append(pm)

def area(nombre, loc, size, energia, color, tgt=(0, 10, 0), forma='RECTANGLE', sy=None):
    d = bpy.data.lights.new(nombre, 'AREA'); d.shape = forma; d.size = size; d.size_y = sy or size; d.energy = energia; d.color = color
    o = bpy.data.objects.new(nombre, d); S.collection.objects.link(o); o.location = loc; o.visible_camera = False
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0))
area('llave', (-160, -60, 230), 180, 9.0e5 * K, (0.9, 0.95, 1.0), sy=90)
area('recorte_azul', (190, 130, 60), 60, 5.0e5 * K, (0.35, 0.6, 1.0), forma='RECTANGLE', sy=260)
area('recorte_ambar', (-170, 170, 90), 40, 2.6e5 * K, (1.0, 0.55, 0.2), sy=200)
area('cenital', (0, 20, 320), 260, 2.0e5 * K, (0.8, 0.85, 1.0))
area('relleno_bajo', (60, -200, -10), 120, 6.0e4 * K, (0.5, 0.6, 0.8))

cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co
cd.clip_start = 1; cd.clip_end = 20000; cd.sensor_width = 36
foco = bpy.data.objects.new('foco', None); S.collection.objects.link(foco)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.cycles.max_bounces = 8; S.cycles.glossy_bounces = 6; S.cycles.transmission_bounces = 8
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 0.5625)))

# vistas: (azimut desde +y hacia +x, elevación, objetivo, lente mm, distancia, objeto de foco)
VIS = {   # azimut: 0 = desde la punta (+y), 90 = desde el lado radial (+x), 180 = desde atrás
    'heroe': (52, 22, (0, 26, -1), 85, 290, (6, 40, 3)),
    'radial': (92, 6, (0, 22, -2), 70, 330, (8, 22, 0)),
    'cubital': (-90, 8, (0, 22, -2), 70, 330, (-8, 22, 0)),
    'palmar': (40, -38, (0, 26, -4), 85, 300, (0, 34, -8)),
    'arriba': (20, 72, (0, 20, 0), 60, 380, (0, 20, 6)),
    'pip': (70, 18, (3, 38, 0), 100, 120, (7, 38, 0)),
    'yema': (40, 4, 'p3_pulpa', 100, 120, 'p3_pulpa'),
    'base': (122, 24, (4, -14, -2), 90, 180, (9, -14, 0)),
    'frente': (4, 8, (0, 30, -1), 85, 340, (0, 62, 0)),
    'flexion': (96, 4, (0, 20, -10), 60, 360, (8, 20, -6)),
}
def resplandor(path, k=0.55):
    im = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
    luz = np.clip(im - 0.72, 0, 1) / 0.28; acc = np.zeros_like(im)
    for r, w in ((2, 0.5), (8, 0.35), (24, 0.2)):
        acc += np.asarray(Image.fromarray((luz * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * RES / 1000)), np.float32) / 255 * w
    Image.fromarray((np.clip(1 - (1 - im) * (1 - np.clip(acc * k, 0, 1)), 0, 1) * 255).astype(np.uint8)).save(path)

F = float(env('F', 8))
if VISTAS == ['anim']:
    # despiece → ensamble por orden de montaje (cada pieza vuelve por su dirección de montaje) → flexión con los
    # actuadores y el tendón → vuelta a reposo. La cámara recorre de un plano abierto a uno lateral.
    FPS = 24; N = int(env('CUADROS', 192)); DESDE = int(env('DESDE', 0)); K0 = float(env('K0', 2.6)); T_ENS = 4.2
    piezas = [o for o in bpy.data.objects if 'montaje' in o]
    cables = [o for o in bpy.data.objects if 'ruta' in o]
    rng = np.random.default_rng(3); jit = {o.name: rng.uniform(-0.06, 0.06) for o in piezas}
    def s5(x): x = min(max(x, 0.0), 1.0); return x * x * x * (x * (x * 6 - 15) + 10)
    def tramo(t, claves):
        for (t0, v0), (t1, v1) in zip(claves, claves[1:]):
            if t <= t1: f = s5((t - t0) / (t1 - t0)) if t1 > t0 else 1.0; return [a + (b - a) * f for a, b in zip(v0, v1)]
        return list(claves[-1][1])
    POSE = [(0.0, (8, 16, 10, 0)), (T_ENS + 0.25, (8, 16, 10, 0)), (T_ENS + 1.35, (62, 92, 58, -4)), (T_ENS + 1.8, (62, 92, 58, -4)),
            (T_ENS + 2.8, (18, 30, 18, 5)), (T_ENS + 3.4, (10, 18, 12, 0)), (99, (10, 18, 12, 0))]
    CAM = [(0.0, (62, 24, 400, 0, 12, 2, 58)), (T_ENS, (44, 18, 275, 0, 24, -1, 76)), (T_ENS + 1.4, (92, 10, 310, 0, 8, -20, 76)), (T_ENS + 2.4, (98, 12, 290, 0, 12, -12, 76)), (99, (104, 12, 265, 0, 20, -5, 78))]
    S.render.use_persistent_data = True; cd.dof.use_dof = True; cd.dof.focus_object = foco; cd.dof.aperture_fstop = float(env('F', 11))
    for f in range(DESDE, N):
        t = f / FPS
        for o in piezas:
            ini = max(0.0, o.get('orden', 0.5) * (T_ENS - 0.6) + jit[o.name]); e = s5((t - ini) / 0.42)
            o.delta_location = Vector(o['montaje']) * K0 * (1 - e)
        for c in cables:
            ini = c.get('orden', 0.65) * (T_ENS - 0.6); c['crece'] = s5((t - ini) / 0.3)
            c.hide_render = c['crece'] < 0.01
        mcp, pip, dip, abd = tramo(t, POSE)
        M['yugo'].rotation_euler = (0, 0, rad(abd)); M['p1'].rotation_euler = (rad(-mcp), 0, 0)
        M['p2'].rotation_euler = (rad(-pip), 0, 0); M['p3'].rotation_euler = (rad(-dip), 0, 0)
        g_cables.rehacer_todos(S)
        az, el, dist, tx, ty, tz, lens = tramo(t, CAM)
        a, e_ = rad(az), rad(el); tv = Vector((tx, ty, tz)); cd.lens = lens
        co.location = tv + Vector((math.sin(a) * math.cos(e_), math.cos(a) * math.cos(e_), math.sin(e_))) * dist
        co.rotation_euler = (tv - co.location).to_track_quat('-Z', 'Y').to_euler(); foco.location = tv + Vector((4, 8, 2))
        piso.hide_render = False; piso.location.z = float(env('PISO_ANIM', -78))
        S.render.filepath = os.path.abspath(f'{PRE}_{f:04d}.png'); bpy.ops.render.render(write_still=True); resplandor(S.render.filepath)
        print('cuadro', f, flush=True)
    VISTAS = []
for v in VISTAS:
    az, el, tgt, lens, dist, fo = VIS[v]
    if k: dist *= 1.0 + 0.45 * k                                                           # el despiece ocupa más
    centro = lambda n: sum((M[n].matrix_world @ Vector(c) for c in M[n].bound_box), Vector()) / 8
    if isinstance(tgt, str): tgt = centro(tgt) + Vector((0, -4, 0))
    if isinstance(fo, str): fo = centro(fo)
    a, e = rad(az), rad(el); t = Vector(tgt); cd.lens = lens
    co.location = t + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    piso.hide_render = el < -5
    foco.location = fo; cd.dof.use_dof = F > 0 and MODO == 'final'; cd.dof.focus_object = foco; cd.dof.aperture_fstop = F if F > 0 else 8
    S.render.filepath = os.path.abspath(f'{PRE}_{v}.png'); bpy.ops.render.render(write_still=True)
    if MODO == 'final': resplandor(S.render.filepath)
print('OK')
