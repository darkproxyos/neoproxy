"""Expresiones de D como campos de desplazamiento (mm) sobre puntos de la máscara, en coordenadas del portador
(x derecha, y adelante, z arriba). Las usan la animación en Blender (g17) y el visor web (g18), así el gesto es el mismo.
Zonas rígidas: placa Δ y biseles de los ojos. Mandíbula: giro sobre bisagra que arrastra los colmillos inferiores."""
import json, math
import numpy as np, trimesh
from scipy.spatial import cKDTree

EXPR = ['respira', 'ceno', 'grunido', 'mandibula', 'entrecierra']


def sst(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cargar(SP):
    oj = json.load(open(f'{SP}/faz/ojos.json'))['ojos']
    OJC = np.array([o['frente'] for o in oj]); OJR = np.array([o['bisel_ext_mm'] / 2 for o in oj])
    DC = np.array(json.load(open(f'{SP}/faz/final/piezas.json'))['delta']['centro'])
    dn = trimesh.Trimesh(*[np.load(f'{SP}/faz/dientes.npz')[k] for k in ('V', 'T')], process=False)
    piezas = dn.split(only_watertight=False)
    inf = [p for p in piezas if p.bounds[1][2] < -55]; sup = [p for p in piezas if p.bounds[1][2] >= -55]
    kd_inf = cKDTree(np.vstack([p.sample(20000) for p in inf])); kd_sup = cKDTree(np.vstack([p.sample(20000) for p in sup]))

    def rigido(P):
        d_ = np.linalg.norm(P[:, None, :] - OJC[None], axis=2) - OJR[None]
        r = np.clip(1 - np.min(d_, 1) / 4.0, 0, 1)                                      # bisel + 4 mm de transición
        return np.maximum(r, np.clip(1 - (np.linalg.norm(P - DC, axis=1) - 14.0) / 5.0, 0, 1))

    def campos(P, Nn):
        """desplazamientos (mm) de cada expresión para los puntos P con normales Nn"""
        x, y, z = P.T; ax = np.abs(x); sx = np.sign(x) + (x == 0); fr = sst(y, 92, 104); R_ = 1 - rigido(P); out = {}
        # respira: fosas que se abren + mejillas que se inflan levemente
        dfo = np.zeros_like(P)
        for s_ in (1, -1):
            c = np.array([s_ * 9.0, 130.0, -37.5]); r = P - c; dd = np.linalg.norm(r, axis=1); w = np.exp(-(dd / 7.0) ** 2) * fr
            rr = r.copy(); rr[:, 1] = 0; rr /= np.linalg.norm(rr, axis=1, keepdims=True) + 1e-9; dfo += rr * (1.1 * w)[:, None]
        dfo += Nn * (0.5 * np.exp(-(((ax - 32) / 14) ** 2 + ((z + 28) / 14) ** 2)) * fr)[:, None]
        out['respira'] = dfo * R_[:, None]
        # ceño: cejas abajo y adentro + surcos verticales en el entrecejo
        w = np.exp(-((ax - 26) / 20) ** 2 - ((z - 22) / 11) ** 2) * fr
        dce = np.c_[-sx * 1.4 * w, 0 * w, -2.4 * w] - Nn * (1.3 * np.exp(-((ax - 6.5) / 1.6) ** 2) * sst(z, 10, 16) * (1 - sst(z, 30, 36)) * fr)[:, None]
        out['ceno'] = dce * R_[:, None]
        # gruñido: labio superior arriba y atrás, pliegues de la nariz más hondos, pómulos arriba; los dientes no se mueven
        lejos_d = np.clip((kd_sup.query(P, workers=-1)[0] - 0.4) / 2.5, 0, 1) * np.clip((kd_inf.query(P, workers=-1)[0] - 0.4) / 2.5, 0, 1)
        wl = np.exp(-(x / 26) ** 2) * sst(z, -60, -50) * (1 - sst(z, -34, -26)) * fr * lejos_d
        dgr = np.c_[sx * 0.5 * wl, -0.9 * wl, 3.2 * wl]
        wn = np.exp(-((ax - 12) / 9) ** 2 - ((z - 2) / 14) ** 2) * sst(y, 112, 120)
        dgr += -Nn * (1.0 * wn * (0.5 + 0.5 * np.cos(2 * np.pi * (z + ax * 0.45) / 5.2)))[:, None]
        dgr += Nn * (1.6 * np.exp(-(((ax - 30) / 10) ** 2 + ((z + 28) / 10) ** 2)) * fr)[:, None] + np.c_[0 * x, 0 * x, 1.2 * np.exp(-(((ax - 30) / 12) ** 2 + ((z + 30) / 12) ** 2)) * fr]
        out['grunido'] = dgr * R_[:, None]
        # mandíbula: giro de −17° sobre la bisagra (0, 70, −40); arrastra la piel bajo la boca y los colmillos inferiores
        wj = sst(-z, 62, 74) * (1 - sst(ax, 42, 64)) * np.clip((kd_sup.query(P, workers=-1)[0] - 0.3) / 1.5, 0, 1)
        wj = np.maximum(wj, (kd_inf.query(P, workers=-1)[0] < 0.6).astype(float))
        th = math.radians(-17); piv = np.array([0, 70.0, -40.0]); q = P - piv
        qy = q[:, 1] * math.cos(th) - q[:, 2] * math.sin(th); qz = q[:, 1] * math.sin(th) + q[:, 2] * math.cos(th)
        out['mandibula'] = np.c_[0 * x, qy - q[:, 1], qz - q[:, 2]] * wj[:, None] * (1 - rigido(P))[:, None]
        # entrecierra: la carne sube sobre los biseles (anillo alrededor de cada ojo) y el párpado inferior empuja
        d_ = np.linalg.norm(P[:, None, :] - OJC[None], axis=2) - OJR[None]; ring = np.exp(-((np.min(d_, 1) - 2.5) / 2.0) ** 2) * fr
        out['entrecierra'] = (Nn * (1.1 * ring)[:, None] + np.c_[0 * x, 0 * x, 0.8 * ring]) * (np.min(d_, 1) > 0.3)[:, None]
        return out

    return campos, dict(OJC=OJC, OJR=OJR, DC=DC, ojos=oj)
