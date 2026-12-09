"""GENOS · 16: fotos y animación de la mano completa (Cycles). El mismo estudio del meñique (g13) llevado a la escala
de la mano: HDRI sólo en reflejos, llave fría, recortes azul y ámbar, piso negro brillante, lente larga con
profundidad de campo física.
uso: python g16_mano_render.py ESCENA.blend PREFIJO MUESTRAS ANCHO VISTAS
vistas: heroe, dorso, palma, pulgar, cubital, frente, muneca, emisor, nudillos, puno · anim (cuadros PREFIJO_0000.png…)
env: MODO=final|arcilla|alambre · DESPIECE=k · POSE=abierta|relajada|puno|senala|garra · ASPECTO · EXPO · F · LUZ · PISO"""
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
M = {o.name: o for o in bpy.data.objects}
ESP = float(S.get('espejo', 1.0))                     # la mano es izquierda (pulgar en +x): vistas, luces y abducción se reflejan
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g_cables

# ---------------- poses: (mcp, pip, dip, abd) por dedo; abd relativa a la de reposo ----------------
DEDOS = ['i_', 'm_', 'a_', 'e_', 'p_']
ABD0 = {'i_': 7, 'm_': 1, 'a_': -4, 'e_': -10, 'p_': 6}
POSES = {
    'abierta': {'i_': (6, 10, 6, 0), 'm_': (6, 10, 6, 0), 'a_': (6, 10, 6, 0), 'e_': (6, 10, 6, 0), 'p_': (8, 14, 10, 0)},
    'extendida': {'i_': (0, 2, 2, 3), 'm_': (0, 2, 2, 0), 'a_': (0, 2, 2, -3), 'e_': (0, 2, 2, -6), 'p_': (0, 6, 4, 8)},
    'relajada': {'i_': (14, 24, 14, -2), 'm_': (18, 30, 18, 0), 'a_': (22, 36, 20, 2), 'e_': (28, 42, 24, 4), 'p_': (16, 22, 16, -4)},
    'puno': {'i_': (82, 96, 62, -5), 'm_': (84, 98, 62, -1), 'a_': (86, 98, 62, 3), 'e_': (88, 96, 60, 8), 'p_': (40, 46, 44, -14)},
    'senala': {'i_': (2, 4, 2, -3), 'm_': (84, 98, 62, -1), 'a_': (86, 98, 62, 3), 'e_': (88, 96, 60, 8), 'p_': (36, 42, 40, -12)},
    'garra': {'i_': (12, 70, 50, 2), 'm_': (12, 72, 52, 0), 'a_': (14, 72, 52, -2), 'e_': (16, 72, 52, -3), 'p_': (20, 40, 34, 4)},
}
def poner(p):
    for d in DEDOS:
        mcp, pip, dip, abd = p[d]
        M[d + 'yugo'].rotation_euler = (0, 0, rad(ESP * (ABD0[d] + abd))); M[d + 'p1'].rotation_euler = (rad(-mcp), 0, 0)
        M[d + 'p2'].rotation_euler = (rad(-pip), 0, 0); M[d + 'p3'].rotation_euler = (rad(-dip), 0, 0)
def mezcla(a, b, f): return {d: tuple(x + (y - x) * f for x, y in zip(a[d], b[d])) for d in DEDOS}
poner(POSES[env('POSE', 'abierta')])
g_cables.rehacer_todos(S)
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

PISO = float(env('PISO', -60))
bpy.ops.mesh.primitive_plane_add(size=12000, location=(0, 0, PISO))
piso = bpy.context.object; pm = bpy.data.materials.new('piso'); pm.use_nodes = True; pb = pm.node_tree.nodes['Principled BSDF']
pb.inputs['Base Color'].default_value = (0.006, 0.006, 0.007, 1); piso.data.materials.append(pm)
pt = pm.node_tree; tco = pt.nodes.new('ShaderNodeTexCoord'); ln = pt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
mr = pt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 250; mr.inputs['From Max'].default_value = 1400
mr.inputs['To Min'].default_value = 0.2; mr.inputs['To Max'].default_value = 0.62                     # lejos el piso se vuelve satinado:
pt.links.new(tco.outputs['Object'], ln.inputs[0]); pt.links.new(ln.outputs['Value'], mr.inputs['Value'])   # sin rectángulos nítidos de luz
pt.links.new(mr.outputs['Result'], pb.inputs['Roughness'])

def area(nombre, loc, size, energia, color, tgt=(0, -30, 0), forma='RECTANGLE', sy=None):
    d = bpy.data.lights.new(nombre, 'AREA'); d.shape = forma; d.size = size; d.size_y = sy or size; d.energy = energia; d.color = color
    loc = (ESP * loc[0], loc[1], loc[2]); tgt = (ESP * tgt[0], tgt[1], tgt[2])
    o = bpy.data.objects.new(nombre, d); S.collection.objects.link(o); o.location = loc; o.visible_camera = False
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0)); E = 2.4                                      # la mano es ~2,4 veces el meñique: todo se aleja
q = E * E                                                                # y la energía sube con el cuadrado
area('llave', (-160 * E, -80 * E, 230 * E), 180 * E, 9.0e5 * K * q, (0.9, 0.95, 1.0), sy=90 * E)
area('recorte_azul', (190 * E, 110 * E, 60 * E), 60 * E, 5.0e5 * K * q, (0.35, 0.6, 1.0), sy=260 * E)
area('recorte_ambar', (-170 * E, 150 * E, 90 * E), 40 * E, 2.6e5 * K * q, (1.0, 0.55, 0.2), sy=200 * E)
area('cenital', (0, 0, 320 * E), 260 * E, 2.0e5 * K * q, (0.8, 0.85, 1.0))
area('relleno_bajo', (60 * E, -220 * E, -10 * E), 120 * E, 6.0e4 * K * q, (0.5, 0.6, 0.8))
bajo = area('bajo', (-80 * E, -60 * E, -260 * E), 200 * E, 5.0e5 * K * q, (0.85, 0.9, 1.0))     # sólo para las vistas de la palma

cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co
cd.clip_start = 2; cd.clip_end = 40000; cd.sensor_width = 36
foco = bpy.data.objects.new('foco', None); S.collection.objects.link(foco)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.cycles.max_bounces = 8; S.cycles.glossy_bounces = 6; S.cycles.transmission_bounces = 8
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 0.5625)))

# vistas: azimut (0 = desde la punta de los dedos, +y; −90 = desde el pulgar, −x), elevación, objetivo, lente, distancia, foco
VIS = {
    'heroe': (-38, 28, (-4, -20, 0), 85, 720, (-20, 20, 8)),
    'dorso': (-8, 62, (0, -26, 0), 70, 820, (0, -20, 12)),
    'palma': (-30, -48, (-4, -30, -10), 70, 780, (0, -50, -18)),
    'pulgar': (-96, 10, (-10, -30, -4), 70, 820, (-50, -40, 0)),
    'cubital': (90, 10, (0, -30, -2), 70, 840, (40, -20, 0)),
    'frente': (4, 12, (0, -10, 0), 85, 800, (0, 60, 4)),
    'muneca': (150, 26, (0, -90, 0), 85, 520, (0, -110, 4)),
    'emisor': (-20, -60, (-2, -68, -20), 100, 300, (-2, -68, -20)),
    'nudillos': (-30, 34, (-10, -30, 6), 100, 360, (-12, -36, 8)),
    'puno': (-50, 20, (-6, -24, -4), 85, 640, (-20, 0, 6)),
}
def resplandor(path, kk=0.55):
    im = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
    luz = np.clip(im - 0.72, 0, 1) / 0.28; acc = np.zeros_like(im)
    for r, w in ((2, 0.5), (8, 0.35), (24, 0.2)):
        acc += np.asarray(Image.fromarray((luz * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * RES / 1000)), np.float32) / 255 * w
    Image.fromarray((np.clip(1 - (1 - im) * (1 - np.clip(acc * kk, 0, 1)), 0, 1) * 255).astype(np.uint8)).save(path)
def camara(az, el, tv, dist, lens):
    a, e = rad(ESP * az), rad(el); tv = Vector((ESP * tv[0], tv[1], tv[2])); cd.lens = lens
    co.location = tv + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (tv - co.location).to_track_quat('-Z', 'Y').to_euler()

emi = bpy.data.materials.get('luz_emisor'); emi = emi.node_tree.nodes['Principled BSDF'] if emi else None
F = float(env('F', 11))
if VISTAS == ['anim']:
    # despiece → ensamble (palma primero, después cada dedo, del meñique al pulgar) → ola de dedos → puño → abre.
    FPS = 24; N = int(env('CUADROS', 288)); DESDE = int(env('DESDE', 0)); K0 = float(env('K0', 2.2)); T_ENS = float(env('T_ENS', 6.0))
    HASTA = int(env('HASTA', N))
    piezas = [o for o in bpy.data.objects if 'montaje' in o]
    cables = [o for o in bpy.data.objects if 'ruta' in o]
    TURNO = {'palma': (0.0, 0.34), 'e_': (0.22, 0.52), 'a_': (0.30, 0.60), 'm_': (0.38, 0.68), 'i_': (0.46, 0.76), 'p_': (0.54, 0.86)}
    rng = np.random.default_rng(3); jit = {o.name: rng.uniform(-0.05, 0.05) for o in piezas}
    def s5(x): x = min(max(x, 0.0), 1.0); return x * x * x * (x * (x * 6 - 15) + 10)
    def ini_de(o):
        a, b = TURNO.get(o.get('dedo', 'palma'), (0.0, 0.34))
        return max(0.0, (a + (b - a) * o.get('orden', 0.5)) * (T_ENS - 0.7) + jit.get(o.name, 0))
    # coreografía de la mano (segundos desde el fin del ensamble)
    A, R, P = POSES['abierta'], POSES['relajada'], POSES['puno']
    def ola(t):
        p = {}
        for i, d in enumerate(['e_', 'a_', 'm_', 'i_']):
            f = s5((t - i * 0.16) / 0.3) * (1 - s5((t - i * 0.16 - 0.36) / 0.34))
            p[d] = tuple(x + (y - x) * f for x, y in zip(A[d], (70, 92, 58, 0)))
        p['p_'] = A['p_']; return p
    def coreo(t):
        if t < 0.3: return A
        if t < 1.75: return ola(t - 0.3)
        if t < 2.9: return mezcla(A, P, s5((t - 1.9) / 0.8))
        if t < 3.6: return P
        if t < 4.6: return mezcla(P, A, s5((t - 3.6) / 0.9))
        return A
    CAM = [(0.0, (-46, 30, 1120, -4, -34, 0, 60)), (T_ENS, (-38, 26, 760, -4, -22, 0, 80)), (T_ENS + 1.8, (-52, 18, 700, -4, -26, -4, 82)),
           (T_ENS + 3.4, (-64, 14, 620, -2, -42, -8, 84)), (T_ENS + 5.5, (-32, 22, 720, -4, -24, 0, 82)), (99, (-28, 24, 740, -4, -24, 0, 82))]
    def tramo(t, claves):
        for (t0, v0), (t1, v1) in zip(claves, claves[1:]):
            if t <= t1: f = s5((t - t0) / (t1 - t0)) if t1 > t0 else 1.0; return [a + (b - a) * f for a, b in zip(v0, v1)]
        return list(claves[-1][1])
    bajo.hide_render = True
    def encendido(t):                                           # el emisor arranca al cerrar el ensamble: dos parpadeos y queda
        x = t - (T_ENS - 0.35)
        if x < 0: return 0.0
        if x < 0.06 or 0.12 < x < 0.16: return 9.0
        if x < 0.3: return 0.4
        return float(env('EMISOR', 3.0)) * s5((x - 0.3) / 0.25)
    S.render.use_persistent_data = True; cd.dof.use_dof = F > 0; cd.dof.focus_object = foco; cd.dof.aperture_fstop = F if F > 0 else 11
    for f in range(DESDE, min(N, HASTA)):
        t = f / FPS
        for o in piezas:
            o.delta_location = Vector(o['montaje']) * K0 * (1 - s5((t - ini_de(o)) / 0.42))
        for c in cables:
            a, b = TURNO.get(c.get('dedo', 'palma'), (0.0, 0.34))
            ini = (a + (b - a) * c.get('orden', 0.65)) * (T_ENS - 0.7); c['crece'] = s5((t - ini) / 0.3); c.hide_render = c['crece'] < 0.01
        poner(coreo(t - T_ENS))
        if emi: emi.inputs['Emission Strength'].default_value = encendido(t)
        g_cables.rehacer_todos(S)
        az, el, dist, tx, ty, tz, lens = tramo(t, CAM); camara(az, el, (tx, ty, tz), dist, lens); foco.location = Vector((ESP * (tx - 10), ty + 22, tz + 6))
        S.render.filepath = os.path.abspath(f'{PRE}_{f:04d}.png'); bpy.ops.render.render(write_still=True); resplandor(S.render.filepath)
        print('cuadro', f, flush=True)
    VISTAS = []
for v in VISTAS:
    az, el, tgt, lens, dist, fo = VIS[v]
    if k: dist *= 1.0 + 0.3 * k
    camara(az, el, tgt, dist, lens)
    piso.hide_render = el < -5
    bajo.hide_render = el > -5
    if emi: emi.inputs['Emission Strength'].default_value = 14.0 if el < -5 else float(env('EMISOR', 3.0))   # desde arriba el charco de luz en el piso se ve como mancha
    foco.location = (ESP * fo[0], fo[1], fo[2]); cd.dof.use_dof = F > 0 and MODO == 'final'; cd.dof.focus_object = foco; cd.dof.aperture_fstop = F if F > 0 else 8
    S.render.filepath = os.path.abspath(f'{PRE}_{v}.png'); bpy.ops.render.render(write_still=True)
    if MODO == 'final': resplandor(S.render.filepath)
print('OK')
