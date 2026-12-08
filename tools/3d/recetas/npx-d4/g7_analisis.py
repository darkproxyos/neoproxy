"""FAZ 7 · análisis de producción de la máscara (cada ciclo): estanqueidad, islas, volumen/peso, cama; espesor de pared
por rayos hacia adentro (muestras por área); voladizos impresa cara arriba (Z impresora = +y cabeza); holgura con la cara;
campo de visión por cada ventana; centro de masa. Escribe analisis.json y agrega una entrada a la bitácora."""
import sys, json, time, numpy as np, trimesh
SP = sys.argv[1]; CIC = sys.argv[2] if len(sys.argv) > 2 else '0'; NOTA = sys.argv[3] if len(sys.argv) > 3 else ''
sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
FI = f'{SP}/faz/final'; d = np.load(f'{FI}/mascara.npz'); V, F = d['V'], d['T']; m = trimesh.Trimesh(V, F, process=False)
import bpy
def decimar(V, F, meta):
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update(calc_edges=True)
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    dm = o.modifiers.new('d', 'DECIMATE'); dm.ratio = meta / len(F); bpy.ops.object.modifier_apply(modifier='d'); o.data.calc_loop_triangles()
    V2 = np.zeros(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', V2); F2 = np.zeros(len(o.data.loop_triangles) * 3, np.int32); o.data.loop_triangles.foreach_get('vertices', F2)
    return V2.reshape(-1, 3).astype(float), F2.reshape(-1, 3)
mL = trimesh.Trimesh(*decimar(V, F, 350000), process=False)
r = dict(ciclo=CIC, nota=NOTA, hora=time.strftime('%H:%M'))
r['estanca'] = bool(m.is_watertight); r['volumen_cm3'] = round(float(m.volume) / 1000, 1); r['peso_g_pla_10pct'] = round(float(m.volume) / 1000 * 1.24 * 0.55)
ext = V.max(0) - V.min(0); r['caja_mm'] = ext.round(1).tolist(); r['entra_cama'] = bool(np.all(np.sort(ext) <= [300, 300, 330]))
r['tris'] = len(F)
# espesor (rayos hacia adentro desde 30 000 muestras)
P, fi = trimesh.sample.sample_surface(mL, 24000, seed=1); n = mL.face_normals[fi]
th = np.full(len(P), np.nan)
for i0 in range(0, len(P), 1500):
    sl = slice(i0, i0 + 1500); loc, ir, it = mL.ray.intersects_location(P[sl] - n[sl] * 0.02, -n[sl], multiple_hits=False)
    th[i0 + ir] = np.linalg.norm(loc - P[sl][ir], axis=1)
ok = ~np.isnan(th); t = th[ok]
r['espesor_mm'] = dict(p1=round(float(np.percentile(t, 1)), 2), p5=round(float(np.percentile(t, 5)), 2), mediana=round(float(np.median(t)), 1),
                       bajo_1_2_pct=round(float((t < 1.2).mean() * 100), 2), bajo_2_pct=round(float((t < 2.0).mean() * 100), 2))
thin = P[ok][t < 1.2]
if len(thin):
    from scipy.cluster.hierarchy import fcluster, linkage
    lab = fcluster(linkage(thin[:3000], 'single'), 4.0, 'distance') if len(thin) > 1 else np.array([1])
    cl = [(int((lab == k).sum()), thin[:3000][lab == k].mean(0).round(0).tolist()) for k in np.unique(lab)]
    r['zonas_finas'] = sorted(cl, key=lambda c: -c[0])[:8]
np.savez(f'{SP}/faz/espesor_muestras.npz', P=P[ok], t=t)
# voladizos: cara arriba (Z impresora = +y). normal hacia abajo en impresora = -y
nz = m.face_normals[:, 1]; A = m.area_faces; low = m.triangles_center[:, 1] < V[:, 1].min() + 1.0
over = (nz < -np.cos(np.radians(50))) & ~low
r['voladizo_area_cm2'] = round(float(A[over].sum()) / 100, 1); r['voladizo_pct'] = round(float(A[over].sum() / A.sum() * 100), 1)
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); from cav import cav as _cav
inner = _cav(*m.triangles_center.T) < 0.6
r['voladizo_exterior_cm2'] = round(float(A[over & ~inner].sum()) / 100, 1)
# holgura con la cara
hv = VS.head(V[:, 0], V[:, 1], V[:, 2]); r['holgura_min_mm'] = round(float(hv.min()), 2); r['vertices_bajo_4mm'] = int((hv < 4.0).sum())
# campo de visión por ventana: desde la pupila (±32, 74, 0), barrido de direcciones
fov = []
for sx in (1, -1):
    pu = np.array([sx * 32.0, 74.0, 0.0]); hs = []
    for ax, rng in (('h', np.radians(np.arange(-70, 71, 1.0))), ('v', np.radians(np.arange(-60, 61, 1.0)))):
        dirs = np.array([[np.sin(a_), np.cos(a_), 0] if ax == 'h' else [0, np.cos(a_), np.sin(a_)] for a_ in rng])
        hit = mL.ray.intersects_any(np.repeat(pu[None], len(dirs), 0), dirs)
        i0 = int(np.argmin(np.abs(rng)))                                            # cono continuo hacia el frente (no rayos sueltos por otras aberturas)
        if hit[i0]: hs.append(0.0); continue
        lo_ = i0
        while lo_ > 0 and not hit[lo_ - 1]: lo_ -= 1
        hi_ = i0
        while hi_ < len(rng) - 1 and not hit[hi_ + 1]: hi_ += 1
        hs.append(round(float(np.degrees(rng[hi_] - rng[lo_])), 0))
    fov.append(dict(ojo='der' if sx > 0 else 'izq', horizontal_grados=hs[0], vertical_grados=hs[1]))
r['vision'] = fov
cm = m.center_mass; r['centro_masa_mm'] = cm.round(1).tolist()
json.dump(r, open(f'{SP}/faz/analisis.json', 'w'), indent=1, ensure_ascii=False)
try: B = json.load(open(f'{SP}/faz/bitacora.json'))
except Exception: B = []
B = [b for b in B if str(b.get('ciclo')) != str(CIC)] + [r]; json.dump(B, open(f'{SP}/faz/bitacora.json', 'w'), indent=1, ensure_ascii=False)
print(json.dumps({k: r[k] for k in ('ciclo', 'estanca', 'volumen_cm3', 'peso_g_pla_10pct', 'caja_mm', 'espesor_mm', 'voladizo_exterior_cm2', 'holgura_min_mm', 'vision', 'centro_masa_mm')}, ensure_ascii=False))
if 'zonas_finas' in r: print('zonas finas (n, centro):', r['zonas_finas'])
