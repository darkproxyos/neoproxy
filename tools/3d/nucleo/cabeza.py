"""Cabeza de referencia de la serie de máscaras (la misma de NPX-M3 a M13 y NPX-D1) y utilidades de malla.
Ejes: x derecha, y adelante, z arriba; mm. Ojos cerca de z = 0, x = ±32; frente de la cara en y ≈ 90-116."""
import numpy as np
from .engine import ell, smin

def head(X, Y, Z):
    d = ell(X, Y, Z, (0, -8, 22), (74, 96, 98))
    d = smin(d, ell(X, Y, Z, (0, 36, -38), (57, 62, 62)), 18)
    d = smin(d, ell(X, Y, Z, (0, 50, -76), (47, 44, 36)), 14)
    d = smin(d, ell(X, Y, Z, (0, 80, -98), (22, 18, 16)), 10)
    d = smin(d, ell(X, Y, Z, (44, 64, -14), (22, 20, 18)), 12)
    d = smin(d, ell(X, Y, Z, (0, 76, 18), (58, 22, 14)), 10)
    d = smin(d, ell(X, Y, Z, (0, 96, -18), (11, 20, 26)), 6)
    return d

def components(V, T):
    par = np.arange(len(V))
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]]])
    for _ in range(20000):
        m = np.minimum(par[e[:, 0]], par[e[:, 1]])
        np.minimum.at(par, e[:, 0], m); np.minimum.at(par, e[:, 1], m)
        par = par[par]
        if (par[e[:, 0]] == par[e[:, 1]]).all(): break
    return par[T[:, 0]]

def clean(V, T, min_cm3=0.05):
    """quita motas sueltas y huecos internos cerrados más chicos que min_cm3"""
    lab = components(V, T)
    u, inv = np.unique(lab, return_inverse=True)
    a, b, c = V[T[:, 0]].astype(np.float64), V[T[:, 1]].astype(np.float64), V[T[:, 2]].astype(np.float64)
    vol = np.bincount(inv, np.einsum('ij,ij->i', a, np.cross(b, c)) / 6) / 1000
    keep = (vol >= min_cm3)
    T2 = T[keep[inv]]
    used = np.unique(T2); rm = -np.ones(len(V), np.int64); rm[used] = np.arange(len(used))
    return V[used], rm[T2], int(keep.sum()), int((~keep).sum())

def write_stl_t(path, V, T):
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    n = np.cross(b - a, c - a); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    rec = np.zeros(len(T), dtype=[('n', '<f4', 3), ('a', '<f4', 3), ('b', '<f4', 3), ('c', '<f4', 3), ('x', '<u2')])
    rec['n'], rec['a'], rec['b'], rec['c'] = n, a, b, c
    with open(path, 'wb') as fh:
        fh.write(b'NPX'.ljust(80, b' ')); fh.write(np.uint32(len(T)).tobytes()); fh.write(rec.tobytes())
