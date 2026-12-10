"""GENOS · 17: video de la mano — sonido sintetizado al cuadro y montaje final (la versión de g14 para la mano).
Misma línea de tiempo que la animación de g16: las ~1.600 piezas que encajan suenan como una lluvia de metal (clic agudo
las chicas, golpe grave las grandes, paneadas según dónde caen en pantalla), cada dedo entra con un soplido, el
emisor de la palma arranca con dos chispazos y un tono, la ola de dedos son cuatro servos cortos, el puño es el
acorde de los cinco servos con el traqueteo de los trenes de engranajes y un golpe seco al cerrar, y al abrir
silba la descarga. Los cuadros se escalan a 1080p y los últimos 2,2 s llevan el rótulo.
uso: python g17_mano_video.py ESCENA.blend CARPETA_CUADROS SALIDA.mp4"""
import sys, os, json, math, subprocess, wave
import numpy as np, bpy
from PIL import Image, ImageDraw, ImageFont
BLEND, CUADROS, SALIDA = sys.argv[1:4]
FPS, SR, T_ENS = 24, 48000, float(os.environ.get('T_ENS', 6.0))
bpy.ops.wm.open_mainfile(filepath=BLEND)
S = bpy.context.scene; ESP = float(S.get('espejo', 1.0))
piezas = [o for o in bpy.data.objects if 'montaje' in o]
rng = np.random.default_rng(3); jit = {o.name: rng.uniform(-0.05, 0.05) for o in piezas}   # mismo orden que g16
TURNO = {'palma': (0.0, 0.34), 'e_': (0.22, 0.52), 'a_': (0.30, 0.60), 'm_': (0.38, 0.68), 'i_': (0.46, 0.76), 'p_': (0.54, 0.86)}
def ini_de(o):
    a, b = TURNO.get(o.get('dedo', 'palma'), (0.0, 0.34))
    return max(0.0, (a + (b - a) * o.get('orden', 0.5)) * (T_ENS - 0.7) + jit.get(o.name, 0))
archivos = sorted(f for f in os.listdir(CUADROS) if f.endswith('.png')); N = len(archivos); DUR = N / FPS
n = int(DUR * SR) + SR; L = np.zeros(n); R = np.zeros(n); r = np.random.default_rng(7)

def poner(sig, t, pan=0.0, g=1.0):
    i = int(t * SR)
    if i < 0: sig = sig[-i:]; i = 0                                             # empieza antes del cuadro 0
    if i >= n or len(sig) == 0: return
    j = min(n, i + len(sig)); sig = sig[:j - i] * g
    L[i:j] += sig * math.cos((pan + 1) * math.pi / 4); R[i:j] += sig * math.sin((pan + 1) * math.pi / 4)
def clic(f0, tau=0.05):
    t = np.arange(int(0.25 * SR)) / SR; s = sum(a * np.sin(2 * np.pi * f0 * k * t + r.uniform(0, 6)) for k, a in ((1, 1), (2.76, 0.5), (5.4, 0.3), (8.9, 0.15)))
    s = s * np.exp(-t / tau); s[:int(0.002 * SR)] += r.normal(0, 0.6, int(0.002 * SR)); return s
def golpe(f0, tau=0.09):
    t = np.arange(int(0.6 * SR)) / SR; return (np.sin(2 * np.pi * f0 * t * (1 - 0.15 * t)) * np.exp(-t / tau) + r.normal(0, 0.15, len(t)) * np.exp(-t / 0.01))
def soplo(d, f0, f1):
    """ruido filtrado que sube de f0 a f1 (un dedo que llega)"""
    m = int(d * SR); u = np.arange(m) / m; x = r.normal(0, 1, m); y = np.zeros(m); a = 0.0
    for k, fc in enumerate(f0 + (f1 - f0) * u):
        c = min(0.95, 2 * math.pi * fc / SR); a += c * (x[k] - a); y[k] = a
    return y * np.sin(np.pi * u) ** 1.5
def servo(t0, t1, f0, f1, pan, g, traqueteo=True):
    tt = np.arange(int((t1 - t0) * SR)) / SR; u = tt / (t1 - t0); f = f0 + (f1 - f0) * (u * u * (3 - 2 * u))
    sierra = 2 * ((np.cumsum(f) / SR) % 1) - 1; sierra = np.convolve(sierra, np.ones(8) / 8, 'same')
    env = np.sin(np.pi * u) ** 0.6; poner(sierra * env, t0, pan, g); poner(sierra * env, t0 + 0.011, -pan, g * 0.6)
    if traqueteo:
        for k in np.arange(t0, t1, 1 / 40): poner(clic(r.uniform(2000, 3200), 0.01), k + r.uniform(0, 0.006), pan + r.uniform(-0.3, 0.3), 0.12 * g / 0.3 * math.sin(math.pi * (k - t0) / (t1 - t0)))

# fondo: zumbido de taller con barrido grave al entrar
t = np.arange(n) / SR
fondo = 0.05 * np.sin(2 * np.pi * 50 * t) + 0.03 * np.sin(2 * np.pi * 100 * t + 0.3) + 0.012 * np.sin(2 * np.pi * 150 * t)
fondo = (fondo + np.convolve(r.normal(0, 1, n), np.ones(60) / 60, 'same') * 0.05) * np.clip(t / 0.8, 0, 1) * np.clip((DUR + 0.6 - t) / 0.8, 0, 1)
barrido = np.sin(2 * np.pi * np.cumsum(36 + 54 * np.clip(t / 1.1, 0, 1)) / SR) * np.exp(-((t - 0.55) / 0.42) ** 2) * 0.3
L += fondo + barrido; R += fondo + barrido

# las piezas: densidad alta → cada clic más bajo. La cámara mira desde la punta de los dedos: +x queda a la izquierda
GRANDES = ('placa', 'carcasa', 'panel', 'travesaño', 'riel', 'espina', 'brida', 'yugo', 'almohadilla', 'disco', 'soporte', 'cúpula', 'uña', 'pulpa', 'bloque', 'concha')
for o in piezas:
    llega = ini_de(o) + 0.42
    if llega > DUR: continue
    pan = float(np.clip(-o.matrix_world.translation.x / 70.0, -0.85, 0.85)); tipo = str(o.get('tipo', ''))
    if any(k in tipo for k in GRANDES): poner(golpe(r.uniform(60, 130)), llega, pan, 0.32); poner(clic(r.uniform(500, 900), 0.08), llega, pan, 0.1)
    elif 'tornillo' in tipo or 'remache' in tipo: poner(clic(r.uniform(2800, 4600), 0.02), llega, pan, 0.06)
    else: poner(clic(r.uniform(1100, 3000), 0.035), llega, pan, 0.08)
for d, (a, b) in TURNO.items():                                          # cada dedo (y la palma) entra con un soplido
    x = ESP * {'palma': 0, 'e_': 35.5, 'a_': 12.8, 'm_': -11.8, 'i_': -35.9, 'p_': -60}[d]       # x de la escena
    poner(soplo(0.9, 300, 2400), a * (T_ENS - 0.7) - 0.1, float(np.clip(-x / 70, -0.8, 0.8)), 0.16)

# emisor de la palma: dos chispazos y un tono que se asienta
T0 = T_ENS - 0.35
for dt, d in ((0.0, 0.06), (0.12, 0.04)): poner(r.normal(0, 1, int(d * SR)) * 0.6 + np.sin(2 * np.pi * 2200 * np.arange(int(d * SR)) / SR) * 0.3, T0 + dt, 0.0, 0.35)
tt = np.arange(int(1.6 * SR)) / SR
for f, g in ((220.0, 0.16), (330.0, 0.09), (880.0, 0.04)): poner(np.sin(2 * np.pi * f * tt) * np.clip(tt / 0.25, 0, 1) * np.exp(-tt / 0.9), T0 + 0.3, 0.0, g)

# coreografía (segundos desde T_ENS, igual que g16): ola → puño → abre
X = {'e_': 35.5, 'a_': 12.8, 'm_': -11.8, 'i_': -35.9}
for i, d in enumerate(['e_', 'a_', 'm_', 'i_']):
    pan = float(np.clip(-ESP * X[d] / 60, -0.8, 0.8))
    t0 = T_ENS + 0.3 + i * 0.16
    servo(t0, t0 + 0.3, 220, 480, pan, 0.16); servo(t0 + 0.36, t0 + 0.7, 460, 200, pan, 0.12, False); poner(clic(1400, 0.05), t0 + 0.3, pan, 0.25)
for k, d in enumerate(['e_', 'a_', 'm_', 'i_', 'p_']):                  # el puño: acorde de cinco servos
    servo(T_ENS + 1.9, T_ENS + 2.7, 150 + 22 * k, 390 + 35 * k, (k - 2) * 0.3, 0.11)
poner(golpe(72, 0.14), T_ENS + 2.68, 0.0, 1.0); poner(golpe(110), T_ENS + 2.7, 0.2, 0.5)
for k in range(5): servo(T_ENS + 3.6, T_ENS + 4.5, 380 + 30 * k, 160 + 20 * k, (k - 2) * 0.3, 0.09, k == 0)
m = int(0.8 * SR); u = np.arange(m) / m; poner(np.convolve(r.normal(0, 1, m), np.ones(6) / 6, 'same') * np.exp(-u * 5) * (1 - np.exp(-u * 60)), T_ENS + 3.62, 0.0, 0.22)

pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.89, R / pk * 0.89
wav = os.path.splitext(SALIDA)[0] + '.wav'
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.c_[L[:int(DUR * SR)], R[:int(DUR * SR)]] * 32767).astype(np.int16).tobytes())

tmp = os.path.join(CUADROS, '..', 'final_1080'); os.makedirs(tmp, exist_ok=True)
F1 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 46); F2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 24)
cuenta = json.load(open(os.path.splitext(BLEND)[0] + '.json'))['piezas']
for i, a in enumerate(archivos):
    im = Image.open(os.path.join(CUADROS, a)).convert('RGB').resize((1920, 1080), Image.LANCZOS)
    k = np.clip((i - (N - 2.2 * FPS)) / (0.5 * FPS), 0, 1)
    if k > 0:
        d = ImageDraw.Draw(im, 'RGBA'); c = int(235 * k)
        d.text((96, 860), 'G∃NOS · MANO', font=F1, fill=(215, 228, 255, c))
        d.text((98, 924), f'{cuenta:,} piezas · 5 dedos · 15 articulaciones · 10 actuadores'.replace(',', '.'), font=F2, fill=(150, 175, 210, c))
        d.line((98, 960, 98 + int(640 * k), 960), fill=(90, 150, 255, c), width=2)
    im.save(os.path.join(tmp, f'{i:04d}.png'))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, '%04d.png'), '-i', wav,
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'slow', '-vf', 'unsharp=5:5:0.4',
                '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', SALIDA], check=True)
print('OK', SALIDA, round(DUR, 2), 's')
