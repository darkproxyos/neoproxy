"""GENOS · 14: video del meñique — sonido sintetizado al cuadro y montaje final.
El sonido sale de la misma línea de tiempo que la animación de g13: cada pieza que encaja suena (clic metálico agudo
las chicas, golpe grave las grandes, paneado según su x), los servos barren mientras el dedo se flexiona con el
traqueteo del tren de engranajes, un zumbido de taller de fondo y un pitido cuando el LED de la uña queda listo.
Los cuadros se escalan a 1080p y los últimos 2 s llevan un rótulo.
uso: python g14_menique_video.py ESCENA.blend CARPETA_CUADROS SALIDA.mp4"""
import sys, os, json, math, subprocess, wave
import numpy as np, bpy
from PIL import Image, ImageDraw, ImageFont
BLEND, CUADROS, SALIDA = sys.argv[1:4]
FPS, SR, T_ENS = 24, 48000, 4.2
bpy.ops.wm.open_mainfile(filepath=BLEND)
piezas = [o for o in bpy.data.objects if 'montaje' in o]
rng = np.random.default_rng(3); jit = {o.name: rng.uniform(-0.06, 0.06) for o in piezas}   # mismo orden que g13
archivos = sorted(f for f in os.listdir(CUADROS) if f.endswith('.png')); N = len(archivos); DUR = N / FPS
n = int(DUR * SR) + SR; L = np.zeros(n); R = np.zeros(n); r = np.random.default_rng(7)

def poner(sig, t, pan=0.0, g=1.0):
    i = int(t * SR); j = min(n, i + len(sig)); sig = sig[:j - i] * g
    L[i:j] += sig * math.cos((pan + 1) * math.pi / 4); R[i:j] += sig * math.sin((pan + 1) * math.pi / 4)
def env_exp(d, tau): t = np.arange(int(d * SR)) / SR; return np.exp(-t / tau)
def clic(f0, tau=0.05):
    t = np.arange(int(0.25 * SR)) / SR; s = sum(a * np.sin(2 * np.pi * f0 * k * t + r.uniform(0, 6)) for k, a in ((1, 1), (2.76, 0.5), (5.4, 0.3), (8.9, 0.15)))
    s = s * np.exp(-t / tau); s[:int(0.002 * SR)] += r.normal(0, 0.6, int(0.002 * SR)); return s
def golpe(f0):
    t = np.arange(int(0.5 * SR)) / SR; return (np.sin(2 * np.pi * f0 * t * (1 - 0.15 * t)) * np.exp(-t / 0.09) + r.normal(0, 0.15, len(t)) * np.exp(-t / 0.01))

# fondo: zumbido de taller que entra con un barrido grave
t = np.arange(n) / SR
fondo = 0.05 * np.sin(2 * np.pi * 50 * t) + 0.03 * np.sin(2 * np.pi * 100 * t + 0.3) + 0.012 * np.sin(2 * np.pi * 150 * t)
ruido = np.convolve(r.normal(0, 1, n), np.ones(60) / 60, 'same') * 0.05
fondo = (fondo + ruido) * np.clip(t / 0.8, 0, 1) * np.clip((DUR + 0.6 - t) / 0.8, 0, 1)
L += fondo; R += fondo
barrido = np.sin(2 * np.pi * np.cumsum(40 + 60 * np.clip(t / 0.9, 0, 1)) / SR) * np.exp(-((t - 0.45) / 0.35) ** 2) * 0.25
L += barrido; R += barrido

# cada pieza que encaja
GRANDES = ('placa', 'carcasa', 'blindaje', 'cúpula', 'uña', 'pulpa', 'bloque', 'brida', 'yugo', 'almohadilla', 'respaldo')
for o in piezas:
    ini = max(0.0, o.get('orden', 0.5) * (T_ENS - 0.6) + jit[o.name]); llega = ini + 0.42
    if llega > DUR: continue
    x = (o.matrix_world.translation.x + sum(v[0] for v in o.bound_box) / 8) / 40.0
    tipo = str(o.get('tipo', ''))
    if any(k in tipo for k in GRANDES):
        poner(golpe(r.uniform(70, 140)), llega, np.clip(x, -0.8, 0.8), 0.5); poner(clic(r.uniform(500, 900), 0.08), llega, np.clip(x, -0.8, 0.8), 0.2)
    elif 'tornillo' in tipo: poner(clic(r.uniform(2800, 4200), 0.025), llega, np.clip(x, -0.8, 0.8), 0.18)
    else: poner(clic(r.uniform(1200, 3000), 0.04), llega, np.clip(x, -0.8, 0.8), 0.22)

# flexión: servos que barren + traqueteo de engranajes, ida (T+0.25 → T+1.35) y vuelta (T+1.8 → T+2.8)
for t0, t1, f0, f1 in ((T_ENS + 0.25, T_ENS + 1.35, 180, 430), (T_ENS + 1.8, T_ENS + 2.8, 410, 170)):
    tt = np.arange(int((t1 - t0) * SR)) / SR; u = tt / (t1 - t0); f = f0 + (f1 - f0) * (u * u * (3 - 2 * u))
    sierra = 2 * ((np.cumsum(f) / SR) % 1) - 1; sierra = np.convolve(sierra, np.ones(8) / 8, 'same')
    env = np.sin(np.pi * u) ** 0.6; poner(sierra * env, t0, 0.2, 0.3); poner(sierra * env, t0 + 0.012, -0.3, 0.2)
    for k in np.arange(t0, t1, 1 / 38): poner(clic(r.uniform(2000, 3000), 0.01), k + r.uniform(0, 0.006), r.uniform(-0.5, 0.5), 0.16 * math.sin(math.pi * (k - t0) / (t1 - t0)))
    poner(golpe(90), t1 - 0.02, 0.0, 0.8)
# el LED de la uña: dos tonos
for k, f in enumerate((1318.5, 1975.5)):
    tt = np.arange(int(0.35 * SR)) / SR; poner(np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.12) * np.clip(tt / 0.005, 0, 1), T_ENS + 0.05 + k * 0.09, 0.3, 0.12)

m = max(np.abs(L).max(), np.abs(R).max()); L, R = L / m * 0.89, R / m * 0.89
wav = os.path.splitext(SALIDA)[0] + '.wav'
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.c_[L[:int(DUR * SR)], R[:int(DUR * SR)]] * 32767).astype(np.int16).tobytes())

# rótulo en los últimos 2 s (sobre copias de los cuadros, a 1080p)
tmp = os.path.join(CUADROS, '..', 'final_1080'); os.makedirs(tmp, exist_ok=True)
F1 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 46); F2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 24)
cuenta = json.load(open(os.path.splitext(BLEND)[0] + '.json'))['piezas']
for i, a in enumerate(archivos):
    im = Image.open(os.path.join(CUADROS, a)).convert('RGB').resize((1920, 1080), Image.LANCZOS)
    k = np.clip((i - (N - 2.0 * FPS)) / (0.5 * FPS), 0, 1)
    if k > 0:
        d = ImageDraw.Draw(im, 'RGBA'); c = int(235 * k)
        d.text((96, 860), 'G∃NOS · MEÑIQUE', font=F1, fill=(215, 228, 255, c))
        d.text((98, 924), f'{cuenta} piezas · 3 articulaciones · 2 actuadores · 1 tendón', font=F2, fill=(150, 175, 210, c))
        d.line((98, 960, 98 + int(560 * k), 960), fill=(90, 150, 255, c), width=2)
    im.save(os.path.join(tmp, f'{i:04d}.png'))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, '%04d.png'), '-i', wav,
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'slow', '-vf', 'unsharp=5:5:0.4',
                '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', SALIDA], check=True)
print('OK', SALIDA, round(DUR, 2), 's')
