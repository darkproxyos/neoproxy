"""FAZ 5 FX · render de exhibición con efectos (luz real de LEDs, humo volumétrico, brasas, arcos eléctricos, posproducción); base: (Cycles): máscara con materiales por vértice sobre maniquí negro con pedestal y halo,
luz de estudio con recortes violeta y rojo, profundidad de campo; resplandor (bloom) en posproducción.
uso: python g5_render.py SP prefijo muestras ancho vistas   (vistas: heroe, frente, perfil, detalle, tres4, giro)"""
import sys, os, math, subprocess, numpy as np, bpy
from mathutils import Vector
SP, PRE, SAMP, RES, VIEWS = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5].split(',')
FI = f'{SP}/faz/final'; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
env = os.environ.get
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.unit_settings.scale_length = 0.001
def mesh_obj(name, V, F, attrs=None, smooth=True):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    F = np.asarray(F); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32))
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update(calc_edges=True)
    if smooth: me.shade_smooth()
    for k, (val, kind) in (attrs or {}).items():
        at = me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT') if kind == 'col' else me.attributes.new(k, 'FLOAT', 'POINT')
        if kind == 'col': at.data.foreach_set('color', np.c_[val, np.ones(len(val))].astype(np.float32).ravel())
        else: at.data.foreach_set('value', np.asarray(val, np.float32))
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
def principled(name, col=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, coat=0.0, emis=None, estr=0.0, trans=0.0, sheen=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Transmission Weight'].default_value = trans; b.inputs['Sheen Weight'].default_value = sheen
    if emis: b.inputs['Emission Color'].default_value = (*emis, 1); b.inputs['Emission Strength'].default_value = estr
    return m
def attr_material():
    m = bpy.data.materials.new('mascara'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def at(nm, out='Fac'):
        n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_name = nm; return n.outputs[out]
    geo = nt.nodes.new('ShaderNodeNewGeometry'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.42; ramp.color_ramp.elements[0].color = (0.25, 0.25, 0.25, 1)
    ramp.color_ramp.elements[1].position = 0.56; ramp.color_ramp.elements[1].color = (1.08, 1.08, 1.08, 1)
    mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = float(env('CAVIDAD', 0.75))
    nt.links.new(geo.outputs['Pointiness'], ramp.inputs['Fac']); nt.links.new(at('col', 'Color'), mul.inputs['A']); nt.links.new(ramp.outputs['Color'], mul.inputs['B'])
    nt.links.new(mul.outputs['Result'], b.inputs['Base Color']); nt.links.new(at('R'), b.inputs['Roughness'])
    nt.links.new(at('MT'), b.inputs['Metallic']); nt.links.new(at('CT'), b.inputs['Coat Weight']); nt.links.new(at('SS'), b.inputs['Subsurface Weight'])
    b.inputs['Subsurface Radius'].default_value = (1.0, 0.25, 0.15); b.inputs['Subsurface Scale'].default_value = 1.2
    b.inputs['Coat Roughness'].default_value = 0.08
    # micro-bump para romper el brillo plástico
    tx = nt.nodes.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value = 0.9; tx.inputs['Detail'].default_value = 8
    bm = nt.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.08; bm.inputs['Distance'].default_value = 0.3
    nt.links.new(tx.outputs['Fac'], bm.inputs['Height']); nt.links.new(bm.outputs['Normal'], b.inputs['Normal'])
    return m
d = np.load(f'{FI}/mascara_attr.npz')
mk = mesh_obj('mascara', d['V'], d['T'], dict(col=(d['C'], 'col'), R=(d['R'], 'f'), MT=(d['MT'], 'f'), CT=(d['CT'], 'f'), SS=(d['SS'], 'f')))
if env('ARCILLA'): mk.data.materials.append(principled('arcilla', (0.42, 0.40, 0.38), 0.55))
else: mk.data.materials.append(attr_material())
EMI = float(env('EMIS', 1.0))
def add(npz, mat, smooth=True):
    z = np.load(npz); o = mesh_obj(os.path.basename(npz), z['V'], z['T'], smooth=smooth); o.data.materials.append(mat); return o
D7 = os.path.exists(f'{FI}/piezas.json') and 'ojos_d7' in open(f'{FI}/piezas.json').read() and os.path.exists(f'{SP}/faz/iris_puestos.npz')
if D7: add(f'{FI}/lentes_puestas.npz', principled('lente', (1.0, 0.16, 0.12), 0.03, trans=1.0, coat=0.6, emis=(1.0, 0.06, 0.03), estr=0.35 * EMI))   # domo de vidrio rojo
else: add(f'{FI}/lentes_puestas.npz', principled('lente', (0.9, 0.05, 0.03), 0.15, emis=(1.0, 0.06, 0.03), estr=14 * EMI))
if D7:
    add(f'{SP}/faz/iris_puestos.npz', principled('iris', (0.035, 0.034, 0.04), 0.32, metal=1.0), smooth=False)
    add(f'{SP}/faz/luz_ojos.npz', principled('luz_ojo', (1.0, 0.1, 0.05), 0.5, emis=(1.0, 0.06, 0.025), estr=float(env('LUZ_OJO', 60)) * EMI), smooth=False)
add(f'{FI}/delta_inserto.npz', principled('delta', (0.9, 0.08, 0.05), 0.3, emis=(1.0, 0.10, 0.05), estr=10 * EMI), smooth=False)
add(f'{FI}/delta_pintura.npz', principled('pintura', (0.01, 0.01, 0.012), 0.6), smooth=False)
add(f'{SP}/faz/film.npz', principled('film', (0.20, 0.004, 0.004), 0.04, coat=1.0, emis=(1.0, 0.04, 0.02), estr=0.35 * EMI))
if os.path.exists(f'{SP}/faz/fibras.npz') and os.path.exists(f'{FI}/piezas.json') and 'ojos_d7' in open(f'{FI}/piezas.json').read():   # D7: fibras luminosas
    mfib = principled('fibra', (1.0, 0.12, 0.06), 0.3, emis=(1.0, 0.07, 0.035), estr=float(env('FIBRA_E', 4)) * EMI); add(f'{SP}/faz/fibras.npz', mfib)
    if os.path.exists(f'{SP}/faz/anillos_fibra.npz') and np.load(f'{SP}/faz/anillos_fibra.npz')['V'].size: add(f'{SP}/faz/anillos_fibra.npz', mfib)
# maniquí, pedestal, halo
neck = lambda X, Y, Z: np.sqrt(X ** 2 + ((Y - 6) * 1.12) ** 2) - 46.0
maniq = lambda X, Y, Z: np.maximum(VS.smin(VS.head(X, Y, Z), np.maximum(neck(X, Y, Z), np.maximum(Z + 245, -Z - 40)), 12.0), -(Z + 246))
Vm, Tm = VS.mesh_field(maniq, (-90, -120, -250), (90, 135, 135), 1.4)
mq = mesh_obj('maniqui', Vm, Tm); mq.data.materials.append(principled('maniqui', (0.004, 0.004, 0.005), 0.85, sheen=0.0))
if env('SIN_MANIQUI'): mq.hide_render = True
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -262)); pl = bpy.context.active_object; pl.scale = (190, 190, 32)
bm_ = pl.modifiers.new('b', 'BEVEL'); bm_.width = 2.5; bm_.segments = 3; pl.data.materials.append(principled('pedestal', (0.008, 0.008, 0.01), 0.18, coat=1.0))
import manifold3d as m3d
cs = m3d.CrossSection.circle(2.2, 24).translate([96, 0]); ring = m3d.Manifold.revolve(cs, 256)
ring = ring.rotate([-14, 0, 0]).translate([0, -14, 150]); Vh, Th = VS.from_m(ring)
hl = mesh_obj('halo', Vh, Th); hl.data.materials.append(principled('halo', (0.18, 0.03, 0.6), 0.2, emis=(0.42, 0.06, 1.0), estr=float(env('HALO', 1.5))))
if env('SIN_MANIQUI'): hl.hide_render = True
for sx in (1, -1):
    p0 = Vector((sx * 34, -64, 104)); a_ = math.radians(270 + sx * 32); p1 = Vector((96 * math.cos(a_), 96 * math.sin(a_), 0))
    c_, s_ = math.cos(math.radians(-14)), math.sin(math.radians(-14)); p1 = Vector((p1.x, p1.y * c_ - p1.z * s_, p1.y * s_ + p1.z * c_)) + Vector((0, -14, 150))
    bpy.ops.mesh.primitive_cylinder_add(radius=1.4, depth=(p1 - p0).length, location=(p0 + p1) / 2); rd = bpy.context.active_object
    rd.rotation_euler = (p1 - p0).to_track_quat('Z', 'Y').to_euler(); rd.data.materials.append(principled('varilla', (0.9, 0.9, 1.0), 0.02, trans=1.0))
    if env('SIN_MANIQUI'): rd.hide_render = True
bpy.ops.mesh.primitive_plane_add(size=20000, location=(0, 0, -278)); fl = bpy.context.active_object
fl.data.materials.append(principled('piso', (0.006, 0.006, 0.007), 0.85))
# luz
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.0035, 0.0035, 0.005, 1)
def area(loc, size, energy, color=(1, 1, 1), tgt=(0, 60, 0), shape='SQUARE', size_y=None):
    L = bpy.data.lights.new('a', 'AREA'); L.size = size; L.energy = energy; L.color = color
    if size_y: L.shape = 'RECTANGLE'; L.size_y = size_y
    o = bpy.data.objects.new('a', L); S.collection.objects.link(o); o.location = loc; o.visible_camera = False
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
K = float(env('LUZ', 1.0))
area((-650, 780, 520), 520, 7.5e6 * K, (1.0, 0.93, 0.86))
area((-560, -420, 260), 90, 3.2e6 * K, (0.55, 0.28, 1.0), size_y=700)
area((560, -380, 200), 90, 2.6e6 * K, (1.0, 0.22, 0.16), size_y=700)
area((520, 700, -160), 420, 0.9e6 * K, (0.75, 0.8, 1.0))
area((0, 120, 900), 380, 1.4e6 * K, (1.0, 1.0, 1.0))
if env('SIN_MANIQUI'): area((0, -500, 120), 400, 3.0e6 * K, (1.0, 0.95, 0.9), tgt=(0, 90, -15))
# ---------- FX ----------
import json, random
random.seed(7); FXON = not env('SIN_FX') and not env('ARCILLA')
pz = json.load(open(f'{FI}/piezas.json')); fa = json.load(open(f'{SP}/faz/funcional_a.json'))
def punto(loc, col, energy, r=1.5):
    L = bpy.data.lights.new('p', 'POINT'); L.energy = energy; L.color = col; L.shadow_soft_size = r
    o = bpy.data.objects.new('p', L); S.collection.objects.link(o); o.location = loc
if FXON:
    LW = float(env('LED_W', 900 if D7 else 2200))
    for o in pz['ojos_led']:
        p = np.array(o['centro']) - np.array(o['eje']) * 2.5; punto(tuple(p), (1.0, 0.08, 0.04), LW)
    dl = np.array(pz['delta']['centro']) + np.array(pz['delta']['normal']) * 3.0; punto(tuple(dl), (1.0, 0.12, 0.06), LW * 1.6)
    for v_ in fa['vision']:
        e_ = np.array(v_['ojo_D']); punto((e_[0], e_[1] + 4, e_[2]), (1.0, 0.05, 0.03), LW * 0.5, 3.0)
    if not env('SIN_HUMO'):                                                       # humo volumétrico
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 60, 0)); hb = bpy.context.active_object; hb.scale = (1500, 1500, 900)
        mv = bpy.data.materials.new('humo'); mv.use_nodes = True; nt = mv.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
        pv = nt.nodes.new('ShaderNodeVolumePrincipled'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.004; nz.inputs['Detail'].default_value = 6
        mt = nt.nodes.new('ShaderNodeMath'); mt.operation = 'MULTIPLY'; mt.inputs[1].default_value = float(env('HUMO', 0.00005))
        nt.links.new(nz.outputs['Fac'], mt.inputs[0]); nt.links.new(mt.outputs['Value'], pv.inputs['Density']); pv.inputs['Anisotropy'].default_value = 0.35
        pv.inputs['Color'].default_value = (0.5, 0.45, 0.58, 1); nt.links.new(pv.outputs['Volume'], nt.nodes['Material Output'].inputs['Volume']); hb.data.materials.append(mv)
    me_b = bpy.data.meshes.new('brasa'); import bmesh; bm_b = bmesh.new(); bmesh.ops.create_uvsphere(bm_b, u_segments=10, v_segments=6, radius=1.0); bm_b.to_mesh(me_b); bm_b.free()
    mb = principled('brasa', (1.0, 0.25, 0.03), 0.5, emis=(1.0, 0.26, 0.03), estr=float(env('BRASA_E', 4.5)))
    n_b = 0
    while n_b < int(env('BRASAS', 70)):
        p = (random.uniform(-270, 270), random.uniform(-80, 340), random.uniform(-230, 240))
        if abs(p[0]) < 95 and p[1] > 20 and -125 < p[2] < 125: continue
        ob = bpy.data.objects.new('b', me_b); S.collection.objects.link(ob); ob.location = p; r_ = random.uniform(0.9, 2.4); ob.scale = (r_, r_, r_)
        ob.data.materials.append(mb) if not ob.data.materials else None; n_b += 1
    def rayo(a, b, prof=5, amp=0.16):
        pts = [np.array(a, float), np.array(b, float)]
        for _ in range(prof):
            nw = [pts[0]]
            for p0, p1 in zip(pts[:-1], pts[1:]):
                mid = (p0 + p1) / 2 + np.random.normal(0, 1, 3) * np.linalg.norm(p1 - p0) * amp; nw += [mid, p1]
            pts = nw
        return pts
    np.random.seed(3)
    cu = bpy.data.curves.new('arcos', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.13; cu.bevel_resolution = 2
    c_, s_ = math.cos(math.radians(-14)), math.sin(math.radians(-14))
    def anillo(phi, rr=96.0):
        x, y, z = rr * math.cos(phi), rr * math.sin(phi), 0.0; return (x, y * c_ - z * s_ - 14, y * s_ + z * c_ + 150)
    for k_ in range(int(env('ARCOS', 6))):
        ph = random.uniform(0, 2 * math.pi); a_ = anillo(ph); b_ = anillo(ph + random.uniform(0.15, 0.4), 96 + random.uniform(-4, 4))
        for pts in (rayo(a_, b_), rayo(a_, b_, 4, 0.1)):
            sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
            for i_, q in enumerate(pts): sp.points[i_].co = (q[0], q[1], q[2], 1)
    oc = bpy.data.objects.new('arcos', cu); S.collection.objects.link(oc)
    oc.data.materials.append(principled('arco', (0.55, 0.3, 1.0), 0.3, emis=(0.62, 0.35, 1.0), estr=float(env('ARCO_E', 9))))

# cámara
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); S.collection.objects.link(co); S.camera = co; cam.clip_end = 60000
cam.dof.use_dof = True
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True; S.cycles.volume_step_rate = 4.0; S.cycles.volume_bounces = 0
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.3))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 1.25)))
VIS = {'macro_boca': (-18, 2, (0, 128, -63), 180, 400, 4.5, (-13, 138, -79)), 'macro_ojo': (-28, 6, (-38, 106, 4), 180, 340, 4.5, (-34.4, 111, 0)),
       'macro_placa': (-12, 14, (0, 108, 40), 180, 340, 5.0, (0, 110.7, 34.6)), 'macro_cuerno': (-58, 16, (-55, 65, 70), 135, 440, 6.3, (-58, 62, 66)),
       'heroe': (-32, 7, (6, 70, 5), 85, 980, 7.1), 'frente': (0, 4, (0, 70, 0), 85, 1000, 8), 'perfil': (-78, 5, (0, 60, 0), 85, 1000, 8),
       'tres4': (34, 9, (0, 70, 5), 85, 980, 7.1), 'detalle': (-22, 6, (22, 108, 12), 135, 520, 4.0), 'plano': (-26, 10, (0, 40, -60), 50, 1500, 11), 'interior': (160, 12, (0, 90, -15), 50, 520, 9), 'boca': (-24, 4, (0, 125, -62), 135, 440, 5.6)}
FOCO = Vector((-34, 112, 0))
def place(az, el, tgt, lens, dist, fs, foco=None):
    a, e = math.radians(az), math.radians(el); t = Vector(tgt); cam.lens = lens
    co.location = t + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.dof.focus_distance = ((Vector(foco) if foco else FOCO) - co.location).length; cam.dof.aperture_fstop = fs
def bloom(path):
    from PIL import Image, ImageFilter
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255.0
    lum = im.max(-1); br = np.clip((lum - 0.62) / 0.38, 0, 1)[..., None] * im
    acc = np.zeros_like(im)
    for r, wgt in ((RES / 160, 0.55), (RES / 55, 0.35), (RES / 22, 0.22)):
        b = np.asarray(Image.fromarray((br * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255.0; acc += b * wgt
    out = 1 - (1 - im) * (1 - np.clip(acc, 0, 1))
    if not env('ARCILLA'):
        h_, w_ = out.shape[:2]; yy, xx = np.mgrid[0:h_, 0:w_]; cy, cx = h_ / 2, w_ / 2
        for ch, k_ in ((0, 1.0018), (2, 0.9982)):                                  # aberración cromática radial
            sy = np.clip(((yy - cy) / k_ + cy).astype(int), 0, h_ - 1); sx_ = np.clip(((xx - cx) / k_ + cx).astype(int), 0, w_ - 1); out[..., ch] = out[sy, sx_, ch]
        rr2 = ((yy - cy) / cy) ** 2 + ((xx - cx) / cx) ** 2; out *= (1 - 0.32 * np.clip(rr2 / 2, 0, 1))[..., None]
        out += np.random.default_rng(1).normal(0, 0.012, out.shape)
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(path)
for v in VIEWS:
    if v != 'giro':
        place(*VIS[v]); S.render.filepath = f'{PRE}_{v}.png'; bpy.ops.render.render(write_still=True); bloom(f'{PRE}_{v}.png'); continue
    N = int(env('FRAMES', 96)); lens_nodes = [m.node_tree.nodes['Principled BSDF'] for m in bpy.data.materials if m.name in ('lente', 'delta', 'film')]
    base = [n.inputs['Emission Strength'].default_value for n in lens_nodes]
    for i in range(N):
        az = -180 + 360.0 * i / N; place(az, 7, (0, 40, 0), 85, 1000, 9)
        k = 1.0 + 0.55 * math.sin(4 * math.pi * i / N)
        for n, b in zip(lens_nodes, base): n.inputs['Emission Strength'].default_value = b * k
        S.render.filepath = f'{PRE}_giro_{i:04d}.png'; bpy.ops.render.render(write_still=True); bloom(f'{PRE}_giro_{i:04d}.png')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '24', '-i', f'{PRE}_giro_%04d.png', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', f'{PRE}_giro.mp4'], check=True)
print('OK')
