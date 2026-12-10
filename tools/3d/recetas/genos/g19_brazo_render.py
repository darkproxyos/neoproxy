"""GENOS · 19: fotos del brazo completo en su banco de pruebas (Cycles). El estudio de g13/g16 llevado a la escala del
brazo (~1,2 m): HDRI sólo en reflejos, llave fría, recortes azul y ámbar, piso negro que se vuelve satinado lejos,
lente con profundidad de campo física (1 unidad = 1 mm).
uso: python g19_brazo_render.py ESCENA.blend PREFIJO MUESTRAS ANCHO VISTAS
vistas: heroe, lateral, frente, hombro, codo, antebrazo, muneca, mano, banco, contra · anim
env: MODO=final|arcilla|alambre · POSE=guardia|canon|reposo|recto · DESPIECE=k · ASPECTO · EXPO · F · LUZ · EMISOR"""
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
ESP = float(S.get('espejo', 1.0))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g_cables

# ---------------- poses ----------------
DEDOS = ['i_', 'm_', 'a_', 'e_', 'p_']
ABD0 = {'i_': 7, 'm_': 1, 'a_': -4, 'e_': -10, 'p_': 6}
MANO = {
    'abierta': {'i_': (6, 10, 6, 0), 'm_': (6, 10, 6, 0), 'a_': (6, 10, 6, 0), 'e_': (6, 10, 6, 0), 'p_': (8, 14, 10, 0)},
    'extendida': {'i_': (0, 2, 2, 3), 'm_': (0, 2, 2, 0), 'a_': (0, 2, 2, -3), 'e_': (0, 2, 2, -6), 'p_': (0, 6, 4, 8)},
    'relajada': {'i_': (14, 24, 14, -2), 'm_': (18, 30, 18, 0), 'a_': (22, 36, 20, 2), 'e_': (28, 42, 24, 4), 'p_': (16, 22, 16, -4)},
    'puno': {'i_': (82, 96, 62, -5), 'm_': (84, 98, 62, -1), 'a_': (86, 98, 62, 3), 'e_': (88, 96, 60, 8), 'p_': (40, 46, 44, -14)},
}
BRAZO = {  # hombro_x, rotación del húmero, codo, pronación, muñeca x, muñeca z, mano
    'reposo': (-84, 0, 14, -70, 0, 0, 'relajada'),
    'guardia': (-70, 0, 102, -84, 8, 0, 'puno'),
    'canon': (-6, 0, 6, 0, 78, 0, 'extendida'),
    'recto': (0, 0, 0, 0, 0, 0, 'abierta'),
}
def poner_mano(p):
    for d in DEDOS:
        mcp, pip, dip, abd = p[d]
        M[d + 'yugo'].rotation_euler = (0, 0, rad(ESP * (ABD0[d] + abd))); M[d + 'p1'].rotation_euler = (rad(-mcp), 0, 0)
        M[d + 'p2'].rotation_euler = (rad(-pip), 0, 0); M[d + 'p3'].rotation_euler = (rad(-dip), 0, 0)
def poner(v):
    hx, hb, co, an, mx, mz, mano = v
    M['hombro_x'].rotation_euler = (rad(hx), 0, 0); M['brazo'].rotation_euler = (0, rad(hb), 0)
    M['codo'].rotation_euler = (rad(co), 0, 0); M['antebrazo'].rotation_euler = (0, rad(an), 0)
    M['muneca_x'].rotation_euler = (rad(mx), 0, 0); M['muneca_z'].rotation_euler = (0, 0, rad(mz))
    poner_mano(MANO[mano] if isinstance(mano, str) else mano)
POSE = env('POSE', 'guardia')
poner(BRAZO[POSE])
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

bpy.ops.mesh.primitive_plane_add(size=30000, location=(0, 0, -0.5))
piso = bpy.context.object; pm = bpy.data.materials.new('piso'); pm.use_nodes = True; pb = pm.node_tree.nodes['Principled BSDF']
pb.inputs['Base Color'].default_value = (0.006, 0.006, 0.007, 1); piso.data.materials.append(pm)
pt = pm.node_tree; tco = pt.nodes.new('ShaderNodeTexCoord'); ln = pt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
mr = pt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 900; mr.inputs['From Max'].default_value = 4500
mr.inputs['To Min'].default_value = 0.32; mr.inputs['To Max'].default_value = 0.7
pt.links.new(tco.outputs['Object'], ln.inputs[0]); pt.links.new(ln.outputs['Value'], mr.inputs['Value']); pt.links.new(mr.outputs['Result'], pb.inputs['Roughness'])

C0 = Vector((0, 180, 420))                                                 # centro del brazo en guardia
def area(nombre, loc, size, energia, color, tgt=C0, sy=None):
    d = bpy.data.lights.new(nombre, 'AREA'); d.shape = 'RECTANGLE'; d.size = size; d.size_y = sy or size; d.energy = energia; d.color = color
    o = bpy.data.objects.new(nombre, d); S.collection.objects.link(o); o.location = loc; o.visible_camera = False
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0)); E = 5.0; q = E * E
def rel(x, y, z): return tuple(C0 + Vector((x, y, z)) * E)
area('llave', rel(-160, 80, 230), 180 * E, 9.0e5 * K * q, (0.9, 0.95, 1.0), sy=90 * E)              # arriba, del lado de afuera
area('recorte_azul', rel(170, -170, 60), 60 * E, 6.0e5 * K * q, (0.35, 0.6, 1.0), sy=260 * E)        # atrás, del lado del banco
area('recorte_ambar', rel(-190, -120, 40), 40 * E, 3.2e5 * K * q, (1.0, 0.5, 0.18), sy=200 * E)      # atrás, de afuera
area('cenital', rel(0, 20, 320), 260 * E, 1.6e5 * K * q, (0.8, 0.85, 1.0))
area('relleno', rel(-60, 240, -10), 140 * E, 5.0e4 * K * q, (0.5, 0.6, 0.8))
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co
cd.clip_start = 5; cd.clip_end = 60000; cd.sensor_width = 36
foco = bpy.data.objects.new('foco', None); S.collection.objects.link(foco)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.cycles.max_bounces = 8; S.cycles.glossy_bounces = 6; S.cycles.transmission_bounces = 8
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 0.5625)))
emi = bpy.data.materials.get('luz_emisor'); emi = emi.node_tree.nodes['Principled BSDF'] if emi else None
if emi: emi.inputs['Emission Strength'].default_value = float(env('EMISOR', 60.0 if POSE == 'canon' else 4.0))
if POSE == 'canon':                                                        # el cañón cargado: luz ámbar delante de la palma
    bpy.context.view_layer.update()
    pl = bpy.data.lights.new('carga', 'POINT'); pl.energy = float(env('CARGA', 4.0e5)); pl.color = (1.0, 0.45, 0.1); pl.shadow_soft_size = 30
    po = bpy.data.objects.new('carga', pl); S.collection.objects.link(po); po.location = M['mano'].matrix_world @ Vector((0, -68, -60))

# vistas: azimut (0 = desde +y, delante; −90 = desde −x, el lado de afuera), elevación, objetivo, lente, distancia, foco
def marco(n, p=(0, 0, 0)): return M[n].matrix_world @ Vector(p)
VIS = {
    'heroe': (-52, 14, lambda: (marco('codo') + marco('muneca_x')) / 2 + Vector((0, -10, 60)), 45, 1250, lambda: marco('muneca_x')),
    'canon': (-22, 4, lambda: marco('mano', (0, -20, 0)) + Vector((0, -180, 0)), 50, 1100, lambda: marco('mano', (0, -60, -20))),
    'lateral': (-90, 4, lambda: Vector((-20, 170, 400)), 45, 2700, lambda: marco('codo')),
    'frente': (-8, 6, lambda: Vector((-20, 200, 420)), 50, 2600, lambda: marco('mano', (0, -20, 0))),
    'contra': (-150, 14, lambda: Vector((0, 150, 430)), 45, 2600, lambda: marco('hombro')),
    'hombro': (-58, 18, lambda: marco('hombro', (-60, 0, 30)), 70, 1150, lambda: marco('hombro', (-110, 0, 40))),
    'codo': (-118, 6, lambda: marco('codo', (-20, 0, 0)), 70, 900, lambda: marco('codo', (-60, 0, 0))),
    'antebrazo': (-48, 32, lambda: marco('antebrazo', (0, 160, 20)), 70, 950, lambda: marco('antebrazo', (0, 120, 40))),
    'muneca': (-62, -10, lambda: marco('muneca_x'), 85, 620, lambda: marco('muneca_x')),
    'mano': (-30, 14, lambda: marco('mano', (0, -40, 0)), 85, 800, lambda: marco('mano', (0, -20, 10))),
    'banco': (-40, 18, lambda: Vector((120, 100, 380)), 35, 3300, lambda: marco('hombro')),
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
bpy.context.view_layer.update()
if VISTAS == ['anim']:
    # 12 s: se arma por secciones (banco, hombro, brazo, codo, antebrazo, muñeca, palma y dedos) en guardia → golpe
    # → vuelve a la guardia → abre la mano, la palma al frente, el emisor carga y dispara un destello.
    import json
    FPS = 24; N = int(env('CUADROS', 288)); DESDE = int(env('DESDE', 0)); HASTA = int(env('HASTA', N)); K0 = float(env('K0', 1.8)); T_ENS = 6.0
    piezas = [o for o in bpy.data.objects if 'montaje' in o]; cables = [o for o in bpy.data.objects if 'ruta' in o]
    TURNO = {'banco': (0.0, 0.16), 'hombro': (0.1, 0.36), 'hombro_x': (0.1, 0.36), 'brazo': (0.28, 0.52), 'codo': (0.42, 0.62), 'antebrazo': (0.52, 0.74),
             'muneca': (0.64, 0.8), 'palma': (0.72, 0.9), 'e_': (0.78, 0.92), 'a_': (0.8, 0.94), 'm_': (0.82, 0.96), 'i_': (0.84, 0.98), 'p_': (0.86, 1.0)}
    rng = np.random.default_rng(3); jit = {o.name: rng.uniform(-0.04, 0.04) for o in piezas}
    def s5(x): x = min(max(x, 0.0), 1.0); return x * x * x * (x * (x * 6 - 15) + 10)
    def ini_de(o):
        a, b = TURNO.get(o.get('dedo', 'brazo'), (0.28, 0.52))
        return max(0.0, (a + (b - a) * o.get('orden', 0.5)) * (T_ENS - 0.6) + jit.get(o.name, 0))
    G_, GOLPE, C_ = BRAZO['guardia'], (-6, 0, 8, -90, 0, 0, 'puno'), BRAZO['canon']
    def mezcla(a, b, f):
        ma = MANO[a[6]] if isinstance(a[6], str) else a[6]; mb = MANO[b[6]] if isinstance(b[6], str) else b[6]
        return tuple(x + (y - x) * f for x, y in zip(a[:6], b[:6])) + ({d: tuple(x + (y - x) * f for x, y in zip(ma[d], mb[d])) for d in DEDOS},)
    T1 = T_ENS + 0.6                                                        # golpe: ida rápida, vuelta lenta
    def coreo(t):
        if t < T1: return mezcla(G_, G_, 0)
        if t < T1 + 0.32: return mezcla(G_, GOLPE, s5((t - T1) / 0.32) ** 0.7)
        if t < T1 + 0.75: return mezcla(GOLPE, GOLPE, 0)
        if t < T1 + 1.6: return mezcla(GOLPE, G_, s5((t - T1 - 0.75) / 0.85))
        if t < T1 + 2.0: return mezcla(G_, G_, 0)
        return mezcla(G_, C_, s5((t - T1 - 2.0) / 1.1))
    T_CARGA = T1 + 3.2                                                      # el emisor carga y dispara
    def carga(t):
        x = t - T_CARGA
        if x < 0: return 4.0, 0.0
        if x < 1.4: return 4.0 + 70 * x * x, 2.0e5 * x * x
        if x < 1.55: return 400.0, 3.0e6                                    # destello
        return 90.0, 4.0e5
    pl = bpy.data.lights.new('carga', 'POINT'); pl.color = (1.0, 0.45, 0.1); pl.shadow_soft_size = 30; po = bpy.data.objects.new('carga', pl); S.collection.objects.link(po)
    CAM = [(0.0, (-44, 22, 2700, -10, 120, 380, 40)), (T_ENS, (-52, 14, 1350, -10, 200, 360, 45)), (T1 - 0.2, (-40, 8, 1500, -10, 230, 400, 45)),
           (T1 + 0.4, (-30, 6, 1700, -10, 300, 460, 45)), (T1 + 2.0, (-28, 6, 1500, -10, 280, 460, 45)), (T_CARGA, (-20, 4, 1150, -20, 420, 600, 50)), (99, (-16, 3, 1000, -20, 440, 610, 52))]
    def tramo(t, claves):
        for (t0, v0), (t1, v1) in zip(claves, claves[1:]):
            if t <= t1: f = s5((t - t0) / (t1 - t0)) if t1 > t0 else 1.0; return [a + (b - a) * f for a, b in zip(v0, v1)]
        return list(claves[-1][1])
    linea = dict(fps=FPS, cuadros=N, t_ens=T_ENS, golpe=T1, vuelta=T1 + 0.75, canon=T1 + 2.0, carga=T_CARGA, destello=T_CARGA + 1.4,
                 llegadas=[[round(ini_de(o) + 0.42, 4), round((o.matrix_world.translation.x), 1), str(o.get('tipo', ''))] for o in piezas])
    json.dump(linea, open(os.path.abspath(PRE) + '_linea.json', 'w'), ensure_ascii=False)
    S.render.use_persistent_data = True; cd.dof.use_dof = F > 0; cd.dof.focus_object = foco; cd.dof.aperture_fstop = F if F > 0 else 11
    for f in range(DESDE, min(N, HASTA)):
        t = f / FPS
        for o in piezas: o.delta_location = Vector(o['montaje']) * K0 * (1 - s5((t - ini_de(o)) / 0.42))
        for c in cables:
            a, b = TURNO.get(c.get('dedo', 'brazo'), (0.28, 0.52)); ini = (a + (b - a) * c.get('orden', 0.65)) * (T_ENS - 0.6)
            c['crece'] = s5((t - ini) / 0.3); c.hide_render = c['crece'] < 0.01
        poner(coreo(t)); bpy.context.view_layer.update(); g_cables.rehacer_todos(S)
        k_e, k_l = carga(t)
        if emi: emi.inputs['Emission Strength'].default_value = k_e
        pl.energy = k_l; po.location = M['mano'].matrix_world @ Vector((0, -68, -60))
        az, el, dist, tx, ty, tz, lens = tramo(t, CAM); camara(az, el, (tx, ty, tz), dist, lens)
        foco.location = M['muneca_x'].matrix_world.translation if t > T_ENS else Vector((0, 200, 420))
        S.render.filepath = os.path.abspath(f'{PRE}_{f:04d}.png'); bpy.ops.render.render(write_still=True); resplandor(S.render.filepath)
        print('cuadro', f, flush=True)
    VISTAS = []
for v in VISTAS:
    if v == 'anim': continue
    az, el, tgt, lens, dist, fo = VIS[v]
    if k: dist *= 1.0 + 0.25 * k
    camara(az, el, tgt(), dist, lens)
    foco.location = fo(); cd.dof.use_dof = F > 0 and MODO == 'final'; cd.dof.focus_object = foco; cd.dof.aperture_fstop = F if F > 0 else 8
    S.render.filepath = os.path.abspath(f'{PRE}_{v}.png'); bpy.ops.render.render(write_still=True)
    if MODO == 'final': resplandor(S.render.filepath)
print('OK')
