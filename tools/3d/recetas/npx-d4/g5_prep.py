"""FAZ 5 prep · atributos de material por vértice para el render (y guía de pintura): color (textura de TRELLIS con valor
subido y tono conservado), clase (piel, placa, colmillo, cable, interior), oclusión de cavidades y luz de aristas por
curvatura, rugosidad, metal, laca y subsuperficie."""
import sys, json, numpy as np, trimesh
import scipy.sparse as sps
from scipy.spatial import cKDTree
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
tf = json.load(open(f'{SP}/faz/tf.json')); s, a = tf['s'], np.radians(tf['pitch'])
d = np.load(f'{SP}/faz/final/mascara.npz'); V, F = d['V'], d['T']; m = trimesh.Trimesh(V, F, process=False); N = m.vertex_normals
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
A = sps.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))).tocsr(); A.data[:] = 1.0
Wl = sps.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def suave(x, it):
    for _ in range(it): x = 0.5 * x + 0.5 * (Wl @ x)
    return x
u = (V - [0, tf['oy'], tf['oz']]) / s; y = u[:, 1] * np.cos(a) + u[:, 2] * np.sin(a); z = -u[:, 1] * np.sin(a) + u[:, 2] * np.cos(a)
x = u[:, 0] + tf['x0']; x = tf['x0'] - np.abs(x - tf['x0']); q = np.c_[x, y, z]
TD = np.load(f'{SP}/faz/T_detalle.npz'); dT, iT = cKDTree(TD['P']).query(q, k=6, workers=-1); w = 1 / (dT + 0.25); w /= w.sum(1, keepdims=True)
Cs = (TD['C'][iT] * w[..., None]).sum(1); dT = dT[:, 0]
r_, g_, b_ = Cs.T; v = Cs.max(1) + 1e-6; mn = Cs.min(1)
near = np.clip((3.5 - dT) / 2.0, 0, 1)
rojo = (r_ > 1.4 * g_) & (r_ > 1.15 * b_); azul = (b_ > 1.2 * r_) & (b_ > 1.2 * g_)
boca = (V[:, 2] < -24) & (V[:, 1] > 92)                                            # marfil solo en la boca (colmillos)
neutro = ((v - mn) < 0.35 * v) & ~rojo & ~azul
gris = neutro & boca & (v >= 0.10); negro = neutro & ~gris
cab = json.load(open(f'{SP}/faz/cables_mejilla.json')); AX = np.vstack([np.array(c['eje']) for c in cab]); RR = np.concatenate([[c['radio']] * len(c['eje']) for c in cab])
dc_, ic_ = cKDTree(AX).query(V, workers=-1); cable = (dc_ - RR[ic_]) < 1.2
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); from cav import cav as _cav
dcav = _cav(V[:, 0], V[:, 1], V[:, 2]); inner = dcav < 0.6
# clases suaves
k_azul = suave((near * azul + cable).clip(0, 1).astype(float), 2); k_negro = suave((near * negro).astype(float), 2)
import os as _os
if _os.path.exists(f'{SP}/faz/dientes.npz'):                                          # dientes nuevos: marfil; encías: rojo oscuro
    dn = np.load(f'{SP}/faz/dientes.npz'); en = np.load(f'{SP}/faz/encias.npz')
    dd_, _ = cKDTree(trimesh.Trimesh(dn['V'], dn['T'], process=False).sample(400000)).query(V, workers=-1)
    de_, _ = cKDTree(trimesh.Trimesh(en['V'], en['T'], process=False).sample(200000)).query(V, workers=-1)
    gris = gris | (dd_ < 0.45); k_encia = suave((de_ < 0.45).astype(float) * (dd_ >= 0.45), 1)
else: k_encia = np.zeros(len(V))
k_gris = suave((near * gris).astype(float) if not _os.path.exists(f'{SP}/faz/dientes.npz') else gris.astype(float), 2); k_in = suave(inner.astype(float), 1)
k_met = np.zeros(len(V))
if _os.path.exists(f'{SP}/faz/biseles.npz'):                                       # D7: biseles de ojo = metal oscuro
    _b = np.load(f'{SP}/faz/biseles.npz'); _db, _ = cKDTree(trimesh.Trimesh(_b['V'], _b['T'], process=False).sample(300000)).query(V, workers=-1)
    k_met = suave((_db < 0.35).astype(float), 1); k_azul = k_azul * (1 - k_met); k_negro = k_negro * (1 - k_met); k_gris = k_gris * (1 - k_met)
k_piel = np.clip(1 - k_azul - k_negro - k_gris - k_met, 0, 1)
# color de piel: tono de la textura, valor subido (carmesí profundo como la referencia)
tv = np.clip(0.16 + 1.5 * v, 0, 0.50); piel = np.where(rojo[:, None], Cs / v[:, None] * tv[:, None], np.array([0.42, 0.05, 0.07]))
piel = np.clip(piel, 0, 1) ** 2.2
piel = piel * (1 - near[:, None]) + piel * near[:, None]
piel = np.where(near[:, None] > 0.2, piel, np.array([0.42, 0.05, 0.07]) ** 2.2)
# curvatura: cavidades oscuras, aristas claras
lapv = (Wl @ V - V); el = np.sqrt(m.area / len(F) * 2.3); k = np.einsum('ij,ij->i', lapv, N) / el ** 2
cav = suave(np.clip(k * 1.6, 0, 1), 3); edg = suave(np.clip(-k * 1.6, 0, 1), 3)
C = (piel * k_piel[:, None] + np.array([0.022, 0.022, 0.026]) * k_negro[:, None] + np.array([0.50, 0.46, 0.40]) * k_gris[:, None]
     + np.array([0.11, 0.025, 0.30]) * k_azul[:, None])
C = C * (1 - 0.7 * cav[:, None]) + edg[:, None] * 0.12 * np.array([1.0, 0.55, 0.5]) * k_piel[:, None]
if _os.path.exists(f'{SP}/faz/encias.npz'):
    dg_, _ = cKDTree(trimesh.Trimesh(en['V'], en['T'], process=False).sample(200000)).query(V, workers=-1)
    tt = np.clip((dg_ - 1.0) / 14.0, 0, 1)[:, None]; marfil = np.array([0.30, 0.20, 0.11]) * (1 - tt) + np.array([0.80, 0.76, 0.66]) * tt
    if _os.path.exists(f'{SP}/faz/biseles.npz'): marfil = np.array([0.035, 0.03, 0.03]) * (1 - tt) + np.array([0.56, 0.54, 0.53]) * tt ** 0.7   # D7: colmillos de cromo oscuro
    C = C * (1 - k_gris[:, None]) + marfil * k_gris[:, None]
C = C * (1 - k_encia[:, None]) + np.array([0.10, 0.006, 0.012]) * k_encia[:, None]
C = C * (1 - k_met[:, None]) + (np.array([0.05, 0.05, 0.056]) + edg[:, None] * 0.25) * k_met[:, None]
C = C * (1 - k_in[:, None]) + np.array([0.012, 0.012, 0.014]) * k_in[:, None]
rough = 0.42 * k_piel + 0.22 * k_negro + 0.30 * k_gris + 0.28 * k_azul; rough = rough + 0.25 * cav; rough = np.where(inner, 0.8, rough)
metal = 0.35 * k_negro; coat = 0.8 * k_negro + 0.5 * k_azul; sss = (0.12 * k_piel + 0.10 * k_gris) * (1 - k_in); rough = rough * (1 - 0.35 * k_gris)
if _os.path.exists(f'{SP}/faz/biseles.npz'):
    metal = metal + 1.0 * k_gris + 0.95 * k_met; rough = rough * (1 - k_met) + 0.30 * k_met; sss = sss * (1 - k_gris)
    metal = metal + 0.45 * k_negro; coat = coat - 0.6 * k_negro; rough = rough + 0.17 * k_negro                     # C44: placa de metal satinado, no plástico
np.savez(f'{SP}/faz/final/mascara_attr.npz', V=V, T=F, C=np.clip(C, 0, 1).astype(np.float32), R=rough.astype(np.float32), MT=metal.astype(np.float32),
         CT=coat.astype(np.float32), SS=sss.astype(np.float32))
print('clases %: piel', round(float(k_piel.mean() * 100)), 'placa', round(float(k_negro.mean() * 100)), 'colmillo', round(float(k_gris.mean() * 100)),
      'cable', round(float(k_azul.mean() * 100)), 'interior', round(float(k_in.mean() * 100)), 'metal', round(float(k_met.mean() * 100), 1))
# mapa de pintura por zonas (colores planos, sin sombreado): guía para el pintor
Z = (np.array([0.42, 0.04, 0.06]) ** 1.0 * k_piel[:, None] + np.array([0.06, 0.06, 0.07]) * k_negro[:, None] + np.array([0.75, 0.70, 0.60]) * k_gris[:, None]
     + np.array([0.30, 0.08, 0.75]) * k_azul[:, None])
Z = Z * (1 - k_met[:, None]) + np.array([0.26, 0.26, 0.29]) * k_met[:, None]
Z = Z * (1 - k_in[:, None]) + np.array([0.02, 0.02, 0.02]) * k_in[:, None]
np.savez(f'{SP}/faz/final/mascara_zonas.npz', V=V, T=F, C=np.clip(Z, 0, 1).astype(np.float32))
