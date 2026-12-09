"""Cables que siguen al rig: cada cable es una malla (tubo o cinta) que se rehace desde puntos de paso anclados a
marcos distintos (base, yugo, p1, p2, p3, actuadores). La usan g12 (al construir) y g13 (en cada pose o cuadro).
Ruta guardada en el objeto: ob['ruta'] = [[marco, x, y, z], ...]; ob['seccion'] = [a, b] (semiejes: b = a es redondo,
b << a es una cinta plana con el ancho en el eje transversal); ob['lados']; ob['muestras']."""
import json
import numpy as np


def spline(P, n):
    """Catmull-Rom centrípeta por los puntos P, n muestras en total"""
    P = np.asarray(P, float)
    if len(P) < 2: return P
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    d = np.linalg.norm(np.diff(Q, axis=0), axis=1) ** 0.5 + 1e-6
    t = np.r_[0, np.cumsum(d)]
    seg = len(P) - 1; out = []
    largos = np.linalg.norm(np.diff(P, axis=0), axis=1); reparto = np.maximum(2, np.round(largos / largos.sum() * n).astype(int))
    for i in range(seg):
        p0, p1, p2, p3 = Q[i:i + 4]; t0, t1, t2, t3 = t[i:i + 4]
        for u in np.linspace(t1, t2, reparto[i], endpoint=(i == seg - 1)):
            a1 = (t1 - u) / (t1 - t0) * p0 + (u - t0) / (t1 - t0) * p1
            a2 = (t2 - u) / (t2 - t1) * p1 + (u - t1) / (t2 - t1) * p2
            a3 = (t3 - u) / (t3 - t2) * p2 + (u - t2) / (t3 - t2) * p3
            b1 = (t2 - u) / (t2 - t0) * a1 + (u - t0) / (t2 - t0) * a2
            b2 = (t3 - u) / (t3 - t1) * a2 + (u - t1) / (t3 - t1) * a3
            out.append((t2 - u) / (t2 - t1) * b1 + (u - t1) / (t2 - t1) * b2)
    return np.array(out)


def remuestrear(P, n):
    """n puntos equiespaciados por largo de arco (la malla conserva su topología en cada cuadro)"""
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s = np.linspace(0, d[-1], n)
    return np.c_[[np.interp(s, d, P[:, k]) for k in range(3)]].T


def tubo(P, a, b, lados, ref=(0, 0, 1)):
    """tubo de sección elíptica (a en la dirección del transporte inicial, b en la binormal) con tapas"""
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    r = np.asarray(ref, float)
    if abs(T[0] @ r) > 0.95: r = np.array([1.0, 0, 0])
    N = np.zeros_like(P); N[0] = np.cross(T[0], r); N[0] /= np.linalg.norm(N[0])
    for i in range(1, len(P)):
        v = N[i - 1] - (N[i - 1] @ T[i]) * T[i]; N[i] = v / (np.linalg.norm(v) + 1e-12)
    B = np.cross(T, N); ang = np.linspace(0, 2 * np.pi, lados, endpoint=False)
    V = (P[:, None] + a * np.cos(ang)[None, :, None] * N[:, None] + b * np.sin(ang)[None, :, None] * B[:, None]).reshape(-1, 3)
    return np.vstack([V, P[0], P[-1]])


def caras(m, lados):
    idx = np.arange(m * lados).reshape(m, lados)
    F = np.concatenate([np.stack([idx[:-1], np.roll(idx[:-1], -1, 1), np.roll(idx[1:], -1, 1)], -1).reshape(-1, 3),
                        np.stack([idx[:-1], np.roll(idx[1:], -1, 1), idx[1:]], -1).reshape(-1, 3)])
    c0, c1 = m * lados, m * lados + 1
    tapas = [[c0, idx[0, (j + 1) % lados], idx[0, j]] for j in range(lados)] + [[c1, idx[-1, j], idx[-1, (j + 1) % lados]] for j in range(lados)]
    return np.vstack([F, tapas])


def uv(m, lados, largo):
    """u alrededor, v a lo largo en mm (la funda Bowden y la cinta usan v para sus franjas)"""
    U = np.tile(np.arange(lados) / lados, m); Vv = np.repeat(np.linspace(0, largo, m), lados)
    return np.r_[np.c_[U, Vv], [[0, 0], [0, largo]]]


def puntos_mundo(ob, marcos):
    ruta = json.loads(ob['ruta']); out = []
    for m, x, y, z in ruta:
        Mw = marcos[m].matrix_world
        p = Mw @ __import__('mathutils').Vector((x, y, z)); out.append((p.x, p.y, p.z))
    return np.array(out)


def rehacer(ob, marcos, primera=False):
    P = puntos_mundo(ob, marcos); n = int(ob['muestras']); lados = int(ob['lados']); a, b = ob['seccion']
    k = float(ob.get('crece', 1.0)); a, b = max(a * k, 1e-4), max(b * k, 1e-4)          # la animación los hace aparecer
    C = remuestrear(spline(P, n * 3), n)
    V = tubo(C, a, b, lados, ref=tuple(ob.get('ref', (0, 0, 1))))
    me = ob.data
    if primera or len(me.vertices) != len(V):
        me.clear_geometry(); F = caras(n, lados)
        me.vertices.add(len(V)); me.loops.add(len(F) * 3); me.polygons.add(len(F))
        me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
        me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.update(calc_edges=True)
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        largo = float(np.linalg.norm(np.diff(C, axis=0), axis=1).sum())
        UV = uv(n, lados, largo); capa = me.uv_layers.new(name='UVMap') if not me.uv_layers else me.uv_layers[0]
        li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
        capa.data.foreach_set('uv', UV[li].astype(np.float32).ravel())
    else:
        me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.update()


def rehacer_todos(scene, marcos=None):
    import bpy
    marcos = marcos or {o.name: o for o in bpy.data.objects if o.type == 'EMPTY'}
    bpy.context.view_layer.update()
    for ob in bpy.data.objects:
        if 'ruta' in ob: rehacer(ob, marcos)
