"""FAZ 9 · soporte de exhibición imprimible: base, poste y horma de cara (la máscara se apoya 1,5 mm dentro de su
cavidad) + halo con canal para hilo EL y dos encajes para varillas acrílicas de 3 mm."""
import sys, json, numpy as np, manifold3d as m3d
SP = sys.argv[1]; FI = f'{SP}/faz/final'; sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import vestir as VS; from cav import cav; from nucleo.cabeza import write_stl_t
hor = lambda X, Y, Z: np.maximum(np.maximum(cav(X, Y, Z) + 1.5, -(cav(X, Y, Z) + 4.5)), np.maximum(45 - Y, np.maximum(Z - 70, -95 - Z)))
Vh, Th = VS.mesh_field(hor, (-90, 40, -100), (90, 135, 75), 0.8); horma = VS.to_m(Vh, Th)
tapa = VS.to_m(*VS.mesh_field(lambda X, Y, Z: np.maximum(cav(X, Y, Z) + 1.5, np.maximum(np.abs(Y - 47.5) - 2.5, np.maximum(Z - 70, -95 - Z))), (-90, 40, -100), (90, 60, 75), 0.8))
poste = m3d.Manifold.cylinder(150, 11, 11, 64).translate([0, 52, -232])
base = m3d.Manifold.cylinder(12, 72, 74, 128).translate([0, 52, -240]) - m3d.Manifold.cylinder(8, 62, 64, 128).translate([0, 52, -240.01])
sop = horma + tapa + poste + base
toma = []
for sx in (1, -1):
    p = np.array([sx * 24.0, 58.0, 66.0]); toma.append(m3d.Manifold.cylinder(14, 1.65, 1.65, 24).translate([p[0], p[1], p[2] - 10]))
sop = sop - m3d.Manifold.batch_boolean(toma, m3d.OpType.Add)
Vs, Ts = VS.from_m(sop); write_stl_t(f'{FI}/soporte_exhibicion.stl', Vs, Ts); np.savez(f'{FI}/soporte.npz', V=Vs, T=Ts)
cs = m3d.CrossSection.square([5.0, 5.0]).translate([93.5, -2.5]) - m3d.CrossSection.square([2.6, 2.7]).translate([94.7, -0.2])
halo = m3d.Manifold.revolve(cs, 256)
for sx in (1, -1):
    a = np.radians(90 + sx * 18); q = np.array([96 * np.cos(a), 96 * np.sin(a), -2.5])
    halo = halo + m3d.Manifold.cylinder(6, 3.4, 3.4, 24).translate([q[0], q[1], -8.5]) - m3d.Manifold.cylinder(6, 1.65, 1.65, 24).translate([q[0], q[1], -8.6])
Vr, Tr = VS.from_m(halo); write_stl_t(f'{FI}/halo_exhibicion.stl', Vr, Tr)
json.dump(dict(soporte_caja_mm=(Vs.max(0) - Vs.min(0)).round(1).tolist(), halo_diametro_mm=197, varillas='2 × acrílico 3 mm ≈ 95 mm',
               hilo_EL_cm=63, volumen_soporte_cm3=round(sop.volume() / 1000, 1)), open(f'{FI}/soporte.json', 'w'), indent=1, ensure_ascii=False)
print('soporte', (Vs.max(0) - Vs.min(0)).round(1), round(sop.volume() / 1000, 1), 'cm3')
