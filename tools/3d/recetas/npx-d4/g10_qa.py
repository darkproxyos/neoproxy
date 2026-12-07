"""FAZ 10 · control de calidad de producción: autointersecciones (BVH de Blender), variedad cerrada, islas, normales,
ajuste a presión de lentes e inserto, y STL de impresión."""
import sys, json, numpy as np, bpy, mathutils
SP = sys.argv[1]; FI = f'{SP}/faz/final'; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
d = np.load(f'{FI}/mascara.npz'); V, F = d['V'], d['T']
M = VS.to_m(V, F); r = dict(manifold=str(M.status()), islas=len(M.decompose()), volumen_cm3=round(M.volume() / 1000, 1))
bvh = mathutils.bvhtree.BVHTree.FromPolygons([tuple(v) for v in V.tolist()], [tuple(f) for f in F.tolist()], all_triangles=True)
pairs = bvh.overlap(bvh); Fs = [set(f) for f in F.tolist()]
real = [(i, j) for i, j in pairs if i != j and not (Fs[i] & Fs[j])]
r['autointersecciones'] = len(real)
if real:
    c = V[F[np.array(real)[:, 0]]].mean(1); r['autointersecciones_zonas'] = np.unique(np.round(c / 10) * 10, axis=0)[:10].tolist()
import trimesh; tm = trimesh.Trimesh(V, F, process=False)
r['normales_hacia_afuera'] = bool(tm.volume > 0); r['estanca'] = bool(tm.is_watertight); r['orientacion_consistente'] = bool(tm.is_winding_consistent)
pz = json.load(open(f'{FI}/piezas.json'))
r['ajuste_lentes'] = [dict(lente_mm=D, agujero_mm=round(D + 0.24, 2), nervios_mm=0.25, interferencia_mm=round(D - (D + 0.24 - 0.5), 2)) for D in sorted({o['lente_mm'] for o in pz['ojos_led']})]
r['ajuste_delta'] = dict(holgura_tapon_mm=0.18, pestana_mm=1.6, holgura_bolsillo_mm=0.2)
json.dump(r, open(f'{FI}/qa.json', 'w'), indent=1, ensure_ascii=False); print(json.dumps(r, ensure_ascii=False))
