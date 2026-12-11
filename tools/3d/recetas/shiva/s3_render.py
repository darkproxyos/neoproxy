"""SHIVA · WIRED · 3: el escenario en Cycles (arte clave y póster), con el mismo encuadre que la vista inicial de la web.
Carga las partes de s1 (color, emisión, metal y rugosidad por vértice), el mar espejo, el cielo rojo de la Wired con la
luna creciente y el tercer ojo cerrado, los postes de luz con sus cables, la columna del Ganges que cae del emblema sobre el disco
vacío, las reliquias en su órbita, niebla carmesí (en final) y la luz del arco.
uso: python s3_render.py CARPETA_s1 SALIDA.png MUESTRAS ANCHO [ALTO]   env: NIEBLA=0|1 · OJO=0..1 · CAM=x,y,z · MIRA=x,y,z"""
import sys, os, json, math
import numpy as np, bpy
from mathutils import Vector
SRC, SAL, MUESTRAS, ANCHO = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
ALTO = int(sys.argv[5]) if len(sys.argv) > 5 else int(ANCHO * 0.625)
env = os.environ.get
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
S = bpy.context.scene
info = json.load(open(os.path.join(SRC, 'escenario.json')))

# material único que lee color, emisión, metal y rugosidad de los atributos de la malla
M = bpy.data.materials.new('escenario'); M.use_nodes = True; nt = M.node_tree; b = nt.nodes['Principled BSDF']
def attr(n): a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = n; return a
ac, ae, am = attr('col'), attr('emis'), attr('mr')
nt.links.new(ac.outputs['Color'], b.inputs['Base Color'])
sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(am.outputs['Vector'], sep.inputs[0])
nt.links.new(sep.outputs['X'], b.inputs['Metallic']); nt.links.new(sep.outputs['Y'], b.inputs['Roughness'])
nt.links.new(ac.outputs['Color'], b.inputs['Emission Color'])
k = nt.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 14.0; nt.links.new(ae.outputs['Fac'], k.inputs[0]); nt.links.new(k.outputs[0], b.inputs['Emission Strength'])

def malla(nombre, V, F, C=None, E=None, MR=None, mat=M):
    me = bpy.data.meshes.new(nombre); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    if C is not None:
        a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel())
        a = me.attributes.new('emis', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(E, np.float32))
        a = me.attributes.new('mr', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.c_[MR, np.zeros(len(MR))].astype(np.float32).ravel())
    me.materials.append(mat); ob = bpy.data.objects.new(nombre, me); S.collection.objects.link(ob); return ob

ORB = {'r_damaru': (0.0, 4.6, 0.9), 'r_agni': (1.05, 5.6, 1.0), 'r_agni_llama': (1.05, 5.6, 1.0), 'r_trishula': (2.1, 3.4, 1.0), 'r_chandra': (3.14, 6.3, 1.2),
       'r_naga': (4.2, 3.9, 1.0), 'r_mala': (5.25, 5.0, 1.0)}
OJO = float(env('OJO', 0))
for nm in info['partes']:
    z = np.load(os.path.join(SRC, nm + '.npz'))
    ob = malla(nm, z['V'], z['T'], z['C'], z['E'] * (np.where(z['X'] > 0, OJO, 1.0) if nm == 'kailash' else 1.0), z['MR'])   # el cauce del Kailash sólo brilla con el ojo abierto
    if nm in ORB:
        a, h, s = ORB[nm]; ob.location = (3.3 * math.cos(a + 0.6), 3.3 * math.sin(a + 0.6) - 0.4, h); ob.scale = (s * 1.8,) * 3; ob.rotation_euler = (0.25, 0.1, a)

def simple(nombre, col, emis=0.0, metal=0.0, rug=0.5, alfa=1.0):
    m = bpy.data.materials.new(nombre); m.use_nodes = True; bb = m.node_tree.nodes['Principled BSDF']
    bb.inputs['Base Color'].default_value = tuple(col) + (1,); bb.inputs['Metallic'].default_value = metal; bb.inputs['Roughness'].default_value = rug
    if emis: bb.inputs['Emission Color'].default_value = tuple(col) + (1,); bb.inputs['Emission Strength'].default_value = emis
    if alfa < 1: bb.inputs['Alpha'].default_value = alfa
    return m
# mar espejo
bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 300, 0)); mar = bpy.context.object; mar.name = 'mar'
mm = bpy.data.materials.new('mar'); mm.use_nodes = True; bb = mm.node_tree.nodes['Principled BSDF']
bb.inputs['Base Color'].default_value = (0.003, 0.0, 0.0, 1); bb.inputs['Metallic'].default_value = 0.0; bb.inputs['Roughness'].default_value = 0.04
bb.inputs['Specular IOR Level'].default_value = 1.0
nz = mm.node_tree.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.9; bu = mm.node_tree.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.05
mm.node_tree.links.new(nz.outputs['Fac'], bu.inputs['Height']); mm.node_tree.links.new(bu.outputs['Normal'], bb.inputs['Normal'])
mar.data.materials.append(mm)
# postes de luz de la Wired: tres hileras hacia el horizonte, con cables en catenaria
mp = simple('poste', (0.006, 0.004, 0.004), rug=0.8)
cab = []
for fila, (x0, dx) in enumerate(((-17, -0.05), (16, 0.04), (-40, -0.18))):
    prev = None
    for i in range(14):
        y = 14 + i * 30; x = x0 + dx * (y - 14) * 3 + (6 if fila == 2 else 0); h = 13 + 2 * math.sin(i * 1.3)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.16, depth=h, location=(x, y, h / 2), vertices=8); bpy.context.object.data.materials.append(mp)
        tops = []
        for j, (w, zz) in enumerate(((3.2, h - 0.6), (2.4, h - 1.6))):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, zz)); c = bpy.context.object; c.scale = (w, 0.14, 0.14); c.data.materials.append(mp)
            tops += [(x - w / 2 + 0.2, y, zz + 0.12), (x + w / 2 - 0.2, y, zz + 0.12), (x, y, zz + 0.12)]
        if prev is not None:
            for a_, b_ in zip(prev, tops):
                P = [Vector(a_).lerp(Vector(b_), t) - Vector((0, 0, 2.2 * 4 * t * (1 - t))) for t in np.linspace(0, 1, 24)]
                cab.append(P)
        prev = tops
cd = bpy.data.curves.new('cables', 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.03
for P in cab:
    sp = cd.splines.new('POLY'); sp.points.add(len(P) - 1)
    for i, p in enumerate(P): sp.points[i].co = (p.x, p.y, p.z, 1)
oc = bpy.data.objects.new('cables', cd); S.collection.objects.link(oc); cd.materials.append(mp)
# cielo: gradiente carmesí → negro, luna creciente y el tercer ojo (planos emisores lejos)
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; wt = W.node_tree
tc = wt.nodes.new('ShaderNodeTexCoord'); sx = wt.nodes.new('ShaderNodeSeparateXYZ'); wt.links.new(tc.outputs['Generated'], sx.inputs[0])
cr = wt.nodes.new('ShaderNodeValToRGB'); wt.links.new(sx.outputs['Z'], cr.inputs['Fac'])
cr.color_ramp.elements[0].position = 0.0; cr.color_ramp.elements[0].color = (0.09, 0.004, 0.006, 1); cr.color_ramp.elements[1].position = 0.45; cr.color_ramp.elements[1].color = (0.0015, 0.0, 0.0008, 1)
el = cr.color_ramp.elements.new(0.1); el.color = (0.035, 0.0012, 0.002, 1)
wt.links.new(cr.outputs['Color'], wt.nodes['Background'].inputs['Color']); wt.nodes['Background'].inputs['Strength'].default_value = 1.0
luna = bpy.data.materials.new('luna'); luna.use_nodes = True; ln = luna.node_tree; ln.nodes.remove(ln.nodes['Principled BSDF'])
em = ln.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (0.9, 0.92, 1.0, 1); em.inputs['Strength'].default_value = 6.0
ln.links.new(em.outputs[0], ln.nodes['Material Output'].inputs['Surface'])
import bmesh
def disco(c, r, n=96):
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, radius=r, segments=n); me = bpy.data.meshes.new('d'); bm.to_mesh(me); bm.free(); return me
lun = bpy.data.objects.new('luna', disco(0, 30)); S.collection.objects.link(lun); lun.location = (240, 900, 330); lun.rotation_euler = (math.radians(90), 0, 0); lun.data.materials.append(luna)
somb = bpy.data.objects.new('sombra', disco(0, 28.5)); S.collection.objects.link(somb); somb.location = (254, 899, 338); somb.rotation_euler = (math.radians(90), 0, 0)
somb.data.materials.append(simple('sombra', (0.01, 0.0, 0.001), rug=1.0))
ojo = bpy.data.materials.new('ojo'); ojo.use_nodes = True; on = ojo.node_tree; on.nodes.remove(on.nodes['Principled BSDF'])
eo = on.nodes.new('ShaderNodeEmission'); eo.inputs['Color'].default_value = (0.7, 0.85, 1.0, 1); eo.inputs['Strength'].default_value = 12.0
on.links.new(eo.outputs[0], on.nodes['Material Output'].inputs['Surface'])
t = np.linspace(0, np.pi, 40); aw = 4 + 26 * OJO
pts = [(aw * math.sin(a), 0, 52 * math.cos(a)) for a in t] + [(-aw * math.sin(a), 0, 52 * math.cos(a)) for a in t[::-1][1:-1]]
meo = bpy.data.meshes.new('ojo'); meo.from_pydata(pts, [], [list(range(len(pts)))]); obo = bpy.data.objects.new('ojo', meo); S.collection.objects.link(obo)
obo.location = (0, 1000, 274); obo.data.materials.append(ojo)
# el Ganges: columna de luz que cae del emblema de la cima sobre el disco vacío
gm = bpy.data.materials.new('ganga'); gm.use_nodes = True; gn = gm.node_tree; gn.nodes.remove(gn.nodes['Principled BSDF'])
ge = gn.nodes.new('ShaderNodeEmission'); ge.inputs['Color'].default_value = (0.55, 0.8, 1.0, 1); ge.inputs['Strength'].default_value = 3.0
tr = gn.nodes.new('ShaderNodeBsdfTransparent'); mx = gn.nodes.new('ShaderNodeMixShader'); mx.inputs['Fac'].default_value = 0.35
gn.links.new(tr.outputs[0], mx.inputs[1]); gn.links.new(ge.outputs[0], mx.inputs[2]); gn.links.new(mx.outputs[0], gn.nodes['Material Output'].inputs['Surface'])
ge.inputs['Strength'].default_value = 1.1
GH = 14.6 - 0.75 - 1.3                     # del emblema de la cima del arco al disco del altar
bpy.ops.mesh.primitive_cylinder_add(radius=0.03, depth=GH, location=(0, 0, 1.3 + GH / 2), vertices=16); bpy.context.object.data.materials.append(gm)
bpy.ops.mesh.primitive_cylinder_add(radius=0.22, depth=GH, location=(0, 0, 1.3 + GH / 2), vertices=24); col = bpy.context.object
gm2 = gm.copy(); gm2.node_tree.nodes['Mix Shader'].inputs['Fac'].default_value = 0.025; col.data.materials.append(gm2)
# niebla carmesí (sólo en final: cara en CPU)
if env('NIEBLA', '0') == '1':
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 120, 40)); nb = bpy.context.object; nb.scale = (400, 300, 80); nb.name = 'niebla'
    vm = bpy.data.materials.new('niebla'); vm.use_nodes = True; vt = vm.node_tree; vt.nodes.remove(vt.nodes['Principled BSDF'])
    pv = vt.nodes.new('ShaderNodeVolumePrincipled'); pv.inputs['Color'].default_value = (0.8, 0.25, 0.25, 1); pv.inputs['Density'].default_value = 0.0035
    vt.links.new(pv.outputs[0], vt.nodes['Material Output'].inputs['Volume']); nb.data.materials.append(vm)
# luces: el fuego del arco, el disco vacío, recorte frío
def luz(nombre, tipo, loc, energia, color, **kw):
    d = bpy.data.lights.new(nombre, tipo); d.energy = energia; d.color = color
    for k_, v in kw.items(): setattr(d, k_, v)
    o = bpy.data.objects.new(nombre, d); S.collection.objects.link(o); o.location = loc; o.visible_glossy = False; return o
luz('fuego', 'POINT', (0, 0.8, 7.6), 9000, (1.0, 0.45, 0.12), shadow_soft_size=3.0)
luz('disco', 'POINT', (0, 0, 2.2), 900, (0.45, 0.7, 1.0), shadow_soft_size=0.6)
l = luz('recorte', 'AREA', (0, 30, 18), 26000, (0.6, 0.12, 0.12), size=30); l.rotation_euler = (Vector((0, 0, 4)) - Vector((0, 30, 18))).to_track_quat('-Z', 'Y').to_euler()
l = luz('frente', 'AREA', (-10, -18, 6), 2200, (0.5, 0.65, 1.0), size=8); l.rotation_euler = (Vector((0, 0, 3)) - Vector((-10, -18, 6))).to_track_quat('-Z', 'Y').to_euler()
# cámara = vista inicial de la web
cam_p = [float(v) for v in env('CAM', '0,-24,4.5').split(',')]; mira = [float(v) for v in env('MIRA', '0,0.8,6.6').split(',')]
cd_ = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd_); S.collection.objects.link(co); S.camera = co
co.location = cam_p; co.rotation_euler = (Vector(mira) - Vector(cam_p)).to_track_quat('-Z', 'Y').to_euler()
cd_.sensor_fit = 'VERTICAL'; cd_.angle_y = 0.75; cd_.clip_end = 4000
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = MUESTRAS; S.cycles.use_denoising = True
S.cycles.max_bounces = 6; S.render.resolution_x = ANCHO; S.render.resolution_y = ALTO
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Punchy'; S.view_settings.exposure = float(env('EXPO', 0.0))
S.render.filepath = os.path.abspath(SAL); bpy.ops.render.render(write_still=True)
# resplandor (bloom) en posproceso
from PIL import Image, ImageFilter
im = np.asarray(Image.open(SAL).convert('RGB'), np.float32) / 255
luzp = np.clip(im - 0.62, 0, 1) / 0.38; acc = np.zeros_like(im)
for r, w in ((3, 0.5), (12, 0.4), (40, 0.35)):
    acc += np.asarray(Image.fromarray((luzp * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * ANCHO / 1600)), np.float32) / 255 * w
Image.fromarray((np.clip(1 - (1 - im) * (1 - np.clip(acc, 0, 1)), 0, 1) * 255).astype(np.uint8)).save(SAL)
print('OK')
