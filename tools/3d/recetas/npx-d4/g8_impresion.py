"""FAZ 8 · producción: orientación óptima de impresión (mínimo voladizo exterior), STL ya orientado sobre la cama,
estimación de soporte y tiempo; probeta de tolerancias (agujeros de lente con nervios, ventana Δ, ranura de correa)."""
import sys, json, numpy as np, trimesh, manifold3d as m3d
SP = sys.argv[1]; FI = f'{SP}/faz/final'; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import vestir as VS; from cav import cav; from nucleo.cabeza import write_stl_t
d = np.load(f'{FI}/mascara.npz'); V, F = d['V'], d['T']; m = trimesh.Trimesh(V, F, process=False)
inner = cav(*m.triangles_center.T) < 0.6; A = m.area_faces; Nn = m.face_normals
def rot(ax, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])}[ax]
MF = np.array([[1.0, 0, 0], [0, 0, -1.0], [0, 1.0, 0]])                         # cabeza → impresora: +y (cara) pasa a +Z, +z a -Y
best = None
for tx in range(-45, 46, 5):
    for ty in range(-20, 21, 5):
        R = rot('y', ty) @ rot('x', tx) @ MF
        nz = (Nn @ R.T)[:, 2]; z = (m.triangles_center @ R.T)[:, 2]; zmin = (V @ R.T)[:, 2].min()
        over = (nz < -np.cos(np.radians(52))) & (z > zmin + 0.8)
        ext_area = A[over & ~inner].sum(); tot = A[over].sum()
        sup = float((A[over] * (z[over] - zmin) * np.abs(nz[over])).sum()) * 0.12            # volumen de soporte aprox (árbol ~12 %)
        h = float(np.ptp((V @ R.T)[:, 2])); score = sup / 1000 + 0.5 * ext_area / 100
        if best is None or score < best[0]: best = (score, tx, ty, ext_area, tot, sup, h, R)
_, tx, ty, ea, ta, sup, h, R = best
W = V @ R.T; W = W - [W[:, 0].mean() - 150, W[:, 1].mean() - 150, W[:, 2].min()]
write_stl_t(f'{FI}/mascara_D_impresion.stl', W, F)
area = float(m.area); vol = float(m.volume)
extr = area * 1.26 + max(vol - area * 1.26, 0) * 0.10 + sup                       # 3 paredes de 0,42 + 10 % relleno + soporte
horas = extr / 9.0 / 3600 * 1.35                                                   # ~9 mm³/s efectivos a 0,12 mm, +35 % viajes y capas
rep = dict(orientacion=dict(giro_x_grados=tx, giro_y_grados=ty, nota='cara hacia arriba, ya colocada en el centro de la cama'),
           voladizo_exterior_cm2=round(ea / 100, 1), voladizo_total_cm2=round(ta / 100, 1), alto_impresion_mm=round(h, 1),
           soporte_cm3_aprox=round(sup / 1000, 1), filamento_g_aprox=round(extr / 1000 * 1.24), horas_aprox_0_12mm=round(horas, 1),
           caja_cama_mm=(W.max(0) - W.min(0)).round(1).tolist())
# probeta de tolerancias
pz = json.load(open(f'{FI}/piezas.json')); L1 = 2.5
plate = m3d.Manifold.cube([86, 30, 7.0])
cuts = []
for i, D in enumerate((6.0, 6.5)):
    hole = m3d.Manifold.cylinder(L1 + 0.01, D / 2 + 0.12, D / 2 + 0.12, 48)
    for k_ in range(3): hole = hole - m3d.Manifold.cube([0.8, 0.5, L1 + 0.02]).translate([-0.4, D / 2 + 0.12 - 0.25, 0]).rotate([0, 0, 120 * k_])
    tun = m3d.Manifold.cylinder(7.0 - L1 + 0.02, (D + 3) / 2 + 0.25, (D + 3) / 2 + 0.25, 48).translate([0, 0, L1])
    cuts.append((hole + tun).mirror([0, 0, 1]).translate([10 + i * 14, 15, 7.0]))
B = 24.0 * 0.83; Hh = B * 0.866; c = np.array([[-B / 2, -Hh / 3], [B / 2, -Hh / 3], [0, 2 * Hh / 3]])
win = m3d.CrossSection([c.tolist()])
cuts.append(m3d.Manifold.extrude(win, 3.6).translate([48, 14, 3.4 + 0.01]).mirror([0, 0, 1]).translate([0, 0, 7.0 + 3.4 + 0.02]) if False else m3d.Manifold.extrude(win, 7.2).translate([48, 13, -0.1]))
ca = m3d.Manifold.cylinder(8, 2.1, 2.1, 24).translate([76, 15 - 8.9, -0.5]); cb = m3d.Manifold.cylinder(8, 2.1, 2.1, 24).translate([76, 15 + 8.9, -0.5])
cuts.append(m3d.Manifold.hull(ca + cb))
prob = plate - m3d.Manifold.batch_boolean(cuts, m3d.OpType.Add)
Vp, Tp = VS.from_m(prob); write_stl_t(f'{FI}/probeta_tolerancias.stl', Vp, Tp)
rep['probeta'] = dict(caja_mm=[86, 30, 7], contiene=['lente 6 mm', 'lente 6,5 mm (con nervios y túnel)', 'ventana Δ', 'ranura de correa 22×4,2'], tiempo_min_aprox=20)
json.dump(rep, open(f'{FI}/impresion.json', 'w'), indent=1, ensure_ascii=False); print(json.dumps(rep, ensure_ascii=False))
