"""SNAKE · 3: placa dorsal (escudo blindado que se repite sobre el lomo) y conector de datos de la punta de la cola.
Marco local: y a lo largo del cuerpo (hacia la cola), z arriba (normal), x lateral. Radio de referencia 30 mm
(la sección es elíptica: 1,12 r de ancho, 0,92 r de alto); la placa se escala con el radio del cuerpo donde va.
uso: python s3_piezas_cuerpo.py SALIDA [h]"""
import sys, os, json, math
import numpy as np, trimesh
sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..')))
import vestir as VS
from nucleo.engine import smin, smax, rbox
OUT = sys.argv[1]; H = float(sys.argv[2]) if len(sys.argv) > 2 else 0.5
lin = lambda c: np.asarray(c) ** 2.2
R0, SEMI, ANG = 30.0, 10.0, math.radians(50)

def placa(X, Y, Z):
    q = np.hypot(X / 1.12, Z / 0.92)                                     # radio "normalizado" a la sección elíptica
    phi = np.arctan2(X / 1.12, Z / 0.92)
    centro = R0 + 1.5 + 0.07 * Y                                         # el borde de atrás sube: se solapan como escudos
    f = np.abs(q - centro) - 1.25
    f = smax(f, q * (np.abs(phi) - ANG), 0.8)
    f = smax(f, np.abs(Y) - SEMI, 0.8)
    quilla = rbox(X, Y, Z, (0, 0.5, 0.92 * (R0 + 3.2)), (1.4, SEMI - 1.5, 1.6), 0.7)
    f = smin(f, quilla, 0.8)
    for s in (1, -1):                                                    # ranuras de luz a los lados de la quilla
        d = q * np.abs(phi - s * math.radians(24)) - 0.55
        f = smax(f, -np.maximum(np.maximum(d, np.abs(Y) - (SEMI - 2.5)), -(f + 0.8)), 0.25)
    return f

V, T = VS.mesh_field(placa, (-42, -13, 14), (42, 13, 40), H)
q = np.hypot(V[:, 0] / 1.12, V[:, 2] / 0.92); phi = np.arctan2(V[:, 0] / 1.12, V[:, 2] / 0.92)
E = ((np.abs(np.abs(phi) - math.radians(24)) * q < 0.75) & (np.abs(V[:, 1]) < SEMI - 2.3) & (q < R0 + 1.5 + 0.07 * V[:, 1] + 1.0)).astype(float)
C = np.where(E[:, None] > 0, lin((0.25, 1.0, 0.45))[None], lin((0.016, 0.018, 0.017))[None])
C = np.where((np.abs(V[:, 0]) < 1.6)[:, None] & (V[:, 2] > 0.92 * (R0 + 4.2))[:, None] & (E == 0)[:, None], lin((0.05, 0.055, 0.06))[None], C)   # filo de la quilla
np.savez(f'{OUT}/placa.npz', V=V.astype(np.float32), T=T.astype(np.int32), C=C.astype(np.float32), E=E.astype(np.float32),
         MT=np.full(len(V), 0.85, np.float32), R=np.where(E > 0, 0.2, 0.32).astype(np.float32))
print('placa', len(T), 'caras', flush=True)

# conector de la cola: virola metálica + clavija con anillos aislantes y punta de luz (eje +y hacia afuera)
def cil(r, y0, y1, sec=32):
    c = trimesh.creation.cylinder(radius=r, height=y1 - y0, sections=sec)
    c.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], [0, 1, 0])); c.apply_translation([0, (y0 + y1) / 2, 0]); return c
partes = [(cil(5.6, -4, 9), 'metal'), (cil(6.4, 3, 6), 'metal'), (cil(3.0, 9, 13), 'metal'), (cil(3.05, 13, 14.2), 'negro'), (cil(3.0, 14.2, 17), 'metal'),
          (cil(3.05, 17, 18.2), 'negro'), (cil(2.6, 18.2, 20.5), 'metal')]
tip = trimesh.creation.icosphere(2, 2.6); tip.apply_scale([1, 1.3, 1]); tip.apply_translation([0, 20.8, 0]); partes.append((tip, 'luz'))
anillo = trimesh.creation.torus(6.5, 0.7, major_sections=40, minor_sections=8); anillo.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], [0, 1, 0])); anillo.apply_translation([0, 7.6, 0]); partes.append((anillo, 'luz'))
Vs, Ts, Cs, Es, Ms, Rs = [], [], [], [], [], []; o = 0
COL = dict(metal=(lin((0.12, 0.125, 0.13)), 0, 0.95, 0.25), negro=(lin((0.01, 0.01, 0.01)), 0, 0.0, 0.5), luz=(lin((0.25, 1.0, 0.45)), 1, 0.0, 0.1))
for m, k in partes:
    c, e, mt, r = COL[k]; n = len(m.vertices)
    Vs.append(m.vertices); Ts.append(m.faces + o); o += n
    Cs.append(np.tile(c, (n, 1))); Es.append(np.full(n, e)); Ms.append(np.full(n, mt)); Rs.append(np.full(n, r))
np.savez(f'{OUT}/conector.npz', V=np.vstack(Vs).astype(np.float32), T=np.vstack(Ts).astype(np.int32), C=np.vstack(Cs).astype(np.float32),
         E=np.concatenate(Es).astype(np.float32), MT=np.concatenate(Ms).astype(np.float32), R=np.concatenate(Rs).astype(np.float32))
json.dump(dict(radio_ref=R0, largo_placa=2 * SEMI, angulo_cubierto_grados=2 * 50, ranuras_de_luz_grados=[-24, 24], conector=dict(largo=25, radio=6.4)),
          open(f'{OUT}/piezas_cuerpo.json', 'w'), indent=1)
print('OK')
