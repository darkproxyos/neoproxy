"""Motor de esculpido volumétrico NPX (solo numpy).

Campos de distancia con signo (negativo = dentro) evaluados en grilla densa,
pinceles como operaciones suaves, y malla por surface nets con proyección
de vértices a la superficie (aristas nítidas sin depender de la grilla).
"""
import numpy as np

# ---------------------------------------------------------------- primitivas
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)

def smax(a, b, k):
    return -smin(-a, -b, k)

def ell(X, Y, Z, c, r):
    x = (X - c[0]) / r[0]; y = (Y - c[1]) / r[1]; z = (Z - c[2]) / r[2]
    k0 = np.sqrt(x * x + y * y + z * z)
    k1 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)

def unit(n):
    n = np.asarray(n, float); return n / np.linalg.norm(n)

def plane(X, Y, Z, n, c):
    n = unit(n); return n[0] * X + n[1] * Y + n[2] * Z - c

def rot_x(Y, Z, deg):
    a = np.radians(deg); ca, sa = np.cos(a), np.sin(a)
    return ca * Y - sa * Z, sa * Y + ca * Z

def rbox(X, Y, Z, c, b, r, rx=0.0):
    x = X - c[0]; y = Y - c[1]; z = Z - c[2]
    if rx: y, z = rot_x(y, z, rx)
    qx = np.abs(x) - b[0] + r; qy = np.abs(y) - b[1] + r; qz = np.abs(z) - b[2] + r
    out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
    return out + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - r

def seg2(U, V, a, b):
    """distancia 2D al segmento a-b en el plano (U,V)"""
    pu = U - a[0]; pv = V - a[1]; bu = b[0] - a[0]; bv = b[1] - a[1]
    t = np.clip((pu * bu + pv * bv) / (bu * bu + bv * bv), 0, 1)
    return np.sqrt((pu - t * bu) ** 2 + (pv - t * bv) ** 2)

def poly2(U, V, pts):
    d = seg2(U, V, pts[0], pts[1])
    for a, b in zip(pts[1:-1], pts[2:]): d = np.minimum(d, seg2(U, V, a, b))
    return d

def cyl(X, Y, Z, c, n, r, h):
    """cilindro de radio r, semialtura h, eje n por c"""
    n = unit(n); x = X - c[0]; y = Y - c[1]; z = Z - c[2]
    a = x * n[0] + y * n[1] + z * n[2]
    rr = np.sqrt(np.maximum(x * x + y * y + z * z - a * a, 0))
    dx = rr - r; dy = np.abs(a) - h
    return np.minimum(np.maximum(dx, dy), 0) + np.sqrt(np.maximum(dx, 0) ** 2 + np.maximum(dy, 0) ** 2)

def torus(X, Y, Z, c, n, R, r):
    n = unit(n); x = X - c[0]; y = Y - c[1]; z = Z - c[2]
    a = x * n[0] + y * n[1] + z * n[2]
    rr = np.sqrt(np.maximum(x * x + y * y + z * z - a * a, 0))
    return np.sqrt((rr - R) ** 2 + a * a) - r

# ---------------------------------------------------------------- pinceles
def b_trim(f, d, k):
    """recorte plano (planar trim): d = distancia firmada al plano, positivo afuera"""
    return smax(f, d, k)

def b_groove(f, d, w, depth, k=0.3, region=None):
    """ranura de panel: banda |d|<w, profundidad 'depth' medida desde la superficie"""
    C = np.maximum(np.abs(d) - w, -(f + depth))
    if region is not None: C = np.maximum(C, region)
    return smax(f, -C, k)

def b_plate(f, region, height, bev=0.6, fillet=0.4):
    """placa en relieve: la superficie levantada 'height' dentro de 'region'"""
    P = smax(f - height, region, bev)
    return smin(f, P, fillet)

def b_recess(f, region, depth, k=0.8):
    """rebaje: hunde la superficie 'depth' dentro de 'region'"""
    C = np.maximum(region, -(f + depth))
    return smax(f, -C, k)

def b_add(f, g, k):
    return smin(f, g, k)

def b_cut(f, g, k):
    return smax(f, -g, k)

# ---------------------------------------------------------------- grilla
def evaluate(fn, lo, hi, h, chunk=12):
    xs = np.arange(lo[0], hi[0] + h * 0.5, h, dtype=np.float32)
    ys = np.arange(lo[1], hi[1] + h * 0.5, h, dtype=np.float32)
    zs = np.arange(lo[2], hi[2] + h * 0.5, h, dtype=np.float32)
    F = np.empty((len(xs), len(ys), len(zs)), np.float32)
    Y = ys[None, :, None]; Z = zs[None, None, :]
    for i in range(0, len(xs), chunk):
        X = xs[i:i + chunk, None, None]
        Xb, Yb, Zb = np.broadcast_arrays(X, Y, Z)
        F[i:i + chunk] = fn(Xb.astype(np.float32), Yb.astype(np.float32), Zb.astype(np.float32))
    return F, (xs, ys, zs)

def mirror_x(F, axes):
    xs, ys, zs = axes
    assert abs(xs[0]) < 1e-6
    F2 = np.concatenate([F[:0:-1], F], 0)
    xs2 = np.concatenate([-xs[:0:-1], xs])
    return F2, (xs2, ys, zs)

def pad_outside(F):
    F[0] = F[-1] = 1; F[:, 0] = F[:, -1] = 1; F[:, :, 0] = F[:, :, -1] = 1
    return F

# ---------------------------------------------------------------- malla
def _tri(F, x0, h, P):
    g = (P - x0) / h
    n = np.array(F.shape) - 2
    i = np.clip(np.floor(g).astype(np.int64), 0, n)
    w = np.clip(g - i, 0, 1)
    out = 0
    for dx in (0, 1):
        wx = w[:, 0] if dx else 1 - w[:, 0]
        for dy in (0, 1):
            wy = w[:, 1] if dy else 1 - w[:, 1]
            for dz in (0, 1):
                wz = w[:, 2] if dz else 1 - w[:, 2]
                out = out + wx * wy * wz * F[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz]
    return out

def surface_nets(F, axes, project=2):
    xs, ys, zs = axes
    h = float(xs[1] - xs[0]); x0 = np.array([xs[0], ys[0], zs[0]], np.float64)
    nx, ny, nz = F.shape; cy, cz = ny - 1, nz - 1
    ins = F < 0
    allc, allp, quads = [], [], []
    E = np.eye(3, dtype=np.int64)
    # para cada eje: (desplazamientos de las 4 celdas en orden antihorario visto desde +eje)
    rings = {
        0: [(0, -1, -1), (0, 0, -1), (0, 0, 0), (0, -1, 0)],
        1: [(-1, 0, -1), (-1, 0, 0), (0, 0, 0), (0, 0, -1)],
        2: [(-1, -1, 0), (0, -1, 0), (0, 0, 0), (-1, 0, 0)],
    }
    base = 0
    for ax in range(3):
        sl0 = [slice(None)] * 3; sl1 = [slice(None)] * 3
        sl0[ax] = slice(0, -1); sl1[ax] = slice(1, None)
        e = ins[tuple(sl0)] != ins[tuple(sl1)]
        I, J, K = np.nonzero(e)
        f0 = F[I, J, K].astype(np.float64)
        f1 = F[I + E[ax, 0], J + E[ax, 1], K + E[ax, 2]].astype(np.float64)
        t = f0 / (f0 - f1)
        P = np.stack([I, J, K], 1).astype(np.float64)
        P[:, ax] += t
        P = P * h + x0
        inside_low = ins[I, J, K]
        cells = []
        for (a, b, c) in rings[ax]:
            cells.append(((I + a) * cy + (J + b)) * cz + (K + c))
        cells = np.stack(cells, 1)
        allc.append(cells.ravel()); allp.append(np.repeat(P, 4, 0))
        q = cells.copy()
        q[~inside_low] = q[~inside_low][:, ::-1]
        quads.append(q)
    allc = np.concatenate(allc); allp = np.concatenate(allp)
    uniq, inv = np.unique(allc, return_inverse=True)
    cnt = np.bincount(inv).astype(np.float64)
    V = np.stack([np.bincount(inv, allp[:, k]) for k in range(3)], 1) / cnt[:, None]
    Q = np.searchsorted(uniq, np.concatenate(quads))
    # proyección a la superficie (Newton con paso acotado)
    for _ in range(project):
        fv = _tri(F, x0, h, V)
        gx = (_tri(F, x0, h, V + [h * .5, 0, 0]) - _tri(F, x0, h, V - [h * .5, 0, 0])) / h
        gy = (_tri(F, x0, h, V + [0, h * .5, 0]) - _tri(F, x0, h, V - [0, h * .5, 0])) / h
        gz = (_tri(F, x0, h, V + [0, 0, h * .5]) - _tri(F, x0, h, V - [0, 0, h * .5])) / h
        g = np.stack([gx, gy, gz], 1); g2 = np.maximum((g * g).sum(1), 1e-9)
        step = -(fv / g2)[:, None] * g
        L = np.linalg.norm(step, axis=1); s = np.minimum(1, 0.5 * h / np.maximum(L, 1e-12))
        V = V + step * s[:, None]
    return V.astype(np.float32), Q.astype(np.int64)

def tris(Q):
    return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])

def manifold_report(Q):
    T = tris(Q)
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    key = np.minimum(e[:, 0], e[:, 1]) * (1 << 32) + np.maximum(e[:, 0], e[:, 1])
    _, c = np.unique(key, return_counts=True)
    return int((c != 2).sum())

def volume(V, Q):
    T = tris(Q).astype(np.int64); a, b, c = V[T[:, 0]].astype(np.float64), V[T[:, 1]].astype(np.float64), V[T[:, 2]].astype(np.float64)
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)

def write_stl(path, V, Q):
    T = tris(Q); a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    n = np.cross(b - a, c - a); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    rec = np.zeros(len(T), dtype=[('n', '<f4', 3), ('a', '<f4', 3), ('b', '<f4', 3), ('c', '<f4', 3), ('x', '<u2')])
    rec['n'], rec['a'], rec['b'], rec['c'] = n, a, b, c
    with open(path, 'wb') as fh:
        fh.write(b'NPX sculpt engine'.ljust(80, b' ')); fh.write(np.uint32(len(T)).tobytes()); fh.write(rec.tobytes())
