"""GENOS · 6: exporta Genos y la Forja para la web (formato 'NPX2' de snake/d3_web.py + JSON).
Genos va en mm (la web lo escala con escala_busto y lo sube a H0); la Forja en metros. Color sRGB + emisión en alfa;
las piezas de Genos llevan además metal/rugosidad. Se deciman en Blender conservando color y atributos.
uso: python g6_web.py CARPETA_g2 CARPETA_g4 SALIDA"""
import sys, os, json, struct, gzip, glob
import numpy as np, bpy
G2, G4, OUT = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(OUT, exist_ok=True)

def pad(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
def nombre(s): b = s.encode(); return struct.pack('<I', len(b)) + pad(b)
srgb8 = lambda c: np.round(np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)

def parte(nm, V, F, C, E, MR=None):
    V = np.asarray(V, np.float64); F = np.asarray(F, np.int64); nv = len(V); big = nv > 65535
    fl = 2 | (4 if MR is not None else 0) | (16 if big else 0)
    lo = V.min(0) - 1e-4; hi = V.max(0) + 1e-4; q = np.round((V - lo) / (hi - lo) * 65535).astype(np.uint16)
    b = nombre(nm) + struct.pack('<IIII', 0, fl, nv, len(F)) + struct.pack('<6f', *lo, *hi) + pad(q.tobytes())
    b += np.c_[srgb8(C), u8(np.asarray(E) / 4.0)].astype(np.uint8).tobytes()          # emisión 0-4 → alfa 0-1 (la web multiplica por 4)
    if MR is not None: b += np.c_[u8(MR[:, 0]), u8(MR[:, 1]), np.zeros((nv, 2), np.uint8)].astype(np.uint8).tobytes()
    b += pad(F.astype(np.uint32 if big else np.uint16).tobytes())
    return b

def decimar(V, F, attrs, objetivo):
    if len(F) <= objetivo: return V, F, attrs
    me = bpy.data.meshes.new('d'); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
    for k, v in attrs.items():
        a = me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[v, np.ones(len(v))].astype(np.float32).ravel())
    ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob)
    for o in bpy.context.scene.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = objetivo / len(F); md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec'); me = ob.data
    V2 = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V2)
    F2 = np.zeros(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F2)
    out = {}
    for k in attrs:
        c = np.zeros(len(me.vertices) * 4, np.float32); me.color_attributes[k].data.foreach_get('color', c); out[k] = c.reshape(-1, 4)[:, :3]
    bpy.data.objects.remove(ob, do_unlink=True)
    return V2.reshape(-1, 3), F2.reshape(-1, 3), out

blob = []; man = dict(partes={})
OBJ = dict(cabeza=88000, torso=60000, brazo_d=46000, brazo_i=46000, ojo=2000, nucleo=34000, bisel=6000, collar=14000, compuerta_d=2400, compuerta_i=2400, brasa=1300)
for f in sorted(glob.glob(f'{G2}/*.npz')):
    nm = os.path.basename(f)[:-4]; z = np.load(f)
    V, F, at = decimar(z['V'], z['T'], dict(C=z['C'], X=np.c_[z['E'] / 4.0, z['MT'], z['R']]), OBJ.get(nm, 10 ** 9))
    blob.append(parte('g_' + nm, V, F, at['C'], at['X'][:, 0] * 4.0, MR=at['X'][:, 1:3])); man['partes']['g_' + nm] = dict(v=len(V), c=len(F))
    print('g_' + nm, len(V), len(F), flush=True)
for f in sorted(glob.glob(f'{G4}/*.npz')):
    nm = os.path.basename(f)[:-4]; z = np.load(f)
    blob.append(parte('f_' + nm, z['V'], z['T'], z['C'], z['E'])); man['partes']['f_' + nm] = dict(v=len(z['V']), c=len(z['T']))
    print('f_' + nm, len(z['V']), len(z['T']), flush=True)

data = b'NPX2' + struct.pack('<I', len(blob)) + b''.join(blob)
open(f'{OUT}/forja.bin.gz', 'wb').write(gzip.compress(data, 9))
fj = json.load(open(f'{G4}/forja.json')); dt = json.load(open(f'{G2}/detalle.json'))
man.update(version=1, bytes=dict(bin=len(data), gz=os.path.getsize(f'{OUT}/forja.bin.gz')), forja=fj, genos=dt,
           ejes='taller: x derecha, y adelante, z arriba (Genos en mm, la Forja en m); la web convierte a (x, z, −y)',
           emision='alfa del color × 4')
json.dump(man, open(f'{OUT}/forja.json', 'w'), indent=1, ensure_ascii=False)
print('OK', man['bytes'])
