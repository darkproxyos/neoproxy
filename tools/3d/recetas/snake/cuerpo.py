"""Cuerpo de la serpiente como tubo a lo largo de un camino (el mismo algoritmo que usa la web, en numpy).
Ejes del mundo: z arriba. El camino va del collar (s = 0) a la punta de la cola. Sección elíptica con vientre plano;
radio según el largo (cuello fino, panza gruesa, cola que se afina). UV: u = 0,5 en el lomo, 0/1 en el vientre;
v = s / circunferencia de referencia (la textura de escamas se repite sin costura)."""
import numpy as np

LARGO = 1700.0          # mm, del collar a la punta
R_REF = 30.0            # radio de referencia de la textura y de la placa dorsal
CIRC = 2 * np.pi * R_REF


def radio(s, largo=LARGO):
    t = np.clip(s / largo, 0, 1)
    sube = 21 + 13 * (1 - (1 - np.clip(t / 0.32, 0, 1)) ** 2)            # 21 en el collar → 34 a un tercio
    cola = np.clip((t - 0.62) / 0.38, 0, 1)
    return sube * (1 - cola ** 1.6) + 4.2 * cola ** 1.6


def seccion(theta, r):
    """theta = 0 arriba; devuelve (lateral, vertical) de la sección con el vientre plano"""
    lat = 1.12 * r * np.sin(theta); ver = 0.92 * r * np.cos(theta)
    return lat, np.maximum(ver, -0.74 * r)


def remuestrear(P, paso):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s = np.arange(0, d[-1], paso)
    return np.stack([np.interp(s, d, P[:, k]) for k in range(3)], 1), s


def marcos(P, arriba=np.array([0, 0, 1.0])):
    """tangente, normal (lo más parecida a 'arriba') y binormal en cada punto"""
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = arriba[None] - (T @ arriba)[:, None] * T
    n = np.linalg.norm(N, axis=1, keepdims=True)
    N = np.where(n > 1e-3, N / np.maximum(n, 1e-9), np.array([0, 1.0, 0])[None])
    B = np.cross(T, N)
    return T, N, B


def tubo(P, anillo=28, paso=6.0, largo=LARGO):
    """malla del cuerpo: V, F, UV, y los marcos por anillo (para colocar placas y la cabeza)"""
    Q, s = remuestrear(np.asarray(P, float), paso)
    T, N, B = marcos(Q)
    r = radio(s, largo)
    th = np.linspace(0, 2 * np.pi, anillo + 1)                             # el último repite el primero (costura de UV)
    lat, ver = seccion(th[None, :], r[:, None])
    V = Q[:, None, :] + lat[..., None] * B[:, None, :] + ver[..., None] * N[:, None, :]
    nr, na = len(Q), anillo + 1
    UV = np.stack(np.broadcast_arrays((th[None, :] / (2 * np.pi) + 0.5) % 1.0001, (s / CIRC)[:, None]), -1)
    UV[..., 0] = np.where(th[None, :] >= 2 * np.pi - 1e-6, 1.5, th[None, :] / (2 * np.pi) + 0.5)   # u de 0,5 a 1,5 sin salto
    idx = np.arange(nr * na).reshape(nr, na)
    a, b, c, d = idx[:-1, :-1], idx[:-1, 1:], idx[1:, :-1], idx[1:, 1:]
    F = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])
    # tapa de la cola (se cubre con el conector)
    V = V.reshape(-1, 3); UV = UV.reshape(-1, 2)
    return V, F, UV, dict(Q=Q, s=s, T=T, N=N, B=B, r=r)
