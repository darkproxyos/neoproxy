"""DOMINIO DE SNAKE · 3: exporta la selva y la serpiente para la web (formato 'NPX2' + JSON + texturas WebP).
Partes: mallas fijas de la selva (color sRGB + emisión en alfa; en las trazas, la fase para los pulsos), prototipos con sus
matrices de instancia (la web los expande), y las piezas de la serpiente decimadas (color + emisión, metal y rugosidad).
uso: python d3_web.py SALIDA"""
import sys, os, json, struct, gzip, math, shutil
import numpy as np, bpy
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
SEL, PARTES, CP, TEX = f'{HERE}/selva', f'{HERE}/partes', f'{HERE}/cuerpo_p', f'{HERE}/tex'

def pad(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
def nombre(s): b = s.encode(); return struct.pack('<I', len(b)) + pad(b)
srgb8 = lambda c: np.round(np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)

def parte(nm, V, F, C, E, MR=None, fase=None, inst=None):
    V = np.asarray(V, np.float64); F = np.asarray(F, np.int64); nv = len(V)
    big = nv > 65535
    fl = 2 | (4 if MR is not None else 0) | (8 if fase is not None else 0) | (16 if big else 0)
    lo = V.min(0) - 1e-4; hi = V.max(0) + 1e-4; q = np.round((V - lo) / (hi - lo) * 65535).astype(np.uint16)
    b = nombre(nm) + struct.pack('<IIII', 1 if inst is not None else 0, fl, nv, len(F)) + struct.pack('<6f', *lo, *hi) + pad(q.tobytes())
    b += np.c_[srgb8(C), u8(E)].astype(np.uint8).tobytes()
    if MR is not None: b += np.c_[u8(MR[:, 0]), u8(MR[:, 1]), np.zeros((nv, 2), np.uint8)].astype(np.uint8).tobytes()
    if fase is not None:
        esc = float(max(fase.max(), 1e-3) / 65535); b += struct.pack('<f', esc) + pad(np.round(fase / esc).astype(np.uint16).tobytes())
    b += pad(F.astype(np.uint32 if big else np.uint16).tobytes())
    if inst is not None: b += struct.pack('<I', len(inst)) + np.asarray(inst, np.float32).tobytes()
    return b

def trozos(V, F, lim=65000):
    """parte una malla grande en trozos de < 65 k vértices (índices de 16 bits)"""
    orden = np.argsort(V[F].mean(1)[:, 0] + 1e-3 * V[F].mean(1)[:, 1]); F = F[orden]; out = []; i = 0
    while i < len(F):
        j = min(len(F), i + 1)
        lo_, hi_ = i, len(F)
        while lo_ < hi_:                                                  # mayor j con < lim vértices únicos
            mid = (lo_ + hi_ + 1) // 2
            if len(np.unique(F[i:mid])) <= lim: lo_ = mid
            else: hi_ = mid - 1
        j = max(lo_, i + 1); u, inv = np.unique(F[i:j], return_inverse=True); out.append((u, inv.reshape(-1, 3))); i = j
    return out

blob = []; man = dict(partes={})
for k in ('suelo', 'trazas', 'troncos', 'hojas', 'lianas', 'rocas', 'nucleo'):
    z = np.load(f'{SEL}/g_{k}.npz'); V, F, C, E, X = z['V'], z['T'], z['C'], z['E'], z['X']
    for n_, (u, Fi) in enumerate(trozos(V, F)):
        nm = f'{k}_{n_}'; blob.append(parte(nm, V[u], Fi, C[u], E[u], fase=X[u] if k == 'trazas' else None)); man['partes'][nm] = dict(v=len(u), c=len(Fi))
for f in sorted(os.listdir(SEL)):
    if not f.startswith('p_'): continue
    z = np.load(f'{SEL}/{f}'); nm = f[2:-4]
    blob.append(parte(nm, z['V'], z['T'], z['C'], z['E'], inst=z['M'])); man['partes'][nm] = dict(v=len(z['V']), c=len(z['T']), instancias=len(z['M']))

# ---------- serpiente: decimar en Blender conservando color y atributos ----------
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

OBJ = dict(cabeza=26000, mandibula=9000, ojos=1600, pupilas=800, fosetas=1200, placa=1300)
for f in sorted(os.listdir(PARTES)) + ['placa.npz', 'conector.npz']:
    src = f'{CP}/{f}' if f in ('placa.npz', 'conector.npz') else f'{PARTES}/{f}'
    if not f.endswith('.npz'): continue
    z = np.load(src); nm = 'sk_' + f[:-4]
    V, F, at = decimar(z['V'], z['T'], dict(C=z['C'], X=np.c_[z['E'], z['MT'], z['R']]), OBJ.get(f[:-4], 10 ** 9))
    blob.append(parte(nm, V, F, at['C'], at['X'][:, 0], MR=at['X'][:, 1:3])); man['partes'][nm] = dict(v=len(V), c=len(F))
    print(nm, len(F), flush=True)

data = b'NPX2' + struct.pack('<I', len(blob)) + b''.join(blob)
open(f'{OUT}/dominio.bin.gz', 'wb').write(gzip.compress(data, 9))
for k, q in (('color', 85), ('normal', 90), ('emis', 85), ('orm', 85)):
    im = Image.open(f'{TEX}/escamas_{k}.png'); im = im.convert('L') if k == 'emis' else im.convert('RGB')
    im.save(f'{OUT}/escamas_{k}.webp', quality=q, method=6)
sel = json.load(open(f'{SEL}/selva.json'))
man.update(version=1, bytes=dict(bin=len(data), gz=os.path.getsize(f'{OUT}/dominio.bin.gz')),
           selva=dict(radio=sel['radio'], obstaculos=sel['obstaculos'], altura=sel['altura']),
           serpiente=dict(escala_mm_a_m=0.006, largo_mm=1700, radio_ref_mm=30, collar_y_mm=-22, pivote_mandibula_mm=[0, -6, -6], paso_placa_mm=24,
                          radio='21 → 34 (t 0,32) → 4,2 en la punta; sección 1,12 r ancho, 0,92 r alto, vientre plano −0,74 r'))
json.dump(man, open(f'{OUT}/dominio.json', 'w'), indent=1, ensure_ascii=False)
print('OK', man['bytes'])
