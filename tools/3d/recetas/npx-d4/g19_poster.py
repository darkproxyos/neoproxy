"""FAZ 19 · póster del perfil web de D: el rostro completo de frente, sin maniquí ni halo, con el mismo encuadre que la cámara
del visor 3D (AgentFaceViewer: fov vertical 0,5 rad, radio 620 mm, 4° arriba, mira al centro de la caja − 8 mm en z).
Así el visor puede fundir del render de Cycles al 3D en vivo sin saltos.
uso: python g19_poster.py SP salida.png muestras ancho"""
import sys, os, math
SP, OUT, SAMP, RES = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
for k, v in (('ASPECTO', '1.25'), ('SIN_MANIQUI', '1'), ('BRASAS', '0'), ('ARCOS', '0'), ('SIN_HUMO', '1'), ('EXPO', '0.1')): os.environ.setdefault(k, v)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'g5_fx.py')).read().replace("sys.argv[5].split(',')", "[]")
sys.argv = [sys.argv[0], SP, os.path.dirname(OUT) + '/x', str(SAMP), str(RES), '']
exec(compile(src, 'g5_fx.py', 'exec'))
import numpy as np
V = np.load(f'{SP}/faz/final/mascara.npz')['V']; lo, hi = V.min(0), V.max(0)
tgt = (0.0, float((lo[1] + hi[1]) / 2), float((lo[2] + hi[2]) / 2 - 8))
# fov vertical 0,5 rad con sensor de 36 mm ajustado a lo alto → lente equivalente
lens = 18 / math.tan(0.25)
place(0.0, math.degrees(math.pi / 2 - 1.5), tgt, lens, 620.0, 11.0)
S.render.filepath = OUT; S.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True); bloom(OUT); print('OK', OUT)
