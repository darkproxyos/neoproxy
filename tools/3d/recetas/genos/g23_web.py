"""GENOS v4 · 23: exporta el cuerpo militar completo (g21, ya posado) y su cuarto (g9) para la web, en el mismo formato
NPX3 de la v3 (ver g11): cada objeto con orden de montaje es una pieza (índice u16 por vértice + tabla de centro y orden),
las zonas van separadas porque la web las cuelga de pivotes distintos: to (torso y cuello), bd / bi (brazos, del hombro
para afuera), cb (cabeza). Color por vértice desde el material, emisión, metal y rugosidad. Cada zona se decima en Blender (colapso: las piezas son
componentes sueltos, el índice de pieza se conserva) y se parte en trozos de piezas enteras de menos de 65 536 vértices.
Sin desgaste de cantos (por vértice aclararía placas enteras). Los mazos del techo y de la nuca no se exportan: el cuarto los rehace desde las anclas (los de la nuca, la web).
uso: python g23_web.py CUERPO.blend CARPETA_g9 SALIDA [MEDIR]"""
import sys, os, json, struct, gzip, glob
import numpy as np, bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
BLEND, G9, OUT = sys.argv[sys.argv.index('--') + 1:][:3] if '--' in sys.argv else sys.argv[1:4]
MEDIR = 'MEDIR' in sys.argv
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=BLEND)
S = bpy.context.scene

def pad(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
def nombre(s): b = s.encode(); return struct.pack('<I', len(b)) + pad(b)
srgb8 = lambda c: np.round(np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
def parte(nm, V, F, C, E, MT, R, X=None, K=None, piezas=None, UV=None):
    V = np.asarray(V, np.float64); F = np.asarray(F, np.int64); nv = len(V); big = nv > 65535
    fl = 2 | 4 | (16 if big else 0) | (32 if K is not None else 0) | (64 if UV is not None else 0)
    lo = V.min(0) - 1e-4; hi = V.max(0) + 1e-4; q = np.round((V - lo) / (hi - lo) * 65535).astype(np.uint16)
    b = nombre(nm) + struct.pack('<IIII', 0, fl, nv, len(F)) + struct.pack('<6f', *lo, *hi) + pad(q.tobytes())
    b += np.c_[srgb8(C), u8(np.asarray(E) / 4.0)].astype(np.uint8).tobytes()
    b += np.c_[u8(MT), u8(R), u8(np.zeros(nv) if X is None else X), np.zeros(nv, np.uint8)].astype(np.uint8).tobytes()
    if K is not None: b += pad(np.asarray(K, np.uint16).tobytes()) + struct.pack('<I', len(piezas)) + np.asarray(piezas, np.float32).tobytes()
    if UV is not None: b += np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16).tobytes()
    b += pad(F.astype(np.uint32 if big else np.uint16).tobytes())
    return b

# ---------------- materiales → (color lineal, emisión 0–4, metal, rugosidad) ----------------
PALETA = {'pintura': (0.017, 0.018, 0.02), 'pintura_b': (0.017, 0.018, 0.02), 'pintura_titanio': (0.12, 0.124, 0.128), 'pintura_titanio_b': (0.12, 0.124, 0.128),
          'pintura_clara': (0.3, 0.31, 0.3), 'pintura_hueso': (0.6, 0.575, 0.5)}
def props(mat):
    if mat is None: return (0.3, 0.3, 0.3), 0.0, 0.5, 0.5
    n = mat.name.split('.')[0]; b = mat.node_tree.nodes.get('Principled BSDF') if mat.use_nodes else None
    if b is None: return (0.3, 0.3, 0.3), 0.0, 0.5, 0.5
    col = tuple(b.inputs['Base Color'].default_value[:3]); met = b.inputs['Metallic'].default_value; rug = b.inputs['Roughness'].default_value
    if n in PALETA: col, met, rug = PALETA[n], 0.0, 0.5
    if n == 'peligro' or n == 'etiqueta': col = (0.45, 0.3, 0.02)
    if n == 'trenzado': col, rug = (0.02, 0.022, 0.026), 0.45
    k = b.inputs['Emission Strength'].default_value
    if k > 0.01:
        ce = np.array(b.inputs['Emission Color'].default_value[:3]); return tuple(ce), float(min(4.0, k / 3.5)), 0.0, 0.3
    if n == 'vidrio': col = (0.04, 0.05, 0.06)
    return col, 0.0, float(met), float(rug)

def zona_de(o):
    p = o
    while p is not None:
        if p.name == 'raiz_brazo_d': return 'bd'
        if p.name == 'raiz_brazo_i': return 'bi'
        if p.name == 'cabeza': return 'cb'
        p = p.parent
    return 'to'
ESPECIALES = {'cuerpo_nucleo_brasa': 'g_brasa', 'cuerpo_nucleo_compuerta_d': 'g_compuerta_d', 'cuerpo_nucleo_compuerta_i': 'g_compuerta_i',
              'cabeza_ojo_hex_iris': 'g_ojo_hex', 'cabeza_ojo_hex_globo': 'g_ojo_hex',                 # v4
              'cabeza_visor': 'g_ojo_hex', 'cabeza_ojo_hex': 'g_ojo_hex', 'cabeza_ojo_lente_luz': 'g_ojo_hex'}    # v5: el visor late con los ojos
ORDEN0 = {'to': (0.0, 0.55), 'bd': (0.25, 0.65), 'bi': (0.25, 0.65), 'cb': (0.4, 0.55)}   # inicio y tramo del ensamble por zona

dg = bpy.context.evaluated_depsgraph_get()
grupos = {}                                                     # (zona o especial) → listas
n_obj = 0
for o in bpy.data.objects:
    if o.type != 'MESH' or o.hide_render or not ('montaje' in o or 'ruta' in o): continue
    if o.name.startswith('mazo_techo'): continue
    if o.get('material') == 'vidrio': continue                  # en la web el vidrio sería opaco y taparía el hexagrama y el emisor
    ev = o.evaluated_get(dg); me = ev.to_mesh()
    if len(me.polygons) == 0: ev.to_mesh_clear(); continue
    me.calc_loop_triangles()
    nv = len(me.vertices); V = np.zeros(nv * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    M = np.array(o.matrix_world); V = V @ M[:3, :3].T + M[:3, 3]
    T = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
    if np.linalg.det(M[:3, :3]) < 0: T = T[:, [0, 2, 1]]
    mi = np.zeros(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('material_index', mi)
    mats = [s.material for s in o.material_slots] or [None]
    C = np.zeros((nv, 3)); E = np.zeros(nv); MT = np.zeros(nv); R = np.zeros(nv)
    for j, mt in enumerate(mats):
        col, e, met, rug = props(mt); sel = np.unique(T[mi == j]) if len(mats) > 1 else np.arange(nv)
        C[sel] = col; E[sel] = e; MT[sel] = met; R[sel] = rug
    # (el desgaste de los cantos no se pasa a la web: por vértice, en placas de pocos vértices, aclara la placa entera)
    ev.to_mesh_clear()
    z = zona_de(o); clave = ESPECIALES.get(o.name, z)
    a0, da = ORDEN0[z]; orden = a0 + da * float(o.get('orden', 0.5))
    g = grupos.setdefault(clave, dict(zona=z, V=[], F=[], C=[], E=[], MT=[], R=[], K=[], PZ=[], n=0))
    k = len(g['PZ']); g['V'].append(V); g['F'].append(T + g['n']); g['C'].append(C); g['E'].append(E); g['MT'].append(MT); g['R'].append(R)
    g['K'].append(np.full(nv, k)); g['PZ'].append([*V.mean(0), orden]); g['n'] += nv; n_obj += 1
for k, g in grupos.items():
    for c in ('V', 'F', 'C', 'E', 'MT', 'R', 'K'): g[c] = np.concatenate(g[c])
    g['PZ'] = np.array(g['PZ'], np.float32)
    print(f'{k:14s} {g["zona"]} piezas {len(g["PZ"]):5d}  vértices {len(g["V"]):8d}  triángulos {len(g["F"]):8d}', flush=True)
print('objetos', n_obj)
if MEDIR: sys.exit(0)

def decimar(V, F, attrs, objetivo):
    if len(F) <= objetivo: return V, F, attrs
    me = bpy.data.meshes.new('d'); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
    for k, v in attrs.items():
        a = me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[v, np.ones(len(v))].astype(np.float32).ravel())
    ob = bpy.data.objects.new('d', me); S.collection.objects.link(ob)
    for o in S.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = objetivo / len(F); md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec'); me = ob.data
    V2 = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V2)
    F2 = np.zeros(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F2)
    out = {}
    for k in attrs:
        c = np.zeros(len(me.vertices) * 4, np.float32); me.color_attributes[k].data.foreach_get('color', c); out[k] = c.reshape(-1, 4)[:, :3]
    bpy.data.objects.remove(ob, do_unlink=True); bpy.data.meshes.remove(me)
    return V2.reshape(-1, 3), F2.reshape(-1, 3), out
def trozos(K, maxv=65000):
    ks, por = np.unique(K, return_counts=True); gr, act, n = [], [], 0
    for k, c in zip(ks, por):
        if n + c > maxv and act: gr.append(act); act, n = [], 0
        act.append(k); n += c
    if act: gr.append(act)
    return gr

OBJ = {'to': int(os.environ.get('T_TO', 240000)), 'bd': int(os.environ.get('T_BRAZO', 210000)), 'bi': int(os.environ.get('T_BRAZO', 210000)), 'cb': int(os.environ.get('T_CB', 110000))}
blob = []; man = dict(partes={}, zonas={}, piezas=0)
def emitir(nm, zona, V, F, C, E, MT, R, K, PZ):
    for i, ks in enumerate(trozos(K)):
        sel = np.isin(K, ks); idx = np.full(len(V), -1); idx[sel] = np.arange(sel.sum())
        Fs = F[np.all(sel[F], axis=1)]; Fs = idx[Fs]
        loc = {k: j for j, k in enumerate(ks)}; Kl = np.array([loc[k] for k in K[sel]], np.int64)
        n_ = f'{nm}#{i}' if i else nm
        blob.append(parte(n_, V[sel], Fs, C[sel], E[sel], MT[sel], R[sel], K=Kl, piezas=PZ[ks]))
        man['partes'][n_] = dict(zona=zona, v=int(sel.sum()), c=len(Fs), piezas=len(ks))
        man['zonas'].setdefault(zona, []).append(n_); man['piezas'] += len(ks)
        print(f'{n_:16s} {zona} {sel.sum():7d} v {len(Fs):7d} t {len(ks):5d} piezas', flush=True)
for clave, g in grupos.items():
    obj = OBJ[clave] if clave in OBJ else 6000
    V, F, at = decimar(g['V'], g['F'], dict(A=g['C'], B=np.c_[g['E'] / 4.0, g['MT'], g['R']], Kf=np.c_[g['K'], g['K'], g['K']].astype(np.float32)), obj)
    Kd = np.round(at['Kf'][:, 0]).astype(np.int64)
    nm = clave if clave.startswith('g_') else {'to': 'cuerpo', 'bd': 'bd_brazo', 'bi': 'bi_brazo', 'cb': 'cb_cabeza'}[clave]
    emitir(nm, g['zona'], V, F.astype(np.int64), at['A'], at['B'][:, 0] * 4.0, at['B'][:, 1], at['B'][:, 2], Kd, g['PZ'])

# ---------------- cuarto (g9, en metros) ----------------
for f in sorted(glob.glob(f'{G9}/*.npz')):
    nm = os.path.basename(f)[:-4]; z = np.load(f); n = len(z['V'])
    if nm == 'cables_nuca': continue
    metal = 0.9 if nm.startswith('fab_') or nm == 'techo' else 0.25
    X = z['X'] if nm == 'leds' else (z['X'] / 100.0 if nm == 'pantallas' else None)
    blob.append(parte('q_' + nm, z['V'], z['T'], z['C'], z['E'], np.full(n, metal), np.full(n, 0.5 if nm == 'suelo' else 0.35), X=X, UV=z['U'] if nm == 'pantallas' else None))
    man['partes']['q_' + nm] = dict(zona='cuarto', v=n, c=len(z['T'])); print(f'q_{nm:14s} {n:7d} v {len(z["T"]):7d} t', flush=True)

# ---------------- manifiesto ----------------
info = json.load(open(os.path.splitext(BLEND)[0] + '.json'))
cuarto = json.load(open(f'{G9}/cuarto.json'))
D = bpy.data.objects
def mundo(n, p=(0, 0, 0)):
    from mathutils import Vector
    return list(D[n].matrix_world @ Vector(p))
emisor = [o for o in D if o.name.startswith('palma_emisor_hexagrama') and zona_de(o) == 'bd']
pc = np.mean([np.array(o.matrix_world.translation) for o in emisor], 0) if emisor else np.array(info['hombro']) + [0, 300, -300]
if emisor:
    from mathutils import Vector
    M = np.array(emisor[0].matrix_world); me = emisor[0].data; V = np.array([v.co[:] for v in me.vertices]) @ M[:3, :3].T + M[:3, 3]; pc = V.mean(0)
mano_d = [o for o in D if o.name.split('.')[0] == 'mano' and zona_de(o) == 'bd'][0]
nrm = -np.array(mano_d.matrix_world.to_3x3() @ __import__('mathutils').Vector((0, 0, 1))); nrm /= np.linalg.norm(nrm)
brasa = D['cuerpo_nucleo_brasa']; bc = np.array([v.co[:] for v in brasa.data.vertices]).mean(0) + np.array(brasa.matrix_world.translation)
genos = dict(piel=[0.62, 0.6, 0.58], luz=[1.0, 0.36, 0.05], brasa=[1.0, 0.42, 0.12], nucleo=info['nucleo'], piso_nucleo=float(bc[1] - 1.5),
             ojos=dict(hex=info['ojos']['hex'], otro=info['ojos']['otro'], r=15.5), hombro=info['hombro'], cuello=info['cuello'],
             palma=[float(v) for v in pc], normal_palma=[float(v) for v in nrm], estilo='militar', version=4)
data = b'NPX3' + struct.pack('<I', len(blob)) + b''.join(blob)
open(f'{OUT}/taller.bin.gz', 'wb').write(gzip.compress(data, 9))
man.update(version=4, bytes=dict(bin=len(data), gz=os.path.getsize(f'{OUT}/taller.bin.gz')), cuarto=cuarto, genos=genos,
           mecanico=dict(anclas=info['anclas'], total_piezas=info['piezas']),
           ejes='taller: x derecha, y adelante, z arriba (Genos en mm, el cuarto en m); la web convierte a (x, z, −y)',
           emision='alfa del color × 4', x='tercer byte de metal/rugosidad: fase de LED o semilla de pantalla')
json.dump(man, open(f'{OUT}/taller.json', 'w'), ensure_ascii=False)
print('OK', man['bytes'], 'piezas', man['piezas'])
