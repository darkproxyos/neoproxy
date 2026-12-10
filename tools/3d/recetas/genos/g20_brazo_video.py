"""GENOS · 20: video del brazo — sonido sintetizado sobre la línea de tiempo que escribe la animación de g19
(PREFIJO_linea.json: llegada de cada pieza, golpe, vuelta, cañón, carga, destello) y montaje final a 1080p con rótulo.
Ensamble: golpes graves de las piezas grandes del banco y el hombro, lluvia de clics de las chicas, soplido al entrar
cada sección; golpe: silbido hidráulico, golpe seco y eco metálico; vuelta: servos; cañón: zumbido que sube con la
carga del emisor y un estampido con cola grave en el destello.
uso: python g20_brazo_video.py CARPETA_CUADROS PREFIJO_linea.json PIEZAS SALIDA.mp4"""
import sys, os, json, math, subprocess, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont
CUADROS, LINEA, PIEZAS, SALIDA = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
L_ = json.load(open(LINEA)); FPS = L_['fps']; SR = 48000
archivos = sorted(f for f in os.listdir(CUADROS) if f.endswith('.png') and f[:-4].split('_')[-1].isdigit()); N = len(archivos); DUR = N / FPS
n = int(DUR * SR) + SR; L = np.zeros(n); R = np.zeros(n); r = np.random.default_rng(7)

def poner(sig, t, pan=0.0, g=1.0):
    i = int(t * SR)
    if i < 0: sig = sig[-i:]; i = 0
    if i >= n or len(sig) == 0: return
    j = min(n, i + len(sig)); sig = sig[:j - i] * g
    L[i:j] += sig * math.cos((pan + 1) * math.pi / 4); R[i:j] += sig * math.sin((pan + 1) * math.pi / 4)
def clic(f0, tau=0.05):
    t = np.arange(int(0.25 * SR)) / SR; s = sum(a * np.sin(2 * np.pi * f0 * k * t + r.uniform(0, 6)) for k, a in ((1, 1), (2.76, 0.5), (5.4, 0.3), (8.9, 0.15)))
    s = s * np.exp(-t / tau); s[:int(0.002 * SR)] += r.normal(0, 0.6, int(0.002 * SR)); return s
def golpe(f0, tau=0.09, d=0.6):
    t = np.arange(int(d * SR)) / SR; return np.sin(2 * np.pi * f0 * t * (1 - 0.15 * t)) * np.exp(-t / tau) + r.normal(0, 0.15, len(t)) * np.exp(-t / 0.01)
def filtrado(d, f0, f1, ruido=True):
    m = int(d * SR); u = np.arange(m) / max(m, 1); x = r.normal(0, 1, m) if ruido else np.sign(np.sin(np.cumsum(2 * np.pi * (f0 + (f1 - f0) * u) / SR))); y = np.zeros(m); a = 0.0
    for k, fc in enumerate(f0 + (f1 - f0) * u):
        c = min(0.95, 2 * math.pi * fc / SR); a += c * (x[k] - a); y[k] = a
    return y
def servo(t0, t1, f0, f1, pan, g):
    tt = np.arange(int((t1 - t0) * SR)) / SR; u = tt / (t1 - t0); f = f0 + (f1 - f0) * (u * u * (3 - 2 * u))
    sierra = 2 * ((np.cumsum(f) / SR) % 1) - 1; sierra = np.convolve(sierra, np.ones(10) / 10, 'same')
    env = np.sin(np.pi * u) ** 0.6; poner(sierra * env, t0, pan, g); poner(sierra * env, t0 + 0.013, -pan, g * 0.6)

t = np.arange(n) / SR                                                     # fondo: zumbido de taller grave
fondo = 0.05 * np.sin(2 * np.pi * 50 * t) + 0.03 * np.sin(2 * np.pi * 100 * t + 0.3) + 0.012 * np.sin(2 * np.pi * 150 * t)
fondo = (fondo + np.convolve(r.normal(0, 1, n), np.ones(60) / 60, 'same') * 0.05) * np.clip(t / 0.8, 0, 1) * np.clip((DUR + 0.6 - t) / 0.8, 0, 1)
L += fondo; R += fondo
GRANDES = ('placa', 'columna', 'pluma', 'hombrera', 'motor', 'carcasa', 'cubo', 'horquilla', 'viga', 'deltoides', 'lámina', 'cartela', 'panel', 'travesaño', 'riel', 'brida', 'cilindro')
for tl, x, tipo in L_['llegadas']:
    if tl > DUR: continue
    pan = float(np.clip(-x / 400.0, -0.85, 0.85))
    if any(k in tipo for k in GRANDES): poner(golpe(r.uniform(45, 110), 0.12), tl, pan, 0.3); poner(clic(r.uniform(400, 800), 0.08), tl, pan, 0.08)
    elif 'tornillo' in tipo or 'remache' in tipo: poner(clic(r.uniform(2800, 4600), 0.02), tl, pan, 0.05)
    else: poner(clic(r.uniform(1100, 3000), 0.035), tl, pan, 0.06)
for k in range(7): poner(filtrado(0.9, 300, 2400) * np.sin(np.pi * np.linspace(0, 1, int(0.9 * SR))) ** 1.5, 0.3 + k * 0.78, (k - 3) * 0.2, 0.14)

TG, TV, TC, TK, TD = L_['golpe'], L_['vuelta'], L_['canon'], L_['carga'], L_['destello']
poner(filtrado(0.34, 6000, 1200) * np.linspace(1, 0.2, int(0.34 * SR)), TG, 0.0, 0.5)              # silbido hidráulico del golpe
poner(golpe(55, 0.2, 1.2), TG + 0.3, 0.0, 1.0); poner(golpe(140, 0.06), TG + 0.31, 0.2, 0.5)
for k in range(5): poner(clic(r.uniform(700, 1200), 0.18) * (0.5 ** k), TG + 0.36 + k * 0.11, (-1) ** k * 0.4, 0.3)   # eco metálico
servo(TV, TV + 0.85, 320, 150, 0.0, 0.18); servo(TC, TC + 1.1, 160, 360, 0.2, 0.15)
d = TD - TK; m = int(d * SR); u = np.arange(m) / m                                                # carga: zumbido que sube
zum = np.sin(2 * np.pi * np.cumsum(120 + 900 * u ** 2) / SR) * u ** 1.5 + 0.4 * np.sin(2 * np.pi * np.cumsum(240 + 1800 * u ** 2) / SR) * u ** 2
poner(zum, TK, 0.0, 0.35); poner(filtrado(d, 200, 3000) * u ** 2, TK, 0.0, 0.25)
poner(golpe(38, 0.5, 2.5), TD, 0.0, 1.2); poner(filtrado(1.4, 4000, 200) * np.exp(-np.arange(int(1.4 * SR)) / SR / 0.35), TD, 0.0, 0.9)   # estampido
pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.89, R / pk * 0.89
wav = os.path.splitext(SALIDA)[0] + '.wav'
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.c_[L[:int(DUR * SR)], R[:int(DUR * SR)]] * 32767).astype(np.int16).tobytes())

tmp = os.path.join(CUADROS, '..', 'final_1080'); os.makedirs(tmp, exist_ok=True)
F1 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 46); F2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 24)
for i, a in enumerate(archivos):
    im = Image.open(os.path.join(CUADROS, a)).convert('RGB').resize((1920, 1080), Image.LANCZOS)
    k = np.clip((i - (N - 2.2 * FPS)) / (0.5 * FPS), 0, 1)
    if k > 0:
        d_ = ImageDraw.Draw(im, 'RGBA'); c = int(235 * k)
        d_.text((96, 860), 'G∃NOS · BRAZO I', font=F1, fill=(255, 226, 200, c))
        d_.text((98, 924), f'{PIEZAS:,} piezas · 6 ejes · 5 cilindros hidráulicos · NPX-G05'.replace(',', '.'), font=F2, fill=(210, 170, 130, c))
        d_.line((98, 960, 98 + int(640 * k), 960), fill=(255, 120, 30, c), width=2)
    im.save(os.path.join(tmp, f'{i:04d}.png'))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, '%04d.png'), '-i', wav,
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'slow', '-vf', 'unsharp=5:5:0.4',
                '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', SALIDA], check=True)
print('OK', SALIDA, round(DUR, 2), 's')
