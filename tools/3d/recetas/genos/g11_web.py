"""GENOS v3 · 11: exporta el cyborg de miles de piezas y su cuarto para la web (formato 'NPX3').
NPX3 = NPX2 + dos bloques opcionales por parte:
  flag 32 · piezas: índice de pieza u16 por vértice + tabla (centro xyz, orden) en f32 → la GPU mueve cada pieza entera
  flag 64 · UV u16×2 (pantallas del cuarto)
y el tercer byte del bloque metal/rugosidad (flag 4) lleva un escalar libre X (fase de LED, semilla de pantalla).
Las zonas del cuerpo van separadas porque la web las cuelga de pivotes distintos: to (torso), bd/bi (brazos), cb (cabeza).
Cada grupo se decima en Blender (colapso: las piezas son componentes sueltos, así que el índice de pieza se conserva)
y se parte en trozos de menos de 65536 vértices para usar índices u16.
uso: python g11_web.py CARPETA_g7 CARPETA_g2 CARPETA_g9 SALIDA"""
import sys, os, json, struct, gzip, glob
import numpy as np, bpy
G7, G2, G9, OUT = sys.argv[1:5]; os.makedirs(OUT, exist_ok=True)

def pad(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
def nombre(s): b = s.encode(); return struct.pack('<I', len(b)) + pad(b)
srgb8 = lambda c: np.round(np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)

def parte(nm, V, F, C, E, MT, R, X=None, K=None, piezas=None, UV=None):
    V = np.asarray(V, np.float64); F = np.asarray(F, np.int64); nv = len(V); big = nv > 65535
    fl = 2 | 4 | (16 if big else 0) | (32 if K is not None else 0) | (64 if UV is not None else 0)
    lo = V.min(0) - 1e-4; hi = V.max(0) + 1e-4; q = np.round((V - lo) / (hi - lo) * 65535).astype(np.uint16)
    b = nombre(nm) + struct.pack('<IIII', 0, fl, nv, len(F)) + struct.pack('<6f', *lo, *hi) + pad(q.tobytes())
    b += np.c_[srgb8(C), u8(np.asarray(E) / 4.0)].astype(np.uint8).tobytes()          # emisión 0-4 → alfa (la web multiplica por 4)
    b += np.c_[u8(MT), u8(R), u8(np.zeros(nv) if X is None else X), np.zeros(nv, np.uint8)].astype(np.uint8).tobytes()
    if K is not None:
        b += pad(np.asarray(K, np.uint16).tobytes()) + struct.pack('<I', len(piezas)) + np.asarray(piezas, np.float32).tobytes()
    if UV is not None: b += np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16).tobytes()
    b += pad(F.astype(np.uint32 if big else np.uint16).tobytes())
    return b

def decimar(V, F, attrs, objetivo):
    """colapso de aristas en Blender conservando atributos por vértice (como colores flotantes de 3 canales)"""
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
    bpy.data.objects.remove(ob, do_unlink=True); bpy.data.meshes.remove(me)
    return V2.reshape(-1, 3), F2.reshape(-1, 3), out

def trozos(K, maxv=65000):
    """reparte las piezas de un grupo en trozos de piezas enteras con menos de maxv vértices cada uno"""
    ks, por = np.unique(K, return_counts=True); grupos, actual, n = [], [], 0
    for k, c in zip(ks, por):
        if n + c > maxv and actual: grupos.append(actual); actual, n = [], 0
        actual.append(k); n += c
    if actual: grupos.append(actual)
    return grupos

ZONA = {'bd_': 'bd', 'bi_': 'bi', 'cb_': 'cb'}
OBJ = dict(placas=120000, interior=52000, cb_piel=42000, cb_interior=40000, cb_placas=62000, cables=26000,
           nucleo=9000, bisel=3500, brasa=1300, compuerta_d=2400, compuerta_i=2400, ojo_hex=6000)
blob = []; man = dict(partes={}, zonas={}, piezas=0)

def emitir(nm, zona, V, F, C, E, MT, R, K, PZ):
    """K: índice de pieza por vértice (global del grupo); PZ: tabla (cx, cy, cz, orden) por índice"""
    for i, ks in enumerate(trozos(K)):
        sel = np.isin(K, ks); idx = np.full(len(V), -1); idx[sel] = np.arange(sel.sum())
        Fs = F[np.all(sel[F], axis=1)]; Fs = idx[Fs]
        loc = {k: j for j, k in enumerate(ks)}; Kl = np.array([loc[k] for k in K[sel]], np.int64)
        n_ = f'{nm}#{i}' if i else nm
        blob.append(parte(n_, V[sel], Fs, C[sel], E[sel], MT[sel], R[sel], K=Kl, piezas=PZ[ks]))
        man['partes'][n_] = dict(zona=zona, v=int(sel.sum()), c=len(Fs), piezas=len(ks))
        man['zonas'].setdefault(zona, []).append(n_); man['piezas'] += len(ks)
        print(f'{n_:16s} {zona} {sel.sum():7d} v {len(Fs):7d} t {len(ks):5d} piezas', flush=True)

# ---------------- cuerpo (g7) ----------------
for f in sorted(glob.glob(f'{G7}/m_*.npz')):
    g = os.path.basename(f)[2:-4]; z = np.load(f); zona = ZONA.get(g[:3], 'to')
    K = z['K'].astype(np.int64); nk = K.max() + 1
    PZ = np.zeros((nk, 4), np.float32); PZ[K, :3] = z['P']; PZ[K, 3] = z['O']
    V, F, at = decimar(z['V'], z['T'], dict(A=z['C'], B=np.c_[z['E'] / 4.0, z['MT'], z['R']], Kf=np.c_[K, K, K].astype(np.float32)), OBJ.get(g, 10 ** 9))
    Kd = np.round(at['Kf'][:, 0]).astype(np.int64)
    emitir(g, zona, V, F.astype(np.int64), at['A'], at['B'][:, 0] * 4.0, at['B'][:, 1], at['B'][:, 2], Kd, PZ)

# tornillos: cabeza hexagonal con ranura, cada uno una pieza, agrupados por zona
A = np.load(f'{G7}/m_tornillos.npy'); a = np.linspace(0, 2 * np.pi, 7)[:-1]
cab = np.r_[np.c_[np.cos(a) * 2.4, np.sin(a) * 2.4, np.zeros(6)], np.c_[np.cos(a) * 2.4, np.sin(a) * 2.4, np.full(6, 1.4)], [[0, 0, 1.4]]]
Fc = []
for i in range(6):
    j = (i + 1) % 6; Fc += [[i, j, 6 + j], [i, 6 + j, 6 + i], [6 + i, 6 + j, 12]]
for zi, zona in enumerate(('to', 'bd', 'bi', 'cb')):
    S = A[A[:, 8] == zi]
    if not len(S): continue
    VV, FF, PZ = [], [], []
    for k, (px, py, pz, nx, ny, nz, s, o, _) in enumerate(S):
        n = np.array([nx, ny, nz]); n /= np.linalg.norm(n) + 1e-9; t = np.cross(n, [0, 0, 1.0] if abs(nz) < 0.9 else [1.0, 0, 0]); t /= np.linalg.norm(t); b = np.cross(n, t)
        VV.append(np.array([px, py, pz]) + (cab[:, :1] * t + cab[:, 1:2] * b + cab[:, 2:3] * n) * s - n * 0.3); FF.append(np.array(Fc) + 13 * k); PZ.append([px, py, pz, o])
    V = np.vstack(VV); n = len(V); K = np.repeat(np.arange(len(S)), 13)
    emitir(f'{zona}_tornillos', zona, V, np.vstack(FF), np.tile([0.55, 0.56, 0.6], (n, 1)), np.zeros(n), np.full(n, 1.0), np.full(n, 0.3), K, np.array(PZ, np.float32))

# piezas de g2 que siguen en v3: núcleo, bisel, brasa y compuertas del pecho; el ojo hexagrama
for nm, zona, orden in (('nucleo', 'to', 0.5), ('bisel', 'to', 0.58), ('brasa', 'to', 0.45), ('compuerta_d', 'to', 0.9), ('compuerta_i', 'to', 0.9), ('ojo_hex', 'cb', 0.97)):
    z = np.load(f'{G2}/{nm}.npz'); V, F, at = decimar(z['V'], z['T'], dict(A=z['C'], B=np.c_[z['E'] / 4.0, z['MT'], z['R']]), OBJ[nm])
    n = len(V); emitir('g_' + nm, zona, V, F.astype(np.int64), at['A'], at['B'][:, 0] * 4.0, at['B'][:, 1], at['B'][:, 2], np.zeros(n, np.int64), np.array([[*V.mean(0), orden]], np.float32))

# ---------------- cuarto (g9, en metros) ----------------
for f in sorted(glob.glob(f'{G9}/*.npz')):
    nm = os.path.basename(f)[:-4]; z = np.load(f); n = len(z['V'])
    if nm == 'cables_nuca': continue                                                     # la web los rehace siguiendo a la cabeza
    metal = 0.9 if nm.startswith('fab_') or nm == 'techo' else 0.25
    X = z['X'] if nm == 'leds' else (z['X'] / 100.0 if nm == 'pantallas' else None)       # semillas de pantalla < 100
    blob.append(parte('q_' + nm, z['V'], z['T'], z['C'], z['E'], np.full(n, metal), np.full(n, 0.5 if nm == 'suelo' else 0.35), X=X, UV=z['U'] if nm == 'pantallas' else None))
    man['partes']['q_' + nm] = dict(zona='cuarto', v=n, c=len(z['T'])); print(f'q_{nm:14s} {n:7d} v {len(z["T"]):7d} t', flush=True)

data = b'NPX3' + struct.pack('<I', len(blob)) + b''.join(blob)
open(f'{OUT}/taller.bin.gz', 'wb').write(gzip.compress(data, 9))
man.update(version=3, bytes=dict(bin=len(data), gz=os.path.getsize(f'{OUT}/taller.bin.gz')),
           cuarto=json.load(open(f'{G9}/cuarto.json')), genos=json.load(open(f'{G2}/detalle.json')), mecanico=json.load(open(f'{G7}/mecanico.json')),
           ejes='taller: x derecha, y adelante, z arriba (Genos en mm, el cuarto en m); la web convierte a (x, z, −y)',
           emision='alfa del color × 4', x='tercer byte de metal/rugosidad: fase de LED o semilla de pantalla')
json.dump(man, open(f'{OUT}/taller.json', 'w'), ensure_ascii=False)
print('OK', man['bytes'], 'piezas', man['piezas'])
