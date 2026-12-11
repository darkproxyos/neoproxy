"""SHIVA · WIRED · 2: exporta las partes de s1 al formato 'NPX2' (el de Snake): posiciones u16 por parte, color sRGB +
emisión en alfa, metal/rugosidad, fase (u16 escalada) e índices u16 (las partes grandes se parten en trozos de menos de
65 536 vértices). Escribe escenario.bin.gz y escenario.json (partes, el arco y las reliquias).
uso: python s2_web.py CARPETA_s1 SALIDA_SIN_EXTENSIÓN"""
import sys, os, json, struct, gzip
import numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]

def pad(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
def nombre(s): b = s.encode(); return struct.pack('<I', len(b)) + pad(b)
srgb8 = lambda c: np.round(np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
def parte(nm, V, F, C, E, MR, fase=None):
    V = np.asarray(V, np.float64); F = np.asarray(F, np.int64); nv = len(V)
    fl = 2 | 4 | (8 if fase is not None else 0)
    lo = V.min(0) - 1e-4; hi = V.max(0) + 1e-4; q = np.round((V - lo) / (hi - lo) * 65535).astype(np.uint16)
    b = nombre(nm) + struct.pack('<IIII', 0, fl, nv, len(F)) + struct.pack('<6f', *lo, *hi) + pad(q.tobytes())
    b += np.c_[srgb8(C), u8(E)].astype(np.uint8).tobytes()
    b += np.c_[u8(MR[:, 0]), u8(MR[:, 1]), np.zeros((nv, 2), np.uint8)].astype(np.uint8).tobytes()
    if fase is not None:
        esc = float(max(fase.max(), 1e-3) / 65535); b += struct.pack('<f', esc) + pad(np.round(np.clip(fase, 0, None) / esc).astype(np.uint16).tobytes())
    b += pad(F.astype(np.uint16).tobytes())
    return b
def trozos(V, F, lim=65000):
    orden = np.argsort(V[F].mean(1)[:, 0]); F = F[orden]; out = []; i = 0
    while i < len(F):
        lo_, hi_ = i + 1, len(F)
        while lo_ < hi_:
            mid = (lo_ + hi_ + 1) // 2
            if len(np.unique(F[i:mid])) <= lim: lo_ = mid
            else: hi_ = mid - 1
        u, inv = np.unique(F[i:lo_], return_inverse=True); out.append((u, inv.reshape(-1, 3))); i = lo_
    return out

info = json.load(open(os.path.join(SRC, 'escenario.json')))
blob = []; man = dict(partes={}, anillo=info['anillo'])
for nm in info['partes']:
    z = np.load(os.path.join(SRC, nm + '.npz')); V, F, C, E, MR, X = z['V'], z['T'], z['C'], z['E'], z['MR'], z['X']
    fase = X if np.abs(X).max() > 0 else None
    for k, (u, Fi) in enumerate(trozos(V, F) if len(V) > 65000 else [(np.arange(len(V)), F)]):
        n_ = nm if k == 0 else f'{nm}#{k}'
        blob.append(parte(n_, V[u], Fi, C[u], E[u], MR[u], None if fase is None else fase[u]))
        man['partes'][n_] = dict(v=int(len(u)), t=int(len(Fi)), fase=fase is not None)
data = b'NPX2' + struct.pack('<I', len(blob)) + b''.join(blob)
open(OUT + '.bin.gz', 'wb').write(gzip.compress(data, 9))
json.dump(man, open(OUT + '.json', 'w'), indent=1, ensure_ascii=False)
print('OK', len(blob), 'partes', len(data), 'bytes', os.path.getsize(OUT + '.bin.gz'), 'gz')
