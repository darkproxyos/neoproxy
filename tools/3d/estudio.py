"""ESTUDIO · render de estudio y animación con Blender (bpy). Fotos fijas por vista y giro de 360° en video.
uso: python estudio.py salida_prefijo muestras resolucion vistas pieza:material [pieza:material ...]
- pieza: .npz (V,T) o .stl/.obj/.glb/.gltf/.fbx; material de la paleta, o 'propio' para usar el del archivo (GLB con textura),
  o 'vc' para pintar con los colores por vértice del npz (C, RGB lineal 0-1), p. ej. una textura transferida
- vistas: front, 34, side, top, atras, 34i, 34a, heroe, lado2, bajo … y 'giro' (video 360°)
- variables: DIST, TGT=x,y,z, BG, FLOOR (z del piso), EMIS (brillo de lo emisivo; EMIS_<material> para uno solo), FRAMES (giro, 120), ELEV (giro, 10°),
  PULSO=1 (lo emisivo late durante el giro), FPS (30)
Ejes: x derecha, y adelante (la cara mira a +y), z arriba; mm."""
import sys, os, math, subprocess, numpy as np, bpy
from mathutils import Vector

pre, SAMP, RES, VIEWS = os.path.abspath(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4].split(',')
items = [os.path.abspath(i.rsplit(':', 1)[0]) + (':' + i.rsplit(':', 1)[1] if ':' in i else '') for i in sys.argv[5:]]
env = os.environ.get
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = {'negro': ((0.022, 0.022, 0.025), 0.42), 'gris': ((0.31, 0.315, 0.32), 0.6), 'blanco': ((0.80, 0.80, 0.79), 0.45),
       'oscuro': ((0.03, 0.03, 0.035), 0.5), 'led': ((0, 0, 0), 0.3),
       'mate': ((0.018, 0.018, 0.02), 0.62), 'verde': ((0, 0, 0), 0.3), 'violeta': ((0, 0, 0), 0.3),
       'morado': ((0.20, 0.07, 0.42), 0.42), 'azul': ((0.01, 0.03, 0.08), 0.08), 'carbono': ((0.02, 0.02, 0.022), 0.25),
       'blanco2': ((0.85, 0.85, 0.86), 0.35), 'rojo': ((0.62, 0.025, 0.03), 0.38), 'rojoled': ((0, 0, 0), 0.3),
       'humo': ((0.012, 0.012, 0.016), 0.05),
       'escama': ((0.030, 0.085, 0.040), 0.46), 'neon': ((0, 0, 0), 0.3), 'hueso': ((0.78, 0.73, 0.60), 0.45),
       'purpura': ((0.20, 0.02, 0.36), 0.35), 'lentev': ((0.004, 0.03, 0.012), 0.05), 'plata': ((0.66, 0.68, 0.72), 0.34),
       'acero': ((0.045, 0.05, 0.065), 0.4), 'azulled': ((0, 0, 0), 0.3), 'lentea': ((0.005, 0.015, 0.04), 0.05),
       'verdeneon': ((0.06, 0.85, 0.22), 0.35), 'pmorado': ((0.17, 0.04, 0.36), 0.36),
       'oliva': ((0.075, 0.13, 0.05), 0.5), 'escama_n': ((0.16, 0.42, 0.10), 0.4), 'iris': ((0, 0, 0), 0.3),
       'cableazul': ((0.02, 0.05, 0.14), 0.3), 'carne': ((0.62, 0.30, 0.27), 0.5), 'sangre': ((0.16, 0.012, 0.018), 0.42),
       'sangre2': ((0.36, 0.03, 0.04), 0.38), 'huesonegro': ((0.035, 0.028, 0.03), 0.35), 'violeta2': ((0.22, 0.05, 0.42), 0.32),
       'rojoojo': ((0, 0, 0), 0.2), 'granate': ((0.12, 0.015, 0.025), 0.4), 'vidrio': ((0.9, 0.95, 1.0), 0.02),
       'esclera': ((0.82, 0.80, 0.74), 0.4), 'azulint': ((0, 0, 0), 0.3), 'rojoint': ((0, 0, 0), 0.3), 'vc': ((0.5, 0.5, 0.5), 0.42)}
MET = {'plata': 1.0, 'acero': 0.65}
EMI = {'led': (0.35, 0.9, 1.0), 'verde': (0.25, 1.0, 0.2), 'violeta': (0.62, 0.12, 1.0), 'rojoled': (1.0, 0.12, 0.08),
       'neon': (0.0, 1.0, 0.62), 'azulled': (0.25, 0.58, 1.0), 'iris': (0.55, 1.0, 0.05), 'rojoojo': (0.85, 0.02, 0.02), 'azulint': (0.2, 0.55, 1.0), 'rojoint': (1.0, 0.04, 0.02)}

def material(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; rgb, r = COL[kind]
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = r
    if kind in EMI:
        b.inputs['Emission Color'].default_value = (*EMI[kind], 1); b.inputs['Emission Strength'].default_value = float(env('EMIS_' + kind, env('EMIS', 3)))   # EMIS_<material> por pieza
    if kind in MET: b.inputs['Metallic'].default_value = MET[kind]
    if kind == 'vc':                                                           # colores por vértice del npz
        at = m.node_tree.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'
        m.node_tree.links.new(at.outputs['Color'], b.inputs['Base Color'])
    if kind == 'vidrio': b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['IOR'].default_value = 1.45
    if kind in ('azul', 'humo', 'lentev', 'lentea', 'cableazul'):
        b.inputs['Coat Weight'].default_value = 1.0
    if kind == 'carbono':
        nt = m.node_tree; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (0.42, 0.42, 0.42)
        ck = nt.nodes.new('ShaderNodeTexChecker'); ck.inputs['Scale'].default_value = 1.0
        ck.inputs['Color1'].default_value = (0.045, 0.045, 0.05, 1); ck.inputs['Color2'].default_value = (0.008, 0.008, 0.01, 1)
        nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], ck.inputs['Vector'])
        nt.links.new(ck.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.04
        b.inputs['Metallic'].default_value = 0.35
    return m


EMIT_NODES = []

def load(path, kind):
    ext = os.path.splitext(path)[1].lower()
    if ext == '.npz':
        d = np.load(path); F, k = (d['Q'], 4) if 'Q' in d else (d['T'], 3); V = d['V']
        me = bpy.data.meshes.new(os.path.basename(path)); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
        me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32))
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32))
        me.update(calc_edges=True)
        if 'C' in d and len(d['C']) == len(V):
            C = np.asarray(d['C'], np.float32)[:, :3]; at = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
            at.data.foreach_set('color', np.c_[C, np.ones(len(C), np.float32)].ravel())
        if env('SMOOTH'): me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(float(env('SMOOTH'))))
        else: me.shade_flat()
        ob = bpy.data.objects.new(os.path.basename(path), me); bpy.context.collection.objects.link(ob); obs = [ob]
    else:
        before = set(bpy.context.scene.objects)
        if ext in ('.glb', '.gltf'): bpy.ops.import_scene.gltf(filepath=path)
        elif ext == '.obj': bpy.ops.wm.obj_import(filepath=path)
        elif ext == '.fbx': bpy.ops.import_scene.fbx(filepath=path)
        elif ext == '.stl': bpy.ops.wm.stl_import(filepath=path)
        obs = [o for o in bpy.context.scene.objects if o not in before and o.type == 'MESH']
        for o in obs:
            if env('ESCALA'): o.scale = [s * float(env('ESCALA')) for s in o.scale]
            if env('ROTZ'):                                                    # girar para que la cara mire a +y
                o.rotation_mode = 'XYZ'; o.rotation_euler[2] += math.radians(float(env('ROTZ')))
    if kind != 'propio':
        m = material(kind)
        for ob in obs: ob.data.materials.clear(); ob.data.materials.append(m)
        if kind in EMI: EMIT_NODES.append(m.node_tree.nodes['Principled BSDF'])
    else:
        for ob in obs:
            for ms in ob.material_slots:
                if ms.material and ms.material.use_nodes:
                    for nd in ms.material.node_tree.nodes:
                        if nd.type == 'BSDF_PRINCIPLED' and nd.inputs['Emission Strength'].default_value > 0: EMIT_NODES.append(nd)
    return obs

for it in items:
    path, kind = it.rsplit(':', 1) if ':' in it else (it, 'gris')
    load(path, kind)

bpy.ops.mesh.primitive_plane_add(size=40000, location=(0, 0, float(env('FLOOR', '-175'))))
fl = bpy.context.active_object; fm = bpy.data.materials.new('piso'); fm.use_nodes = True
fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.025, 0.025, 0.03, 1)
fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
fl.data.materials.append(fm)
S = bpy.context.scene
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.render.resolution_x = RES; S.render.resolution_y = int(RES * float(env('ASPECTO', 1.1)))
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True
_bg = float(env('BG', '0.03')); S.world.node_tree.nodes['Background'].inputs['Color'].default_value = (_bg, _bg, _bg * 1.1, 1)

def area(loc, size, energy, color=(1, 1, 1)):
    L = bpy.data.lights.new('a', 'AREA'); L.size = size; L.energy = energy; L.color = color
    o = bpy.data.objects.new('a', L); bpy.context.collection.objects.link(o); o.location = loc; o.visible_camera = False
    o.rotation_euler = Vector((0, 0, -1)).rotation_difference((Vector((0, 20, -10)) - Vector(loc)).normalized()).to_euler()
area((-380, 560, 420), 380, 3.4e6)
area((560, 320, 60), 300, 1.1e6, (0.85, 0.9, 1))
area((80, -520, 460), 260, 1.6e6)
area((0, 500, -260), 300, 0.5e6)

cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); bpy.context.collection.objects.link(co); S.camera = co
cam.lens = 85; cam.clip_end = 40000
target = Vector(tuple(map(float, env('TGT', '0,30,-10').split(','))))
DIST = float(env('DIST', 1000))
POS = {'front': (0, 6), '34': (38, 14), 'side': (85, 6), 'top': (25, 40), 'lado': (68, 10), 'bajo': (20, -30), 'atras': (160, 12),
       '34i': (-38, 14), '34a': (128, 10), 'lado2': (-95, 8), 'heroe': (-34, 6)}
base_emis = [n.inputs['Emission Strength'].default_value for n in EMIT_NODES]

def place(az, el):
    a, e = math.radians(az), math.radians(el)
    co.location = target + Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))) * DIST
    co.rotation_euler = (target - co.location).to_track_quat('-Z', 'Y').to_euler()

for v in VIEWS:
    if v != 'giro':
        place(*POS[v]); S.render.filepath = f'{pre}_{v}.png'; bpy.ops.render.render(write_still=True); continue
    N = int(env('FRAMES', 120)); el = float(env('ELEV', 10)); fps = int(env('FPS', 30))
    for i in range(N):
        place(-180 + 360.0 * i / N, el)
        if env('PULSO'):
            k = 1.0 + 0.6 * math.sin(4 * math.pi * i / N)
            for n_, b_ in zip(EMIT_NODES, base_emis): n_.inputs['Emission Strength'].default_value = b_ * k
        S.render.filepath = f'{pre}_giro_{i:04d}.png'; bpy.ops.render.render(write_still=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', str(fps), '-i', f'{pre}_giro_%04d.png',
                    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', f'{pre}_giro.mp4'], check=True)
print('OK')
