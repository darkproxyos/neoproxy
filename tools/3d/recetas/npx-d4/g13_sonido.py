"""FAZ 13 · diseño sonoro sintetizado del reel (sin muestras ajenas): drone en Re grave, zumbido de LEDs en el parpadeo,
impactos en los cortes, whoosh con el barrido de luz, chasquidos de arcos, subida y golpe de revelación, golpe del título.
uso: python g13_sonido.py plan.json salida.wav"""
import sys, json, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
P = json.load(open(sys.argv[1])); FPS = P['fps']; NF = P['cuadros']; SR = 48000; N = int(NF / FPS * SR) + SR // 2
t = np.arange(N) / SR; L = np.zeros(N); R = np.zeros(N); rng = np.random.default_rng(5)
fr = lambda f: int(f / FPS * SR)
def filt(x, kind, fc, order=4):
    return sosfilt(butter(order, fc, kind, fs=SR, output='sos'), x)
def env(n, a, d):
    e = np.ones(n); na = max(1, int(a * SR)); e[:na] = np.linspace(0, 1, na); return e * np.exp(-np.arange(n) / SR / d)
def put(x, i, pan=0.0, g=1.0):
    i = max(0, i); x = x[:N - i]; L[i:i + len(x)] += x * g * np.sqrt(0.5 * (1 - pan)); R[i:i + len(x)] += x * g * np.sqrt(0.5 * (1 + pan))
# drone Re1 (36,7 Hz) + Re2 + quinta, sube con la escena
D1 = 36.71; drone = (np.sin(2 * np.pi * D1 * t) + 0.6 * np.sin(2 * np.pi * 2 * D1 * t + 0.3) + 0.25 * np.sin(2 * np.pi * 3 * D1 * 1.0005 * t))
saw = sum(np.sin(2 * np.pi * k * 4 * D1 * 1.003 * t) / k for k in range(1, 12)); saw = filt(saw, 'lowpass', 380)
TG, TF = P['golpe'] / FPS, NF / FPS
curva = np.interp(t, [0, 1.0, 2.0, TG - 2.6, TG - 0.05, TG + 0.4, TF - 1.2, TF], [0.0, 0.25, 0.45, 0.6, 0.9, 0.55, 0.6, 0.0])
put((0.32 * drone + 0.08 * saw) * curva, 0)
ruido = np.cumsum(rng.normal(0, 1, N)); ruido = filt(ruido - np.convolve(ruido, np.ones(4800) / 4800, 'same'), 'lowpass', 500)
ruido /= np.abs(ruido).max() + 1e-9; put(0.10 * ruido * np.interp(t, [0, 1, TF], [0.3, 1, 0.4]), 0, -0.3); put(0.10 * np.roll(ruido, 9000), 0, 0.3)
# parpadeo de LEDs: zumbido 100 Hz rasposo + clic
for f in P['parpadeo']:
    if f >= P.get('encendido', 30): continue
    n = int(SR / FPS * 1.1); tt = np.arange(n) / SR
    bz = np.sign(np.sin(2 * np.pi * 100 * tt)) * 0.5 + 0.5 * np.sin(2 * np.pi * 200 * tt); bz = filt(bz, 'highpass', 90) * env(n, 0.002, 0.05)
    clic = np.zeros(n); clic[:200] = rng.normal(0, 1, 200) * np.exp(-np.arange(200) / 30)
    put(0.16 * bz + 0.35 * filt(clic, 'highpass', 2000), fr(f), rng.uniform(-0.3, 0.3))
# zumbido estable al encender + silbido fino
on = fr(P.get('encendido', 30)); hum = (np.sin(2 * np.pi * 120 * t) * 0.5 + 0.2 * np.sin(2 * np.pi * 240 * t) + 0.02 * np.sin(2 * np.pi * 7800 * t)) * (t > on / SR)
hum *= np.interp(t, [on / SR, on / SR + 0.3, TF - 0.6, TF], [0, 1, 1, 0]); put(0.05 * hum, 0)
def impacto(i, g, grave=55.0, cola=1.4):
    n = int(cola * SR * 1.6); tt = np.arange(n) / SR; fq = grave * (0.5 + 0.5 * np.exp(-tt * 4))
    sub = np.sin(2 * np.pi * np.cumsum(fq) / SR) * np.exp(-tt / cola)
    nz = filt(rng.normal(0, 1, n), 'lowpass', 2500) * np.exp(-tt / 0.08)
    put(g * (0.9 * sub + 0.35 * nz), i); put(g * 0.25 * filt(rng.normal(0, 1, n), 'bandpass', [180, 900], 2) * np.exp(-tt / 0.35), i)
for p in P['planos'][1:]:
    if p['f0'] not in (P['golpe'],): impacto(fr(p['f0']), 0.55 if p['n'] != 'titulo' else 0.9, 50 if p['n'] != 'titulo' else 42, 1.2 if p['n'] != 'titulo' else 2.6)
# golpe de revelación con subida previa (ruido con banda que sube + tono que sube) y corte seco
g0 = fr(P['golpe']); a0 = g0 - int(1.6 * SR); n = g0 - a0; tt = np.arange(n) / SR
sw = np.zeros(n); blk = 2400
for k in range(0, n, blk):
    fc = 250 * (1 + 14 * (k / n) ** 2); seg = rng.normal(0, 1, blk + 2000)
    sw[k:k + blk] = filt(seg, 'bandpass', [fc * 0.7, fc * 1.4], 2)[2000:2000 + len(sw[k:k + blk])]
tono = np.sin(2 * np.pi * np.cumsum(180 + 900 * (tt / tt[-1]) ** 2.2) / SR)
put((0.22 * sw + 0.05 * tono) * (tt / tt[-1]) ** 2.5, a0); impacto(g0, 1.1, 46, 2.2)
# whoosh del barrido de luz (L→R)
for a, b in P['barridos']:
    i0 = fr(a); n = fr(b) - i0; tt = np.linspace(0, 1, n)
    wh = filt(rng.normal(0, 1, n), 'bandpass', [400, 3000], 2) * np.sin(np.pi * tt) ** 2
    L[i0:i0 + n] += 0.07 * wh * (1 - tt); R[i0:i0 + n] += 0.07 * wh * tt
# chasquidos de arcos
for f in P['arcos']:
    n = int(SR / FPS); cr = np.zeros(n); idx = rng.integers(0, n, 40); cr[idx] = rng.normal(0, 1, 40)
    cr = filt(cr, 'highpass', 1800) + 0.4 * filt(rng.normal(0, 1, n), 'bandpass', [3000, 9000], 2) * env(n, 0.001, 0.02)
    put(0.30 * cr, fr(f), rng.uniform(-0.5, 0.5))
# campana metálica inarmónica con el título
i0 = fr(P['planos'][-1]['f0'] + 6); n = int(3.5 * SR); tt = np.arange(n) / SR
bell = sum(a * np.sin(2 * np.pi * D1 * 8 * m * tt) * np.exp(-tt / d) for m, a, d in ((1, 1, 2.2), (2.76, 0.5, 1.3), (5.4, 0.3, 0.7), (8.93, 0.15, 0.4)))
put(0.08 * bell, i0, 0.1)
# reverberación (respuesta sintética) y master
ir = rng.normal(0, 1, int(1.9 * SR)) * np.exp(-np.arange(int(1.9 * SR)) / SR / 0.55); ir = filt(ir, 'lowpass', 5000); ir /= np.abs(ir).sum() ** 0.5 * 12
L2 = L + 0.3 * fftconvolve(L, ir)[:N]; R2 = R + 0.3 * fftconvolve(R, np.roll(ir, 37))[:N]
st = np.stack([L2, R2], 1); st = filt(st.T, 'highpass', 24, 2).T
st = np.tanh(st * 1.6) / np.tanh(1.6); st /= np.abs(st).max() / 0.89
fin = int(NF / FPS * SR); st = st[:fin]; st[-int(0.4 * SR):] *= np.linspace(1, 0, int(0.4 * SR))[:, None]
import wave
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype('<i2').tobytes())
print('OK sonido', round(len(st) / SR, 2), 's')
