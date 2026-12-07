"""película roja dentro de cada ventana de visión (solo render): almendra 0,8 mm cerca del borde exterior"""
import sys, json, numpy as np, manifold3d as m3d
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
fa = json.load(open(f'{SP}/faz/funcional_a.json')); parts = []
for v in fa['vision']:
    e = np.array(v['ojo_D']); t = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    cs = m3d.CrossSection([np.c_[10.8 * np.cos(t), 8.0 * np.sin(t) * (1 - 0.18 * np.cos(t))].tolist()])
    parts.append(m3d.Manifold.extrude(cs, 0.8).rotate([-90, 0, 0]).translate([e[0] - np.sign(e[0]) * 0.6, e[1] - 3.0, e[2] + 0.5]))
V, T = VS.from_m(parts[0] + parts[1]); np.savez(f'{SP}/faz/film.npz', V=V, T=T); print('film ok')
