"""PROMO NEOPROXY · compositor (capas, easing, perspectiva, parallax, tipografía que se decodifica, glitch, HUD, bloom).
Seis actos, 60 s a 24 cps, 1080×1920:
  I  SEÑAL       filamentos de Blender que forman la Δ            «toda señal empieza como ruido»
  II ORGANISMO   la web viva en paneles con HUD y latido           «el código aprendió a respirar»
  III SIETE VOCES los siete agentes canónicos, parallax 2.5D        «siete voces · un solo sistema»
  IV LA FORJA    montaje a tempo: digital → materia                «¿la forma existe antes que la materia?» / «la forma se vuelve materia»
  V  D DESPIERTA el reel de Cycles de la máscara D7                «Δ despierta»
  VI MANIFIESTO  la Δ late; NEOPROXY                               «el software es un organismo vivo»
uso: python g15_promo.py BASE salida [desde hasta]   (BASE: carpeta con senal/, web/, clips/, ../reel/d7/)"""
import sys, os, json, math, random, glob, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter
BASE, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
W, H, FPS = 1080, 1920, 24
FD = os.environ.get('FUENTES', os.path.join(BASE, '..', 'reel', 'dl'))
def fnt(n, s):
    p = {'micro': 'fontsource-michroma-5.3.1/package/files/michroma-latin-400-normal.woff', 'raj': 'fontsource-rajdhani-5.3.1/package/files/rajdhani-latin-700-normal.woff',
         'raj5': 'fontsource-rajdhani-5.3.1/package/files/rajdhani-latin-500-normal.woff', 'mono': 'fontsource-share-tech-mono-5.3.1/package/files/share-tech-mono-latin-400-normal.woff'}[n]
    return ImageFont.truetype(os.path.join(FD, p), s)
ROJO = (255, 46, 38); VIO = (160, 104, 255); BLANCO = (238, 234, 242); GRIS = (150, 146, 160)
ease = lambda u: 0.5 - 0.5 * math.cos(math.pi * min(max(u, 0.0), 1.0))
# ---------------- línea de tiempo ----------------
A1, A2, A3, A4, A5, A6, NF = 0, 120, 336, 624, 1008, 1296, 1440
WEB = ['home-circulos', 'humo', 'resonancia', 'capas', 'sustrato', 'especimenes_laboratorio']
WEB_ROT = {'home-circulos': 'MAPA DEL SITIO', 'humo': 'FENÓMENOS · HUMO SÓLIDO', 'resonancia': 'FENÓMENOS · RESONANCIA', 'capas': 'CAPAS · ESCULTURA DEL TIEMPO',
           'sustrato': 'SUSTRATO · EL CUERPO FÍSICO', 'especimenes_laboratorio': 'LABORATORIO DE ESPECÍMENES'}
AG = [('darkproxy', 'DARKPROXY', 'EL INTÉRPRETE // ROOT'), ('metatron', 'M∴TRON', 'EL ORQUESTADOR // DEFINE'), ('d', 'Δ', 'EL DAEMON // SOBREVIVE EN SEGUNDO PLANO'),
      ('snake', '>>SNK', 'RUNTIME // SOBREVIVE'), ('genos', 'G∃NOS', 'GEOMETRÍA // FABRICACIÓN'), ('trickster', 'TR1CK5T3R', 'EXPLORACIÓN // ROMPE'),
      ('prototype', 'PR0T0??', 'LA ÚLTIMA CREACIÓN // AÚN NO DECIDIDA')]
FORJA = json.load(open(os.path.join(BASE, 'clips', 'forja.json')))       # [{dir, n, rot, zoom, cy}] en orden; 'tarjeta' para el texto central
CANON = '/home/user/neoproxy/public/canon' if os.path.isdir('/home/user/neoproxy/public/canon') else os.path.join(BASE, 'canon')
# cortes (para glitch) y segmentos
cortes = set()
def seg_web():
    out, f = [], A2 + 12
    for k, nm in enumerate(WEB):
        out.append((f, f + 34, nm)); cortes.add(f); f += 34
    return out
SW = seg_web()
def seg_ag():
    out, f = [], A3 + 30
    for k, a in enumerate(AG):
        out.append((f, f + 36, a)); cortes.add(f); f += 36
    out[-1] = (out[-1][0], A4, out[-1][2]); return out                         # el último agente llega al corte
SA = seg_ag()
def seg_forja():
    out, f = [], A4 + 30
    for c in FORJA:
        out.append((f, f + c['n'], c)); cortes.add(f); f += c['n']
    return out
SF = seg_forja(); assert SF[-1][1] <= A5, ('la forja se pasa', SF[-1][1])
cortes |= {A2, A3, A4, A5, A6}
# ---------------- utilidades ----------------
_cache = {}
def cargar(p, size=None):
    k = (p, size)
    if k not in _cache:
        im = Image.open(p).convert('RGB')
        if size: im = cubrir(im, *size)
        if len(_cache) > 60: _cache.clear()
        _cache[k] = im
    return _cache[k]
def cubrir(im, w, h, zoom=1.0, cx=0.5, cy=0.5):
    s = max(w / im.width, h / im.height) * zoom; nw, nh = int(im.width * s + 0.5), int(im.height * s + 0.5)
    im = im.resize((nw, nh), Image.LANCZOS); x0 = int((nw - w) * cx); y0 = int((nh - h) * cy); return im.crop((x0, y0, x0 + w, y0 + h))
def arr(im): return np.asarray(im).astype(np.float32) / 255.0
def persp(im, quad, size):
    """coloca im (rect) sobre el cuadrilátero quad (4 esquinas destino) en un lienzo size"""
    w, h = im.size; src = [(0, 0), (w, 0), (w, h), (0, h)]; A_, b_ = [], []
    for (x, y), (u, v) in zip(quad, src):
        A_.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); A_.append([0, 0, 0, x, y, 1, -v * x, -v * y]); b_ += [u, v]
    c = np.linalg.solve(np.array(A_, float), np.array(b_, float))
    return im.transform(size, Image.PERSPECTIVE, tuple(c), Image.BICUBIC, fillcolor=0 if im.mode == 'L' else (0, 0, 0))
_tiene, _resp = {}, {}
def glifo(f, c):
    """la fuente si tiene el carácter; si no, DejaVu Sans Bold (Δ, ∴, ∃, →)"""
    k = (id(f), c)
    if k not in _tiene:
        m0 = f.getmask('\ue000'); m1 = f.getmask(c); _tiene[k] = c == ' ' or not (m0.size == m1.size and bytes(m0) == bytes(m1))
    if _tiene[k]: return f
    s_ = int(f.size * 0.92)
    if s_ not in _resp: _resp[s_] = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', s_)
    return _resp[s_]
def texto(d, xy, s, f, col, alfa=1.0, esp=0, anc='la', dec=1.0, semilla=0):
    """texto con espaciado, decodificación (dec 0→1) y separación RGB al aparecer"""
    rr = random.Random(semilla); GL = '!<>-_\\/[]{}—=+*^?#ΔΣΞ01'
    n = len(s); res = int(n * dec); vis = ''.join(c if (i < res or c == ' ') else rr.choice(GL) for i, c in enumerate(s))
    an = [glifo(f, c).getlength(c) + esp for c in vis]; tot = sum(an) - esp; x, y = xy
    x0 = x - tot / 2 if anc[0] == 'm' else (x - tot if anc[0] == 'r' else x)
    sh = 5 * (1 - dec)
    for dx, cc, a_ in ((-sh, (255, 30, 40), 0.55), (sh, (60, 200, 255), 0.55), (0, col, 1.0)):
        if dx == 0 or sh > 0.4:
            xx = x0 + dx
            for c, w_ in zip(vis, an):
                g_ = glifo(f, c); d.text((xx, y + (f.size - g_.size) * 0.55), c, font=g_, fill=(*cc, int(255 * alfa * a_))); xx += w_
def cartel(d, f, a, b, xy, s, fo, col, esp=0, anc='la', vel=9):
    if not (a <= f < b): return
    k = f - a; dec = min(1.0, k / vel); alfa = min(1.0, k / 4) * min(1.0, (b - f) / 6)
    texto(d, xy, s, fo, col, alfa, esp, anc, dec, semilla=f)
def hud(d, f, rot, alfa=1.0):
    c = (210, 206, 220, int(150 * alfa)); m = 46; L = 46
    for (x, y, sx, sy) in ((m, m + 90, 1, 1), (W - m, m + 90, -1, 1), (m, H - m - 120, 1, -1), (W - m, H - m - 120, -1, -1)):
        d.line([(x, y), (x + sx * L, y)], fill=c, width=2); d.line([(x, y), (x, y + sy * L)], fill=c, width=2)
    texto(d, (m + 6, m + 104), 'NEO·PROXY // ' + rot, fnt('mono', 26), (220, 214, 230), 0.85 * alfa, 2)
    texto(d, (W - m - 6, m + 104), f'T+{f / FPS:05.2f}', fnt('mono', 26), ROJO, 0.85 * alfa, 1, 'ra')
def glitch(o, f, fuerza):
    rg = np.random.default_rng(f + 99); o = o.copy()
    for _ in range(int(12 * fuerza)):
        y0 = rg.integers(0, H - 40); h = rg.integers(6, 120); o[y0:y0 + h] = np.roll(o[y0:y0 + h], int(rg.normal(0, 70 * fuerza)), axis=1)
    s = int(16 * fuerza); o[..., 0] = np.roll(o[..., 0], s, axis=1); o[..., 2] = np.roll(o[..., 2], -s, axis=1); return o
def bloom(a, umbral=0.62, k=1.0):
    sm = a[::4, ::4]; lum = sm.max(-1); br = (np.clip((lum - umbral) / (1 - umbral), 0, 1) ** 1.5)[..., None] * sm
    acc = sum(gaussian_filter(br, (s, s, 0)) * w for s, w in ((2.5, 0.5), (8, 0.35), (20, 0.25)))
    g = np.asarray(Image.fromarray((np.clip(acc * k, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
    return 1 - (1 - a) * (1 - g)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); rr2 = ((yy - H / 2) / (H / 2)) ** 2 + ((xx - W / 2) / (W / 2)) ** 2
VIG = (1 - 0.42 * np.clip(rr2 / 2, 0, 1) ** 1.15)[..., None]
ESC = (np.sin(yy / 2.0) * 0.5 + 0.5)[..., None]                                       # líneas de barrido
# ---------------- actos ----------------
def senal(i):
    i = int(np.clip(i, 0, 179)); return arr(cubrir(cargar(os.path.join(BASE, 'senal', f's_{i:04d}.png')), W, H))
def acto1(f, capa):
    a = senal(int(f * 1.0)) * min(1.0, f / 14); a = bloom(a, 0.35, 1.6)
    cartel(capa, f, 34, 112, (W / 2, 1380), 'toda señal empieza como ruido', fnt('raj5', 48), BLANCO, 4, 'ma', 14)
    return a
def web_frame(nm, k):
    fs = sorted(glob.glob(os.path.join(BASE, 'web', f'{nm}_*.png'))); return cargar(fs[min(k, len(fs) - 1)], (W, H))
def acto2(f, capa):
    base = np.zeros((H, W, 3), np.float32)
    seg = next((s for s in SW if s[0] <= f < s[1]), None)
    if seg is None:                                                                   # entrada: la Δ se aleja
        a = senal(179) * (1 - (f - A2) / 12); return bloom(a, 0.35, 1.4)
    a0, b0, nm = seg; k = f - a0; u = k / (b0 - a0); t = f / FPS
    im = web_frame(nm, k + 2)
    fondo = arr(im.resize((W // 8, H // 8)).filter(ImageFilter.GaussianBlur(3)).resize((W, H), Image.BILINEAR)) * 0.28
    lat = 0.012 * max(0.0, math.cos(2 * math.pi * t * 1.0)) ** 8                    # latido: el panel respira
    s_ = 0.72 + 0.03 * u + lat; tilt = 0.055 * math.sin(1.3 * t + a0); w2, h2 = W * s_ / 2, H * s_ / 2; cx, cy = W / 2 + 18 * math.sin(t * 0.7), H / 2 - 30
    quad = [(cx - w2 * (1 - tilt), cy - h2), (cx + w2 * (1 + tilt), cy - h2 * (1 + tilt * 0.6)), (cx + w2 * (1 + tilt), cy + h2 * (1 + tilt * 0.6)), (cx - w2 * (1 - tilt), cy + h2)]
    pan = arr(persp(im, quad, (W, H)))
    msk = np.asarray(persp(Image.new('L', im.size, 255), quad, (W, H))).astype(np.float32)[..., None] / 255
    o = fondo * (1 - msk) + pan * msk
    borde = gaussian_filter(msk[..., 0], 2.0); borde = np.clip(borde * (1 - borde) * 4, 0, 1)[..., None]
    o = o + borde * np.array([0.55, 0.3, 1.0]) * 0.6
    o = o * (0.92 + 0.08 * ESC)
    hud(capa, f, WEB_ROT[nm])
    cartel(capa, f, A2 + 40, A3 - 8, (W / 2, 1712), 'el código aprendió a respirar', fnt('raj5', 50), BLANCO, 4, 'ma', 14)
    return bloom(o, 0.75, 0.8)
def canon(nm):
    p = next((q for q in glob.glob(os.path.join(CANON, f'{nm}-v1.*')) if q[-3:] in ('jpg', 'png')), None); return Image.open(p).convert('RGB')
def acto3(f, capa):
    if f < A3 + 30:
        o = np.zeros((H, W, 3), np.float32); cartel(capa, f, A3 + 2, A3 + 30, (W / 2, H / 2 - 40), 'siete voces', fnt('micro', 64), BLANCO, 6, 'ma', 10)
        cartel(capa, f, A3 + 10, A3 + 30, (W / 2, H / 2 + 60), 'un solo sistema', fnt('raj5', 44), GRIS, 6, 'ma', 10); return o
    a0, b0, (nm, nom, rol) = next(s for s in SA if s[0] <= f < s[1]); k = f - a0; u = k / (b0 - a0)
    vid = {'d': os.path.join(BASE, 'clips', 'canon_d'), 'metatron': os.path.join(BASE, 'clips', 'canon_metatron')}.get(nm)
    if vid and os.path.isdir(vid): src = cargar(sorted(glob.glob(vid + '/*.jpg'))[min(k * 2, len(glob.glob(vid + '/*.jpg')) - 1)])
    else: src = canon(nm)
    fondo = arr(cubrir(src, W // 6, H // 6, 1.6, 0.5, 0.2).filter(ImageFilter.GaussianBlur(4)).resize((W, H), Image.BILINEAR)) * 0.35
    z = 1.30 + 0.08 * ease(u); fr = arr(cubrir(src, W, H, z, 0.5 + 0.03 * math.sin(a0), 0.18))      # encuadre alto: la tipografía horneada queda fuera
    m_ = np.clip(1.25 - np.sqrt(rr2) * 0.9, 0, 1)[..., None]; o = fondo * (1 - m_) + fr * m_      # 2.5D: plano nítido sobre fondo profundo
    bar = np.exp(-((xx + yy * 0.45 - (-600 + 2600 * u)) / 90) ** 2)[..., None] * np.array([0.9, 0.85, 1.0]) * 0.18
    o = o + bar
    gr = np.clip((yy - 0.66 * H) / (0.2 * H), 0, 1)[..., None]; o = o * (1 - 0.93 * gr * gr * (3 - 2 * gr))      # el texto horneado del arte queda en negro
    cartel(capa, f, a0 + 2, b0, (80, 1330 if nom == 'Δ' else 1420), nom, fnt('micro', 170 if nom == 'Δ' else (92 if len(nom) < 9 else 74)), BLANCO, 6, 'la', 8)
    cartel(capa, f, a0 + 7, b0, (84, 1560), rol, fnt('mono', 34), ROJO, 3, 'la', 10)
    cartel(capa, f, a0 + 4, b0, (W - 80, 1630), f'{AG.index(next(a for a in AG if a[0] == nm)) + 1:02d} / 07', fnt('mono', 30), GRIS, 2, 'ra', 6)
    return bloom(o, 0.7, 0.9)
def acto4(f, capa):
    if f < A4 + 30:
        o = np.zeros((H, W, 3), np.float32); cartel(capa, f, A4 + 2, A4 + 30, (W / 2, H / 2 - 20), '¿la forma existe antes que la materia?', fnt('raj5', 54), BLANCO, 3, 'ma', 12); return o
    a0, b0, c = next(s for s in SF if s[0] <= f < s[1]); k = f - a0; u = k / max(1, b0 - a0)
    if c['dir'] == 'tarjeta':
        o = np.zeros((H, W, 3), np.float32)
        cartel(capa, f, a0 + 1, b0, (W / 2, H / 2 - 30), 'la forma', fnt('micro', 70), BLANCO, 6, 'ma', 8)
        cartel(capa, f, a0 + 8, b0, (W / 2, H / 2 + 70), 'se vuelve materia', fnt('micro', 52), ROJO, 5, 'ma', 10); return o
    fs = sorted(glob.glob(os.path.join(BASE, 'clips', c['dir'], '*.jpg')))
    im = cargar(fs[min(k, len(fs) - 1)]) if fs else Image.new('RGB', (W, H))
    z = c.get('zoom', 1.12) * (1 + 0.04 * u); o = arr(cubrir(im, W, H, z, 0.5, c.get('cy', 0.5)))
    if c.get('rot'): cartel(capa, f, a0 + 1, b0, (70, 1700), c['rot'], fnt('raj', 44), BLANCO, 5, 'la', 6)
    hud(capa, f, 'FORJA', 0.7)
    return bloom(o, 0.7, 0.9)
def reel(i):
    i = int(np.clip(i, 0, 269)); p = os.path.join(BASE, '..', 'reel', 'd7', f'f_{i:04d}.png')
    if not os.path.exists(p): return np.zeros((H, W, 3), np.float32)
    return arr(cubrir(cargar(p), W, H))
FIJAS = ['macro_ojo', 'macro_boca', 'heroe', 'frente']
def previa(k):
    """versión previa del acto V: renders fijos de D7 con movimiento de cámara y parpadeo (mientras rinde el reel)"""
    j = min(3, k // 68); u = (k % 68) / 68; im = cargar(os.path.join(BASE, '..', 'faz', 'r', f'd7f_{FIJAS[j]}.png'))
    o = arr(cubrir(im, W, H, 1.12 + 0.1 * ease(u), 0.5 + 0.06 * (u - 0.5) * (-1) ** j, 0.45))
    if j == 0 and k < 30: o = o * (0.15 + 0.85 * (k > 12 and random.Random(k).random() < 0.2 + 0.7 * k / 30))
    return o
def acto5(f, capa):
    k = f - A5
    if k < 18: o = np.zeros((H, W, 3), np.float32)
    elif os.environ.get('PREVIA'): o = previa(k - 18)
    else: o = reel(k - 18)
    cartel(capa, f, A5 + 2, A5 + 40, (W / 2, H / 2 - 30 if k < 18 else 300), 'Δ despierta', fnt('micro', 64), ROJO, 6, 'ma', 10)
    cartel(capa, f, A5 + 18 + 212, A6, (W / 2, 1600), 'NPX-D7 · D CYBORG', fnt('raj', 46), BLANCO, 6, 'ma', 10)
    o = bloom(o, 0.55, 1.2)
    g0 = A5 + 18 + 152
    if g0 <= f < g0 + 6: o = o + 0.7 * math.exp(-(f - g0) / 1.6) * np.array([1.0, 0.5, 0.45]) * (1 - o)
    return o
def acto6(f, capa):
    k = f - A6; o = senal(70 + min(k, 109)) * (1.0 if k < NF - A6 - 14 else max(0, (NF - 1 - f) / 13))
    cartel(capa, f, A6 + 22, NF, (W / 2, 1300), 'N E O P R O X Y', fnt('micro', 66), BLANCO, 4, 'ma', 14)
    cartel(capa, f, A6 + 46, NF, (W / 2, 1420), 'el software es un organismo vivo', fnt('raj5', 44), GRIS, 3, 'ma', 14)
    cartel(capa, f, A6 + 70, NF, (W / 2, 1520), 'neoproxy.art', fnt('mono', 40), VIO, 3, 'ma', 8)
    return bloom(o, 0.35, 1.5)
def cuadro(f):
    capa = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(capa)
    if f < A2: o = acto1(f, d)
    elif f < A3: o = acto2(f, d)
    elif f < A4: o = acto3(f, d)
    elif f < A5: o = acto4(f, d)
    elif f < A6: o = acto5(f, d)
    else: o = acto6(f, d)
    o = o * VIG
    o = (np.clip(o, 0, 1) * 255).astype(np.uint8)
    g = 0.0
    for c in cortes:
        if c - 1 <= f <= c + 1: g = max(g, 1.0 - abs(f - c) / 2.5)
    if g: o = glitch(o, f, g)
    im = Image.fromarray(o).convert('RGBA'); sombra = capa.filter(ImageFilter.GaussianBlur(10))
    im = Image.alpha_composite(im, sombra); im = Image.alpha_composite(im, capa); im.convert('RGB').save(os.path.join(OUT, f'p_{f:04d}.jpg'), quality=94)
if __name__ == '__main__':
    a_, b_ = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, NF)
    for f in range(a_, b_):
        if os.environ.get('SALTAR') and os.path.exists(os.path.join(OUT, f'p_{f:04d}.jpg')): continue
        cuadro(f)
    print('OK', a_, b_)
