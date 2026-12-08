"""FAZ 11 · REEL vertical (9:16) de la máscara D en Blender/Cycles: 5 planos con cámara animada, encendido de LEDs con
parpadeo, barrido de luz, rayos de luz en humo volumétrico, brasas desenfocadas junto al lente, arcos eléctricos y HDRI
(CC0) para reflejos. Reutiliza la escena de g5_fx.py (malla final, materiales por vértice, humo, brasas, arcos).
uso: python g11_reel.py SP SALIDA MUESTRAS ANCHO CUADROS      CUADROS: 'todo' | 'prueba' | '0,61,140' | '100-120'
escribe SALIDA/f_####.png (16 bits) y SALIDA/plan.json (eventos para el sonido y la posproducción)."""
import sys, os, json, math, random, time
SP, OUT, SAMP, RES, CUAD = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
os.makedirs(OUT, exist_ok=True)
os.environ.setdefault('ASPECTO', str(16 / 9)); os.environ.setdefault('BRASAS', '34'); os.environ.setdefault('BRASA_E', '3.0'); os.environ.setdefault('EXPO', '-0.25'); os.environ.setdefault('ARCOS', '0')
os.environ.setdefault('HUMO', '0.00006')
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'g5_fx.py')).read().replace("sys.argv[5].split(',')", "[]")
sys.argv = [sys.argv[0], SP, f'{OUT}/x', str(SAMP), str(RES), '']
exec(compile(src, 'g5_fx.py', 'exec'))                        # escena completa (sin renders)
import numpy as np
from mathutils import Vector, Matrix
FPS = 24
ev = lambda k, d: eval(os.environ.get(k, repr(d)))
CU_AZ0, CU_EL0, CU_AZ1, CU_EL1 = ev('CU_AZ0', -100), ev('CU_EL0', -8), ev('CU_AZ1', -82), ev('CU_EL1', 4)
CU_TGT, CU_FOCO, CU_LENS, CU_D0, CU_D1 = ev('CU_TGT', (-62, 62, 66)), ev('CU_FOCO', (-64, 62, 64)), ev('CU_LENS', 100), ev('CU_D0', 520), ev('CU_D1', 460)
# ---------------- plan de planos ----------------
SH = [dict(n='ignicion', f0=0, f1=50, a=dict(az=-38, el=3, tgt=(-38, 106, 4), lens=180, dist=420, fs=3.2, foco=(-34.4, 111, 0)), b=dict(az=-24, el=7, dist=340)),
      dict(n='fauces', f0=50, f1=106, a=dict(az=-34, el=-1, tgt=(0, 128, -64), lens=180, dist=430, fs=3.6, foco=(-13, 138, -79)), b=dict(az=-8, el=4, dist=390, foco=(13, 138, -79))),
      dict(n='cuerno', f0=106, f1=152, a=dict(az=CU_AZ0, el=CU_EL0, tgt=CU_TGT, lens=CU_LENS, dist=CU_D0, fs=4.0, foco=CU_FOCO), b=dict(az=CU_AZ1, el=CU_EL1, dist=CU_D1)),
      dict(n='revelacion', f0=152, f1=212, a=dict(az=-44, el=3, tgt=(2, 70, 0), lens=85, dist=600, fs=4.5, foco=(-34, 112, 0)), b=dict(az=-22, el=8, dist=1020)),
      dict(n='titulo', f0=212, f1=270, a=dict(az=-6, el=2, tgt=(0, 64, -52), lens=85, dist=1120, fs=7.0, foco=(0, 112, 0)), b=dict(az=4, el=5, dist=1040))]
NF = SH[-1]['f1']; G = SH[3]['f0']; BARR = [(SH[1]['f0'] + 6, SH[1]['f1'] - 4), (G, G + 52)]
def shot(f):
    for s in SH:
        if s['f0'] <= f < s['f1']: return s
    return SH[-1]
ease = lambda u: u * u * (3 - 2 * u)
rng = random.Random(42)
# encendido: parpadeo 12–34, luego firme
flick = {}
f = 10
while f < 30:
    on = rng.random() < 0.25 + 0.7 * (f - 10) / 20; n = rng.randint(1, 3)
    for k in range(n): flick[f + k] = on
    f += n
arcos_on = {}
for f in list(range(SH[2]['f0'] + 8, SH[2]['f1'] - 2)) + list(range(G + 2, SH[3]['f1'] - 2)):
    if rng.random() < (0.16 if f < G else 0.22):
        v = rng.randint(0, 2)
        for k in range(rng.randint(1, 3)): arcos_on[f + k] = v
def led(f):
    if f < 10: return 0.0
    if f < 30: return 1.0 if flick.get(f) else 0.04
    t = f / FPS; k = 1.0 + 0.10 * math.sin(2 * math.pi * 0.9 * t)
    if G <= f < G + 22: k *= 1.0 + 1.1 * math.exp(-(f - G) / 6)             # golpe de la revelación
    if f >= SH[4]['f0']: k *= 1.15
    return k
def llave(f):
    if f < 14: return 0.03
    if f < 42: return 0.03 + 0.97 * ease((f - 14) / 28)
    if f >= NF - 18: return max(0.04, 1 - (f - (NF - 18)) / 14)
    return 1.0
# ---------------- extras de escena ----------------
luces = [o for o in S.objects if o.type == 'LIGHT']
base_e = {o.name: o.data.energy for o in luces}
areas = [o for o in luces if o.data.type == 'AREA']; puntos = [o for o in luces if o.data.type == 'POINT']
mats = {m.name: m.node_tree.nodes['Principled BSDF'] for m in bpy.data.materials if m.name in ('lente', 'delta', 'film', 'fibra', 'luz_ojo')}
base_m = {k: n.inputs['Emission Strength'].default_value for k, n in mats.items()}
# HDRI (CC0, Poly Haven vía @pmndrs/assets) solo para reflejos; la cámara ve fondo oscuro
HD = os.environ.get('HDRI', f'{SP}/reel/assets/studio.exr')
if os.path.exists(HD):
    W = S.world.node_tree; nd = W.nodes; bg = nd['Background']
    env_ = nd.new('ShaderNodeTexEnvironment'); env_.image = bpy.data.images.load(HD)
    bg2 = nd.new('ShaderNodeBackground'); bg2.inputs['Strength'].default_value = float(os.environ.get('HDRI_S', 0.07))
    W.links.new(env_.outputs['Color'], bg2.inputs['Color'])
    lp = nd.new('ShaderNodeLightPath'); mx = nd.new('ShaderNodeMixShader'); out = nd['World Output']
    W.links.new(lp.outputs['Is Camera Ray'], mx.inputs['Fac']); W.links.new(bg2.outputs['Background'], mx.inputs[1]); W.links.new(bg.outputs['Background'], mx.inputs[2])
    W.links.new(mx.outputs['Shader'], out.inputs['Surface'])
# barrido de luz (franja que cruza la máscara) y foco trasero para rayos en el humo
Lb = bpy.data.lights.new('barrido', 'AREA'); Lb.shape = 'RECTANGLE'; Lb.size = 26; Lb.size_y = 900; Lb.color = (0.85, 0.9, 1.0); Lb.energy = 0
ob_b = bpy.data.objects.new('barrido', Lb); S.collection.objects.link(ob_b); ob_b.visible_camera = False
Ls = bpy.data.lights.new('trasero', 'SPOT'); Ls.spot_size = math.radians(34); Ls.spot_blend = 0.6; Ls.color = (0.55, 0.3, 1.0); Ls.shadow_soft_size = 8
ob_s = bpy.data.objects.new('trasero', Ls); S.collection.objects.link(ob_s); ob_s.location = (60, -380, 560)
ob_s.rotation_euler = (Vector((0, 160, -40)) - Vector(ob_s.location)).to_track_quat('-Z', 'Y').to_euler(); E_TRAS = float(os.environ.get('TRASERO', 5.0e6))
# humo vivo (ruido 4D)
hum = bpy.data.materials.get('humo')
if hum:
    nz = [n for n in hum.node_tree.nodes if n.type == 'TEX_NOISE'][0]; nz.noise_dimensions = '4D'
# brasas: las de g5_fx suben con vaivén; 26 más viajan pegadas al lente (bokeh)
brasas = [o for o in S.objects if o.name.startswith('b') and o.type == 'MESH' and o.data.name == 'brasa']
b0 = [Vector(o.location) for o in brasas]; br0 = [min(o.scale[0], 1.5) * 0.75 for o in brasas]; bv = [rng.uniform(14, 34) for _ in brasas]; bf = [rng.uniform(0, 6.28) for _ in brasas]
me_b = bpy.data.meshes['brasa']; mb = bpy.data.materials['brasa']
cerca = []
mbc = principled('brasa_cerca', (1.0, 0.3, 0.05), 0.5, emis=(1.0, 0.22, 0.02), estr=float(os.environ.get('BRASA_C', 1.1)))
me_c = me_b.copy(); me_c.materials.clear(); me_c.materials.append(mbc)
for i in range(int(os.environ.get('N_CERCA', 12))):
    ob = bpy.data.objects.new('bc', me_c); S.collection.objects.link(ob)
    cerca.append(dict(o=ob, p=Vector((rng.uniform(-0.9, 0.9), rng.uniform(-1.0, 1.0), -rng.uniform(70, 260))), v=rng.uniform(12, 30), r=rng.uniform(0.22, 0.55), fase=rng.uniform(0, 6.28)))
# arcos: tres variantes sobre el halo
c_, s_ = math.cos(math.radians(-14)), math.sin(math.radians(-14))
def anillo(phi, rr=96.0):
    x, y, z = rr * math.cos(phi), rr * math.sin(phi), 0.0; return (x, y * c_ - z * s_ - 14, y * s_ + z * c_ + 150)
def rayo(a, b, prof=5, amp=0.16):
    pts = [np.array(a, float), np.array(b, float)]
    for _ in range(prof):
        nw = [pts[0]]
        for p0, p1 in zip(pts[:-1], pts[1:]):
            mid = (p0 + p1) / 2 + np.random.normal(0, 1, 3) * np.linalg.norm(p1 - p0) * amp; nw += [mid, p1]
        pts = nw
    return pts
marc = principled('arco_r', (0.55, 0.3, 1.0), 0.3, emis=(0.62, 0.35, 1.0), estr=12)
var_arcos = []
for vi in range(3):
    np.random.seed(10 + vi); cu = bpy.data.curves.new(f'arcos{vi}', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.14; cu.bevel_resolution = 2
    for k_ in range(5):
        ph = rng.uniform(0, 2 * math.pi); a_ = anillo(ph); b_ = anillo(ph + rng.uniform(0.15, 0.45), 96 + rng.uniform(-5, 5))
        for pts in (rayo(a_, b_), rayo(a_, b_, 4, 0.1)):
            sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
            for i_, q in enumerate(pts): sp.points[i_].co = (q[0], q[1], q[2], 1)
    oc = bpy.data.objects.new(f'arcos{vi}', cu); S.collection.objects.link(oc); oc.data.materials.append(marc); oc.hide_render = True; var_arcos.append(oc)
L_arco = bpy.data.lights.new('arco', 'POINT'); L_arco.color = (0.6, 0.35, 1.0); L_arco.shadow_soft_size = 20; ob_la = bpy.data.objects.new('arco', L_arco); S.collection.objects.link(ob_la); ob_la.location = (0, -10, 180)
# render
S.render.use_persistent_data = True; S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = float(os.environ.get('UMBRAL', 0.04))
S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_depth = '16'
S.cycles.volume_step_rate = float(os.environ.get('PASO_VOL', 6.0)); S.cycles.max_bounces = 6; S.cycles.diffuse_bounces = 2; S.cycles.glossy_bounces = 3; S.cycles.transmission_bounces = 4
S.render.fps = FPS
def poner(f):
    s = shot(f); u = ease((f - s['f0']) / max(1, s['f1'] - s['f0'] - 1)); a, b = s['a'], s['b']
    g = lambda k: a[k] if k not in b else (a[k] + (b[k] - a[k]) * u if not isinstance(a[k], tuple) else tuple(x + (y - x) * u for x, y in zip(a[k], b[k])))
    place(g('az'), g('el'), g('tgt'), g('lens'), g('dist'), g('fs'), g('foco'))
    t = f / FPS; amp = 0.0011 * (1.6 if s['n'] in ('ignicion', 'fauces') else 1.0)   # cámara en mano, sutil
    co.rotation_euler.x += amp * (math.sin(t * 2.1) + 0.6 * math.sin(t * 5.3 + 1)); co.rotation_euler.z += amp * (math.sin(t * 1.7 + 2) + 0.5 * math.sin(t * 4.1))
    bpy.context.view_layer.update()
    kl = llave(f); kled = led(f)
    for o in areas: o.data.energy = base_e[o.name] * kl
    for o in puntos: o.data.energy = base_e[o.name] * kled
    for k, n in mats.items(): n.inputs['Emission Strength'].default_value = base_m[k] * max(kled, 0.02 if k == 'film' else 0.0)
    # barrido: cruza en la revelación y en las fauces
    (a1, b1), (a2, b2) = BARR
    if a2 <= f < b2: x = -700 + 1400 * (f - a2) / (b2 - a2); Lb.energy = 2.6e6 * kl
    elif a1 <= f < b1: x = -500 + 1000 * (f - a1) / (b1 - a1); Lb.energy = 1.6e6
    else: x = 0; Lb.energy = 0
    ob_b.location = (x, 520, 120); ob_b.rotation_euler = (Vector((0, 90, 0)) - Vector(ob_b.location)).to_track_quat('-Z', 'Y').to_euler()
    Ls.energy = E_TRAS * (0.25 + 0.75 * kl)
    if hum: nz.inputs['W'].default_value = t * 0.12; nz.inputs['Scale'].default_value = 0.004
    for i, o in enumerate(brasas):
        z = b0[i].z + bv[i] * t; z = (z + 230) % 470 - 230
        o.location = (b0[i].x + 6 * math.sin(t * 0.9 + bf[i]), b0[i].y + 5 * math.cos(t * 0.7 + bf[i]), z)
        r_ = br0[i]; o.scale = (r_, r_, r_ * 1.8)
    M = co.matrix_world
    for c in cerca:
        p = c['p']; d = -p.z; w = d * math.tan(math.radians(9))
        loc = M @ Vector((p.x * w * 0.56 + 4 * math.sin(t + c['fase']), ((p.y * w + c['v'] * t + w) % (2 * w)) - w, p.z))
        c['o'].location = loc; rr = c['r'] * (0.6 + 0.4 * math.sin(t * 3 + c['fase']) ** 2); c['o'].scale = (rr, rr * 2.0, rr)
        c['o'].rotation_euler = co.rotation_euler
    va = arcos_on.get(f, -1)
    for vi, oc in enumerate(var_arcos): oc.hide_render = (vi != va)
    L_arco.energy = 4.0e5 if va >= 0 else 0
    marc.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = rng.uniform(9, 16)
if CUAD == 'todo': lista = list(range(NF))
elif CUAD == 'prueba': lista = [36, 84, 130, 176, 250]
elif '-' in CUAD: a_, b_ = map(int, CUAD.split('-')); lista = list(range(a_, b_ + 1))
else: lista = [int(x) for x in CUAD.split(',')]
json.dump(dict(fps=FPS, cuadros=NF, planos=[dict(n=s['n'], f0=s['f0'], f1=s['f1']) for s in SH], parpadeo=sorted(k for k, v in flick.items() if v),
               arcos=sorted(arcos_on), golpe=G, apagado=NF - 18, barridos=BARR, encendido=30), open(f'{OUT}/plan.json', 'w'), indent=0)
for f in lista:
    t0 = time.time(); S.frame_set(f); poner(f); S.render.filepath = f'{OUT}/f_{f:04d}.png'
    if os.environ.get('SALTAR') and os.path.exists(S.render.filepath): continue
    bpy.ops.render.render(write_still=True); print(f'cuadro {f} {time.time() - t0:.1f}s', flush=True)
print('OK')
