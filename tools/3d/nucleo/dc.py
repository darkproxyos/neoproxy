"""Dual contouring (QEF) en numpy, con evaluación del campo en paralelo.

Surface nets (y el mallado de OpenVDB) pone cada vértice en el promedio de los cruces de su celda:
un canto vivo sale como una escalera redondeada que ondula con la grilla. Dual contouring usa además
la normal del campo en cada cruce: cada cruce es un plano y el vértice de la celda va al punto que mejor
cumple todos sus planos (mínimos cuadrados con autovalores truncados). En una cara plana queda sobre la
cara, en un canto sobre la recta donde se cortan dos caras, en una esquina en la esquina.
Topología de surface nets: un vértice por celda con cambio de signo, un quad por arista cruzada.
"""
import numpy as np, multiprocessing as mp

_FN = None

def _slab(args):
    xs, ys, zs = args
    Xb, Yb, Zb = np.broadcast_arrays(xs[:, None, None], ys[None, :, None], zs[None, None, :])
    out = _FN(Xb.astype(np.float32), Yb.astype(np.float32), Zb.astype(np.float32))
    return out if isinstance(out, tuple) else (out,)

def _pts(P):
    out = _FN(P[:, 0], P[:, 1], P[:, 2])
    return out if isinstance(out, tuple) else (out,)

def grid(fn, xs, ys, zs, workers=4, slab=3):
    """evalúa fn en la grilla xs×ys×zs; fn puede devolver un arreglo o una tupla de arreglos."""
    global _FN; _FN = fn
    jobs = [(xs[i:i + slab], ys, zs) for i in range(0, len(xs), slab)]
    with mp.get_context('fork').Pool(workers) as pool:
        parts = pool.map(_slab, jobs, chunksize=1)
    return tuple(np.concatenate([p[k] for p in parts], 0).astype(np.float32) for k in range(len(parts[0])))

def points(fn, P, which=0, workers=4, chunk=60000):
    global _FN; _FN = fn
    P = np.ascontiguousarray(P, np.float64)
    jobs = [P[i:i + chunk] for i in range(0, len(P), chunk)]
    if len(jobs) < 3:
        return np.concatenate([_pts(j)[which] for j in jobs]).astype(np.float64)
    with mp.get_context('fork').Pool(workers) as pool:
        parts = pool.map(_pts, jobs, chunksize=1)
    return np.concatenate([p[which] for p in parts]).astype(np.float64)

def resolve_saddles(F):
    """caras ambiguas (dos esquinas dentro en diagonal): la menos adentro pasa a afuera; la malla queda variedad."""
    tot = 0
    for _ in range(8):
        fixed = 0
        for a1, a2 in ((0, 1), (0, 2), (1, 2)):
            def sl(d1, d2):
                s = [slice(None)] * 3
                s[a1] = slice(d1, F.shape[a1] - 1 + d1); s[a2] = slice(d2, F.shape[a2] - 1 + d2)
                return tuple(s)
            ins = F < 0
            s00, s11, s10, s01 = ins[sl(0, 0)], ins[sl(1, 1)], ins[sl(1, 0)], ins[sl(0, 1)]
            amb = (s00 == s11) & (s10 == s01) & (s00 != s10)
            if not amb.any(): continue
            idx = np.array(np.nonzero(amb))
            e1 = np.zeros((3, 1), int); e1[a1] = 1; e2 = np.zeros((3, 1), int); e2[a2] = 1
            in00 = s00[tuple(idx)]
            pA = np.where(in00, idx, idx + e1); pB = np.where(in00, idx + e1 + e2, idx + e2)
            fA = F[tuple(pA)]; fB = F[tuple(pB)]
            pick = np.where(fA > fB, pA, pB)
            F[tuple(pick)] = 1e-4; fixed += amb.sum()
        tot += fixed
        if not fixed: break
    return tot

RINGS = {0: [(0, -1, -1), (0, 0, -1), (0, 0, 0), (0, -1, 0)],
         1: [(-1, 0, -1), (-1, 0, 0), (0, 0, 0), (0, 0, -1)],
         2: [(-1, -1, 0), (0, -1, 0), (0, 0, 0), (-1, 0, 0)]}

def dc(F, axes, fn, which=0, refine=5, eps=0.01, tol=0.02, margin=0.0, workers=4, log=print):
    """F: grilla (copia) del campo `which` de fn; axes=(xs,ys,zs) uniformes. Devuelve V (n,3) float32, T (m,3)."""
    xs, ys, zs = axes; h = float(xs[1] - xs[0]); x0 = np.array([xs[0], ys[0], zs[0]], np.float64)
    F = F.astype(np.float32, copy=True)
    F[0] = F[-1] = 1; F[:, 0] = F[:, -1] = 1; F[:, :, 0] = F[:, :, -1] = 1
    ns = resolve_saddles(F)
    nx, ny, nz = F.shape; cy, cz = ny - 1, nz - 1
    ins = F < 0
    E = np.eye(3, dtype=np.int64)
    Ps, Ts, Fs, Cs, Ls = [], [], [], [], []
    for ax in range(3):
        s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[ax] = slice(0, -1); s1[ax] = slice(1, None)
        I, J, K = np.nonzero(ins[tuple(s0)] != ins[tuple(s1)])
        f0 = F[I, J, K].astype(np.float64); f1 = F[I + E[ax, 0], J + E[ax, 1], K + E[ax, 2]].astype(np.float64)
        A = np.stack([I, J, K], 1).astype(np.float64) * h + x0
        d = np.zeros(3); d[ax] = h
        Ps.append(A); Ts.append(np.repeat(d[None], len(I), 0)); Fs.append(np.stack([f0, f1], 1))
        Cs.append(np.stack([((I + a) * cy + (J + b)) * cz + (K + c) for (a, b, c) in RINGS[ax]], 1))
        Ls.append(ins[I, J, K])
    A = np.concatenate(Ps); D = np.concatenate(Ts); f0, f1 = np.concatenate(Fs).T; cells = np.concatenate(Cs)
    inside_low = np.concatenate(Ls)
    n = len(A); log(f'  dc: {n} cruces, {ns} caras ambiguas resueltas')
    # cruce: regula falsi «Illinois» sobre el campo real (en un canto el campo no es lineal en la arista)
    ta = np.zeros(n); fa = f0.copy(); tb = np.ones(n); fb = f1.copy(); side = np.zeros(n, np.int8)
    t = fa / (fa - fb)
    for _ in range(refine):
        ft = points(fn, A + t[:, None] * D, which, workers)
        same_b = (ft < 0) == (fb < 0)
        # reemplaza el extremo del mismo signo; Illinois: si el mismo extremo se repite, la otra mitad
        fa = np.where(same_b & (side == -1), fa * 0.5, fa)
        fb = np.where(~same_b & (side == 1), fb * 0.5, fb)
        tb = np.where(same_b, t, tb); fb = np.where(same_b, ft, fb)
        ta = np.where(~same_b, t, ta); fa = np.where(~same_b, ft, fa)
        side = np.where(same_b, -1, 1).astype(np.int8)
        t = np.where(np.abs(fb - fa) > 1e-12, (ta * fb - tb * fa) / (fb - fa), 0.5 * (ta + tb))
        t = np.clip(t, 0, 1)
    P = A + t[:, None] * D
    # normal por diferencias centrales
    off = np.array([[eps, 0, 0], [-eps, 0, 0], [0, eps, 0], [0, -eps, 0], [0, 0, eps], [0, 0, -eps], [0, 0, 0]])
    vals = points(fn, (P[None] + off[:, None]).reshape(-1, 3), which, workers).reshape(7, n)
    g = np.stack([vals[0] - vals[1], vals[2] - vals[3], vals[4] - vals[5]], 1) / (2 * eps)
    L = np.linalg.norm(g, axis=1); ok = L > 1e-9
    N = np.where(ok[:, None], g / np.maximum(L, 1e-12)[:, None], 0)
    corr = np.clip(vals[6] / np.maximum(L, 1e-9), -0.5 * h, 0.5 * h)
    Q = P - N * corr[:, None]
    dd = (N * Q).sum(1)
    # QEF por celda
    uc, inv = np.unique(cells.ravel(), return_inverse=True); m = len(uc)
    rep = lambda a: np.repeat(a, 4)
    def acc(w): return np.bincount(inv, rep(w), minlength=m)
    nx_, ny_, nz_ = N.T
    ATA = np.empty((m, 3, 3))
    ATA[:, 0, 0] = acc(nx_ * nx_); ATA[:, 1, 1] = acc(ny_ * ny_); ATA[:, 2, 2] = acc(nz_ * nz_)
    ATA[:, 0, 1] = ATA[:, 1, 0] = acc(nx_ * ny_); ATA[:, 0, 2] = ATA[:, 2, 0] = acc(nx_ * nz_); ATA[:, 1, 2] = ATA[:, 2, 1] = acc(ny_ * nz_)
    ATb = np.stack([acc(nx_ * dd), acc(ny_ * dd), acc(nz_ * dd)], 1)
    btb = acc(dd * dd)
    cnt = np.bincount(inv, minlength=m).astype(np.float64)
    mass = np.stack([acc(Q[:, k]) for k in range(3)], 1) / cnt[:, None]
    w, U = np.linalg.eigh(ATA)
    wi = np.where(w > tol * np.maximum(w[:, -1:], 1e-12), 1 / np.maximum(w, 1e-12), 0)
    r = ATb - np.einsum('mij,mj->mi', ATA, mass)
    x = mass + np.einsum('mij,mj->mi', U, wi * np.einsum('mji,mj->mi', U, r))
    # dentro de su celda; si el óptimo se sale, entre el óptimo recortado y el centro de masa recortado
    ci = uc // (cy * cz); cj = (uc // cz) % cy; ck = uc % cz
    lo = np.stack([ci, cj, ck], 1) * h + x0
    mg = margin * h
    xc = np.clip(x, lo - mg, lo + h + mg); mc = np.clip(mass, lo, lo + h)
    def qef(p): return np.einsum('mi,mij,mj->m', p, ATA, p) - 2 * (ATb * p).sum(1) + btb
    out = np.any(xc != x, 1)
    better = out & (qef(mc) < qef(xc))
    V = np.where(better[:, None], mc, xc)
    log(f'  dc: {m} vértices, {int(out.sum())} recortados a su celda')
    # quads -> triángulos por la diagonal que sigue el canto
    q = inv.reshape(-1, 4).copy()
    q[~inside_low] = q[~inside_low][:, ::-1]
    def nrm(a, b, c):
        nn = np.cross(V[b] - V[a], V[c] - V[a]); return nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
    dA = (nrm(q[:, 0], q[:, 1], q[:, 2]) * nrm(q[:, 0], q[:, 2], q[:, 3])).sum(1)
    dB = (nrm(q[:, 0], q[:, 1], q[:, 3]) * nrm(q[:, 1], q[:, 2], q[:, 3])).sum(1)
    useA = dA >= dB
    T = np.concatenate([np.where(useA[:, None], q[:, [0, 1, 2]], q[:, [0, 1, 3]]),
                        np.where(useA[:, None], q[:, [0, 2, 3]], q[:, [1, 2, 3]])])
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0: T = T[:, [0, 2, 1]]
    return V.astype(np.float32), T.astype(np.int64)
