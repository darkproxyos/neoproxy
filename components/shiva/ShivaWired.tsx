'use client'
import { useEffect, useRef, useState } from 'react'

// SHIVA // WIRED — el escenario. Todavía no está: el arco de fuego del Nataraja (trenzado con cables) arde sobre un altar
// de loto con el disco vacío, el Kailash se ve por dentro del arco, el cielo rojo de la Wired tiene una luna creciente y un
// tercer ojo cerrado, el Ganges cae como datos sobre el lugar donde va a bailar, los postes de luz cruzan un mar espejo y
// sus atributos (damaru, fuego, tridente, luna, serpiente, mala) orbitan esperando a quien los lleve.
// Clic: el damaru suena y la danza junta energía (el fuego crece, el mar ondula); llena, o mantenida apretada, abre el
// tercer ojo. Mallas de tools/3d/recetas/shiva (s1 → s2, formato 'NPX2'); fuego, cielo, mar, postes, Ganges y partículas,
// acá. Sonido opcional (WebAudio): tanpura y damaru sintetizados, apagado de inicio.
export type ShivaConfig = { base: string; poster: string }

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
type Parte = { nombre: string; P: Float32Array; C: Float32Array; E: Float32Array; MR?: Float32Array; F?: Float32Array; I: Uint16Array | Uint32Array }

function parseNPX2(buf: ArrayBuffer): Map<string, Parte> {
  const dv = new DataView(buf), td = new TextDecoder()
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'NPX2') throw new Error('formato')
  let o = 4
  const u32 = () => { const v = dv.getUint32(o, true); o += 4; return v }
  const f32 = () => { const v = dv.getFloat32(o, true); o += 4; return v }
  const al = () => { o += (4 - (o % 4)) % 4 }
  const n = u32(), out = new Map<string, Parte>()
  const lin = new Float32Array(256); for (let i = 0; i < 256; i++) lin[i] = Math.pow(i / 255, 2.2)
  for (let p = 0; p < n; p++) {
    const ln = u32(); const nombre = td.decode(new Uint8Array(buf, o, ln)); o += ln; al()
    u32(); const fl = u32(), nv = u32(), nt = u32()
    const lo = [f32(), f32(), f32()], hi = [f32(), f32(), f32()]
    const q = new Uint16Array(buf, o, nv * 3); o += nv * 6; al()
    // Blender (x, y, z) z arriba → Babylon (x, z, y): el reflejo cambia la mano, el sombreador da vuelta la normal
    const P = new Float32Array(nv * 3)
    for (let i = 0; i < nv; i++) {
      const x = lo[0] + (q[3 * i] / 65535) * (hi[0] - lo[0]), y = lo[1] + (q[3 * i + 1] / 65535) * (hi[1] - lo[1]), z = lo[2] + (q[3 * i + 2] / 65535) * (hi[2] - lo[2])
      P[3 * i] = x; P[3 * i + 1] = z; P[3 * i + 2] = y
    }
    const c8 = new Uint8Array(buf, o, nv * 4); o += nv * 4
    const C = new Float32Array(nv * 4), E = new Float32Array(nv)
    for (let i = 0; i < nv; i++) { C[4 * i] = lin[c8[4 * i]]; C[4 * i + 1] = lin[c8[4 * i + 1]]; C[4 * i + 2] = lin[c8[4 * i + 2]]; C[4 * i + 3] = 1; E[i] = c8[4 * i + 3] / 255 }
    const pt: Parte = { nombre, P, C, E, I: new Uint16Array(0) }
    if (fl & 4) { const m8 = new Uint8Array(buf, o, nv * 4); o += nv * 4; pt.MR = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { pt.MR[2 * i] = m8[4 * i] / 255; pt.MR[2 * i + 1] = m8[4 * i + 1] / 255 } }
    if (fl & 8) { const esc = f32(); const f16 = new Uint16Array(buf, o, nv); o += nv * 2; al(); pt.F = Float32Array.from(f16, (v) => v * esc) }
    if (fl & 16) { pt.I = new Uint32Array(buf.slice(o, o + nt * 12)); o += nt * 12 } else { pt.I = new Uint16Array(buf.slice(o, o + nt * 6)); o += nt * 6; al() }
    out.set(nombre, pt)
  }
  return out
}
async function bajar(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url); if (!r.ok) throw new Error(String(r.status))
  const buf = await r.arrayBuffer(); const b = new Uint8Array(buf, 0, 2)
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf
  if (typeof DecompressionStream === 'undefined') throw new Error('gzip')
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

const RUIDO = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
`

// ---------------- el escenario (mallas de s1): luz del fuego del arco, del disco, del cielo; emisión animada ----------------
const VS_E = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute float emis; attribute vec2 mr;
#ifdef FASE
attribute float fase;
#endif
uniform mat4 world; uniform mat4 viewProjection; uniform float uT; uniform float uEn; uniform float uGolpe; uniform vec3 uAro; uniform float uR;
varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying float vF; varying float vH;
void main() {
  vec3 p = position; vF = 0.0; vH = 0.0;
#ifdef FASE
  vF = fase;
#endif
#ifdef LLAMAS
  vec3 d = p - uAro; vec2 q = d.xy; float r = length(q); vec2 rd = q / max(r, 1e-3); vec2 tg = vec2(-rd.y, rd.x);
  float h = clamp((r - uR - 0.2) / 1.7, 0.0, 1.0); vH = h;
  float ondas = sin(uT * 7.0 + vF * 60.0) * 0.6 + sin(uT * 11.3 - vF * 97.0) * 0.35;
  q += rd * h * (0.14 * ondas + uEn * 0.7 * h + uGolpe * 0.6 * h) + tg * h * h * 0.16 * sin(uT * 5.2 + vF * 40.0);
  p = uAro + vec3(q, d.z);
#endif
  vec4 w = world * vec4(p, 1.0);
  vP = w.xyz; vN = normalize(mat3(world) * normal); vC = color.rgb; vE = emis; vMR = mr;
  gl_Position = viewProjection * w;
}`
const FS_E = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying float vF; varying float vH;
uniform vec3 uCam; uniform float uT; uniform float uEn; uniform float uGolpe; uniform float uOjo; uniform vec3 uAro; uniform vec3 uNiebla; uniform float uDens; uniform float uK;
void main() {
  vec3 n = normalize(vN); vec3 v = normalize(uCam - vP); if (dot(n, v) < 0.0) n = -n;
  float met = vMR.x, rug = clamp(vMR.y, 0.06, 1.0);
  vec3 dif = vC * (1.0 - met), spc = mix(vec3(0.04), vC, met);
  float fl = 0.86 + 0.14 * sin(uT * 13.0) * sin(uT * 7.3);
  vec3 lf = uAro - vP; float df = length(lf); lf /= df;
  vec3 cf = mix(vec3(1.0, 0.42, 0.12) * (9.0 + 10.0 * uEn + 16.0 * uGolpe) * fl, vec3(0.6, 0.8, 1.0) * 26.0, uOjo) / (1.0 + 0.018 * df * df);
  vec3 ld = vec3(0.0, 1.7, 0.0) - vP; float dd = length(ld); ld /= dd;
  vec3 cd = vec3(0.4, 0.66, 1.0) * (2.2 + 4.0 * uEn + 10.0 * uOjo) / (1.0 + 0.25 * dd * dd);
  float sp = mix(6.0, 220.0, 1.0 - rug);
  vec3 col = dif * (max(dot(n, lf), 0.0) * cf + max(dot(n, ld), 0.0) * cd);
  col += spc * (pow(max(dot(n, normalize(lf + v)), 0.0), sp) * cf + pow(max(dot(n, normalize(ld + v)), 0.0), sp) * cd) * (1.2 - rug);
  col += dif * mix(vec3(0.003, 0.0, 0.001), vec3(0.07, 0.005, 0.009), n.y * 0.5 + 0.5);
  col += (spc + 0.02) * pow(1.0 - max(dot(n, v), 0.0), 3.0) * vec3(0.55, 0.06, 0.07);
  float e = vE; vec3 ec = vC;
#ifdef PULSO
  e *= 0.35 + 1.8 * pow(fract(vF * 0.55 - uT * 0.32), 6.0) + uGolpe * 1.6;
#endif
#ifdef GIRO
  e *= 0.5 + 1.0 * pow(0.5 + 0.5 * sin(vF * 12.566 - uT * 1.3), 4.0) + uGolpe;
#endif
#ifdef FLUJO
  e *= uOjo * (0.15 + 0.5 * pow(fract(vF * 5.0 - uT * 0.3), 2.0)); ec = vec3(0.25, 0.55, 1.0);                  // el Ganges baja por la cara del Kailash sólo con el ojo abierto
  col += dif * max(dot(n, normalize(vec3(0.35, 0.55, -1.0))), 0.0) * mix(vec3(0.3, 0.33, 0.45), vec3(0.45, 0.6, 0.9), uOjo) * 0.55;
#endif
#ifdef CHISPA
  e *= 0.65 + 0.35 * sin(uT * 9.0 + vF * 80.0) + uEn * 0.6;
#endif
#ifdef LLAMAS
  vec3 ce = mix(vC, vec3(0.62, 0.84, 1.0), uOjo * 0.9);
  col = ce * uK * (1.0 + uEn * 0.9 + uGolpe * 1.3) * (1.0 - vH * 0.2);
#else
  col += mix(ec, vec3(0.7, 0.85, 1.0), uOjo * 0.5) * e * uK;
#endif
  float dist = length(vP - uCam);
  float f = exp(-pow(dist * uDens, 2.0) * mix(1.0, 0.45, clamp(vP.y / 150.0, 0.0, 1.0)));
  gl_FragColor = vec4(mix(uNiebla, col, f), 1.0);
}`

// ---------------- fuego vivo alrededor del arco (anillo plano detrás de las lenguas) ----------------
const VS_UV = `precision highp float;
attribute vec3 position; attribute vec2 uv; uniform mat4 world; uniform mat4 viewProjection;
varying vec2 vUV; varying vec3 vP;
void main() { vec4 w = world * vec4(position, 1.0); vP = w.xyz; vUV = uv; gl_Position = viewProjection * w; }`
const FS_FUEGO = `precision highp float;
varying vec2 vUV; varying vec3 vP; uniform float uT; uniform float uEn; uniform float uGolpe; uniform float uOjo;
${RUIDO}
void main() {
  float a = vUV.x, r = vUV.y;
  vec2 q = vec2(a * 150.0, r * 2.6 - uT * 1.9);
  float n = fbm(q + vec2(1.3 * fbm(q * 0.7 + vec2(uT * 0.3, 0.0)), 0.0));
  float lengua = 0.5 + 0.5 * sin(a * 6.2832 * 46.0 + n * 3.0 + sin(uT * 1.7 + a * 40.0));
  float alto = (0.3 + 0.2 * uEn + 0.25 * uGolpe + 0.08 * uOjo) * (0.45 + 0.75 * lengua);
  float f = smoothstep(alto, 0.0, r + (0.5 - n) * 0.32) * smoothstep(0.0, 0.04, r);
  f *= smoothstep(0.0, 0.015, a) * smoothstep(1.0, 0.985, a);
  vec3 c = mix(vec3(0.85, 0.07, 0.01), vec3(1.0, 0.5, 0.12), smoothstep(0.25, 0.95, f));
  c = mix(c, vec3(0.4, 0.66, 1.0), uOjo * 0.8);
  gl_FragColor = vec4(c * f * (0.62 + 0.35 * uEn + 0.6 * uGolpe), 1.0);
}`

// ---------------- cielo de la Wired: carmesí, nubes, estática, luna creciente y el tercer ojo ----------------
const VS_CIELO = `precision highp float;
attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vD;
void main() { vD = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const FS_CIELO = `precision highp float;
varying vec3 vD; uniform float uT; uniform float uOjo; uniform float uEn; uniform vec3 uLuna; uniform vec3 uOjoDir;
${RUIDO}
void main() {
  vec3 d = normalize(vD); float el = d.y;
  vec3 col = mix(vec3(0.19, 0.007, 0.013), vec3(0.0016, 0.0, 0.0012), smoothstep(-0.01, 0.42, el));
  col = mix(col, vec3(0.06, 0.002, 0.004), smoothstep(0.02, -0.08, el));
  vec2 pc = d.xz / max(d.y + 0.08, 0.05);
  float nb = fbm(pc * 0.9 + vec2(uT * 0.012 * (1.0 + uEn * 3.0), uT * 0.004));
  col += vec3(0.12, 0.006, 0.01) * smoothstep(0.5, 0.85, nb) * smoothstep(-0.02, 0.18, el) * (1.0 - smoothstep(0.25, 0.75, el));
  col -= vec3(0.05, 0.003, 0.005) * smoothstep(0.45, 0.2, nb) * smoothstep(0.0, 0.2, el) * (1.0 - smoothstep(0.3, 0.7, el));
  col = max(col, 0.0);
  col *= 0.9 + 0.1 * sin(gl_FragCoord.y * 1.7);
  float st = h21(floor(vec2(atan(d.z, d.x) * 600.0, el * 900.0)) + floor(uT * 9.0));
  col += vec3(0.6, 0.65, 0.7) * step(0.9986, st) * smoothstep(0.08, 0.5, el);
  float am = acos(clamp(dot(d, uLuna), -1.0, 1.0));
  vec3 l2 = normalize(uLuna + vec3(0.011, 0.007, 0.0));
  float crec = smoothstep(0.031, 0.029, am) * (1.0 - smoothstep(0.029, 0.027, acos(clamp(dot(d, l2), -1.0, 1.0))));
  col += vec3(0.85, 0.9, 1.0) * crec * (2.6 + 0.6 * sin(gl_FragCoord.y * 2.2)) + vec3(0.3, 0.04, 0.05) * exp(-am * 26.0) * 0.5;
  vec3 ex = normalize(cross(vec3(0.0, 1.0, 0.0), uOjoDir)); vec3 ey = cross(uOjoDir, ex);
  vec2 q = vec2(dot(d - uOjoDir, ex), dot(d - uOjoDir, ey)) / 0.05;
  float ab = 0.05 + 0.48 * uOjo;
  float alm = abs(q.x) - ab * max(1.0 - q.y * q.y, 0.0);
  float dentro = smoothstep(0.03, -0.03, alm) * step(abs(q.y), 1.0);
  float borde = smoothstep(0.08, 0.0, abs(alm)) * step(abs(q.y), 1.04);
  float ir = length(q);
  float iris = smoothstep(0.34, 0.3, ir) * (0.6 + 0.4 * sin(atan(q.y, q.x) * 24.0 + uT * 2.0)) * uOjo;
  float pupila = smoothstep(0.1, 0.08, ir) * uOjo;
  col += vec3(0.7, 0.86, 1.0) * (borde * (0.55 + uOjo * 2.6) + dentro * (0.22 + 2.9 * uOjo));
  col += (vec3(0.15, 0.45, 1.0) * iris * 4.0 - vec3(2.0) * pupila) * dentro;
  col += vec3(0.4, 0.6, 1.0) * exp(-ir * 1.6) * (0.08 + uOjo * 1.6);
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`

// ---------------- el mar: retícula de la Wired, ondas del damaru, el estanque del Ganges ----------------
const FS_MAR = `precision highp float;
varying vec2 vUV; varying vec3 vP; uniform float uT; uniform float uEn; uniform float uOjo; uniform vec3 uCam; uniform vec4 uOndas[8];
void main() {
  vec2 p = vP.xz; float d = length(p); float dc = length(vP - uCam);
  vec2 g = abs(fract(p / 4.0) - 0.5) * 4.0;
  float linea = smoothstep(0.03 + dc * 0.0012, 0.0, min(g.x, g.y)) * exp(-dc * 0.012);
  float circ = smoothstep(0.04 + dc * 0.001, 0.0, abs(fract(d / 6.0 - uT * 0.05) - 0.5) * 6.0 - 2.96) * exp(-d * 0.03);
  vec3 col = vec3(0.32, 0.02, 0.04) * linea * (0.35 + uEn * 0.6) + vec3(0.2, 0.4, 0.9) * circ * 0.25;
  for (int i = 0; i < 8; i++) {
    vec4 o = uOndas[i]; float t = uT - o.z; if (t < 0.0 || t > 6.0) continue;
    float r = t * (9.0 + 4.0 * o.w); float an = exp(-abs(length(p - o.xy) - r) * 2.2) * exp(-t * 0.75) * (0.6 + o.w);
    col += mix(vec3(1.0, 0.45, 0.12), vec3(0.55, 0.8, 1.0), uOjo) * an;
  }
  col += vec3(0.35, 0.6, 1.0) * exp(-d * 0.55) * (0.25 + uEn * 0.5 + uOjo * 1.2);
  gl_FragColor = vec4(col, 1.0);
}`

// ---------------- el Ganges que cae como datos, y la columna de luz del que no está ----------------
const FS_GANGA = `precision highp float;
varying vec2 vUV; varying vec3 vP; uniform float uT; uniform float uEn; uniform float uOjo; uniform sampler2D uGlifos;
float h11(float x) { return fract(sin(x * 91.7) * 43758.5); }
void main() {
  float cols = 12.0; float c = floor(vUV.x * cols); float vel = 0.6 + 0.8 * h11(c);
  float y = vUV.y * 78.0 + uT * vel * 5.0 * (1.0 + uEn);
  float fila = floor(y); vec2 cel = vec2(fract(vUV.x * cols), fract(y));
  float gi = floor(h11(c * 13.1 + fila * 7.7 + floor(uT * 3.0 + h11(fila) * 4.0)) * 64.0);
  vec2 uvg = (vec2(mod(gi, 8.0), floor(gi / 8.0)) + vec2(cel.x, 1.0 - cel.y)) / 8.0;
  float gly = texture2D(uGlifos, uvg).r;
  float cola = pow(fract(-y * 0.06 + h11(c)), 4.0);
  float alto = smoothstep(1.0, 0.8, vUV.y) * smoothstep(0.0, 0.04, vUV.y);
  float k = gly * (0.08 + 1.1 * cola) * alto;
  vec3 col = mix(vec3(0.25, 0.55, 1.0), vec3(0.85, 0.95, 1.0), cola * 0.5) * k * (0.65 + 0.6 * uEn + uOjo * 1.5);
  gl_FragColor = vec4(col, 1.0);
}`
const FS_PILAR = `precision highp float;
varying vec2 vUV; varying vec3 vP; uniform float uT; uniform float uEn; uniform float uOjo; uniform float uGolpe;
${RUIDO}
void main() {
  float h = vUV.y; float bri = 1.0 - abs(vUV.x * 2.0 - 1.0);
  float n = fbm(vec2(vUV.x * 14.0, h * 3.0 - uT * 0.8));
  float k = pow(1.0 - h, 1.6) * (0.4 + 0.6 * n) * (0.18 + uEn * 0.5 + uGolpe * 0.4 + uOjo * 2.4);
  gl_FragColor = vec4(vec3(0.45, 0.7, 1.0) * k, 1.0);
}`

// ---------------- sonido: tanpura (Sa, Pa, Sa) y damaru ----------------
function crearSonido() {
  let ctx: AudioContext | null = null, master: GainNode | null = null, ruido: AudioBuffer | null = null
  const activar = () => {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
      ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.5; lp.connect(master)
      const sh = ctx.createWaveShaper(); const curva = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curva[i] = Math.tanh(2.2 * x) } sh.curve = curva; sh.connect(lp)
      for (const [f, g] of [[65.41, 0.05], [98.0, 0.035], [130.81, 0.03], [65.41 * 0.5, 0.04]] as const) {   // Sa, Pa, Sa' y el bajo
        for (const det of [-0.6, 0.6]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f + det * 0.08; const gn = ctx.createGain(); gn.gain.value = g * 0.5
          const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.1; const lg = ctx.createGain(); lg.gain.value = g * 0.4
          lfo.connect(lg); lg.connect(gn.gain); lfo.start(); o.connect(gn); gn.connect(sh); o.start()
        }
      }
    }
    void ctx.resume(); master!.gain.setTargetAtTime(0.5, ctx.currentTime, 0.6)
  }
  const apagar = () => { if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.25) }
  const parche = (t: number, f0: number, k: number) => {
    if (!ctx || !master || !ruido) return
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.5, t + 0.18)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.35)
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), gs = ctx.createGain()
    s.buffer = ruido; bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.4
    gs.gain.setValueAtTime(0.25 * k, t); gs.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
    s.connect(bp); bp.connect(gs); gs.connect(master); s.start(t, Math.random()); s.stop(t + 0.08)
  }
  const damaru = (en: number) => {                      // las cuentas golpean un parche y el otro
    if (!ctx) return
    const t = ctx.currentTime + 0.01
    parche(t, 210, 1); parche(t + 0.075, 260, 0.7); if (en > 0.45) parche(t + 0.15, 230, 0.55)
  }
  const ojo = () => {
    if (!ctx || !master || !ruido) return
    const t = ctx.currentTime
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 2.5)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.7, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2); o.connect(g); g.connect(master); o.start(t); o.stop(t + 3.3)
    for (const f of [880, 1318.5, 1760]) {
      const c = ctx.createOscillator(), gc = ctx.createGain(); c.type = 'sine'; c.frequency.value = f
      gc.gain.setValueAtTime(0.0001, t); gc.gain.linearRampToValueAtTime(0.06, t + 0.4); gc.gain.exponentialRampToValueAtTime(0.0001, t + 6); c.connect(gc); gc.connect(master); c.start(t); c.stop(t + 6.2)
    }
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), gs = ctx.createGain()
    s.buffer = ruido; s.loop = true; hp.type = 'bandpass'; hp.frequency.setValueAtTime(300, t); hp.frequency.exponentialRampToValueAtTime(5000, t + 2.0); hp.Q.value = 2
    gs.gain.setValueAtTime(0.0001, t); gs.gain.linearRampToValueAtTime(0.18, t + 1.6); gs.gain.exponentialRampToValueAtTime(0.0001, t + 3.5)
    s.connect(hp); hp.connect(gs); gs.connect(master); s.start(t); s.stop(t + 3.6)
  }
  const cerrar = () => { void ctx?.close(); ctx = null }
  return { activar, apagar, damaru, ojo, cerrar }
}

export default function ShivaWired({ config }: { config: ShivaConfig }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const flashRef = useRef<HTMLDivElement>(null)
  const barraRef = useRef<HTMLDivElement>(null)
  const aunRef = useRef<HTMLDivElement>(null)
  const sonidoRef = useRef<ReturnType<typeof crearSonido> | null>(null)
  const [fase, setFase] = useState<'carga' | 'listo' | 'error'>('carga')
  const [conSonido, setConSonido] = useState(false)
  const [tactil, setTactil] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current, box = boxRef.current
    if (!canvas || !box) return
    let disposed = false
    let cleanup = () => {}
    sonidoRef.current = crearSonido()
    const son = () => sonidoRef.current

    const init = async () => {
      const B = await import('@babylonjs/core')
      if (disposed) return
      type Malla = InstanceType<typeof B.Mesh>
      let engine: InstanceType<typeof B.Engine>
      try { engine = new B.Engine(canvas, true, { stencil: true, powerPreference: 'high-performance' }, false) } catch { setFase('error'); return }
      cleanup = () => engine.dispose()
      const movil = window.matchMedia('(hover: none)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
      let escala = 1 / Math.min(window.devicePixelRatio || 1, movil ? 1.25 : 1.75)
      engine.setHardwareScalingLevel(escala)
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const scene = new B.Scene(engine)
      const NIEBLA = new B.Color3(0.055, 0.003, 0.006)
      scene.clearColor = new B.Color4(0, 0, 0, 1)
      scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogDensity = 0.0028; scene.fogColor = NIEBLA

      const [partes, man] = await Promise.all([bajar(`${config.base}.bin.gz`).then(parseNPX2), fetch(`${config.base}.json`).then((r) => r.json())]).catch(() => [null, null])
      if (!partes || !man || disposed) { if (!disposed) setFase('error'); engine.dispose(); return }
      const AC: number[] = man.anillo.centro, RA: number = man.anillo.radio, A0: number = man.anillo.a0
      const ARO = new B.Vector3(AC[0], AC[2], AC[1])                                   // Blender → Babylon (x, z, y)
      const radial = (a: number) => new B.Vector3(Math.sin(a), -Math.cos(a), 0)

      const st = { t: 0, en: 0, golpe: 0, ojo: 0, ojoObj: 0, hasta: -100, abierta: false, sostenido: false, tecla: false, ultimo: -100, ondas: [] as number[][], quieto: 0, apretado: -1, movido: false, px: 0, py: 0 }
      const unis: { set: (m: InstanceType<typeof B.ShaderMaterial>) => void }[] = []
      const mats: InstanceType<typeof B.ShaderMaterial>[] = []
      const shader = (nombre: string, vs: string, fs: string, attrs: string[], unif: string[], defines: string[] = [], samplers: string[] = []) => {
        const m = new B.ShaderMaterial(nombre, scene, { vertexSource: vs, fragmentSource: fs }, { attributes: attrs, uniforms: ['world', 'viewProjection', 'uT', 'uEn', 'uGolpe', 'uOjo', 'uCam', ...unif], defines, samplers })
        mats.push(m); return m
      }
      const matE = (nombre: string, k: number, defs: string[] = []) => {
        const m = shader(nombre, VS_E, FS_E, ['position', 'normal', 'color', 'emis', 'mr', ...(defs.includes('#define FASE') ? ['fase'] : [])], ['uAro', 'uR', 'uNiebla', 'uDens', 'uK'], defs)
        m.setVector3('uAro', ARO); m.setFloat('uR', RA); m.setColor3('uNiebla', NIEBLA); m.setFloat('uDens', scene.fogDensity); m.setFloat('uK', k); m.backFaceCulling = false
        return m
      }
      const malla = (nombre: string, p: Parte, mat: InstanceType<typeof B.ShaderMaterial>) => {
        const m = new B.Mesh(nombre, scene); const vd = new B.VertexData()
        vd.positions = p.P; vd.indices = p.I; const N = new Float32Array(p.P.length); B.VertexData.ComputeNormals(p.P, p.I, N); vd.normals = N; vd.colors = p.C
        vd.applyToMesh(m, false); m.setVerticesData('emis', p.E, false, 1); m.setVerticesData('mr', p.MR ?? new Float32Array(p.E.length * 2), false, 2)
        if (p.F) m.setVerticesData('fase', p.F, false, 1)
        m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = nombre.startsWith('kailash'); return m
      }
      const M = {
        base: matE('base', 6), pulso: matE('pulso', 7, ['#define FASE', '#define PULSO']), giro: matE('giro', 7, ['#define FASE', '#define GIRO']),
        flujo: matE('flujo', 4, ['#define FASE', '#define FLUJO']), chispa: matE('chispa', 8, ['#define FASE', '#define CHISPA']), llamas: matE('llamas', 2.3, ['#define FASE', '#define LLAMAS']),
      }
      M.flujo.setFloat('uDens', 0.0019)                                               // el Kailash se ve a través de menos niebla
      const espejo: Malla[] = []
      const reliquias: Record<string, Malla> = {}
      for (const [nombre, p] of partes) {
        const base = nombre.split('#')[0]
        const mat = base === 'surcos' ? M.giro : base === 'trazas' || base === 'loto' ? M.pulso : base === 'kailash' ? M.flujo
          : base === 'lamparas' ? M.chispa : base === 'llamas' ? M.llamas : M.base
        const m = malla(nombre, p, mat)
        if (base.startsWith('r_')) reliquias[base] = m
        espejo.push(m)
      }

      // ---------- fuego vivo del arco ----------
      const fuego = (() => {
        const nA = 260, nR = 6, P: number[] = [], U: number[] = [], I: number[] = []
        for (let i = 0; i <= nA; i++) {
          const a = A0 + (i / nA) * (2 * Math.PI - 2 * A0)
          for (let j = 0; j <= nR; j++) {
            const r = RA + 0.12 + (j / nR) * 2.6, d = radial(a)
            P.push(ARO.x + d.x * r, ARO.y + d.y * r, ARO.z + 0.06); U.push(i / nA, j / nR)
          }
        }
        for (let i = 0; i < nA; i++) for (let j = 0; j < nR; j++) { const a = i * (nR + 1) + j, b = a + nR + 1; I.push(a, b, a + 1, a + 1, b, b + 1) }
        const m = new B.Mesh('fuego', scene); const vd = new B.VertexData(); vd.positions = P; vd.uvs = U; vd.indices = I; vd.applyToMesh(m)
        const mt = shader('fuego', VS_UV, FS_FUEGO, ['position', 'uv'], []); mt.alphaMode = B.Engine.ALPHA_ADD; mt.needAlphaBlending = () => true; mt.disableDepthWrite = true; mt.backFaceCulling = false
        m.material = mt; m.isPickable = false; return m
      })()
      espejo.push(fuego)

      // ---------- cielo ----------
      const cielo = B.MeshBuilder.CreateSphere('cielo', { diameter: 3000, segments: 32, sideOrientation: B.Mesh.BACKSIDE }, scene)
      const mCielo = shader('cielo', VS_CIELO, FS_CIELO, ['position'], ['uLuna', 'uOjoDir'])
      mCielo.setVector3('uLuna', new B.Vector3(240, 330, 900).normalize()); mCielo.setVector3('uOjoDir', new B.Vector3(0, 274, 1000).normalize()); mCielo.disableDepthWrite = true; mCielo.backFaceCulling = false
      cielo.material = mCielo; cielo.infiniteDistance = true; cielo.isPickable = false; cielo.renderingGroupId = 0
      espejo.push(cielo)

      // ---------- postes de luz de la Wired y sus cables ----------
      const mPoste = new B.StandardMaterial('poste', scene); mPoste.diffuseColor = new B.Color3(0.01, 0.006, 0.006); mPoste.specularColor = new B.Color3(0.05, 0.02, 0.02); mPoste.emissiveColor = new B.Color3(0, 0, 0)
      const piezas: Malla[] = []
      const tubos: Malla[] = []
      for (const [fila, [x0, dx]] of ([[-17, -0.05], [16, 0.04], [-34, -0.18]] as const).entries()) {
        let prev: InstanceType<typeof B.Vector3>[] | null = null
        for (let i = 0; i < 14; i++) {
          const z = 14 + i * 30, x = x0 + dx * (z - 14) * 3, h = 13 + 2 * Math.sin(i * 1.3 + fila)
          const pole = B.MeshBuilder.CreateCylinder('p', { height: h, diameterTop: 0.24, diameterBottom: 0.34, tessellation: 6 }, scene); pole.position.set(x, h / 2, z); piezas.push(pole)
          const tops: InstanceType<typeof B.Vector3>[] = []
          for (const [w, yy] of [[3.2, h - 0.6], [2.4, h - 1.6]] as const) {
            const c = B.MeshBuilder.CreateBox('c', { width: w, height: 0.14, depth: 0.14 }, scene); c.position.set(x, yy, z); piezas.push(c)
            for (const xx of [x - w / 2 + 0.2, x + w / 2 - 0.2, x]) { tops.push(new B.Vector3(xx, yy + 0.14, z)); const ins = B.MeshBuilder.CreateCylinder('i', { height: 0.22, diameter: 0.09, tessellation: 6 }, scene); ins.position.set(xx, yy + 0.1, z); piezas.push(ins) }
          }
          if (prev) for (let k = 0; k < tops.length; k++) {
            const a = prev[k], b = tops[k], path: InstanceType<typeof B.Vector3>[] = []
            for (let s = 0; s <= 16; s++) { const t = s / 16; path.push(B.Vector3.Lerp(a, b, t).subtract(new B.Vector3(0, 2.4 * 4 * t * (1 - t), 0))) }
            tubos.push(B.MeshBuilder.CreateTube('w', { path, radius: 0.025, tessellation: 3 }, scene))
          }
          prev = tops
        }
      }
      const postes = B.Mesh.MergeMeshes(piezas, true, true)!; postes.material = mPoste; postes.isPickable = false
      const cables = B.Mesh.MergeMeshes(tubos, true, true)!; cables.material = mPoste; cables.isPickable = false
      espejo.push(postes, cables)

      // ---------- el mar espejo y su retícula ----------
      const tam = movil ? 512 : 1024
      const mirror = new B.MirrorTexture('espejo', tam, scene, true); mirror.mirrorPlane = new B.Plane(0, -1, 0, 0); mirror.level = 0.85
      mirror.renderList = espejo
      const mar = B.MeshBuilder.CreateGround('mar', { width: 3000, height: 3000 }, scene); mar.position.z = 600
      const mMar = new B.StandardMaterial('mar', scene); mMar.diffuseColor = new B.Color3(0, 0, 0); mMar.specularColor = new B.Color3(0, 0, 0); mMar.reflectionTexture = mirror
      mMar.reflectionFresnelParameters = new B.FresnelParameters(); mMar.reflectionFresnelParameters.leftColor = B.Color3.White(); mMar.reflectionFresnelParameters.rightColor = new B.Color3(0.35, 0.35, 0.35); mMar.reflectionFresnelParameters.bias = 0.1; mMar.reflectionFresnelParameters.power = 1.6
      mar.material = mMar; mar.isPickable = true
      const red = B.MeshBuilder.CreateGround('red', { width: 700, height: 700, subdivisions: 1 }, scene); red.position.set(0, 0.02, 200)
      const mRed = shader('red', VS_UV, FS_MAR, ['position', 'uv'], ['uOndas']); mRed.alphaMode = B.Engine.ALPHA_ADD; mRed.needAlphaBlending = () => true; mRed.disableDepthWrite = true
      red.material = mRed; red.isPickable = false

      // ---------- el Ganges y la columna del que no está ----------
      const glifos = new B.DynamicTexture('glifos', 512, scene, true)
      {
        const g = glifos.getContext() as CanvasRenderingContext2D; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
        // cifras, signos y consonantes de शिव गङ्गा कैलास नटराज; los que la fuente del equipo no tiene (cajita vacía) se descartan
        const prueba = document.createElement('canvas'); prueba.width = prueba.height = 48; const gp = prueba.getContext('2d', { willReadFrequently: true })!
        const firma = (ch: string) => { gp.clearRect(0, 0, 48, 48); gp.font = 'bold 36px monospace'; gp.fillStyle = '#fff'; gp.fillText(ch, 6, 38); const d = gp.getImageData(0, 0, 48, 48).data; let h = 0; for (let i = 3; i < d.length; i += 4) h = (h * 31 + d[i]) | 0; return h }
        const tofu = new Set([firma('\uE000'), firma('\uFFFF')])
        const lista = Array.from('0123456789ABCDEF∴∵⊕◇△▽शवगङकलसनटरजडम').filter((ch) => /[0-9A-F]/.test(ch) || !tofu.has(firma(ch)))
        for (let k = 0; k < 64; k++) { g.font = `bold ${k % 3 === 0 ? 46 : 40}px monospace`; g.fillText(lista[k % lista.length], (k % 8) * 64 + 32, Math.floor(k / 8) * 64 + 34) }
        glifos.update()
      }
      const altoG = ARO.y + RA - 0.75 - 1.3                                               // cae del emblema de la cima al disco
      const ganga = B.MeshBuilder.CreateCylinder('ganga', { height: altoG, diameter: 0.34, tessellation: 24, cap: B.Mesh.NO_CAP }, scene); ganga.position.set(0, 1.3 + altoG / 2, 0)
      const mGanga = shader('ganga', VS_UV, FS_GANGA, ['position', 'uv'], [], [], ['uGlifos']); mGanga.setTexture('uGlifos', glifos)
      mGanga.alphaMode = B.Engine.ALPHA_ADD; mGanga.needAlphaBlending = () => true; mGanga.disableDepthWrite = true; mGanga.backFaceCulling = false
      ganga.material = mGanga; ganga.isPickable = false
      const pilar = B.MeshBuilder.CreateCylinder('pilar', { height: 3.4, diameter: 1.7, tessellation: 40, cap: B.Mesh.NO_CAP }, scene); pilar.position.set(0, 1.3 + 1.7, 0)
      const mPilar = shader('pilar', VS_UV, FS_PILAR, ['position', 'uv'], []); mPilar.alphaMode = B.Engine.ALPHA_ADD; mPilar.needAlphaBlending = () => true; mPilar.disableDepthWrite = true; mPilar.backFaceCulling = false
      pilar.material = mPilar; pilar.isPickable = false
      espejo.push(ganga, pilar)

      // ---------- las reliquias en su órbita ----------
      const ORB: [string, number, number, number][] = [['r_damaru', 0.0, 4.6, 1.9], ['r_agni', 1.05, 5.7, 1.9], ['r_trishula', 2.1, 3.4, 1.8], ['r_chandra', 3.14, 6.4, 2.0], ['r_naga', 4.2, 3.9, 1.9], ['r_mala', 5.25, 5.1, 1.8]]
      const nodos = ORB.map(([n, a, h, s]) => {
        const nodo = new B.TransformNode(n, scene); const m = reliquias[n]
        if (m) { m.parent = nodo; m.scaling.setAll(s) }
        if (n === 'r_agni' && reliquias['r_agni_llama']) { reliquias['r_agni_llama'].parent = nodo; reliquias['r_agni_llama'].scaling.setAll(s) }
        return { nodo, a, h, s, m }
      })

      // ---------- partículas: ceniza, chispas del arco, rocío del Ganges ----------
      const punto = new B.DynamicTexture('punto', 64, scene, false); const g2 = punto.getContext() as CanvasRenderingContext2D
      const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
      g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); punto.update(); punto.hasAlpha = true
      const ceniza = new B.ParticleSystem('ceniza', movil ? 500 : 1400, scene); ceniza.particleTexture = punto
      const cj = new B.BoxParticleEmitter(); cj.minEmitBox = new B.Vector3(-40, 2, -20); cj.maxEmitBox = new B.Vector3(40, 34, 60); cj.direction1 = new B.Vector3(-0.3, -1, -0.1); cj.direction2 = new B.Vector3(0.3, -0.6, 0.1)
      ceniza.particleEmitterType = cj; ceniza.emitter = B.Vector3.Zero()
      ceniza.color1 = new B.Color4(0.8, 0.78, 0.75, 0.5); ceniza.color2 = new B.Color4(1, 0.6, 0.55, 0.35); ceniza.colorDead = new B.Color4(0.4, 0.1, 0.1, 0)
      ceniza.minSize = 0.04; ceniza.maxSize = 0.14; ceniza.minLifeTime = 8; ceniza.maxLifeTime = 16; ceniza.emitRate = movil ? 40 : 110; ceniza.minEmitPower = 0.3; ceniza.maxEmitPower = 0.8
      ceniza.blendMode = B.ParticleSystem.BLENDMODE_ADD; ceniza.preWarmCycles = 120; ceniza.preWarmStepOffset = 8; ceniza.start()
      const chispas = new B.ParticleSystem('chispas', movil ? 260 : 700, scene); chispas.particleTexture = punto; chispas.emitter = B.Vector3.Zero()
      chispas.startPositionFunction = (_w, pos) => { const a = A0 + Math.random() * (2 * Math.PI - 2 * A0), d = radial(a), r = RA + 0.4 + Math.random() * 1.4; pos.set(ARO.x + d.x * r, ARO.y + d.y * r, ARO.z + (Math.random() - 0.5) * 0.4) }
      chispas.startDirectionFunction = (_w, dir, part) => { const d = part ? part.position.subtract(ARO).normalize() : B.Vector3.Up(); dir.set(d.x * 1.2 + (Math.random() - 0.5) * 0.6, d.y * 1.2 + 0.9, (Math.random() - 0.5) * 0.6) }
      chispas.color1 = new B.Color4(1, 0.55, 0.15, 1); chispas.color2 = new B.Color4(1, 0.3, 0.05, 1); chispas.colorDead = new B.Color4(0.6, 0.05, 0, 0)
      chispas.minSize = 0.03; chispas.maxSize = 0.09; chispas.minLifeTime = 0.6; chispas.maxLifeTime = 1.8; chispas.emitRate = movil ? 60 : 160; chispas.minEmitPower = 0.6; chispas.maxEmitPower = 1.6
      chispas.gravity = new B.Vector3(0, 0.6, 0); chispas.blendMode = B.ParticleSystem.BLENDMODE_ADD; chispas.start()
      const rocio = new B.ParticleSystem('rocio', movil ? 150 : 380, scene); rocio.particleTexture = punto; rocio.emitter = new B.Vector3(0, 1.32, 0)
      const re = new B.CylinderParticleEmitter(0.25, 0.02, 1, 0); rocio.particleEmitterType = re
      rocio.color1 = new B.Color4(0.5, 0.8, 1, 1); rocio.color2 = new B.Color4(0.9, 0.95, 1, 0.8); rocio.colorDead = new B.Color4(0.1, 0.2, 0.6, 0)
      rocio.minSize = 0.02; rocio.maxSize = 0.06; rocio.minLifeTime = 0.5; rocio.maxLifeTime = 1.4; rocio.emitRate = movil ? 50 : 130; rocio.minEmitPower = 0.6; rocio.maxEmitPower = 1.8
      rocio.gravity = new B.Vector3(0, -2.2, 0); rocio.blendMode = B.ParticleSystem.BLENDMODE_ADD; rocio.start()

      // ---------- cámara, posproceso y rayos del ojo ----------
      const cam = new B.ArcRotateCamera('cam', -Math.PI / 2, 1.655, 24.9, new B.Vector3(0, 6.6, 0.8), scene)
      cam.fov = 0.75; cam.minZ = 0.1; cam.maxZ = 4000
      cam.lowerAlphaLimit = -Math.PI / 2 - 0.85; cam.upperAlphaLimit = -Math.PI / 2 + 0.85; cam.lowerBetaLimit = 1.3; cam.upperBetaLimit = 1.72
      cam.lowerRadiusLimit = 13; cam.upperRadiusLimit = 34; cam.wheelPrecision = 40; cam.panningSensibility = 0; cam.angularSensibilityX = 2600; cam.angularSensibilityY = 3200; cam.inertia = 0.88
      cam.attachControl(canvas, true)
      // en un teléfono vertical el arco no entra con el mismo encuadre: más campo y más distancia
      let kV = 0
      const encuadre = (inicial: boolean) => {
        const k = kV = clamp(1 - engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()), 0, 0.6)
        cam.fov = 0.75 + k * 0.42; cam.upperRadiusLimit = 34 + k * 20
        if (inicial) cam.radius = 24.9 + k * 20
      }
      encuadre(true)
      const ALFA0 = cam.alpha, BETA0 = cam.beta
      const ip = scene.imageProcessingConfiguration
      ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.25; ip.contrast = 1.25
      ip.vignetteEnabled = true; ip.vignetteWeight = 3.2; ip.vignetteColor = new B.Color4(0.05, 0, 0, 0)
      const pp = new B.DefaultRenderingPipeline('pp', true, scene, [cam])
      pp.samples = movil ? 1 : 4; pp.fxaaEnabled = movil
      pp.bloomEnabled = true; pp.bloomThreshold = 0.75; pp.bloomWeight = 0.6; pp.bloomKernel = movil ? 48 : 96; pp.bloomScale = 0.5
      pp.grainEnabled = true; pp.grain.intensity = 9; pp.grain.animated = true
      pp.chromaticAberrationEnabled = !quieto; pp.chromaticAberration.aberrationAmount = 5; pp.chromaticAberration.radialIntensity = 1.2
      let vls: InstanceType<typeof B.VolumetricLightScatteringPostProcess> | null = null
      if (!movil) {
        vls = new B.VolumetricLightScatteringPostProcess('rayos', 1.0, cam, undefined, 70, B.Texture.BILINEAR_SAMPLINGMODE, engine, false)
        vls.exposure = 0.12; vls.decay = 0.965; vls.weight = 0.6; vls.density = 0.92
        const sm = vls.mesh.material as InstanceType<typeof B.StandardMaterial>; sm.diffuseTexture = punto; sm.emissiveColor = new B.Color3(0.6, 0.8, 1.0); sm.opacityTexture = punto
        vls.mesh.scaling.setAll(60); vls.mesh.billboardMode = B.Mesh.BILLBOARDMODE_ALL
      }
      const OJO_DIR = new B.Vector3(0, 274, 1000).normalize()                          // entre la cima del arco y el Kailash

      // ---------- interacción: el damaru y el tercer ojo ----------
      const golpe = (fuerte = 1) => {
        st.en = Math.min(1, st.en + 0.11 * fuerte); st.golpe = 1; st.ultimo = st.t; st.quieto = 0
        st.ondas.push([0, 0, st.t, st.en]); if (st.ondas.length > 8) st.ondas.shift()
        son()?.damaru(st.en)
        if (st.en >= 1 && !st.abierta) abrir()
      }
      const abrir = () => {
        st.hasta = st.t + 5.5; st.abierta = true; son()?.ojo()
        if (flashRef.current) { flashRef.current.style.transition = 'none'; flashRef.current.style.opacity = '0.85'; requestAnimationFrame(() => { if (flashRef.current) { flashRef.current.style.transition = 'opacity 2.4s ease'; flashRef.current.style.opacity = '0' } }) }
        if (aunRef.current) { aunRef.current.style.transition = 'opacity 0.6s ease'; aunRef.current.style.opacity = '1'; setTimeout(() => { if (aunRef.current) { aunRef.current.style.transition = 'opacity 2.5s ease'; aunRef.current.style.opacity = '0' } }, 3200) }
        st.ondas.push([0, 0, st.t, 1.4]); if (st.ondas.length > 8) st.ondas.shift()
      }
      let largo = 0
      const onDown = (e: PointerEvent) => {
        st.apretado = st.t; st.movido = false; st.px = e.clientX; st.py = e.clientY; st.quieto = 0
        clearTimeout(largo); largo = window.setTimeout(() => { if (st.apretado >= 0 && !st.movido) { st.sostenido = true; son()?.ojo() } }, 650)
      }
      const onMove = (e: PointerEvent) => { if (st.apretado >= 0 && Math.hypot(e.clientX - st.px, e.clientY - st.py) > 7) st.movido = true; st.quieto = 0 }
      const onUp = () => {
        clearTimeout(largo)
        if (st.apretado >= 0) {
          const dur = st.t - st.apretado
          if (!st.movido && dur < 0.5) golpe()
        }
        st.apretado = -1; st.sostenido = false
      }
      const onKey = (e: KeyboardEvent) => {
        if (e.key === ' ' || e.key === 'Enter') { golpe(); e.preventDefault() }
        else if (e.key === 'o' || e.key === 'O' || e.key === 'e' || e.key === 'E') { st.tecla = !st.tecla; if (st.tecla) son()?.ojo() }
      }
      canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); canvas.addEventListener('keydown', onKey)

      // ---------- cada cuadro ----------
      const ondas = new Float32Array(32)
      const quality = { fps: [] as number[], lista: false }
      scene.registerBeforeRender(() => {
        const dt = Math.min(engine.getDeltaTime() / 1000, 0.1); st.t += dt; st.quieto += dt
        st.en = Math.max(0, st.en - dt * 0.05); st.golpe *= Math.exp(-dt * 3.2)
        if (st.abierta && st.t > st.hasta) { st.abierta = false; st.en = 0.35 }
        st.ojoObj = st.abierta || st.sostenido || st.tecla ? 1 : 0
        st.ojo += (st.ojoObj - st.ojo) * (1 - Math.exp(-dt * (st.ojoObj > st.ojo ? 1.4 : 0.8)))
        for (let i = 0; i < 8; i++) { const o = st.ondas[i]; if (o) { ondas[4 * i] = o[0]; ondas[4 * i + 1] = o[1]; ondas[4 * i + 2] = o[2]; ondas[4 * i + 3] = o[3] } else { ondas[4 * i + 2] = -100 } }
        for (const m of mats) { m.setFloat('uT', st.t); m.setFloat('uEn', st.en); m.setFloat('uGolpe', st.golpe); m.setFloat('uOjo', st.ojo); m.setVector3('uCam', cam.position) }
        mRed.setArray4('uOndas', Array.from(ondas))
        // reliquias: orbitan, suben y bajan, giran sobre sí; la velocidad crece con la danza
        for (const [i, r] of nodos.entries()) {
          const a = r.a + st.t * (0.07 + 0.25 * st.en) + (quieto ? 0 : 0)
          r.nodo.position.set(3.4 * Math.cos(a), r.h + 0.25 * Math.sin(st.t * 0.7 + i * 1.3), 3.4 * Math.sin(a))
          r.nodo.rotation.set(0.25 * Math.sin(st.t * 0.4 + i), -a + st.t * 0.3, 0.15 * Math.cos(st.t * 0.5 + i))
        }
        const ll = reliquias['r_agni_llama']; if (ll) { const k = 1.9 * (1 + 0.12 * Math.sin(st.t * 17) * Math.sin(st.t * 7.1)); ll.scaling.set(1.9, k * (1 + st.en * 0.3), 1.9) }
        chispas.emitRate = (movil ? 60 : 160) * (1 + st.en * 2 + st.golpe * 3); rocio.emitRate = (movil ? 50 : 130) * (1 + st.en + st.ojo * 2)
        // cámara: deriva sola si nadie la toca, sacudida del golpe
        if (!quieto && st.quieto > 4 && st.apretado < 0) { cam.alpha += ((ALFA0 + 0.07 * (1 - kV) * Math.sin(st.t * 0.07)) - cam.alpha) * dt * 0.4; cam.beta += ((BETA0 + 0.03 * Math.sin(st.t * 0.11)) - cam.beta) * dt * 0.4 }
        const sac = quieto ? 0 : st.golpe * 0.06
        cam.target.set((Math.random() - 0.5) * sac, 6.6 + (Math.random() - 0.5) * sac, 0.8)
        if (vls) { vls.mesh.position.copyFrom(cam.position.add(OJO_DIR.scale(900))); vls.exposure = 0.06 + 0.5 * st.ojo + 0.05 * st.en; vls.mesh.scaling.setAll(40 + 120 * st.ojo) }
        if (barraRef.current) barraRef.current.style.transform = `scaleX(${st.en.toFixed(3)})`
        // calidad que se adapta
        if (!quality.lista && st.t > 1.5) {
          quality.fps.push(engine.getFps())
          if (st.t > 5.5) {
            quality.lista = true; const prom = quality.fps.reduce((a, b) => a + b, 0) / quality.fps.length
            if (prom < 32) { escala *= 1.35; engine.setHardwareScalingLevel(escala); pp.chromaticAberrationEnabled = false; pp.grainEnabled = false; ceniza.emitRate *= 0.5 }
            if (prom < 22) { if (vls) { vls.dispose(cam); vls = null } mirror.resize(256); pp.bloomKernel = 48 }
          }
        }
      })

      let visible = true, corriendo = false
      const loop = () => scene.render()
      const arrancar = () => { if (!corriendo && visible && !document.hidden) { engine.runRenderLoop(loop); corriendo = true } }
      const parar = () => { if (corriendo) { engine.stopRenderLoop(loop); corriendo = false } }
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) arrancar(); else parar() }, { threshold: 0.02 })
      io.observe(box)
      const onVis = () => { if (document.hidden) parar(); else arrancar() }
      document.addEventListener('visibilitychange', onVis)
      const ro = new ResizeObserver(() => { engine.resize(); encuadre(false) }); ro.observe(box)
      cleanup = () => {
        canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); canvas.removeEventListener('keydown', onKey); clearTimeout(largo)
        document.removeEventListener('visibilitychange', onVis); io.disconnect(); ro.disconnect(); engine.dispose()
      }
      await scene.whenReadyAsync()
      if (disposed) return
      setTactil(movil)
      setFase('listo')
      arrancar()
    }

    init().catch(() => { if (!disposed) setFase('error') })
    return () => { disposed = true; cleanup(); sonidoRef.current?.cerrar(); sonidoRef.current = null }
  }, [config])

  const alternarSonido = () => {
    const s = sonidoRef.current; if (!s) return
    if (conSonido) s.apagar(); else s.activar()
    setConSonido(!conSonido)
  }

  const mono = "'Space Mono', monospace"
  return (
    <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100svh', minHeight: 560, overflow: 'hidden', background: '#050001' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={config.poster} alt={fase === 'error' ? 'El escenario de Shiva en la Wired: un arco de fuego trenzado con cables sobre un altar de loto vacío, el Kailash al fondo y un mar espejo bajo un cielo rojo' : ''} aria-hidden={fase !== 'error'}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: fase === 'listo' ? 0 : 1, transition: 'opacity 1400ms ease', pointerEvents: 'none', zIndex: 1 }} />
      <canvas ref={canvasRef} role="img" tabIndex={0}
        aria-label="El escenario de Shiva en la Wired, todavía vacío: un arco de fuego sobre un altar de loto, el Kailash, un mar espejo y un cielo rojo con un tercer ojo cerrado. Hacé clic (o Espacio) para tocar el damaru; mantené apretado (o la tecla O) para abrir el tercer ojo; arrastrá para girar."
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', outline: 'none', cursor: 'crosshair', opacity: fase === 'listo' ? 1 : 0, transition: 'opacity 1400ms ease' }} />
      <div ref={flashRef} aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', opacity: 0, mixBlendMode: 'screen', background: 'radial-gradient(circle at 50% 30%, rgba(190,220,255,0.9), rgba(60,90,200,0.25) 45%, rgba(0,0,0,0) 75%)' }} />
      <div aria-hidden style={{ position: 'absolute', left: 24, top: 92, zIndex: 3, pointerEvents: 'none', fontFamily: mono, color: '#ffd8d0' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: '#ff5a4a99' }}>LAYER 00 · ESCENARIO</div>
        <div style={{ fontSize: 'clamp(30px, 6vw, 58px)', letterSpacing: 14, lineHeight: 1.05, margin: '6px 0 4px', textShadow: '0 0 18px rgba(255,80,40,0.45)' }}>SHIVA</div>
        <div style={{ fontSize: 12, letterSpacing: 8, color: '#9fc8ff' }}>{'// WIRED'}</div>
        {fase === 'listo' && tactil && <div style={{ fontSize: 9.5, letterSpacing: 2.5, color: '#ffc8b8aa', marginTop: 14, lineHeight: 1.7 }}>TOCÁ: DAMARU<br />MANTENÉ: TERCER OJO</div>}
      </div>
      <div ref={aunRef} aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: '42%', zIndex: 3, pointerEvents: 'none', textAlign: 'center', opacity: 0, fontFamily: mono, fontSize: 'clamp(18px, 3.2vw, 30px)', letterSpacing: 22, color: '#e8f2ff', textShadow: '0 0 24px rgba(140,190,255,0.9)' }}>AÚN NO</div>
      {fase === 'listo' && (
        <>
          <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 150, zIndex: 2, pointerEvents: 'none', background: 'linear-gradient(to top, rgba(5,0,1,0.78), rgba(5,0,1,0))' }} />
          <div aria-hidden style={{ position: 'absolute', left: '50%', bottom: 22, transform: 'translateX(-50%)', zIndex: 3, pointerEvents: 'none', textAlign: 'center', fontFamily: mono }}>
            <div style={{ width: 220, height: 2, background: '#ffffff14', margin: '0 auto 10px', overflow: 'hidden' }}>
              <div ref={barraRef} style={{ width: '100%', height: '100%', background: 'linear-gradient(90deg,#ff3a1a,#ffb060,#bfe0ff)', transformOrigin: 'left', transform: 'scaleX(0)' }} />
            </div>
            {!tactil && <div style={{ fontSize: 10.5, letterSpacing: 3, color: '#ffc8b8aa', whiteSpace: 'nowrap' }}>CLIC: DAMARU · MANTENÉ: TERCER OJO · ARRASTRÁ: GIRAR</div>}
          </div>
          <button type="button" onClick={alternarSonido} aria-pressed={conSonido} aria-label={conSonido ? 'Apagar el sonido del escenario' : 'Encender el sonido del escenario'}
            style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 4, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: '#140203cc', border: `1px solid ${conSonido ? '#ff6a4a' : '#ff6a4a44'}`, color: '#ff8a6a', cursor: 'pointer', padding: 0 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M4 9h4l5-4v14l-5-4H4z" />
              {conSonido ? <><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></> : <path d="M17 9l5 6M22 9l-5 6" />}
            </svg>
          </button>
        </>
      )}
    </div>
  )
}
