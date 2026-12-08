"""Limpieza final de la máscara: quita las astillas sueltas (componentes que no son el cuerpo) y repara los pliegues
diminutos que dejan las booleanas (pares de triángulos que se cruzan, de décimas de mm). La zona de cada pliegue, con su
vecindad (anillo de k caras) recibe un laplaciano local que lo despliega; la topología no cambia.
Repite agrandando el anillo hasta que no quede ningún cruce. La malla sigue cerrada y con la misma orientación."""
import numpy as np, trimesh


def cruces(V, F):
    import bpy, mathutils  # noqa: F401  (mathutils viene con bpy)
    b = mathutils.bvhtree.BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True)
    pr = np.array(b.overlap(b), dtype=np.int64).reshape(-1, 2); pr = pr[pr[:, 0] != pr[:, 1]]
    comp = (F[pr[:, 0]][:, :, None] == F[pr[:, 1]][:, None, :]).any((1, 2))
    return np.unique(np.sort(pr[~comp], 1), axis=0)


def sin_astillas(V, F):
    m = trimesh.Trimesh(V, F, process=False)
    cc = trimesh.graph.connected_components(m.face_adjacency, nodes=np.arange(len(F)), min_len=1)
    cuerpo = max(cc, key=len); F2 = F[np.sort(cuerpo)]
    u, inv = np.unique(F2, return_inverse=True)
    return V[u], inv.reshape(-1, 3), len(cc) - 1


def anillo(F, caras, k):
    sel = np.zeros(len(F), bool); sel[caras] = True
    for _ in range(k):
        vs = np.unique(F[sel]); mv = np.zeros(F.max() + 1, bool); mv[vs] = True
        sel |= mv[F].any(1)
    return sel


def cerrar(V, F, quitar):
    """quita las caras marcadas y cierra cada hueco con un abanico (orientación inversa al borde)"""
    Fr = F[quitar]; F = F[~quitar]
    e = np.c_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]].reshape(-1, 2)
    clave = e[:, 0].astype(np.int64) * (1 << 32) + e[:, 1]; rev = e[:, 1].astype(np.int64) * (1 << 32) + e[:, 0]
    borde = e[~np.isin(clave, rev)]
    if not len(borde): return V, F, 0
    # huecos = componentes del grafo de aristas de borde
    g = trimesh.graph.connected_components(borde, min_len=1)
    nuevos, Vn = [], [V]; n0 = len(V)
    vr = np.unique(Fr)
    for comp in g:
        cs = set(int(x) for x in comp)
        be = borde[np.isin(borde[:, 0], list(cs))]
        lazo = np.unique(be)
        # vértice nuevo: centro del lazo, llevado a la altura media de la superficie que se quitó cerca de él
        c = V[lazo].mean(0)
        cerca = vr[np.linalg.norm(V[vr] - c, axis=1) < np.linalg.norm(V[lazo] - c, axis=1).max() + 1e-9]
        if len(cerca): c = 0.5 * c + 0.5 * V[cerca].mean(0)
        idx = n0 + len(nuevos); nuevos.append(c)
        F = np.vstack([F, np.c_[be[:, 1], be[:, 0], np.full(len(be), idx)]])
    V = np.vstack(Vn + [np.array(nuevos)])
    u, inv = np.unique(F, return_inverse=True)
    return V[u], inv.reshape(-1, 3), len(g)


def alisar(V, F, caras, k, it=12, lam=0.5):
    """Laplaciano uniforme sólo en el anillo de k caras alrededor de los pliegues: los despliega sin cambiar la topología"""
    import scipy.sparse as sp
    sel = anillo(F, caras, k); vs = np.unique(F[sel])
    e = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))).tocsr(); A = ((A + A.T) > 0).astype(float)
    As = A[vs]; deg = np.asarray(As.sum(1)).ravel()[:, None]
    V = V.copy()
    for _ in range(it): V[vs] += lam * (As @ V / deg - V[vs])
    return V, len(vs)


def sanear(V, F, log=print, max_pasadas=5):
    V, F = np.asarray(V, float), np.asarray(F, np.int64)
    V, F, ast = sin_astillas(V, F)
    pr = cruces(V, F); log('astillas quitadas', ast, '· pares cruzados', len(pr))
    k = 2
    for p in range(max_pasadas):
        if not len(pr): break
        V, nv = alisar(V, F, np.unique(pr), k)
        pr = cruces(V, F); log(f'pasada {p + 1}: anillo {k}, vértices alisados {nv}, pares {len(pr)}')
        k += 1
    m = trimesh.Trimesh(V, F, process=False)
    return V, F, dict(astillas=int(ast), pares_finales=int(len(pr)), estanca=bool(m.is_watertight), volumen_cm3=round(float(m.volume) / 1000, 2))


if __name__ == '__main__':
    import sys, json
    d = np.load(sys.argv[1]); V, F, rep = sanear(d['V'], d['T'])
    np.savez(sys.argv[2], V=V, T=F); print(json.dumps(rep))
