"""FAZ 18 · D8 PARA LA WEB: malla liviana de la máscara con texturas horneadas desde la malla alta (color, normales en espacio
tangente, metal/rugosidad), las 5 expresiones de expresiones.py como morph targets dispersos, y las piezas de los ojos por ojo
(lente, iris, luz) para que el visor las anime una por una. Sale un binario 'NPXD' + manifiesto JSON + 3 texturas WebP.
uso: python g18_web.py SP salida [caras=100000] [tex=2048]"""
import sys, os, json, struct, math, time
import numpy as np, trimesh
from scipy.spatial import cKDTree
import bpy
from PIL import Image
SP, OUT = sys.argv[1], sys.argv[2]
NC = int(sys.argv[3]) if len(sys.argv) > 3 else 100000
TEX = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from expresiones import cargar, EXPR
FA, FI = f'{SP}/faz', f'{SP}/faz/final'; os.makedirs(OUT, exist_ok=True); t0 = time.time()
def log(*a): print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)

d = np.load(f'{FI}/mascara_attr.npz'); VH, TH = d['V'].astype(float), d['T'].astype(np.int64); CH, RH, MH = d['C'], d['R'], d['MT']
inner_h = (np.abs(RH - 0.8) < 2e-3) & (CH.max(1) < 0.03)                     # g5_prep: interior = rugosidad 0.8 y casi negro
log('alta', len(VH), 'vértices', len(TH), 'caras · interior', round(float(inner_h.mean() * 100), 1), '%')

for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def mesh_obj(name, V, F, smooth=True):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True); me.validate(clean_customdata=False)
    me.polygons.foreach_set('use_smooth', np.full(len(F), smooth, bool))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob
def leer(ob):
    me = ob.data; V = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V)
    F = np.zeros(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); return V.reshape(-1, 3).astype(float), F.reshape(-1, 3).astype(np.int64)
def normales(V, F):
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], fn)                             # ponderadas por área, como VertexData.ComputeNormals
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
def solo(ob):
    for o in bpy.data.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob

# ---------------- 1. malla baja (colapso de aristas en Blender) ----------------
hi = mesh_obj('alta', VH, TH)
lo = mesh_obj('baja', VH, TH); solo(lo)
md = lo.modifiers.new('dec', 'DECIMATE'); md.decimate_type = 'COLLAPSE'; md.ratio = NC / len(TH); md.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='dec')
VL, FL = leer(lo); NL = normales(VL, FL)
log('baja', len(VL), 'vértices', len(FL), 'caras')
_, ih = cKDTree(VH).query(VL, k=6, workers=-1)
inner_l = inner_h[ih].mean(1) > 0.5
f_in = inner_l[FL].sum(1) >= 2
log('caras interiores', int(f_in.sum()))

# ---------------- 2. expresiones sobre la malla baja soldada ----------------
campos, ref = cargar(SP)
C = campos(VL, NL); DN = {}
for k in EXPR:
    Nk = normales(VL + C[k], FL); DN[k] = Nk - NL
    log('expresión', k, 'máx', round(float(np.linalg.norm(C[k], axis=1).max()), 2), 'mm · vértices movidos', int((np.linalg.norm(C[k], axis=1) > 0.02).sum()))

# ---------------- 3. UV del exterior + horneado desde la alta ----------------
bpy.data.objects.remove(lo, do_unlink=True)
fo = np.where(~f_in)[0]; usados = np.unique(FL[fo]); mapa = -np.ones(len(VL), np.int64); mapa[usados] = np.arange(len(usados))
# el UV se corta sobre una copia muy alisada (normales coherentes → islas grandes) y después se devuelve la forma real:
# sobre la malla con relieve, smart project hace una isla por triángulo y desperdicia la textura
import scipy.sparse as sps
Vex, Fex = VL[usados], mapa[FL[fo]]
e_ = np.r_[Fex[:, [0, 1]], Fex[:, [1, 2]], Fex[:, [2, 0]]]
Aj = sps.coo_matrix((np.ones(len(e_)), (e_[:, 0], e_[:, 1])), shape=(len(Vex),) * 2).tocsr(); Aj = ((Aj + Aj.T) > 0).astype(float)
Aj = sps.diags(1 / np.maximum(np.asarray(Aj.sum(1)).ravel(), 1)) @ Aj
Vs = Vex.copy()
for _ in range(int(os.environ.get('ALISA_UV', 40))): Vs += 0.6 * (Aj @ Vs - Vs)
ex = mesh_obj('exterior', Vs, Fex)
solo(ex); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
ex.data.vertices.foreach_set('co', Vex.astype(np.float32).ravel()); ex.data.update()
ex.data.normals_split_custom_set_from_vertices([tuple(n) for n in NL[usados]])
_uv = np.zeros(len(ex.data.loops) * 2, np.float32); ex.data.uv_layers.active.data.foreach_get('uv', _uv)
_t = _uv.reshape(-1, 3, 2); _a = 0.5 * np.abs((_t[:, 1, 0] - _t[:, 0, 0]) * (_t[:, 2, 1] - _t[:, 0, 1]) - (_t[:, 2, 0] - _t[:, 0, 0]) * (_t[:, 1, 1] - _t[:, 0, 1]))
log('uv listo · textura usada', round(float(_a.sum()) * 100, 1), '%')
# atributos de la alta para hornear: color y (oclusión, rugosidad, metal) como glTF ORM
ca = hi.data.color_attributes.new('C', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[CH, np.ones(len(CH))].astype(np.float32).ravel())
cm = hi.data.color_attributes.new('MR', 'FLOAT_COLOR', 'POINT'); cm.data.foreach_set('color', np.c_[np.ones(len(RH)), np.clip(RH, 0.04, 1), np.clip(MH, 0, 1), np.ones(len(RH))].astype(np.float32).ravel())
mh = bpy.data.materials.new('alta'); mh.use_nodes = True; nt = mh.node_tree; nt.nodes.clear()
at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_type = 'GEOMETRY'; at.attribute_name = 'C'
em = nt.nodes.new('ShaderNodeEmission'); ou = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], ou.inputs['Surface']); hi.data.materials.append(mh)
ml = bpy.data.materials.new('baja'); ml.use_nodes = True; ex.data.materials.append(ml)
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 1
S.render.bake.use_selected_to_active = True; S.render.bake.cage_extrusion = 1.2; S.render.bake.max_ray_distance = 4.0
S.render.bake.margin = 8; S.render.bake.margin_type = 'EXTEND'
def hornear(nombre, tipo, espacio, attr=None, muestras=1):
    img = bpy.data.images.new(nombre, TEX, TEX, alpha=False, float_buffer=False); img.colorspace_settings.name = espacio
    for n in list(ml.node_tree.nodes):
        if n.type == 'TEX_IMAGE': ml.node_tree.nodes.remove(n)
    tn = ml.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img; ml.node_tree.nodes.active = tn
    if attr: at.attribute_name = attr
    S.cycles.samples = muestras
    for o in bpy.data.objects: o.select_set(False)
    hi.select_set(True); ex.select_set(True); bpy.context.view_layer.objects.active = ex
    bpy.ops.object.bake(type=tipo, normal_space='TANGENT') if tipo == 'NORMAL' else bpy.ops.object.bake(type=tipo)
    px = np.zeros(TEX * TEX * 4, np.float32); img.pixels.foreach_get(px)
    return np.flipud(px.reshape(TEX, TEX, 4)[:, :, :3])
A = hornear('color', 'EMIT', 'sRGB', 'C'); log('color horneado', A.reshape(-1, 3).mean(0).round(3))
MRt = hornear('orm', 'EMIT', 'Non-Color', 'MR'); log('metal/rugosidad horneado')
Nt = hornear('normal', 'NORMAL', 'Non-Color', muestras=4); log('normales horneadas')
for nombre, arr, q, tam in (('color', A, 85, (TEX, TEX // 2)), ('orm', MRt, 82, (TEX // 2,)), ('normal', Nt, 90, (TEX, TEX // 2))):
    im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8))
    for t_ in tam:                                                            # la de 1K es para teléfonos
        (im if t_ == TEX else im.resize((t_, t_), Image.LANCZOS)).save(f'{OUT}/d8_{nombre}{"" if t_ == tam[0] else "_1k"}.webp', quality=q, method=6)
# control: el color horneado frente al de los vértices (debe coincidir en sRGB)
uv_l = np.zeros(len(ex.data.loops) * 2, np.float32); ex.data.uv_layers.active.data.foreach_get('uv', uv_l); uv_l = uv_l.reshape(-1, 2)

# ---------------- 4. vértices partidos por costura de UV + tangentes MikkTSpace ----------------
me = ex.data; me.calc_tangents()
nlp = len(me.loops); lv = np.zeros(nlp, np.int32); me.loops.foreach_get('vertex_index', lv)
tg = np.zeros(nlp * 3, np.float32); me.loops.foreach_get('tangent', tg); tg = tg.reshape(-1, 3)
bs = np.zeros(nlp, np.float32); me.loops.foreach_get('bitangent_sign', bs)
key = np.c_[lv, np.round(uv_l * 65535).astype(np.int64)]
_, first, inv = np.unique(key[:, 0] * (1 << 40) + key[:, 1] * (1 << 20) + key[:, 2], return_index=True, return_inverse=True)
src_l = usados[lv[first]]                                                    # índice en la malla baja soldada
UVs = uv_l[first]; TG = np.zeros((len(first), 3)); np.add.at(TG, inv, tg); TG /= np.linalg.norm(TG, axis=1, keepdims=True) + 1e-12
BS = np.sign(bs[first]); BS[BS == 0] = 1
Fx = inv.reshape(-1, 3)
log('exterior partido', len(first), 'vértices', len(Fx), 'caras')

# ---------------- 5. piezas ----------------
def q16(V):
    lo_, hi_ = V.min(0) - 1e-3, V.max(0) + 1e-3; return lo_, hi_, np.round((V - lo_) / (hi_ - lo_) * 65535).astype(np.uint16)
def i8(a, s=127): return np.clip(np.round(a * s), -127, 127).astype(np.int8)
def pad(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
def nombre(s):
    b = s.encode(); return struct.pack('<I', len(b)) + pad(b)
def morphs(idx_src):
    """deltas dispersos para los vértices de una pieza: idx_src = índice de cada vértice en la malla baja soldada"""
    out = b''
    for k in EXPR:
        D = C[k][idx_src]; Dn = DN[k][idx_src]; m = (np.linalg.norm(D, axis=1) > 0.01) | (np.linalg.norm(Dn, axis=1) > 0.01)
        ii = np.where(m)[0].astype(np.uint32); ps = float(np.abs(D[m]).max() / 127) if m.any() else 1.0
        out += struct.pack('<Iff', len(ii), ps, 1 / 127) + ii.tobytes() + pad(i8(D[m] / ps, 1).tobytes()) + pad(i8(Dn[m]).tobytes())
    return out
partes = []
def parte(nm, V, F, N=None, UV=None, TGs=None, morph_src=None):
    fl = (1 if N is not None else 0) | (2 if UV is not None else 0) | (4 if TGs is not None else 0) | (8 if morph_src is not None else 0) | (16 if len(V) > 65535 else 0)
    lo_, hi_, q = q16(V); b = nombre(nm) + struct.pack('<III', fl, len(V), len(F)) + struct.pack('<6f', *lo_, *hi_) + pad(q.tobytes())
    if N is not None: b += np.c_[i8(N), np.zeros(len(N), np.int8)].astype(np.int8).tobytes()
    if UV is not None: b += np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16).tobytes()
    if TGs is not None: b += np.c_[i8(TGs[0]), i8(TGs[1][:, None])[:, 0]].astype(np.int8).tobytes()
    b += pad(F.astype(np.uint32 if len(V) > 65535 else np.uint16).tobytes())
    if morph_src is not None: b += morphs(morph_src)
    partes.append((nm, b, len(V), len(F))); log('pieza', nm, len(V), 'v', len(F), 'c', round(len(b) / 1024), 'KB')
parte('mascara', VL[src_l], Fx, NL[src_l], UVs, (TG, BS), src_l)
fi_ = np.where(f_in)[0]; u2 = np.unique(FL[fi_]); m2 = -np.ones(len(VL), np.int64); m2[u2] = np.arange(len(u2))
parte('interior', VL[u2], m2[FL[fi_]], NL[u2], morph_src=u2)
kdL = cKDTree(VL)
def pegada(nm, archivo):
    """piezas sobre la piel (fibras): se mueven con el campo evaluado en su propio lugar, normal de la piel más cercana"""
    z = np.load(archivo); V, F = z['V'].astype(float), z['T'].astype(np.int64)
    _, ii = kdL.query(V, workers=-1)
    V = V + NL[ii] * float(os.environ.get('FIBRA_SUBE', 0.8))                  # la malla baja tapa parte de los surcos: se asoman 0,8 mm
    Cp = campos(V, NL[ii]); Np = normales(V, F)
    global C, DN
    C0, DN0 = C, DN; n0 = len(VL)
    C = {k: np.vstack([C0[k], Cp[k]]) for k in EXPR}; DN = {k: np.vstack([DN0[k], normales(V + Cp[k], F) - Np]) for k in EXPR}
    parte(nm, V, F, Np, morph_src=np.arange(n0, n0 + len(V)))
    C = {k: C0[k] for k in EXPR}; DN = DN0
fib = [f'{FA}/fibras.npz'] + ([f'{FA}/anillos_fibra.npz'] if np.load(f'{FA}/anillos_fibra.npz')['V'].size else [])
zs = [np.load(f) for f in fib]; Vf = np.vstack([z['V'] for z in zs]); off = np.cumsum([0] + [len(z['V']) for z in zs])[:-1]
Ff = np.vstack([z['T'] + o for z, o in zip(zs, off)]); np.savez(f'{OUT}/_fibras.npz', V=Vf, T=Ff); pegada('fibras', f'{OUT}/_fibras.npz'); os.remove(f'{OUT}/_fibras.npz')
# ojos: lente, iris y luz partidos por ojo (el visor las ilumina y las hace mirar una por una)
OJ = ref['ojos']; OJC = np.array([o['frente'] for o in OJ])
for tipo, archivo in (('lente', f'{FI}/lentes_puestas.npz'), ('iris', f'{FA}/iris_puestos.npz'), ('luz', f'{FA}/luz_ojos.npz')):
    tm = trimesh.Trimesh(*[np.load(archivo)[k] for k in ('V', 'T')], process=False); grupos = {}
    for pc in tm.split(only_watertight=False):
        i = int(np.argmin(np.linalg.norm(OJC - pc.vertices.mean(0), axis=1))); grupos.setdefault(i, []).append(pc)
    for i, pcs in sorted(grupos.items()):
        m = trimesh.util.concatenate(pcs); parte(f'{tipo}_{i}', m.vertices, m.faces, normales(m.vertices, m.faces) if tipo == 'lente' else None)
for nm, archivo in (('delta', f'{FI}/delta_inserto.npz'), ('delta_pintura', f'{FI}/delta_pintura.npz'), ('film', f'{FA}/film.npz')):
    z = np.load(archivo); parte(nm, z['V'].astype(float), z['T'].astype(np.int64))

# ---------------- 6. binario + manifiesto ----------------
cab = b'NPXD' + struct.pack('<III', 1, len(partes), len(EXPR)) + b''.join(nombre(k) for k in EXPR)
blob = cab + b''.join(b for _, b, _, _ in partes)
open(f'{OUT}/d8.bin', 'wb').write(blob)
import gzip; open(f'{OUT}/d8.bin.gz', 'wb').write(gzip.compress(blob, 9))
ojos = [dict(tipo=o['tipo'], lado=o['lado'], frente=o['frente'], normal=o['normal'], r=o['bisel_ext_mm'] / 2, led=o['led']) for o in OJ]
man = dict(version=1, unidades='mm (x derecha, y adelante, z arriba)', expresiones=EXPR, ojos=ojos, delta=json.load(open(f'{FI}/piezas.json'))['delta'],
           caja=[VL.min(0).round(1).tolist(), VL.max(0).round(1).tolist()], textura=TEX,
           piezas={nm: dict(vertices=nv, caras=nf) for nm, _, nv, nf in partes},
           bytes=dict(bin=len(blob), gz=os.path.getsize(f'{OUT}/d8.bin.gz'), **{f: os.path.getsize(f'{OUT}/{f}') for f in sorted(os.listdir(OUT)) if f.endswith('.webp')}))
json.dump(man, open(f'{OUT}/d8.json', 'w'), ensure_ascii=False, indent=1)
log('listo', json.dumps(man['bytes']))
