"""PROMO NEOPROXY · banda sonora sintetizada (sin muestras ajenas), 120 BPM en Re menor, sincronizada con g15_promo:
I ruido + chirridos de datos · II latido + pad · III pad que avanza por acordes + acentos en cada corte · IV batería
(se cae en «la forma se vuelve materia» y vuelve más llena) · V subida, impactos y zumbido LED del reel D7 ·
VI resolución en Re menor add9 + campana.  uso: python g16_banda.py BASE salida.wav"""
import sys, os, json, math, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
BASE, OUTW = sys.argv[1], sys.argv[2]
SR = 48000; FPS = 24; NF = 1440; N = int(NF / FPS * SR) + SR; t = np.arange(N) / SR
L = np.zeros(N); R = np.zeros(N); rg = np.random.default_rng(3)
A1, A2, A3, A4, A5, A6 = 0, 120, 336, 624, 1008, 1296
fr = lambda f: int(f / FPS * SR); seg = lambda f: f / FPS
def filt(x, kind, fc, o=4): return sosfilt(butter(o, fc, kind, fs=SR, output='sos'), x)
def put(x, i, pan=0.0, g=1.0):
    i = max(0, int(i)); x = x[:N - i]; L[i:i + len(x)] += x * g * math.sqrt(0.5 * (1 - pan)); R[i:i + len(x)] += x * g * math.sqrt(0.5 * (1 + pan))
def env_ar(n, a, r):
    e = np.ones(n); na = max(1, int(a * SR)); nr = max(1, int(r * SR)); e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
nota = lambda m: 440.0 * 2 ** ((m - 69) / 12)
# ---- drone ----
D1 = nota(26); curva = np.interp(t, [0, 3, seg(A2), seg(A4), seg(A5) - 0.2, seg(A5), seg(A6), seg(NF) - 0.5, seg(NF)], [0.0, 0.25, 0.4, 0.45, 0.8, 0.5, 0.55, 0.35, 0.0])
put((0.30 * np.sin(2 * np.pi * D1 * t) + 0.16 * np.sin(2 * np.pi * 2 * D1 * t)) * curva, 0)
# ---- I: ruido que se ordena + chirridos ----
nz = filt(rg.normal(0, 1, N), 'bandpass', [300, 4000], 2) * np.interp(t, [0, 2, seg(A2) - 0.1, seg(A2)], [0.0, 0.08, 0.18, 0.0]); put(nz, 0, -0.2); put(np.roll(nz, 1500), 0, 0.2)
for k in range(70):
    tt0 = rg.uniform(0.2, seg(A2) - 0.2) ** 1.0; n = int(rg.uniform(0.02, 0.07) * SR); f0 = rg.uniform(1500, 6000); x = np.sin(2 * np.pi * f0 * np.arange(n) / SR) * np.hanning(n)
    put(0.05 * x * (0.4 + tt0 / seg(A2)), fr(tt0 * FPS), rg.uniform(-0.8, 0.8))
def impacto(i, g, grave=48, cola=1.6):
    n = int(cola * SR * 1.5); tt = np.arange(n) / SR; fq = grave * (0.5 + 0.5 * np.exp(-tt * 5)); sub = np.sin(2 * np.pi * np.cumsum(fq) / SR) * np.exp(-tt / cola)
    nz_ = filt(rg.normal(0, 1, n), 'lowpass', 2800) * np.exp(-tt / 0.07); put(g * (0.9 * sub + 0.35 * nz_), i)
impacto(fr(A2), 0.7)
# ---- pads ----
def pad(notas, a, b, g=0.06, corte=1400):
    i0, i1 = fr(a), fr(b); n = i1 - i0; tt = np.arange(n) / SR; x = np.zeros(n)
    for m in notas:
        for det in (-0.004, 0.0, 0.0045):
            f0 = nota(m) * (1 + det); ph = rg.uniform(0, 1); x += 2 * ((tt * f0 + ph) % 1.0) - 1
    x = filt(x, 'lowpass', corte) * env_ar(n, min(0.5, n / SR / 3), min(0.8, n / SR / 3)); put(g * x / len(notas), i0, 0.0)
ACORDES_III = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]]                    # Rem, Sib, Solm, La
pad([50, 53, 57], seg(A2), seg(A3), 0.045, 900)
for k in range(4):
    a = seg(A3) + k * (seg(A4) - seg(A3)) / 4; pad(ACORDES_III[k], a, a + (seg(A4) - seg(A3)) / 4 + 0.4, 0.055, 1500)
# ---- II: latido (60 lpm, lub-dub) ----
def golpe_c(i, g):
    n = int(0.16 * SR); tt = np.arange(n) / SR; x = np.sin(2 * np.pi * (58 - 18 * tt / 0.16) * tt) * np.exp(-tt / 0.05); put(g * x, i)
for b in np.arange(seg(A2) + 0.3, seg(A3), 1.0): golpe_c(fr(b * FPS), 0.55); golpe_c(fr(b * FPS) + int(0.19 * SR), 0.35)
# ---- acentos en cortes (II y III) ----
for f in list(range(A2 + 12, A3, 34)) + list(range(A3 + 30, A4, 36)):
    n = int(0.06 * SR); x = filt(rg.normal(0, 1, n), 'highpass', 3000) * np.exp(-np.arange(n) / SR / 0.012); put(0.25 * x, fr(f), rg.uniform(-0.5, 0.5))
    n = int(0.5 * SR); tt = np.arange(n) / SR; put(0.12 * np.sin(2 * np.pi * (nota(38) * (1 + 0.5 * np.exp(-tt * 20))) * tt) * np.exp(-tt / 0.25), fr(f))
impacto(fr(A3), 0.6)
# ---- IV: batería a tempo; se cae en la tarjeta ----
F = json.load(open(os.path.join(BASE, 'clips', 'forja.json'))); f_ = A4 + 30; tarjeta = None
for c in F:
    if c['dir'] == 'tarjeta': tarjeta = (f_, f_ + c['n'])
    f_ += c['n']
def bombo(i, g=0.9):
    n = int(0.22 * SR); tt = np.arange(n) / SR; x = np.sin(2 * np.pi * np.cumsum(45 + 70 * np.exp(-tt * 28)) / SR) * np.exp(-tt / 0.09); x[:60] += rg.normal(0, 0.5, 60); put(g * x, i)
def caja(i, g=0.5):
    n = int(0.18 * SR); tt = np.arange(n) / SR; x = filt(rg.normal(0, 1, n), 'bandpass', [1400, 6000], 2) * np.exp(-tt / 0.05) + 0.5 * np.sin(2 * np.pi * 190 * tt) * np.exp(-tt / 0.04); put(g * x, i, 0.1)
def plato(i, g=0.12):
    n = int(0.04 * SR); x = filt(rg.normal(0, 1, n), 'highpass', 7000) * np.exp(-np.arange(n) / SR / 0.01); put(g * x, i, rg.uniform(-0.3, 0.3))
for fb in range(A4 + 30, A5, 12):                                                   # un pulso = 12 cuadros
    if tarjeta and tarjeta[0] - 6 <= fb < tarjeta[1]: continue
    lleno = tarjeta and fb >= tarjeta[1]; k = (fb - (A4 + 30)) // 12
    bombo(fr(fb), 0.85 if lleno else 0.7)
    if k % 2 == 1: caja(fr(fb), 0.5 if lleno else 0.38)
    plato(fr(fb + 6));
    if lleno: plato(fr(fb), 0.09)
    if lleno or k % 4 == 0:
        n = int(0.45 * SR); tt = np.arange(n) / SR; m = [38, 38, 34, 36][(k // 4) % 4]; put(0.10 * filt(2 * ((tt * nota(m)) % 1.0) - 1, 'lowpass', 500) * np.exp(-tt / 0.3), fr(fb))
if tarjeta:                                                                          # silencio con barrido al revés antes de volver
    a, b = fr(tarjeta[0]), fr(tarjeta[1]); n = b - a; tt = np.linspace(0, 1, n); put(0.25 * filt(rg.normal(0, 1, n), 'bandpass', [600, 5000], 2) * tt ** 3, a); impacto(b, 0.8)
pad([50, 53, 57, 62], seg(tarjeta[1]) if tarjeta else seg(A4), seg(A5), 0.05, 1800)
# ---- V: subida a D, impactos del reel, zumbido LED ----
a0 = fr(A5) - int(1.6 * SR); n = fr(A5) - a0; tt = np.linspace(0, 1, n)
put((0.22 * filt(rg.normal(0, 1, n), 'bandpass', [400, 7000], 2) + 0.05 * np.sin(2 * np.pi * np.cumsum(200 + 1000 * tt ** 2) / SR)) * tt ** 2.5, a0); impacto(fr(A5), 1.0, 44, 2.0)
plan = os.path.join(BASE, '..', 'reel', 'd7', 'plan.json'); P = json.load(open(plan)) if os.path.exists(plan) else dict(parpadeo=[], arcos=[], golpe=152, planos=[])
o5 = A5 + 18
for f in P.get('parpadeo', []):
    if f >= 30: continue
    n = int(SR / FPS * 1.1); tt = np.arange(n) / SR; bz = (np.sign(np.sin(2 * np.pi * 100 * tt)) * 0.5 + 0.5 * np.sin(2 * np.pi * 200 * tt)) * np.exp(-tt / 0.05); put(0.14 * filt(bz, 'highpass', 90), fr(o5 + f), rg.uniform(-0.3, 0.3))
for f in P.get('arcos', []):
    n = int(SR / FPS); cr = np.zeros(n); cr[rg.integers(0, n, 30)] = rg.normal(0, 1, 30); put(0.22 * filt(cr, 'highpass', 2000), fr(o5 + f), rg.uniform(-0.5, 0.5))
for p in P.get('planos', [])[1:]: impacto(fr(o5 + p['f0']), 0.55 if p['n'] != 'revelacion' else 1.1, 46, 1.4 if p['n'] != 'revelacion' else 2.4)
hum = (np.sin(2 * np.pi * 120 * t) * 0.5 + 0.2 * np.sin(2 * np.pi * 240 * t)) * np.interp(t, [seg(o5 + 30), seg(o5 + 34), seg(A6) - 0.3, seg(A6)], [0, 1, 1, 0]); put(0.04 * hum, 0)
# ---- VI: resolución + campana ----
pad([38, 50, 53, 57, 64], seg(A6), seg(NF), 0.07, 1600); impacto(fr(A6 + 22), 0.9, 40, 2.8)
i0 = fr(A6 + 30); n = int(4 * SR); tt = np.arange(n) / SR
put(0.07 * sum(a * np.sin(2 * np.pi * D1 * 8 * m * tt) * np.exp(-tt / d) for m, a, d in ((1, 1, 2.4), (2.76, 0.5, 1.4), (5.4, 0.3, 0.8), (8.93, 0.15, 0.4))), i0, 0.1)
for b in np.arange(seg(A6) + 0.5, seg(NF) - 0.8, 1.0): golpe_c(fr(b * FPS), 0.3)
# ---- master ----
ir = rg.normal(0, 1, int(2.2 * SR)) * np.exp(-np.arange(int(2.2 * SR)) / SR / 0.6); ir = filt(ir, 'lowpass', 5500); ir /= np.abs(ir).sum() ** 0.5 * 12
L2 = L + 0.32 * fftconvolve(L, ir)[:N]; R2 = R + 0.32 * fftconvolve(R, np.roll(ir, 41))[:N]
st = filt(np.stack([L2, R2]), 'highpass', 24, 2).T; st = np.tanh(st * 1.5) / np.tanh(1.5); st /= np.abs(st).max() / 0.89
fin = int(NF / FPS * SR); st = st[:fin]; st[-int(0.5 * SR):] *= np.linspace(1, 0, int(0.5 * SR))[:, None]
import wave
with wave.open(OUTW, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype('<i2').tobytes())
print('OK banda', round(len(st) / SR, 2), 's')
