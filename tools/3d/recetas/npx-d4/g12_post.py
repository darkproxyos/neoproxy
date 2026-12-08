"""FAZ 12 · posproducción del reel: escala a 1080×1920, bloom, destello anamórfico, aberración cromática, viñeta,
glitch en los cortes, flash de la revelación, títulos que se decodifican (Michroma / Rajdhani / Share Tech Mono, OFL).
uso: python g12_post.py ENTRADA SALIDA [cuadros: todo | 0,40,...]"""
import sys, os, json, math, random, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter, gaussian_filter1d, zoom
IN, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
P = json.load(open(f'{IN}/plan.json')); NF = P['cuadros']; W, H = 1080, 1920
FD = os.environ.get('FUENTES', os.path.join(os.path.dirname(os.path.abspath(IN)), 'dl'))   # paquetes @fontsource (OFL) desempacados
fnt = lambda f, s: ImageFont.truetype(os.path.join(FD, f), s)
MICRO = 'fontsource-michroma-5.3.1/package/files/michroma-latin-400-normal.woff'
RAJ = 'fontsource-rajdhani-5.3.1/package/files/rajdhani-latin-700-normal.woff'
RAJ5 = 'fontsource-rajdhani-5.3.1/package/files/rajdhani-latin-500-normal.woff'
MONO = 'fontsource-share-tech-mono-5.3.1/package/files/share-tech-mono-latin-400-normal.woff'
cortes = [p['f0'] for p in P['planos'][1:]]; s1, s2, s3, s4, s5 = [p['f0'] for p in P['planos']]; G = P['golpe']; ENC = P.get('encendido', 30)
ROJO = (255, 52, 40); VIO = (170, 110, 255); BLANCO = (236, 232, 240)
# textos: (desde, hasta, x, y, texto, fuente, tamaño, color, ancla, espaciado)
T = [(6, s2 - 2, 70, 250, 'D // DAEMON', MONO, 40, ROJO, 'la', 6), (12, s2 - 2, 70, 300, '> despertar_', MONO, 34, BLANCO, 'la', 2),
     (s2 + 8, s3 - 2, 1010, 1330, 'COLMILLOS', RAJ, 58, BLANCO, 'ra', 10), (s2 + 12, s3 - 2, 1010, 1394, 'estrías de 0,07 mm', RAJ5, 38, (200, 196, 210), 'ra', 2),
     (s3 + 6, s4 - 2, 70, 1330, 'CUERNOS', RAJ, 58, BLANCO, 'la', 10), (s3 + 10, s4 - 2, 70, 1394, 'anillos de crecimiento', RAJ5, 38, (200, 196, 210), 'la', 2),
     (s4 + 20, s5 - 2, 540, 300, 'IMPRIMIBLE · PORTABLE · LED', RAJ5, 40, (225, 222, 232), 'ma', 6),
     (s5 + 6, NF, 540, 1250, 'D', MICRO, 230, BLANCO, 'ma', 0), (s5 + 14, NF, 540, 1500, 'N P X - D 6', MICRO, 46, ROJO, 'ma', 4),
     (s5 + 20, NF, 540, 1570, 'MÁSCARA DEMONIO · IMPRESIÓN 3D', RAJ, 40, (215, 212, 222), 'ma', 5), (s5 + 26, NF, 540, 1640, 'neoproxy.art', MONO, 38, VIO, 'ma', 3)]
GL = '!<>-_\\/[]{}—=+*^?#ΔΣΞ01'
def texto_capa(f):
    capa = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(capa); rr = random.Random(f * 7 + 1)
    for (a, b, x, y, s, fn, sz, col, anc, esp) in T:
        if not (a <= f < b): continue
        k = f - a; n = len(s); res = min(n, int(k * max(1, n / 9)))       # se resuelve en ~9 cuadros
        if s.startswith('>'): vis = s[:min(n, k)] + ('_' if (k // 6) % 2 else ' ')   # tipeo
        else: vis = ''.join(c if (i < res or c == ' ') else rr.choice(GL) for i, c in enumerate(s))
        alfa = min(1.0, k / 4) * min(1.0, (b - f) / 5 if b < NF else 1.0)
        F_ = fnt(fn, sz); txt = (' ' * 0).join(vis) if esp == 0 else vis
        # espaciado manual: dibujar carácter por carácter
        anchos = [F_.getlength(c) + esp for c in txt]; tot = sum(anchos) - esp
        x0 = x - tot / 2 if anc[0] == 'm' else (x - tot if anc[0] == 'r' else x)
        sh = 6 * max(0, 1 - k / 6)                                          # separación RGB al aparecer
        for dx, cc in ((-sh, (255, 30, 40)), (sh, (60, 200, 255)), (0, col)):
            if dx == 0 or sh > 0.5:
                xx = x0 + dx; a_ = int(255 * alfa * (1 if dx == 0 else 0.55))
                for c, w_ in zip(txt, anchos): d.text((xx, y), c, font=F_, fill=(*cc, a_)); xx += w_
    if s5 + 6 <= f:                                                             # resplandor rojo bajo la D
        g = capa.filter(ImageFilter.GaussianBlur(18)); capa = Image.alpha_composite(g, capa)
    return capa
def glitch(im, f, fuerza):
    rr = np.random.default_rng(f); o = im.copy()
    for _ in range(int(10 * fuerza)):
        y0 = rr.integers(0, H - 40); h = rr.integers(6, 90); dx = int(rr.normal(0, 60 * fuerza))
        o[y0:y0 + h] = np.roll(o[y0:y0 + h], dx, axis=1)
    s = int(14 * fuerza); o[..., 0] = np.roll(o[..., 0], s, axis=1); o[..., 2] = np.roll(o[..., 2], -s, axis=1)
    return o
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); cy, cx = H / 2, W / 2
rr2 = ((yy - cy) / cy) ** 2 + ((xx - cx) / cx) ** 2; VIG = (1 - 0.38 * np.clip(rr2 / 2, 0, 1) ** 1.2)[..., None]
CA = []
for k_ in (1.0022, 0.9978):
    CA.append((np.clip(((yy - cy) / k_ + cy).astype(int), 0, H - 1), np.clip(((xx - cx) / k_ + cx).astype(int), 0, W - 1)))
def post(f):
    im = Image.open(f'{IN}/f_{f:04d}.png').convert('RGB').resize((W, H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255.0
    sm = a[::4, ::4]; lum = sm.max(-1); br = (np.clip((lum - 0.66) / 0.34, 0, 1) ** 1.6)[..., None] * sm
    acc = np.zeros_like(sm)
    for s, w in ((2.0, 0.5), (6.0, 0.35), (16.0, 0.25)): acc += gaussian_filter(br, (s, s, 0)) * w
    rojo = np.clip((sm[..., 0] - 1.6 * sm[..., 1:].max(-1)) * 4, 0, 1)
    hot = (np.clip((lum - 0.9) / 0.1, 0, 1) ** 2 * rojo)[..., None] * sm                           # destello anamórfico
    st = gaussian_filter1d(gaussian_filter1d(hot, 40, axis=1), 1.2, axis=0) * np.array([1.0, 0.35, 0.45]) * 2.4
    glow = zoom(acc + st, (H / acc.shape[0], W / acc.shape[1], 1), order=1)
    o = 1 - (1 - a) * (1 - np.clip(glow, 0, 1))
    o[..., 0] = o[CA[0][0], CA[0][1], 0]; o[..., 2] = o[CA[1][0], CA[1][1], 2]
    o = o * VIG
    o = np.clip((o - 0.012) * 1.03, 0, 1) ** 1.04                                       # negros densos
    fl = 0.0
    if G <= f < G + 7: fl = 0.75 * math.exp(-(f - G) / 1.6)
    if fl: o = o + fl * np.array([1.0, 0.55, 0.5]) * (1 - o)
    if f < 6: o *= f / 6
    if f >= NF - 10: o *= max(0.0, (NF - 1 - f) / 9)
    o = (np.clip(o, 0, 1) * 255).astype(np.uint8)
    g = 0
    for c in cortes:
        if c - 2 <= f <= c + 1: g = max(g, 1.0 - abs(f - c + 0.5) / 3)
    if f in P['parpadeo'] and f < ENC and random.Random(f).random() < 0.35: g = max(g, 0.35)
    if g: o = glitch(o, f, g)
    capa = texto_capa(f); out = Image.alpha_composite(Image.fromarray(o).convert('RGBA'), capa).convert('RGB')
    out.save(f'{OUT}/p_{f:04d}.png')
lista = list(range(NF)) if len(sys.argv) < 4 or sys.argv[3] == 'todo' else [int(x) for x in sys.argv[3].split(',')]
for f in lista:
    if os.path.exists(f'{IN}/f_{f:04d}.png'): post(f)
print('OK post', len(lista))
