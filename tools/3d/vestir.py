"""VESTIR 2/2 · convierte un busto esculpido (macizo, de una IA de imagen a 3D) en un casco usable e imprimible.
uso: python vestir.py config.json
Pasos: alinear y escalar a la cabeza de referencia → control de calce (cortes) → vaciar con luz para la cabeza y las orejas,
pared mínima → abrir cuello, ojos de visión y ranuras de boca → banda de unión con imanes y espigas → partir en frente y
nuca → comprobar que cada pieza entra en la cama → STL + informe.
Ejes: x derecha, y adelante, z arriba; mm. La cabeza de referencia (m3.head) mira a +y con los ojos en z≈0."""
import sys, os, json, time
import numpy as np
import manifold3d as m3d
import trimesh
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from nucleo import dc
from nucleo.cabeza import head, clean, write_stl_t
from nucleo.engine import smin

DEF = dict(rot=[0, 0, 0], escala=1.0, offset=[0, 0, 0], clear=5.0, pared_min=2.4, h_cavidad=1.0,
           orejas=dict(c=[69, -2, -4], r=[13, 25, 29]), cuello=dict(y0=120, z0=-138, y1=-120, z1=-58),
           vision=dict(x=32.0, z=0.0, r=9.5), boca=None, corte_y=-20.0,
           banda=dict(ancho=14.0, espesor=12.0), imanes=dict(d=10.0, alto=3.0, holgura=0.15, angulos=[-30, 0, 35, 65, 90, 115, 145, 180, 210]),
           espigas=dict(d=1.75, holgura=0.15, largo=8.0, angulos=[50, 130]), cama=[300, 300, 330])

def to_m(V, T):
    return m3d.Manifold(m3d.Mesh(vert_properties=np.ascontiguousarray(V, np.float32), tri_verts=np.ascontiguousarray(T, np.uint32)))

def from_m(M):
    me = M.to_mesh(); return np.asarray(me.vert_properties[:, :3], np.float64), np.asarray(me.tri_verts, np.int64)

def mesh_field(fn, lo, hi, h):
    xs, ys, zs = (np.arange(lo[i], hi[i] + h / 2, h) for i in range(3))
    G = dc.grid(lambda X, Y, Z: (fn(X, Y, Z),) * 3, xs, ys, zs)
    V, T = dc.dc(G[0], (xs, ys, zs), lambda X, Y, Z: (fn(X, Y, Z),) * 3, which=0, log=lambda *a: None)
    V, T, nc, dr = clean(V, T, 0.01)
    return V, T

def rot_matrix(deg):
    ax, ay, az = np.radians(deg)
    Rx = np.array([[1, 0, 0], [0, np.cos(ax), -np.sin(ax)], [0, np.sin(ax), np.cos(ax)]])
    Ry = np.array([[np.cos(ay), 0, np.sin(ay)], [0, 1, 0], [-np.sin(ay), 0, np.cos(ay)]])
    Rz = np.array([[np.cos(az), -np.sin(az), 0], [np.sin(az), np.cos(az), 0], [0, 0, 1]])
    return Rz @ Ry @ Rx

def cyl_between(p0, p1, r, seg=48):
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); d = p1 - p0; L = float(np.linalg.norm(d))
    c = m3d.Manifold.cylinder(L, r, r, seg)                                       # a lo largo de +z desde el origen
    z = d / L; x = np.cross([0, 0, 1.0], z)
    if np.linalg.norm(x) < 1e-6: R = np.eye(3) if z[2] > 0 else np.diag([1, -1, -1.0])
    else:
        x /= np.linalg.norm(x); ang = np.arccos(np.clip(z[2], -1, 1)); K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
        R = np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
    M = np.hstack([R, p0[:, None]])
    return c.transform(M)

def section_png(parts, out, cfg):
    """control de calce: perfil (x=0), planta (z=0) y frente (y=60) de la escultura y de la cabeza"""
    from PIL import Image, ImageDraw, ImageFont
    S = 2.2; W, H = 3 * 300 * S / 1.6, 340 * S / 1.6 + 60
    img = Image.new('RGB', (int(W), int(H)), (14, 14, 18)); d = ImageDraw.Draw(img)
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 16)
    views = [('PERFIL x=0', [1, 0, 0], 0.0, (1, 2)), ('PLANTA z=0', [0, 0, 1], 0.0, (0, 1)), ('FRENTE y=60', [0, 1, 0], 60.0, (0, 2))]
    k = S / 1.6
    for i, (nm, n, o, (a, b)) in enumerate(views):
        ox = i * 300 * k + 150 * k; oy = 30 + 170 * k
        d.text((i * 300 * k + 10, 6), nm, font=f, fill=(200, 200, 210))
        for (mesh, col, wdt) in parts:
            segs = trimesh.intersections.mesh_plane(mesh, plane_normal=n, plane_origin=np.array(n, float) * o)
            for e in segs:
                if i == 0: pts = [(ox - q[1] * k, oy - q[2] * k) for q in e]                     # perfil: adelante a la izquierda
                elif i == 1: pts = [(ox + q[0] * k, oy - q[1] * k) for q in e]
                else: pts = [(ox + q[0] * k, oy - q[2] * k) for q in e]
                d.line(pts, fill=col, width=wdt)
    img.save(out)

def main(path):
    cfg = dict(DEF); cfg.update(json.load(open(path))); base = os.path.dirname(os.path.abspath(path))
    out = os.path.join(base, cfg.get('salida', 'salida')); os.makedirs(out, exist_ok=True); t0 = time.time(); rep = {}
    log = lambda *a: print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)
    # 1. escultura alineada
    d = np.load(os.path.join(base, cfg['entrada'])); V, T = d['V'].astype(np.float64), d['T']
    R = rot_matrix(cfg['rot']); V = V @ R.T
    V = V * cfg['escala']
    c = (V.max(0) + V.min(0)) / 2; V = V - np.array([c[0], 0, 0]) + np.array(cfg['offset'])
    sc = trimesh.Trimesh(V, T, process=False)
    rep['escultura_caja_mm'] = (V.max(0) - V.min(0)).round(1).tolist(); rep['escultura_min'] = V.min(0).round(1).tolist(); rep['escultura_max'] = V.max(0).round(1).tolist()
    # 2. cabeza: cavidad (luz + orejas) y cáscara mínima
    C, Wm = cfg['clear'], cfg['pared_min']; e = cfg['orejas']
    def ears(X, Y, Z):
        g = np.full(np.shape(X), 9e3)
        for sx in (1, -1):
            g = np.minimum(g, np.sqrt(((X - sx * e['c'][0]) / e['r'][0]) ** 2 + ((Y - e['c'][1]) / e['r'][1]) ** 2 + ((Z - e['c'][2]) / e['r'][2]) ** 2) * min(e['r']) - min(e['r']))
        return g
    cav_f = lambda X, Y, Z: smin(head(X, Y, Z) - C, ears(X, Y, Z), 4.0)
    lo, hi = (-100, -125, -150), (100, 135, 140)
    Vc, Tc = mesh_field(cav_f, lo, hi, cfg['h_cavidad']); cav = trimesh.Trimesh(Vc, Tc, process=False)
    Vm, Tm = mesh_field(lambda X, Y, Z: cav_f(X, Y, Z) - Wm, (-106, -131, -156), (106, 141, 146), cfg['h_cavidad'])
    log('cavidad', len(Tc), 'cáscara mínima', len(Tm))
    section_png([(sc, (210, 60, 60), 2), (cav, (90, 170, 255), 2)], os.path.join(out, 'calce.png'), cfg)
    Ms = to_m(V, T); Mc = to_m(Vc, Tc); Mm = to_m(Vm, Tm)
    log('manifold', Ms.status(), Mc.status(), Mm.status())
    # ¿la cabeza queda adentro de la escultura? volumen de la cavidad que asoma por fuera del busto (sobre el cuello)
    cu = cfg['cuello']; n = np.array([0.0, cu['z1'] - cu['z0'], -(cu['y1'] - cu['y0'])]); n = n / np.linalg.norm(n)
    if n[2] < 0: n = -n
    off = float(n @ np.array([0, cu['y0'], cu['z0']]))
    Mc_up = Mc.trim_by_plane(n.tolist(), off)
    fuera = (Mc_up - Ms).volume(); rep['cavidad_fuera_de_escultura_pct'] = round(100 * fuera / max(Mc_up.volume(), 1), 2)
    log('calce: cavidad que asoma fuera de la escultura', rep['cavidad_fuera_de_escultura_pct'], '%')
    shell = (Ms + Mm) - Mc
    # 3. cuello: plano inclinado (más bajo adelante, en el mentón; más alto atrás, en la nuca)
    shell = shell.trim_by_plane(n.tolist(), off)
    # 4. ojos de visión
    vi = cfg.get('vision')                                                      # None: sin ojos de visión
    if vi:
        rx, rz = vi.get('rx', vi.get('r')), vi.get('rz', vi.get('r'))              # rx ≠ rz: ventana ovalada
        for sx in (1, -1):
            c = m3d.Manifold.cylinder(220, 1.0, 1.0, 64).scale([rx, rz, 1]).rotate([-90, 0, 0])
            shell = shell - c.rotate([0, 0, sx * vi.get('giro', 0.0)]).translate([sx * vi['x'], vi.get('y0', 40.0), vi['z']])
    # 5. ranuras de la boca (entre colmillos): ranuras verticales de 3 mm dentro del polígono dado (x, z)
    if cfg.get('boca'):
        b = cfg['boca']; x0, x1, z0, z1 = b['x'][0], b['x'][1], b['z'][0], b['z'][1]
        for x in np.arange(x0, x1 + 0.1, b.get('paso', 7.0)):
            box = m3d.Manifold.cube([b.get('ancho', 3.0), 200, z1 - z0]).translate([x - b.get('ancho', 3.0) / 2, 40, z0])
            shell = shell - box
    # 6. banda de unión sobre el corte, imanes y espigas
    yp = cfg['corte_y']; ba = cfg['banda']
    Vb, Tb = mesh_field(lambda X, Y, Z: np.maximum(cav_f(X, Y, Z) - ba['espesor'], np.abs(Y - yp) - ba['ancho'] / 2), (-115, yp - 10, -150), (115, yp + 10, 155), 0.8)
    band = (to_m(Vb, Tb) - Mc).trim_by_plane(n.tolist(), off)
    shell = shell + band
    def ring_pt(ang, extra):
        a = np.radians(ang); o = np.array([0, yp, 18.0]); dd = np.array([np.cos(a), 0, np.sin(a)])
        lo_, hi_ = 0.0, 160.0
        for _ in range(40):
            m = (lo_ + hi_) / 2; p = o + dd * m
            if cav_f(*(p[:, None])) [0] < 0: lo_ = m
            else: hi_ = m
        return o + dd * (lo_ + extra)
    im = cfg['imanes']; ok = []
    for ang in im['angulos']:
        p = ring_pt(ang, ba['espesor'] / 2)
        if float(n @ p) < off + 8: continue                                          # debajo del cuello: no hay banda
        r = im['d'] / 2 + im['holgura']; hgt = im['alto'] + 0.3
        shell = shell - cyl_between(p - [0, hgt, 0], p + [0, hgt, 0], r); ok.append(ang)
    rep['imanes'] = dict(cantidad=2 * len(ok), angulos=ok, medida=f"{im['d']:.0f}x{im['alto']:.0f} mm")
    es = cfg['espigas']
    for ang in es['angulos']:
        p = ring_pt(ang, ba['espesor'] / 2)
        shell = shell - cyl_between(p - [0, es['largo'], 0], p + [0, es['largo'], 0], es['d'] / 2 + es['holgura'], 24)
    # 7. partir
    front = shell.trim_by_plane([0, 1.0, 0], yp); back = shell.trim_by_plane([0, -1.0, 0], -yp)
    cama = np.array(cfg['cama'], float); rep['piezas'] = {}
    def sin_motas(M, min_mm3=50.0):                                              # los cortes dejan láminas de volumen ~0
        ps = [p for p in M.decompose() if p.volume() > min_mm3]
        return m3d.Manifold.batch_boolean(ps, m3d.OpType.Add) if len(ps) > 1 else ps[0]
    front, back = sin_motas(front), sin_motas(back)
    for nm, M in (('frente', front), ('nuca', back)):
        Vp, Tp = from_m(M)
        tm = trimesh.Trimesh(Vp, Tp, process=False)
        ext = Vp.max(0) - Vp.min(0)
        best = None
        for perm in ((0, 1, 2), (0, 2, 1), (1, 2, 0), (1, 0, 2), (2, 0, 1), (2, 1, 0)):
            e2 = ext[list(perm)]
            if np.all(e2 <= cama): best = perm; break
        rep['piezas'][nm] = dict(tris=len(Tp), volumen_cm3=round(float(M.volume()) / 1000, 1), caja_mm=ext.round(1).tolist(),
                                 entra_en_la_cama=best is not None, estanca=bool(tm.is_watertight))
        write_stl_t(os.path.join(out, f'{nm}.stl'), Vp, Tp)
        np.savez(os.path.join(out, f'{nm}.npz'), V=Vp, T=Tp)
        log(nm, rep['piezas'][nm])
    rep['peso_estimado_g_PLA'] = round(sum(p['volumen_cm3'] for p in rep['piezas'].values()) * 1.24 * 0.55)   # paredes + 15 % de relleno
    json.dump(dict(config=cfg, informe=rep), open(os.path.join(out, 'informe.json'), 'w'), indent=1, ensure_ascii=False)
    log('listo', out)

if __name__ == '__main__':
    main(sys.argv[1])
