"""GENOS v3 · 8: render de prueba del cyborg mecánico (grupos m_*.npz de g7, tornillos instanciados y, si se pasan,
las piezas de g2: núcleo, compuertas, brasa, ojos).
uso: python g8_render.py CARPETA_g7 PREFIJO MUESTRAS ANCHO VISTAS [CARPETA_g2]
vistas: frente, tres4, perfil, espalda, pecho, abdomen, cara, mano · con cuarto: afiche, cuarto, techo
env: EXPO · ARCILLA=1 · EXPLOTA=k (separa las piezas k mm desde su centro, para ver el despiece)
     CUARTO=carpeta de g9 (el cuarto se pasa a mm del cuerpo: Genos queda en el origen, como en el resto de las vistas)"""
import sys, os, math, glob
import numpy as np, bpy
from mathutils import Vector
from PIL import Image, ImageFilter
DIR, PRE, SAMP, RES, VIEWS = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5].split(',')
G2 = sys.argv[6] if len(sys.argv) > 6 else None
env = os.environ.get
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S = bpy.context.scene
EXPL = float(env('EXPLOTA', 0))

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

def material(name, emis=5.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def at(nm, out='Fac'):
        n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_type = 'GEOMETRY'; n.attribute_name = nm; return n.outputs[out]
    if env('ARCILLA'): b.inputs['Base Color'].default_value = (0.4, 0.4, 0.42, 1); b.inputs['Roughness'].default_value = 0.55; return m
    c = at('C', 'Color'); nt.links.new(c, b.inputs['Base Color']); nt.links.new(c, b.inputs['Emission Color'])
    nt.links.new(at('MT'), b.inputs['Metallic']); nt.links.new(at('R'), b.inputs['Roughness'])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = emis
    nt.links.new(at('E'), mul.inputs[0]); nt.links.new(mul.outputs[0], b.inputs['Emission Strength'])
    if 'placas' in name:                                                 # pintura gastada: rayas de cepillado + bordes más claros
        b.inputs['Coat Weight'].default_value = 0.12; b.inputs['Coat Roughness'].default_value = 0.4
        b.inputs['Anisotropic'].default_value = 0.5
        tc = nt.nodes.new('ShaderNodeTexCoord'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.08; nz.inputs['Detail'].default_value = 8
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.28; mr.inputs['To Max'].default_value = 0.62
        nt.links.new(nz.outputs['Fac'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])   # rugosidad manchada: uso, grasa
    return m

def cargar(nm, z, desp=0.0):
    V = z['V'].astype(np.float64)
    if desp and 'P' in z: V = V + (V - 0) * 0 + (z['P'] - np.array([0, 0, -350])) / (np.linalg.norm(z['P'] - np.array([0, 0, -350]), axis=1, keepdims=True) + 1e-6) * desp
    return V

for f in sorted(glob.glob(f'{DIR}/m_*.npz')):
    nm = os.path.basename(f)[2:-4]; z = np.load(f)
    ob = mesh_obj(nm, cargar(nm, z, EXPL), z['T'], {k: z[k] for k in ('C', 'E', 'MT', 'R')})
    ob.data.materials.append(material('m_' + nm))
if os.path.exists(f'{DIR}/m_tornillos.npy'):                            # tornillos: cabeza hexagonal con ranura
    A = np.load(f'{DIR}/m_tornillos.npy'); a = np.linspace(0, 2 * np.pi, 7)[:-1]
    cab = np.r_[np.c_[np.cos(a) * 2.4, np.sin(a) * 2.4, np.zeros(6)], np.c_[np.cos(a) * 2.4, np.sin(a) * 2.4, np.full(6, 1.4)], [[0, 0, 1.4]]]
    Fc = []
    for i in range(6):
        j = (i + 1) % 6; Fc += [[i, j, 6 + j], [i, 6 + j, 6 + i], [6 + i, 6 + j, 12]]
    VV, FF = [], []
    for k, (px, py, pz, nx, ny, nz, s, o, *_) in enumerate(A):
        n = np.array([nx, ny, nz]); n /= np.linalg.norm(n) + 1e-9; t = np.cross(n, [0, 0, 1.0] if abs(nz) < 0.9 else [1.0, 0, 0]); t /= np.linalg.norm(t); b = np.cross(n, t)
        VV.append(np.array([px, py, pz]) + cab[:, :1] * t + cab[:, 1:2] * b + cab[:, 2:3] * n - n * 0.3); FF.append(np.array(Fc) + 13 * k)
    V = np.vstack(VV); n = len(V)
    ob = mesh_obj('tornillos', V, np.vstack(FF), dict(C=np.tile([0.55, 0.56, 0.6], (n, 1)), E=np.zeros(n), MT=np.full(n, 1.0), R=np.full(n, 0.3)))
    ob.data.materials.append(material('m_tornillos'))
if G2:
    for f in sorted(glob.glob(f'{G2}/*.npz')):
        nm = os.path.basename(f)[:-4]
        if nm not in ('nucleo', 'bisel', 'brasa', 'compuerta_d', 'compuerta_i', 'ojo_hex'): continue
        z = np.load(f); ob = mesh_obj('g_' + nm, z['V'], z['T'], {k: z[k] for k in ('C', 'E', 'MT', 'R')}); ob.data.materials.append(material('g_' + nm))

CUARTO = env('CUARTO')
def mat_cuarto(name):
    """pantallas: texto procedural por UV (filas de caracteres, largo de línea y semilla por pantalla); leds: parpadeo congelado por fase"""
    m = material(name, 6.0 if name == 'pantallas' else 9.0); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    if name not in ('pantallas', 'leds') or env('ARCILLA'): return m
    def nodo(t, **kw):
        n = nt.nodes.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def mate(op, a, b_=None):
        n = nodo('ShaderNodeMath', operation=op)
        for i, x in enumerate((a, b_)):
            if x is None: continue
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: nt.links.new(x, n.inputs[i])
        return n.outputs[0]
    sem = nodo('ShaderNodeAttribute', attribute_type='GEOMETRY', attribute_name='X').outputs['Fac']
    if name == 'leds':
        on = mate('GREATER_THAN', mate('FRACT', mate('MULTIPLY', sem, 7.31)), 0.35)
    else:
        uv = nodo('ShaderNodeUVMap'); sp = nodo('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs['UV'], sp.inputs[0])
        u = mate('MULTIPLY', sp.outputs['X'], 46.0); v = mate('MULTIPLY', sp.outputs['Y'], 24.0)
        cu, rv = mate('FLOOR', u), mate('FLOOR', v)
        def ruido(x, y, z):
            c = nodo('ShaderNodeCombineXYZ'); nt.links.new(x, c.inputs[0]); nt.links.new(y, c.inputs[1]); nt.links.new(z, c.inputs[2])
            w = nodo('ShaderNodeTexWhiteNoise', noise_dimensions='3D'); nt.links.new(c.outputs[0], w.inputs['Vector']); return w.outputs['Value']
        car = mate('GREATER_THAN', ruido(cu, rv, sem), 0.38)                                         # hay carácter
        largo = mate('LESS_THAN', cu, mate('MULTIPLY', ruido(sem, rv, sem), 46.0))                   # largo de la línea
        celda = mate('MULTIPLY', mate('LESS_THAN', mate('FRACT', u), 0.72), mate('LESS_THAN', mate('FRACT', v), 0.62))
        txt = mate('MULTIPLY', mate('MULTIPLY', car, largo), celda)
        on = mate('ADD', mate('MULTIPLY', txt, 0.9), 0.1)
    E = nodo('ShaderNodeAttribute', attribute_type='GEOMETRY', attribute_name='E').outputs['Fac']
    s = mate('MULTIPLY', mate('MULTIPLY', on, E), 6.0 if name == 'pantallas' else 9.0)
    nt.links.new(s, b.inputs['Emission Strength']); b.inputs['Roughness'].default_value = 0.15 if name == 'pantallas' else 0.4
    return m
EG, H0 = 0.0016, 2.75
if CUARTO:
    for f in sorted(glob.glob(f'{CUARTO}/*.npz')):
        nm = os.path.basename(f)[:-4]; z = np.load(f); V = (z['V'].astype(np.float64) - [0, 0, H0]) / EG
        if nm.startswith('fab_'):                                                     # piezas que fabrica: flotando alrededor
            k = ['engranaje', 'tuerca', 'chip', 'resorte', 'lente', 'placa'].index(nm[4:]); a = math.radians(205 + k * 26)
            ang = 0.7 + k; c, s_ = math.cos(ang), math.sin(ang); R = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]]) @ np.array([[1, 0, 0], [0, c, -s_], [0, s_, c]])
            V = (z['V'] @ R.T * 2.2) / EG + [math.cos(a) * 560, 260 + math.sin(a) * 260, -480 + 70 * (k % 3)]
        n = len(V); attrs = dict(C=z['C'], E=z['E'], MT=np.full(n, 0.9 if nm.startswith('fab_') or nm in ('techo',) else 0.2), R=np.full(n, 0.35 if nm != 'suelo' else 0.55), X=z['X'])
        ob = mesh_obj('q_' + nm, V, z['T'], attrs)
        if nm == 'pantallas':
            uvl = ob.data.uv_layers.new(name='UVMap'); li = np.zeros(len(ob.data.loops), np.int32); ob.data.loops.foreach_get('vertex_index', li)
            uvl.data.foreach_set('uv', z['U'][li].astype(np.float32).ravel())
        ob.data.materials.append(mat_cuarto(nm))

def area(loc, size, energy, color, tgt=(0, 0, -380)):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = energy; d.color = color
    o = bpy.data.objects.new('a', d); o.location = loc; S.collection.objects.link(o)
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
K = float(env('LUZ', 1.0))
KC = 0.0 if CUARTO else 1.0
area((-500, 700, 300), 500, 1.1e7 * K * KC, (0.92, 0.95, 1.0))            # llave fría
area((700, -400, 0), 300, 1.2e7 * K * KC, (0.25, 0.55, 1.0))              # recorte azul
area((-650, -500, -200), 300, 6e6 * K * KC, (0.5, 0.65, 1.0))
area((0, 400, -1200), 600, 2.5e6 * K * KC, (0.9, 0.6, 0.4))               # rebote cálido desde abajo
area((0, 200, 700), 400, 3e6 * K * KC, (0.8, 0.9, 1.0))                   # cenital
if CUARTO:                                                                # el cuarto se ilumina con sus pantallas, leds y el aro; el cuerpo, con llave y dos recortes
    area((0, -120, 960), 500, 1.6e7 * K, (0.45, 0.7, 1.0), (0, 0, -200))                # el aro del techo
    area((-1500, 1700, 700), 900, 6e7 * K, (0.85, 0.92, 1.0), (0, 0, -250))              # llave
    area((1300, -1300, 300), 600, 4e7 * K, (0.3, 0.55, 1.0), (0, 0, -250))               # recorte azul
    area((-1300, -1200, -100), 600, 2.5e7 * K, (0.3, 1.0, 0.6), (0, 0, -300))            # recorte verde (las pantallas)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.006, 0.01, 1)
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co; cd.clip_end = 40000
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 1.0)))
VIS = {'frente': (0, 6, (0, 0, -330), 50, 1900), 'tres4': (-35, 10, (0, 0, -330), 50, 1900), 'heroe': (-22, -8, (0, 20, -300), 45, 1500), 'perfil': (-90, 6, (0, -20, -380), 50, 2400),
       'espalda': (165, 12, (0, -20, -400), 50, 2400), 'pecho': (-18, 6, (0, 40, -300), 60, 900), 'abdomen': (-12, 2, (0, 40, -450), 70, 700),
       'cara': (-25, 4, (0, 0, -30), 70, 640), 'caraI': (28, 4, (0, 0, -30), 70, 640), 'caraF': (0, 2, (0, 0, -30), 70, 600), 'nuca': (150, 10, (0, -60, -60), 60, 700), 'mano': (-25, 30, (150, 270, -545), 70, 650),
       'afiche': (-18, -7, (0, 0, -90), 26, 2900), 'aficheH': (-16, -5, (0, 0, -170), 21, 2900), 'cuarto': (-30, 4, (0, -300, -200), 18, 3300), 'techo': (-20, -24, (0, -60, 400), 24, 2600)}

def resplandor(path, k=0.7):
    im = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
    luz = np.clip(im - 0.6, 0, 1) / 0.4; acc = np.zeros_like(im)
    for r, w in ((3, 0.5), (12, 0.35), (36, 0.25)):
        acc += np.asarray(Image.fromarray((luz * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * RES / 1000)), np.float32) / 255 * w
    Image.fromarray((np.clip(1 - (1 - im) * (1 - np.clip(acc * k * np.array([0.7, 0.88, 1.0]), 0, 1)), 0, 1) * 255).astype(np.uint8)).save(path)

for v in VIEWS:
    az, el, tgt, lens, dist = VIS[v]
    a, e = math.radians(az), math.radians(el); t = Vector(tgt); cd.lens = lens
    co.location = t + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.filepath = f'{PRE}_{v}.png'; bpy.ops.render.render(write_still=True); resplandor(S.render.filepath)
print('OK')
