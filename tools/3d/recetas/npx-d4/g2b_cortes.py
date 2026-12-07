import sys, numpy as np, trimesh
from PIL import Image, ImageDraw, ImageFont
SP = sys.argv[1]; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
s, ph, oy = float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]); X0 = 1.8; EYE = np.array([41.4, 107.6, 40.0])
def T(P):
    a = np.radians(ph); y = P[..., 1] * np.cos(a) - P[..., 2] * np.sin(a); z = P[..., 1] * np.sin(a) + P[..., 2] * np.cos(a)
    return np.stack([(P[..., 0] - X0) * s, y * s, z * s], -1)
oz = -T(EYE)[2]
d = np.load(f'{SP}/faz/D_macizo.npz'); W = T(d['V']); W[:, 1] += oy; W[:, 2] += oz; D = trimesh.Trimesh(W, d['T'], process=False)
Vh, Th = VS.mesh_field(lambda X, Y, Z: VS.head(X, Y, Z), (-90, -110, -120), (90, 130, 130), 1.5); Hd = trimesh.Trimesh(Vh, Th, process=False)
Vc, Tc = VS.mesh_field(lambda X, Y, Z: VS.head(X, Y, Z) - 7.4, (-95, -115, -125), (95, 135, 135), 1.5); Hc = trimesh.Trimesh(Vc, Tc, process=False)
k = 1.6; img = Image.new('RGB', (int(4 * 270 * k), int(300 * k) + 40), (12, 12, 16)); dr = ImageDraw.Draw(img)
f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 15)
views = [('PERFIL x=0', [1, 0, 0], 0, 'yz'), ('PERFIL x=32 (ojo)', [1, 0, 0], 32, 'yz'), ('PLANTA z=0', [0, 0, 1], 0, 'xy'), ('PLANTA z=-30', [0, 0, 1], -30, 'xy')]
for i, (nm, n, o, ax) in enumerate(views):
    ox = i * 270 * k + 135 * k; oy_ = 40 + 150 * k; dr.text((i * 270 * k + 8, 8), nm, font=f, fill=(210, 210, 220))
    for mesh, col in ((D, (220, 60, 60)), (Hc, (90, 170, 255)), (Hd, (90, 90, 110))):
        for e in trimesh.intersections.mesh_plane(mesh, plane_normal=n, plane_origin=np.array(n, float) * o):
            pts = [(ox - q[1] * k * 0.9 + 40, oy_ - q[2] * k * 0.9) for q in e] if ax == 'yz' else [(ox + q[0] * k * 0.9, oy_ - (q[1] - 40) * k * 0.9) for q in e]
            dr.line(pts, fill=col, width=2)
img.save(f'{SP}/faz/cortes_{s}_{ph}_{oy}.png'); print('ok')
