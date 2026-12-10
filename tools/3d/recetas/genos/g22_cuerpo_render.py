"""GENOS · 22: fotos del cuerpo completo (Cycles): el estudio de g19 llevado a ~2 m, Genos colgado de sus mazos.
uso: python g22_cuerpo_render.py ESCENA.blend PREFIJO MUESTRAS ANCHO VISTAS
vistas: frente, tres4, perfil, espalda, cara, perfil_cara, pecho, nuca, heroe
env: MODO=final|arcilla|alambre · POSE=cuelga|ofrece|guardia|canon · DESPIECE=k · CABEZA=yaw,pitch (0,-6) · ASPECTO · EXPO · F · LUZ · EMISOR"""
import sys, os, math
import numpy as np, bpy
from mathutils import Vector
from PIL import Image, ImageFilter
BLEND, PRE, SAMP, RES, VISTAS = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5].split(',')
env = os.environ.get
bpy.ops.wm.open_mainfile(filepath=BLEND)
S = bpy.context.scene; rad = math.radians
MODO = env('MODO', 'final')
S.unit_settings.scale_length = 0.001
ESP = float(S.get('espejo', -1.0))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g_cables
def lado(sufijo_col):
    col = bpy.data.collections.get(sufijo_col); return {o.name.split('.')[0]: o for o in col.objects} if col else {}
LI, LD = lado('brazo_raiz_brazo_i'), lado('brazo_raiz_brazo_d')
M = {o.name: o for o in bpy.data.objects}

DEDOS = ['i_', 'm_', 'a_', 'e_', 'p_']
ABD0 = {'i_': 7, 'm_': 1, 'a_': -4, 'e_': -10, 'p_': 6}
MANO = {
    'abierta': {'i_': (6, 10, 6, 0), 'm_': (6, 10, 6, 0), 'a_': (6, 10, 6, 0), 'e_': (6, 10, 6, 0), 'p_': (8, 14, 10, 0)},
    'extendida': {'i_': (0, 2, 2, 3), 'm_': (0, 2, 2, 0), 'a_': (0, 2, 2, -3), 'e_': (0, 2, 2, -6), 'p_': (0, 6, 4, 8)},
    'relajada': {'i_': (14, 24, 14, -2), 'm_': (18, 30, 18, 0), 'a_': (22, 36, 20, 2), 'e_': (28, 42, 24, 4), 'p_': (16, 22, 16, -4)},
    'semi': {'i_': (36, 50, 30, -2), 'm_': (40, 56, 32, 0), 'a_': (44, 60, 34, 2), 'e_': (48, 64, 36, 4), 'p_': (22, 26, 18, -8)},
    'puno': {'i_': (82, 96, 62, -5), 'm_': (84, 98, 62, -1), 'a_': (86, 98, 62, 3), 'e_': (88, 96, 60, 8), 'p_': (40, 46, 44, -14)},
}
POSES = {   # (brazo izquierdo, brazo derecho): hombro_x, húmero, codo, pronación, muñeca x, muñeca z, mano
    'cuelga': ((-86, 0, 22, -84, 6, 0, 'semi'), (-86, 0, 22, -84, 6, 0, 'semi')),
    'ofrece': ((-68, -6, 84, 180, -14, 0, 'relajada'), (-68, -6, 84, 180, -14, 0, 'relajada')),
    'guardia': ((-66, 0, 104, -84, 8, 0, 'puno'), (-74, 0, 96, -84, 6, 0, 'puno')),
    'canon': ((-80, 0, 24, -80, 0, 0, 'semi'), (-8, 0, 8, 0, 78, 0, 'extendida')),
}
def poner_brazo(L, v):
    hx, hb, co, an, mx, mz, mano = v
    L['hombro_x'].rotation_euler = (rad(hx), 0, 0); L['brazo'].rotation_euler = (0, rad(hb), 0); L['codo'].rotation_euler = (rad(co), 0, 0)
    L['antebrazo'].rotation_euler = (0, rad(an), 0); L['muneca_x'].rotation_euler = (rad(mx), 0, 0); L['muneca_z'].rotation_euler = (0, 0, rad(mz))
    p = MANO[mano] if isinstance(mano, str) else mano
    for d in DEDOS:
        mcp, pip, dip, abd = p[d]
        L[d + 'yugo'].rotation_euler = (0, 0, rad(ESP * (ABD0[d] + abd))); L[d + 'p1'].rotation_euler = (rad(-mcp), 0, 0)
        L[d + 'p2'].rotation_euler = (rad(-pip), 0, 0); L[d + 'p3'].rotation_euler = (rad(-dip), 0, 0)
POSE = env('POSE', 'cuelga')
poner_brazo(LI, POSES[POSE][0]); poner_brazo(LD, POSES[POSE][1])
yaw, pitch = [float(v) for v in env('CABEZA', '0,-6').split(',')]
M['cabeza'].rotation_euler = (rad(pitch), 0, rad(yaw))
bpy.context.view_layer.update(); g_cables.rehacer_todos(S)
k = float(env('DESPIECE', 0))
if k:
    for o in bpy.data.objects:
        if 'montaje' in o: o.delta_location = Vector(o['montaje']) * k

if MODO in ('arcilla', 'alambre'):
    m = bpy.data.materials.new('arcilla'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.42, 0.42, 0.44, 1); b.inputs['Roughness'].default_value = 0.5
    if MODO == 'alambre':
        w = nt.nodes.new('ShaderNodeWireframe'); w.use_pixel_size = True; w.inputs['Size'].default_value = 0.5
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (0.42, 0.42, 0.44, 1); mx.inputs['B'].default_value = (0.02, 0.05, 0.09, 1)
        nt.links.new(w.outputs['Fac'], mx.inputs['Factor']); nt.links.new(mx.outputs['Result'], b.inputs['Base Color'])
    S.view_layers[0].material_override = m

W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; nt = W.node_tree
bg = nt.nodes['Background']; et = nt.nodes.new('ShaderNodeTexEnvironment')
et.image = bpy.data.images.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights', 'world', env('HDRI', 'studio.exr')))
mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value = (0, 0, rad(float(env('HDRI_ROT', 140))))
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], et.inputs['Vector']); nt.links.new(et.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = float(env('HDRI_K', 0.35))
lp = nt.nodes.new('ShaderNodeLightPath'); fondo = nt.nodes.new('ShaderNodeBackground'); fondo.inputs['Color'].default_value = (0.004, 0.005, 0.007, 1)
mix = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
nt.links.new(bg.outputs['Background'], mix.inputs[1]); nt.links.new(fondo.outputs['Background'], mix.inputs[2]); nt.links.new(mix.outputs['Shader'], nt.nodes['World Output'].inputs['Surface'])

C0 = Vector((0, 0, -480))
def area(nombre, loc, size, energia, color, tgt=C0, sy=None):
    d = bpy.data.lights.new(nombre, 'AREA'); d.shape = 'RECTANGLE'; d.size = size; d.size_y = sy or size; d.energy = energia; d.color = color
    o = bpy.data.objects.new(nombre, d); S.collection.objects.link(o); o.location = loc; o.visible_camera = False
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0)); E = 8.0; q = E * E
def rel(x, y, z): return tuple(C0 + Vector((x, y, z)) * E)
area('llave', rel(-150, 230, 200), 180 * E, 9.0e5 * K * q, (0.9, 0.95, 1.0), sy=90 * E)
area('recorte_azul', rel(200, -160, 80), 60 * E, 6.0e5 * K * q, (0.35, 0.6, 1.0), sy=260 * E)
area('recorte_ambar', rel(-200, -140, 60), 40 * E, 3.6e5 * K * q, (1.0, 0.5, 0.18), sy=220 * E)
area('cenital', rel(0, 20, 320), 260 * E, 1.4e5 * K * q, (0.8, 0.85, 1.0))
area('relleno', rel(80, 240, -60), 140 * E, 6.0e4 * K * q, (0.5, 0.6, 0.8))
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co
cd.clip_start = 5; cd.clip_end = 90000; cd.sensor_width = 36
foco = bpy.data.objects.new('foco', None); S.collection.objects.link(foco)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.cycles.max_bounces = 8; S.cycles.glossy_bounces = 6; S.cycles.transmission_bounces = 8
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 0.5625)))
emi = bpy.data.materials.get('luz_emisor'); emi = emi.node_tree.nodes['Principled BSDF'] if emi else None
if emi: emi.inputs['Emission Strength'].default_value = float(env('EMISOR', 14.0))

def p(n, q_=(0, 0, 0)): return M[n].matrix_world @ Vector(q_)
VIS = {   # azimut (0 = de frente, +y; 90 = desde su derecha, +x), elevación, objetivo, lente, distancia, foco
    'frente': (0, 4, lambda: Vector((0, 0, -410)), 50, 3300, lambda: Vector((0, 130, -440))),
    'tres4': (-34, 8, lambda: Vector((0, 0, -400)), 50, 3200, lambda: Vector((0, 120, -410))),
    'perfil': (-90, 3, lambda: Vector((0, 0, -420)), 50, 3400, lambda: Vector((0, 0, -420))),
    'espalda': (180, 10, lambda: Vector((0, 0, -400)), 50, 3200, lambda: Vector((0, -110, -380))),
    'heroe': (-24, -8, lambda: Vector((0, 0, -330)), 40, 2600, lambda: Vector((0, 60, -110))),
    'cara': (-22, 4, lambda: p('cabeza', (0, 110, 210)), 85, 980, lambda: p('cabeza', (0, 150, 215))),
    'perfil_cara': (-70, 6, lambda: p('cabeza', (-20, 60, 215)), 85, 1050, lambda: p('cabeza', (-80, 90, 220))),
    'pecho': (-14, 6, lambda: Vector((0, 100, -470)), 70, 1300, lambda: Vector((0, 170, -470))),
    'nuca': (160, 20, lambda: p('cabeza', (0, -20, 200)), 70, 1300, lambda: p('cabeza', (0, -120, 200))),
}
def resplandor(path, kk=0.55):
    im = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
    luz = np.clip(im - 0.72, 0, 1) / 0.28; acc = np.zeros_like(im)
    for r, w in ((2, 0.5), (8, 0.35), (24, 0.2)):
        acc += np.asarray(Image.fromarray((luz * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * RES / 1000)), np.float32) / 255 * w
    Image.fromarray((np.clip(1 - (1 - im) * (1 - np.clip(acc * kk, 0, 1)), 0, 1) * 255).astype(np.uint8)).save(path)
def camara(az, el, tv, dist, lens):
    a, e = rad(az), rad(el); tv = Vector(tv); cd.lens = lens
    co.location = tv + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (tv - co.location).to_track_quat('-Z', 'Y').to_euler()
F = float(env('F', 11))
for v in VISTAS:
    az, el, tgt, lens, dist, fo = VIS[v]
    if k: dist *= 1.0 + 0.2 * k
    camara(az, el, tgt(), dist, lens)
    foco.location = fo(); cd.dof.use_dof = F > 0 and MODO == 'final'; cd.dof.focus_object = foco; cd.dof.aperture_fstop = F if F > 0 else 8
    S.render.filepath = os.path.abspath(f'{PRE}_{v}.png'); bpy.ops.render.render(write_still=True)
    if MODO == 'final': resplandor(S.render.filepath)
print('OK')
