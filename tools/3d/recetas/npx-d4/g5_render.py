"""FAZ 5 · render de exhibición (Cycles): máscara con materiales por vértice sobre maniquí negro con pedestal y halo,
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
mk.data.materials.append(attr_material())
EMI = float(env('EMIS', 1.0))
def add(npz, mat, smooth=True):
    z = np.load(npz); o = mesh_obj(os.path.basename(npz), z['V'], z['T'], smooth=smooth); o.data.materials.append(mat); return o
add(f'{FI}/lentes_puestas.npz', principled('lente', (0.9, 0.05, 0.03), 0.15, emis=(1.0, 0.06, 0.03), estr=14 * EMI))
add(f'{FI}/delta_inserto.npz', principled('delta', (0.9, 0.08, 0.05), 0.3, emis=(1.0, 0.10, 0.05), estr=10 * EMI), smooth=False)
add(f'{FI}/delta_pintura.npz', principled('pintura', (0.01, 0.01, 0.012), 0.6), smooth=False)
add(f'{SP}/faz/film.npz', principled('film', (0.20, 0.004, 0.004), 0.04, coat=1.0, emis=(1.0, 0.04, 0.02), estr=0.35 * EMI))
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
# cámara
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); S.collection.objects.link(co); S.camera = co; cam.clip_end = 60000
cam.dof.use_dof = True
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.3))
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 1.25)))
VIS = {'heroe': (-32, 7, (6, 70, 5), 85, 980, 7.1), 'frente': (0, 4, (0, 70, 0), 85, 1000, 8), 'perfil': (-78, 5, (0, 60, 0), 85, 1000, 8),
       'tres4': (34, 9, (0, 70, 5), 85, 980, 7.1), 'detalle': (-22, 6, (22, 108, 12), 135, 520, 4.0), 'plano': (-26, 10, (0, 40, -60), 50, 1500, 11), 'interior': (160, 12, (0, 90, -15), 50, 520, 9), 'boca': (-24, 4, (0, 125, -62), 135, 440, 5.6)}
FOCO = Vector((-34, 112, 0))
def place(az, el, tgt, lens, dist, fs):
    a, e = math.radians(az), math.radians(el); t = Vector(tgt); cam.lens = lens
    co.location = t + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.dof.focus_distance = (FOCO - co.location).length; cam.dof.aperture_fstop = fs
def bloom(path):
    from PIL import Image, ImageFilter
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255.0
    lum = im.max(-1); br = np.clip((lum - 0.62) / 0.38, 0, 1)[..., None] * im
    acc = np.zeros_like(im)
    for r, wgt in ((RES / 160, 0.55), (RES / 55, 0.35), (RES / 22, 0.22)):
        b = np.asarray(Image.fromarray((br * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255.0; acc += b * wgt
    out = 1 - (1 - im) * (1 - np.clip(acc, 0, 1)); Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(path)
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
