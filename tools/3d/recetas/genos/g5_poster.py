"""GENOS · 5: póster de la Forja en Cycles (Genos flotando sobre la cuba, la merkaba, los brazos dormidos).
Genos llega de g2 (mm → m, ojos a la altura H0); la Forja de g4. La cintura se deshace en polvo de luz que cae a la cuba.
uso: python g5_poster.py CARPETA_g2 CARPETA_g4 SALIDA.png MUESTRAS ANCHO [ALTO]
env: ABRIR=1 (compuertas abiertas: se ve la brasa) · CAM=x,y,z · MIRA=x,y,z · LENTE · EXPO · BLOOM"""
import sys, os, math, glob, json
import numpy as np, bpy
from mathutils import Vector, Matrix
from PIL import Image, ImageFilter
G2, G4, SAL, SAMP, W = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
H = int(sys.argv[6]) if len(sys.argv) > 6 else W * 9 // 16
env = os.environ.get
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S = bpy.context.scene
FJ = json.load(open(f'{G4}/forja.json')); H0 = FJ['H0']; EG = FJ['escala_busto']
rng = np.random.default_rng(3)
SIN = set(env('SIN', '').split(','))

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

def nodo(nt, tipo, **kw):
    n = nt.nodes.new(tipo)
    for k, v in kw.items(): setattr(n, k, v)
    return n
def mate(nt, op, a, b=None, c=None):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op
    for i, x in enumerate((a, b, c)):
        if x is None: continue
        if isinstance(x, (int, float)): n.inputs[i].default_value = x
        else: nt.links.new(x, n.inputs[i])
    return n.outputs[0]

def material(name, emis=6.0, metal=None, rug=None, piel=False, disolver=False, clara=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; out = nt.nodes['Material Output']
    def at(nm, o='Fac'):
        n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_type = 'GEOMETRY'; n.attribute_name = nm; return n.outputs[o]
    c = at('C', 'Color'); nt.links.new(c, b.inputs['Base Color']); nt.links.new(c, b.inputs['Emission Color'])
    if metal is None: nt.links.new(at('MT'), b.inputs['Metallic'])
    else: b.inputs['Metallic'].default_value = metal
    if rug is None: nt.links.new(at('R'), b.inputs['Roughness'])
    else: b.inputs['Roughness'].default_value = rug
    em = mate(nt, 'MULTIPLY', at('E'), emis)
    if piel:
        b.inputs['Subsurface Weight'].default_value = 0.5; b.inputs['Subsurface Radius'].default_value = (0.3, 0.65, 1.0); b.inputs['Subsurface Scale'].default_value = 8.0 * EG   # 8 mm en la escala del busto
        b.inputs['Coat Weight'].default_value = 0.4; b.inputs['Coat Roughness'].default_value = 0.15
        lw = nodo(nt, 'ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
        rim = mate(nt, 'POWER', lw.outputs['Facing'], 2.2)
        tc = nodo(nt, 'ShaderNodeTexCoord'); vo = nodo(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); vo.inputs['Scale'].default_value = 0.075
        nt.links.new(tc.outputs['Object'], vo.inputs['Vector'])
        ret = mate(nt, 'MULTIPLY', mate(nt, 'SUBTRACT', 1.0, mate(nt, 'MINIMUM', mate(nt, 'DIVIDE', vo.outputs['Distance'], 0.08), 1.0)), 1.5)
        em = mate(nt, 'ADD', em, mate(nt, 'ADD', mate(nt, 'MULTIPLY', rim, float(env('RIMK', 1.4))), mate(nt, 'MULTIPLY', mate(nt, 'MULTIPLY', ret, float(env('RETK', 0.5))), mate(nt, 'ADD', rim, 0.3))))
    nt.links.new(em, b.inputs['Emission Strength'])
    if disolver:                                                     # la cintura se deshace: ruido + altura, con borde que brilla
        tc = nodo(nt, 'ShaderNodeTexCoord'); sep = nodo(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
        nz = nodo(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.035; nz.inputs['Detail'].default_value = 6
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        k = mate(nt, 'ADD', mate(nt, 'DIVIDE', mate(nt, 'ADD', sep.outputs['Z'], 660.0), 80.0), mate(nt, 'MULTIPLY', mate(nt, 'SUBTRACT', nz.outputs['Fac'], 0.5), 1.4))
        vis = mate(nt, 'GREATER_THAN', k, 0.5)
        borde = mate(nt, 'MULTIPLY', mate(nt, 'LESS_THAN', k, 0.62), vis)
        e2 = mate(nt, 'ADD', em, mate(nt, 'MULTIPLY', borde, 18.0)); nt.links.new(e2, b.inputs['Emission Strength'])
        tr = nodo(nt, 'ShaderNodeBsdfTransparent'); mix = nodo(nt, 'ShaderNodeMixShader')
        nt.links.new(vis, mix.inputs['Fac']); nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(b.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs['Surface'])
    if clara:                                                        # líneas de luz puras (merkaba, órbitas): un poco transparentes
        tr = nodo(nt, 'ShaderNodeBsdfTransparent'); mix = nodo(nt, 'ShaderNodeMixShader'); mix.inputs['Fac'].default_value = 0.85
        nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(b.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return m

# ---------------- la Forja ----------------
PARAM = dict(suelo=(5.0, 0.75, 0.32), cuba=(5.0, 0.85, 0.3), resina=(5.0, 0.0, 0.08), brazos=(5.0, 0.8, 0.38), pilares=(5.0, 0.7, 0.45),
             merkaba=(2.5, 0.0, 0.3), orbitas=(4.0, 0.0, 0.3))
for f in sorted(glob.glob(f'{G4}/*.npz')):
    nm = os.path.basename(f)[:-4]; z = np.load(f)
    if nm in SIN: continue
    V = z['V'].astype(np.float64)
    if nm.startswith('frag_'):                                       # fragmentos en órbita alrededor del pecho
        i = FJ['fragmentos'].index(nm[5:]); a = 2 * math.pi * i / len(FJ['fragmentos']) + 1.15   # ninguno delante del pecho
        R = (1.3, 1.65, 2.2)[i % 3]; c = np.array(FJ['centro']) + np.array([math.cos(a) * R, math.sin(a) * R * 0.9, 0.35 * math.sin(2 * a + i)])
        ang = rng.uniform(0, 2 * math.pi, 3); Rm = np.array(Matrix.Rotation(ang[0], 3, 'X') @ Matrix.Rotation(ang[1], 3, 'Y') @ Matrix.Rotation(ang[2], 3, 'Z'))
        V = V @ Rm.T + c
    ob = mesh_obj(nm, V, z['T'], dict(C=z['C'], E=z['E']))
    e, mt, rg = PARAM.get(nm, (5.0, 0.3, 0.25))
    ob.data.materials.append(material('m_' + nm, e, mt, rg, clara=nm in ('merkaba', 'orbitas')))

# ---------------- Genos ----------------
PIEL = ('cabeza', 'torso', 'brazo_d', 'brazo_i')
ABRIR = float(env('ABRIR', 0))
for f in sorted(glob.glob(f'{G2}/*.npz')):
    nm = os.path.basename(f)[:-4]; z = np.load(f); V = z['V'].astype(np.float64).copy()
    if nm.startswith('compuerta') and ABRIR: V[:, 0] += (11 if nm.endswith('_d') else -11) * ABRIR
    ob = mesh_obj('g_' + nm, V, z['T'], {k: z[k] for k in ('C', 'E', 'MT', 'R')})
    ob.scale = (EG,) * 3; ob.location = (0, 0, H0)
    ob.data.materials.append(material('g_' + nm, 6.0 if nm not in PIEL else 3.0, piel=nm in PIEL, disolver=nm == 'torso'))

# ---------------- polvo de luz: de la cintura a la cuba ----------------
N = 0 if 'polvo' in SIN else 1700; t = rng.random(N) ** 0.8
zc = FJ['cuba']['z_resina'] + 0.02 + t * (H0 - 0.62 * EG * 1000 - FJ['cuba']['z_resina'])
rad = (0.08 + 0.25 * np.sin(np.pi * t) ** 0.5 + 0.3 * t ** 3) * rng.random(N) ** 0.5
ang = rng.uniform(0, 2 * math.pi, N)
P = np.c_[np.cos(ang) * rad * 1.25, np.sin(ang) * rad * 0.8, zc]
extra = 0 if 'polvo' in SIN else 700; te = rng.random(extra)                                   # chispas sueltas alrededor
P = np.vstack([P, np.c_[rng.normal(0, 0.9, extra), rng.normal(0, 0.9, extra), 0.6 + te * 3.2]])
DJ = json.load(open(f'{G2}/detalle.json')); pm = np.array(DJ['palma']); un = np.array(DJ['normal_palma'])   # orbe de materia entre las palmas
oc = np.array([0.0, (pm[1] + 16 * un[1]) * EG, H0 + (pm[2] + 16 * un[2]) * EG + 0.07]); no = 0 if 'polvo' in SIN else 260
d = rng.normal(0, 1, (no, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); d *= (0.03 + 0.1 * rng.random(no) ** 0.7)[:, None]; d[:, 2] *= 0.55
P = np.vstack([P, oc + d]); N_ORBE = no
VV, FF = [], []
ico = np.array([[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]], float)
fi = np.array([[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]])
sz = np.r_[rng.uniform(0.002, 0.006, N), rng.uniform(0.002, 0.005, extra), rng.uniform(0.003, 0.007, N_ORBE)]
for i, p in enumerate(P):
    FF.append(fi + 6 * i); VV.append(ico * sz[i] + p)
V = np.vstack(VV) if VV else np.zeros((3, 3)); F = np.vstack(FF) if FF else np.array([[0, 1, 2]]); n = len(V)
br = np.repeat(np.r_[0.4 + 1.2 * rng.random(N) ** 2, 0.3 + 0.8 * rng.random(extra), 1.5 + 2.5 * rng.random(N_ORBE)], 6)
ob = mesh_obj('polvo', V, F, dict(C=np.tile([0.45, 0.82, 1.0], (n, 1)), E=br))
ob.data.materials.append(material('polvo', 5.0, 0.0, 0.5))

# ---------------- luz cenital falsa (cono) ----------------
cono = bpy.data.meshes.new('cono'); import bmesh; bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=False, segments=48, radius1=1.6, radius2=0.35, depth=9.0); bm.to_mesh(cono); bm.free()
oc = bpy.data.objects.new('haz', cono); S.collection.objects.link(oc); oc.location = (0, 0, H0 + 3.2)
mh = bpy.data.materials.new('haz'); mh.use_nodes = True; nt = mh.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
emn = nodo(nt, 'ShaderNodeEmission'); emn.inputs['Color'].default_value = (0.35, 0.65, 1.0, 1)
lw = nodo(nt, 'ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.5
fac = mate(nt, 'MULTIPLY', mate(nt, 'POWER', mate(nt, 'SUBTRACT', 1.0, lw.outputs['Facing']), 3.0), float(env('HAZ', 0.1)))
nt.links.new(fac, emn.inputs['Strength'])
tr = nodo(nt, 'ShaderNodeBsdfTransparent'); ad = nodo(nt, 'ShaderNodeAddShader')
nt.links.new(tr.outputs[0], ad.inputs[0]); nt.links.new(emn.outputs[0], ad.inputs[1]); nt.links.new(ad.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
oc.data.materials.append(mh); oc.visible_shadow = False
if 'haz' in SIN: bpy.data.objects.remove(oc, do_unlink=True)

# ---------------- luces, mundo, cámara ----------------
def area(loc, size, energy, color, tgt):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = energy; d.color = color
    o = bpy.data.objects.new('a', d); o.location = loc; S.collection.objects.link(o)
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
area((0, 0.6, H0 + 3.0), 1.5, 500, (0.75, 0.88, 1.0), (0, 0, H0 - 0.5))           # cenital
area((-3.0, 3.6, H0 + 0.9), 2.0, 260, (0.8, 0.9, 1.0), (0, 0, H0 - 0.4))          # llave
area((3.4, -2.6, H0), 1.6, 900, (0.25, 0.5, 1.0), (0, 0, H0 - 0.4))              # recortes
area((-3.4, -2.6, H0 - 0.3), 1.6, 800, (0.3, 0.5, 1.0), (0, 0, H0 - 0.4))
pt = bpy.data.lights.new('cuba', 'POINT'); pt.energy = 350; pt.color = (0.35, 0.45, 1.0); pt.shadow_soft_size = 1.2
op = bpy.data.objects.new('cuba', pt); op.location = (0, 0, 0.7); S.collection.objects.link(op)
if ABRIR:
    pw = bpy.data.lights.new('brasa', 'POINT'); pw.energy = 3.0; pw.color = (1.0, 0.45, 0.15); pw.shadow_soft_size = 0.01
    ow = bpy.data.objects.new('brasa', pw); ow.location = (0, 0.075 * EG * 1000, H0 - 0.292 * EG * 1000); S.collection.objects.link(ow)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.0015, 0.003, 0.008, 1)
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co; cd.clip_end = 200
cam = [float(x) for x in env('CAM', '0.5,5.2,2.05').split(',')]; mira = [float(x) for x in env('MIRA', '0,0,2.6').split(',')]
co.location = cam; co.rotation_euler = (Vector(mira) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); cd.lens = float(env('LENTE', 35))
cd.dof.use_dof = True; cd.dof.focus_distance = (Vector(mira) - Vector(cam)).length * 0.97; cd.dof.aperture_fstop = 2.8
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.cycles.max_bounces = 6; S.cycles.transparent_max_bounces = 12
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.resolution_x = W; S.render.resolution_y = H; S.render.filepath = SAL
bpy.ops.render.render(write_still=True)

k = float(env('BLOOM', 1.0))
im = np.asarray(Image.open(SAL).convert('RGB'), np.float32) / 255
luz = np.clip(im - 0.5, 0, 1) / 0.5; acc = np.zeros_like(im)
for r, w in ((3, 0.45), (12, 0.35), (40, 0.3), (110, 0.2)):
    acc += np.asarray(Image.fromarray((luz * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * W / 1600)), np.float32) / 255 * w
out = 1 - (1 - im) * (1 - np.clip(acc * k * np.array([0.7, 0.88, 1.0]), 0, 1))
yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]]; vig = 1 - 0.45 * (((xx / im.shape[1] - 0.5) * 1.4) ** 2 + ((yy / im.shape[0] - 0.5) * 1.6) ** 2)
Image.fromarray((np.clip(out * vig[..., None], 0, 1) * 255).astype(np.uint8)).save(SAL)
print('OK', SAL)
