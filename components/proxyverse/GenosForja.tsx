'use client'
import { useEffect, useRef, useState } from 'react'
import type { AgentDomainConfig } from './SnakeDomain'

// La Forja de Genos: su perfil entero es su taller. Genos es la última evolución de un cyborg: un cuerpo de luz azul
// con costuras que brillan, una retícula celular bajo la piel y el hexagrama en el ojo y en el núcleo del pecho. Flota
// sobre la cuba de resina, dentro de una merkaba (el hexagrama en 3D), y ya no necesita herramientas: los brazos
// robóticos del taller duermen y él fabrica la materia en el aire. La cintura se le deshace en polvo de luz que cae a la
// cuba. Modelo y taller hechos en Blender (tools/3d/recetas/genos), exportados en 'NPX2' (g6_web.py).
// Interacción: te sigue con la mirada; pasar sobre su cuerpo lo escanea; clic en el vacío fabrica una pieza (la materia
// sube de la cuba y se arma donde apuntaste); clic en una pieza la desarma y él la vuelve a armar; clic sobre él manda
// una onda por la retícula; doble clic (o mantener apretado) le abre el pecho y deja ver el 0.01%: una brasa cálida, lo
// único que no es azul. A veces se ve en varios tiempos a la vez (ecos). Sonido opcional, apagado de inicio.

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

type Parte = { nombre: string; P: Float32Array; C: Float32Array; E: Float32Array; MR?: Float32Array; I: Uint16Array | Uint32Array }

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
    const P = new Float32Array(nv * 3)
    for (let i = 0; i < nv * 3; i++) { const k = i % 3; P[i] = lo[k] + (q[i] / 65535) * (hi[k] - lo[k]) }
    const c8 = new Uint8Array(buf, o, nv * 4); o += nv * 4
    const C = new Float32Array(nv * 4), E = new Float32Array(nv)
    for (let i = 0; i < nv; i++) { C[4 * i] = lin[c8[4 * i]]; C[4 * i + 1] = lin[c8[4 * i + 1]]; C[4 * i + 2] = lin[c8[4 * i + 2]]; C[4 * i + 3] = 1; E[i] = c8[4 * i + 3] / 255 }
    const pt: Parte = { nombre, P, C, E, I: new Uint16Array(0) }
    if (fl & 4) { const m8 = new Uint8Array(buf, o, nv * 4); o += nv * 4; pt.MR = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { pt.MR[2 * i] = m8[4 * i] / 255; pt.MR[2 * i + 1] = m8[4 * i + 1] / 255 } }
    if (fl & 8) { f32(); o += nv * 2; al() }
    if (fl & 16) { pt.I = new Uint32Array(buf.slice(o, o + nt * 12)); o += nt * 12 } else { pt.I = new Uint16Array(buf.slice(o, o + nt * 6)); o += nt * 6; al() }
    for (let t = 0; t < pt.I.length; t += 3) { const k = pt.I[t + 1]; pt.I[t + 1] = pt.I[t + 2]; pt.I[t + 2] = k }   // horario = frente en Babylon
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

// ---------------- sombreadores ----------------
const RUIDO = `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ruido(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`

// la Forja: color por vértice, luz de Genos, de la cuba y de la brasa; el suelo late hacia la cuba; la resina ondula
const VS_F = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute float emis;
uniform mat4 world; uniform mat4 viewProjection; uniform float uT; uniform vec4 uOndas[6];
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE;
float olas(vec2 q) {
  float r = length(q); float h = 0.010 * sin(r * 9.0 - uT * 2.4) * exp(-r * 0.7);
  for (int i = 0; i < 6; i++) { vec4 o = uOndas[i]; float a = uT - o.z; if (o.w <= 0.0 || a < 0.0 || a > 3.0) continue;
    float d = length(q - o.xy); h += o.w * 0.028 * sin(d * 16.0 - a * 10.0) * exp(-d * 1.6) * (1.0 - a / 3.0); }
  return h;
}
void main() {
  vec4 p = world * vec4(position, 1.0); vec3 n = normalize(mat3(world) * normal);
#ifdef RESINA
  float h0 = olas(p.xz); float hx = olas(p.xz + vec2(0.02, 0.0)); float hz = olas(p.xz + vec2(0.0, 0.02));
  p.y += h0; n = normalize(vec3(-(hx - h0) / 0.02, 1.0, -(hz - h0) / 0.02));
#endif
  vPos = p.xyz; vN = n; vC = color.rgb; vE = emis * 4.0;
  gl_Position = viewProjection * p;
}`
const FS_F = `precision highp float;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE;
uniform vec3 uCam; uniform float uT; uniform vec3 uLuzDir; uniform vec3 uNiebla; uniform float uDens;
uniform vec3 uGenos; uniform float uGlowG; uniform vec4 uBrasa; uniform float uEmis; uniform float uMetal; uniform float uPulso; uniform float uK;
void main() {
  vec3 n = normalize(vN); vec3 v = normalize(uCam - vPos);
  if (dot(n, v) < 0.0) n = -n;
  float dist = length(vPos - uCam);
#ifdef LINEA
  vec3 cl = vC * vE * uK * (0.75 + 0.25 * sin(uT * 1.3 + vPos.y * 2.0)) * smoothstep(1.2, 3.8, dist);
  gl_FragColor = vec4(cl * exp(-pow(uDens * dist, 2.0)), 1.0);
  return;
#endif
  vec3 alb = vC * (1.0 - 0.85 * clamp(vE, 0.0, 1.0));
  float dif = max(dot(n, -uLuzDir), 0.0), hemi = 0.5 + 0.5 * n.y;
  vec3 col = alb * (vec3(0.5, 0.65, 1.0) * dif * 0.9 + mix(vec3(0.01, 0.015, 0.03), vec3(0.05, 0.08, 0.15), hemi));
  vec3 lg = uGenos - vPos; float dg = length(lg); lg /= dg;
  col += alb * vec3(0.3, 0.6, 1.0) * uGlowG * max(dot(n, lg), 0.0) * 1.6 / (1.0 + dg * dg * 0.07);
  vec3 lc = vec3(0.0, 0.7, 0.0) - vPos; float dc = length(lc); lc /= dc;
  col += alb * vec3(0.35, 0.42, 1.0) * 1.3 * max(dot(n, lc), 0.0) / (1.0 + dc * dc * 0.22);
  vec3 lb = uBrasa.xyz - vPos; float db = length(lb); lb /= db;
  col += alb * vec3(1.0, 0.45, 0.15) * uBrasa.w * 1.5 * max(dot(n, lb), 0.0) / (1.0 + db * db * 0.5);
  float fr = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 hh = normalize(lg + v);
  col += uMetal * vec3(0.35, 0.6, 1.0) * pow(max(dot(n, hh), 0.0), 70.0) * uGlowG * 1.2 / (1.0 + dg * dg * 0.03);
  col += uMetal * fr * vec3(0.04, 0.08, 0.18);
  float e = vE;
#ifdef SUELO
  float r = length(vPos.xz);
  e *= 0.5 + 0.5 * sin(r * 2.4 + uT * 2.0 * uPulso);
  col += vec3(0.10, 0.26, 0.65) * uGlowG * 0.22 / (1.0 + r * r * 0.3);
#endif
#ifdef RESINA
  float r = length(vPos.xz);
  vec3 hs = normalize(vec3(0.0, 1.0, 0.0) + v);
  col = vC * (0.45 + 0.9 * (1.0 - r / 1.75)) + vec3(0.25, 0.4, 1.0) * fr * 0.7 + vec3(0.5, 0.7, 1.0) * pow(max(dot(n, normalize(lg + v)), 0.0), 90.0) * 1.4;
  col += vec3(1.0, 0.45, 0.15) * uBrasa.w * 0.06 * (1.0 - r / 1.75);
  e = 0.0;
#endif
  col += vC * e * uEmis;
  gl_FragColor = vec4(mix(uNiebla, col, exp(-pow(uDens * dist, 2.0))), 1.0);
}`

// Genos: piel de luz (PIEL; el torso además DISUELVE, los brazos BRAZO), piezas (sin define), ojos (OJO), ecos (PIEL + ECO, aditivo)
const VS_G = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute float emis; attribute vec2 mr;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying vec3 vL;
void main() { vec4 p = world * vec4(position, 1.0); vPos = p.xyz; vN = normalize(mat3(world) * normal); vC = color.rgb; vE = emis * 4.0; vMR = mr; vL = position; gl_Position = viewProjection * p; }`
const FS_G = `precision highp float;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying vec3 vL;
uniform vec3 uCam; uniform float uT; uniform vec3 uLuzDir; uniform vec3 uNiebla; uniform float uDens;
uniform vec4 uScan; uniform vec4 uBrasaL; uniform float uRet; uniform float uEmis; uniform float uRim; uniform float uEco;
uniform float uOnda; uniform vec3 uOndaP; uniform float uOjos; uniform float uArma; uniform float uAparece; uniform vec2 uPulsoB;
${RUIDO}
vec3 hash33(vec3 p) { return vec3(hash3(p), hash3(p + 19.19), hash3(p + 47.47)); }
float celdas(vec3 p) {
  vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)); vec3 r = g + hash33(i + g) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1);
}
void main() {
  float borde = 0.0;
#ifdef DISUELVE
  float nz = ruido(vL * 0.035) * 0.65 + ruido(vL * 0.09) * 0.35;
  float kd = (vL.y + 660.0) / 80.0 + (nz - 0.5) * 1.4;
  if (kd < 0.5) discard;
  borde = 1.0 - smoothstep(0.5, 0.64, kd);
#endif
#ifdef ARMA
  float na = ruido(vL * 0.02 + 3.0);
  float ka = uArma * 1.3 - na;
  if (ka < 0.0) discard;
  borde = max(borde, 1.0 - smoothstep(0.0, 0.08, ka));
#endif
#ifdef FRAG
  float nf = ruido(vL * 22.0);
  if (nf > uAparece * 1.15) discard;
  borde = max(borde, 1.0 - smoothstep(0.0, 0.1, uAparece * 1.15 - nf));
#endif
  vec3 n = normalize(vN); vec3 v = normalize(uCam - vPos);
  float ndv = dot(n, v); if (ndv < 0.0) { n = -n; ndv = -ndv; }
  vec3 l = -uLuzDir; float met = vMR.x, rug = max(vMR.y, 0.1);
  vec3 alb = vC;
  float wrp = max((dot(n, l) + 0.35) / 1.35, 0.0), hemi = 0.5 + 0.5 * n.y;
  vec3 col = alb * (1.0 - met * 0.85) * (vec3(0.6, 0.75, 1.0) * wrp * 1.05 + mix(vec3(0.02, 0.03, 0.07), vec3(0.10, 0.16, 0.30), hemi));
  vec3 hh = normalize(l + v);
  col += mix(vec3(0.05), alb * 2.0 + 0.12, met) * pow(max(dot(n, hh), 0.0), 2.0 / (rug * rug)) * (1.0 - rug) * 1.3;
  float rim = pow(1.0 - ndv, 2.2);
  col += mix(vec3(0.02, 0.04, 0.08), vec3(0.16, 0.32, 0.65), met) * rim;
  float e = vE;
  float ce = 0.0;
#ifdef PIEL
  e *= 0.78 + 0.22 * sin(uT * 1.6 - vL.y * 0.025);
  col += vC * 0.6 + vec3(0.25, 0.55, 1.0) * rim * uRim;                         // luz desde adentro + borde
  if (uRet > 0.0) ce = 1.0 - smoothstep(0.0, 0.09, celdas(vL * 0.075));
  float sc = uScan.w * exp(-dot(vL - uScan.xyz, vL - uScan.xyz) / (2.0 * 45.0 * 45.0));
  float on = 0.0; if (uOnda > 0.0 && uOnda < 1.0) { float dd = length(vL - uOndaP); on = exp(-pow((dd - uOnda * 650.0) / 22.0, 2.0)) * (1.0 - uOnda); }
  col += vec3(0.35, 0.7, 1.0) * ce * uRet * (0.32 * (rim + 0.3) + sc * 3.5 + on * 3.0);
  col += vec3(0.25, 0.6, 1.0) * sc * 0.4 * (0.5 + 0.5 * sin(vL.y * 0.6 - uT * 10.0));
  e += on * 0.6;
  vec3 lb = uBrasaL.xyz - vL; float db = length(lb);
  col += vec3(1.0, 0.45, 0.15) * uBrasaL.w * max(dot(n, lb / db), 0.0) * 1.6 * 2500.0 / (2500.0 + db * db);
#endif
#ifdef OJO
  e *= uOjos;
#endif
#ifdef BRAZO
  e *= 1.0 + uPulsoB.x * 3.5 * exp(-pow((length(vL) - uPulsoB.y) / 32.0, 2.0));   // luz que baja del hombro a la palma
#endif
  col += vC * e * uEmis + vec3(0.6, 0.85, 1.0) * borde * 2.6;
#ifdef ECO
  col = vec3(0.25, 0.55, 1.0) * (rim * 1.5 + ce * 0.45 + vE * 0.35 + borde) * uEco;
  gl_FragColor = vec4(col, 1.0);
  return;
#endif
  float dist = length(vPos - uCam);
  gl_FragColor = vec4(mix(uNiebla, col, exp(-pow(uDens * dist, 2.0))), 1.0);
}`

// partículas en GPU: cuadros que miran a la cámara. POLVO: caen en espiral de la cintura a la cuba, en bucle.
// sin POLVO: vuelos de un punto a otro (curva de Bézier) que se programan con a0/a1/a2.
const VS_P = `precision highp float;
attribute vec3 position; attribute vec4 a0; attribute vec4 a1; attribute vec4 a2;
uniform mat4 viewProjection; uniform float uT; uniform vec3 uDer; uniform vec3 uArr; uniform float uArriba; uniform float uAbajo; uniform vec3 uCentro;
varying vec2 vUV; varying float vA;
void main() {
  vec3 c; float a; float sz = a2.w;
#ifdef ORBE
  float ang = a0.x + uT * a0.y; float rr = a0.z * (0.8 + 0.2 * sin(uT * 1.7 + a0.w * 9.0));
  c = uCentro + vec3(cos(ang) * rr, sin(ang * 1.37 + a0.w * 6.28) * rr * 0.55, sin(ang) * rr);
  a = 0.55 + 0.45 * sin(uT * 3.0 + a0.w * 20.0);
#elif defined(POLVO)
  float s = fract(uT / a1.w + a0.w);
  float y = mix(uArriba, uAbajo, s);
  float ang = a0.x + s * a0.y * 6.2832 + uT * 0.25;
  float rad = a0.z * (0.3 + 0.7 * sin(3.1416 * min(s * 1.3, 1.0))) + s * s * 0.3 * a1.x;
  c = vec3(cos(ang) * rad * 1.25, y, sin(ang) * rad * 0.8);
  a = sin(3.1416 * s) * (0.45 + 0.55 * a1.y);
#else
  float s = a1.w > 0.0 ? (uT - a0.w) / a1.w : -1.0;
  if (s < 0.0 || s > 1.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUV = vec2(0.0); vA = 0.0; return; }
  float e = clamp(s, 0.0, 1.0); e = e * e * (3.0 - 2.0 * e);
  c = mix(mix(a0.xyz, a2.xyz, e), mix(a2.xyz, a1.xyz, e), e);
  a = smoothstep(0.0, 0.06, s) * (1.0 - smoothstep(0.95, 1.2, s));
  sz *= 1.0 + 0.8 * (1.0 - e);
#endif
  vUV = position.xy; vA = a;
  gl_Position = viewProjection * vec4(c + (uDer * position.x + uArr * position.y) * sz, 1.0);
}`
const FS_P = `precision highp float; varying vec2 vUV; varying float vA; uniform vec3 uCol;
void main() { float d = dot(vUV, vUV); if (d > 1.0) discard; gl_FragColor = vec4(uCol * exp(-d * 4.0) * vA, 1.0); }`

// haz de luz cenital (como los de la selva de Snake)
const VS_H = `precision highp float; attribute vec3 position; attribute vec3 normal; uniform mat4 world; uniform mat4 worldViewProjection;
varying vec3 vP; varying vec3 vN; varying float vY;
void main() { vec4 w = world * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(world) * normal); vY = position.y / 9.0 + 0.5; gl_Position = worldViewProjection * vec4(position, 1.0); }`
const FS_H = `precision highp float; varying vec3 vP; varying vec3 vN; varying float vY; uniform vec3 uCam; uniform float uT; uniform float uK;
void main() {
  vec3 v = uCam - vP; float d = length(v); v /= d;
  float f = pow(abs(dot(v, normalize(vN))), 3.0);
  float alto = smoothstep(0.0, 0.35, vY) * (1.0 - smoothstep(0.9, 1.0, vY));
  float polvo = 0.75 + 0.25 * sin(vY * 40.0 - uT * 1.1) * sin(vP.x * 4.0 + vP.z * 3.0 + uT * 0.3);
  gl_FragColor = vec4(vec3(0.3, 0.55, 1.0) * f * alto * polvo * smoothstep(1.5, 6.0, d) * uK, 1.0);
}`

// ---------------- sonido (WebAudio, apagado de inicio) ----------------
function crearSonido() {
  let ctx: AudioContext | null = null, master: GainNode | null = null, ruidoB: AudioBuffer | null = null
  const activar = () => {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
      ruidoB = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = ruidoB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.5; lp.connect(master)
      for (const [f, g] of [[55, 0.05], [82.4, 0.03], [110, 0.025], [164.8, 0.012], [220.6, 0.008]] as const) {   // coro grave que respira
        for (const det of [-0.6, 0.6]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f + det; const gn = ctx.createGain(); gn.gain.value = g * 0.5
          const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.06; const lg = ctx.createGain(); lg.gain.value = g * 0.35
          lfo.connect(lg); lg.connect(gn.gain); lfo.start(); o.connect(gn); gn.connect(lp); o.start()
        }
      }
    }
    void ctx.resume(); master!.gain.setTargetAtTime(0.5, ctx.currentTime, 0.5)
  }
  const apagar = () => { if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.25) }
  const listo = () => !!(ctx && master && master.gain.value > 0.01)
  const campana = (k = 1) => {                                                   // fabricar: campana FM cristalina
    if (!listo() || !ctx || !master) return
    const t = ctx.currentTime, f = [523.3, 659.3, 784, 987.8, 1174.7][Math.floor(Math.random() * 5)] * k
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain()
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2, t); mg.gain.exponentialRampToValueAtTime(1, t + 2.2)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6)
    mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(master); car.start(t); mod.start(t); car.stop(t + 2.7); mod.stop(t + 2.7)
  }
  const polvo = () => {                                                          // desarmar: soplo de arena que baja
    if (!listo() || !ctx || !master || !ruidoB) return
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = ruidoB
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(3200, t); bp.frequency.exponentialRampToValueAtTime(260, t + 1.4)
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t); s.stop(t + 1.7)
  }
  const calor = () => {                                                          // el 0.01%: un tono cálido y bajo
    if (!listo() || !ctx || !master) return
    const t = ctx.currentTime
    for (const [f, a] of [[110, 0.07], [165, 0.035], [220, 0.02]] as const) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const g = ctx.createGain()
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.8); g.gain.setTargetAtTime(0, t + 3.2, 0.8)
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 7)
    }
  }
  const onda = () => {                                                           // onda por la retícula: barrido suave
    if (!listo() || !ctx || !master) return
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.6)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 1)
  }
  const cerrar = () => { if (ctx) void ctx.close(); ctx = null }
  return { activar, apagar, campana, polvo, calor, onda, cerrar }
}

type Frag = {
  nodo: InstanceType<typeof import('@babylonjs/core').TransformNode>; malla: InstanceType<typeof import('@babylonjs/core').Mesh>
  mat: InstanceType<typeof import('@babylonjs/core').ShaderMaterial>
  R: number; inc: number; giro: number; w: number; f0: number; bob: number; rot: [number, number, number]
  estado: 'vivo' | 'fuera' | 'llega'; aparece: number; tCambio: number; desde: number[] | null; mezcla: number; nace: number; hover: number
}

export default function GenosForja({ config }: { config: AgentDomainConfig }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sonidoRef = useRef<ReturnType<typeof crearSonido> | null>(null)
  const [fase, setFase] = useState<'carga' | 'listo' | 'error'>('carga')
  const [conSonido, setConSonido] = useState(false)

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
      type SM = InstanceType<typeof B.ShaderMaterial>
      type V3 = InstanceType<typeof B.Vector3>
      type C3 = InstanceType<typeof B.Color3>
      let engine: InstanceType<typeof B.Engine>
      try { engine = new B.Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' }, false) } catch { setFase('error'); return }
      cleanup = () => engine.dispose()
      const movil = window.matchMedia('(hover: none)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
      let escala = 1 / Math.min(window.devicePixelRatio || 1, movil ? 1.25 : 1.75)
      engine.setHardwareScalingLevel(escala)
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const scene = new B.Scene(engine)
      scene.useRightHandedSystem = true; scene.skipPointerMovePicking = true
      const NIEBLA = new B.Color3(0.004, 0.008, 0.02)
      scene.clearColor = new B.Color4(NIEBLA.r, NIEBLA.g, NIEBLA.b, 1)

      const [partes, man] = await Promise.all([
        bajar(`${config.base}.bin.gz`).then(parseNPX2).catch(() => null),
        fetch(`${config.base}.json`).then((r) => r.json()).catch(() => null),
      ])
      if (!partes || !man || disposed) { if (!disposed) setFase('error'); engine.dispose(); return }
      const FJ = man.forja, GD = man.genos
      const H0: number = FJ.H0, EG: number = FJ.escala_busto
      const conv = (src: Float32Array) => {                                             // (x, y, z) del taller → (x, z, −y)
        const out = new Float32Array(src.length)
        for (let i = 0; i < src.length; i += 3) { out[i] = src[i]; out[i + 1] = src[i + 2]; out[i + 2] = -src[i + 1] }
        return out
      }
      const cv = (p: number[]) => new B.Vector3(p[0], p[2], -p[1])
      const mallaDe = (nombre: string, pt: Parte, desplazar?: V3) => {
        const P = conv(pt.P)
        if (desplazar) for (let i = 0; i < P.length; i += 3) { P[i] -= desplazar.x; P[i + 1] -= desplazar.y; P[i + 2] -= desplazar.z }
        const m = new B.Mesh(nombre, scene); const vd = new B.VertexData()
        vd.positions = P; vd.indices = pt.I; const N = new Float32Array(P.length); B.VertexData.ComputeNormals(P, pt.I, N); vd.normals = N
        vd.colors = pt.C; vd.applyToMesh(m, false)
        m.setVerticesData('emis', pt.E, false, 1)
        m.setVerticesData('mr', pt.MR ?? new Float32Array((P.length / 3) * 2).fill(0.4), false, 2)
        m.isPickable = false
        return m
      }

      // ---------- materiales ----------
      const LUZ_DIR = new B.Vector3(0.35, -0.8, -0.45).normalize()
      const matsF: SM[] = [], matsG: SM[] = []
      const matForja = (nombre: string, defs: string[], emis = 1, metal = 0.6, linea = false) => {
        const m = new B.ShaderMaterial(nombre, scene, { vertexSource: VS_F, fragmentSource: FS_F }, {
          attributes: ['position', 'normal', 'color', 'emis'],
          uniforms: ['world', 'viewProjection', 'uT', 'uOndas', 'uCam', 'uLuzDir', 'uNiebla', 'uDens', 'uGenos', 'uGlowG', 'uBrasa', 'uEmis', 'uMetal', 'uPulso', 'uK'],
          defines: defs.map((d) => `#define ${d}`), needAlphaBlending: linea,
        })
        m.setVector3('uLuzDir', LUZ_DIR); m.setColor3('uNiebla', NIEBLA); m.setFloat('uDens', 0.034); m.setFloat('uEmis', emis); m.setFloat('uMetal', metal)
        m.setFloat('uPulso', quieto ? 0.2 : 1); m.setFloat('uK', 1); m.setVector4('uBrasa', new B.Vector4(0, H0, 0, 0)); m.setFloat('uGlowG', 1)
        m.setVector3('uGenos', new B.Vector3(0, H0 - 0.6, 0)); m.setArray4('uOndas', new Array(24).fill(0))
        if (linea) { m.alphaMode = B.Engine.ALPHA_ONEONE; m.disableDepthWrite = true }
        m.backFaceCulling = false
        matsF.push(m); return m
      }
      const matGenos = (nombre: string, defs: string[], emis = 1, aditivo = false) => {
        const m = new B.ShaderMaterial(nombre, scene, { vertexSource: VS_G, fragmentSource: FS_G }, {
          attributes: ['position', 'normal', 'color', 'emis', 'mr'],
          uniforms: ['world', 'viewProjection', 'uCam', 'uT', 'uLuzDir', 'uNiebla', 'uDens', 'uScan', 'uBrasaL', 'uRet', 'uEmis', 'uRim', 'uEco', 'uOnda', 'uOndaP', 'uOjos', 'uArma', 'uAparece', 'uPulsoB'],
          defines: defs.map((d) => `#define ${d}`), needAlphaBlending: aditivo,
        })
        m.setVector3('uLuzDir', LUZ_DIR); m.setColor3('uNiebla', NIEBLA); m.setFloat('uDens', 0.034); m.setFloat('uEmis', emis); m.setFloat('uRim', 1.6)
        m.setVector4('uScan', new B.Vector4(0, 0, 0, 0)); m.setVector4('uBrasaL', new B.Vector4(0, 0, 0, 0)); m.setFloat('uRet', 1); m.setFloat('uEco', 0)
        m.setFloat('uOnda', 0); m.setVector3('uOndaP', B.Vector3.Zero()); m.setFloat('uOjos', 1); m.setFloat('uArma', 0); m.setFloat('uAparece', 1); m.setVector2('uPulsoB', new B.Vector2(0, 0))
        if (aditivo) { m.alphaMode = B.Engine.ALPHA_ONEONE; m.disableDepthWrite = true; m.backFaceCulling = true }
        matsG.push(m); return m
      }

      // ---------- la Forja ----------
      const forja = (nm: string) => partes.get('f_' + nm)
      const fijas: [string, string[], number, number][] = [['suelo', ['SUELO'], 1.2, 0.8], ['cuba', [], 1.3, 0.85], ['resina', ['RESINA'], 1, 0], ['brazos', [], 1.2, 0.8], ['pilares', [], 1.2, 0.6]]
      for (const [nm, defs, em, mt] of fijas) {
        const pt = forja(nm); if (!pt) continue
        const m = mallaDe(nm, pt); m.material = matForja(nm, defs, em, mt); m.freezeWorldMatrix()
      }
      const matResina = matsF.find((m) => m.name === 'resina')!
      const CENTRO = cv(FJ.centro)
      const lineas: Malla[] = []
      for (const nm of ['merkaba', 'orbitas']) {
        const pt = forja(nm); if (!pt) continue
        const m = mallaDe(nm, pt, CENTRO); m.position.copyFrom(CENTRO); m.material = matForja(nm, ['LINEA'], 1, 0, true); lineas.push(m)
      }
      const [merkaba, orbitas] = lineas
      const matMerk = merkaba?.material as SM | undefined

      // haz cenital
      const haz = B.MeshBuilder.CreateCylinder('haz', { height: 9, diameterTop: 0.7, diameterBottom: 3.4, tessellation: 40, cap: B.Mesh.NO_CAP }, scene)
      haz.position.set(0, H0 + 2.4, 0); haz.isPickable = false
      const matHaz = new B.ShaderMaterial('haz', scene, { vertexSource: VS_H, fragmentSource: FS_H }, { attributes: ['position', 'normal'], uniforms: ['world', 'worldViewProjection', 'uCam', 'uT', 'uK'], needAlphaBlending: true })
      matHaz.alphaMode = B.Engine.ALPHA_ONEONE; matHaz.disableDepthWrite = true; matHaz.backFaceCulling = false; matHaz.setFloat('uK', 0.4); haz.material = matHaz

      // ---------- Genos ----------
      const raiz = new B.TransformNode('genos', scene); raiz.position.set(0, H0, 0); raiz.scaling.setAll(EG)
      const PIVOTE = new B.Vector3(0, -150, 45)                                          // base del cuello (mm, ejes de la escena)
      const nCabeza = new B.TransformNode('nCabeza', scene); nCabeza.parent = raiz; nCabeza.position.copyFrom(PIVOTE)
      const nucleoL = cv(GD.nucleo), pisoN = GD.piso_nucleo as number
      const BRASA_L = new B.Vector3(nucleoL.x, nucleoL.y, -(pisoN + 1.5))
      const mPiel = matGenos('piel', ['PIEL', 'ARMA'], 1.15), mTorso = matGenos('torso', ['PIEL', 'ARMA', 'DISUELVE'], 1.15), mBrazo = matGenos('brazo', ['PIEL', 'ARMA', 'BRAZO'], 1.15)
      const mPieza = matGenos('pieza', ['ARMA'], 1.0), mOjo = matGenos('ojo', ['OJO', 'ARMA'], 1.2)
      const HOMBRO_D = cv(GD.hombro), HOMBRO_I = new B.Vector3(-HOMBRO_D.x, HOMBRO_D.y, HOMBRO_D.z)
      const nBrazo: Record<string, InstanceType<typeof B.TransformNode>> = {}
      for (const [k, h] of [['brazo_d', HOMBRO_D], ['brazo_i', HOMBRO_I]] as const) { const n = new B.TransformNode('n' + k, scene); n.parent = raiz; n.position.copyFrom(h); nBrazo[k] = n }
      const PALMA_D = cv(GD.palma).subtract(HOMBRO_D).add(cv(GD.normal_palma).scale(16)), PALMA_I = new B.Vector3(-PALMA_D.x, PALMA_D.y, PALMA_D.z)
      const mBrasa = matGenos('brasa', [], 0.5)
      const g: Record<string, Malla> = {}
      for (const [nm, pt] of partes) {
        if (!nm.startsWith('g_')) continue
        const k = nm.slice(2)
        const enCabeza = k === 'cabeza' || k.startsWith('ojo'), esBrazo = k.startsWith('brazo')
        const m = mallaDe(k, pt, enCabeza ? PIVOTE : k === 'brasa' ? BRASA_L : esBrazo ? (k === 'brazo_d' ? HOMBRO_D : HOMBRO_I) : undefined)
        m.parent = enCabeza ? nCabeza : esBrazo ? nBrazo[k] : raiz
        if (k === 'brasa') m.position.copyFrom(BRASA_L)
        m.material = k === 'cabeza' ? mPiel : k === 'torso' ? mTorso : esBrazo ? mBrazo : k.startsWith('ojo') ? mOjo : k === 'brasa' ? mBrasa : mPieza
        if (k === 'cabeza' || k === 'torso' || esBrazo) m.isPickable = true
        g[k] = m
      }
      for (const k of ['cabeza', 'torso', 'brazo_d', 'brazo_i']) g[k]?.createOrUpdateSubmeshesOctree(32, 2)

      // ecos: copias que comparten la geometría, con un material aditivo
      const mEco = matGenos('eco', ['PIEL', 'ECO', 'DISUELVE'], 1, true)
      const ecos: { nodo: InstanceType<typeof B.TransformNode>; cab: InstanceType<typeof B.TransformNode>; t0: number; dur: number; ang: number; alt: number }[] = []
      const NECOS = quieto ? 0 : movil ? 1 : 3
      for (let i = 0; i < NECOS; i++) {
        const nodo = new B.TransformNode('eco' + i, scene); nodo.scaling.setAll(EG)
        const cab = new B.TransformNode('ecoCab' + i, scene); cab.parent = nodo; cab.position.copyFrom(PIVOTE)
        const c1 = g.cabeza?.clone('ecoC' + i, cab), c2 = g.torso?.clone('ecoT' + i, nodo)
        if (c1) { c1.material = mEco; c1.isPickable = false } if (c2) { c2.material = mEco; c2.isPickable = false }
        for (const [k, h] of [['brazo_d', HOMBRO_D], ['brazo_i', HOMBRO_I]] as const) {
          const n = new B.TransformNode('ecoB' + k + i, scene); n.parent = nodo; n.position.copyFrom(h)
          const c3 = g[k]?.clone('ecoB' + k + i, n); if (c3) { c3.material = mEco; c3.isPickable = false }
        }
        nodo.setEnabled(false); ecos.push({ nodo, cab, t0: -100, dur: 3.2, ang: 0, alt: 0 })
      }

      // ---------- fragmentos ----------
      const tipos: string[] = FJ.fragmentos
      const protos = new Map<string, Malla>()
      for (const t of tipos) { const pt = forja('frag_' + t); if (pt) { const m = mallaDe('p_' + t, pt); m.setEnabled(false); protos.set(t, m) } }
      const frags: Frag[] = []
      const RADIOS = [1.3, 1.65, 2.15]
      const nuevoFrag = (tipo: string, i: number): Frag | null => {
        const p = protos.get(tipo); if (!p) return null
        const nodo = new B.TransformNode('frag' + i, scene)
        const malla = p.clone('f' + i, nodo); malla.setEnabled(true); malla.isPickable = true
        const mat = matGenos('mf' + i, ['FRAG'], 1.0); malla.material = mat
        return { nodo, malla, mat, R: RADIOS[i % 3] + (Math.random() - 0.5) * 0.2, inc: (Math.random() - 0.5) * 0.7, giro: Math.random() * Math.PI, w: (0.12 + Math.random() * 0.1) * (i % 2 ? 1 : -1),
          f0: (i / 7) * Math.PI * 2, bob: Math.random() * 6, rot: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5].map((x) => x * 0.8) as [number, number, number],
          estado: 'vivo', aparece: 1, tCambio: 0, desde: null, mezcla: 1, nace: 0, hover: 0 }
      }
      tipos.forEach((t, i) => { const f = nuevoFrag(t, i); if (f) frags.push(f) })
      let nFrag = frags.length
      const orbita = (f: Frag, t: number, out: V3) => {
        const a = f.f0 + f.w * t, x = Math.cos(a) * f.R, z = Math.sin(a) * f.R
        const y = Math.sin(a) * f.R * Math.sin(f.inc), z2 = z * Math.cos(f.inc)
        const cg = Math.cos(f.giro), sg = Math.sin(f.giro)
        out.set(CENTRO.x + x * cg - z2 * sg, CENTRO.y + y + 0.08 * Math.sin(t * 0.9 + f.bob), CENTRO.z + x * sg + z2 * cg)
        return out
      }

      // ---------- partículas ----------
      const sistema = (nombre: string, N: number, modo: '' | 'POLVO' | 'ORBE', col: C3) => {
        const P = new Float32Array(N * 12), I = new Uint32Array(N * 6), A0 = new Float32Array(N * 16), A1 = new Float32Array(N * 16), A2 = new Float32Array(N * 16)
        const esq = [-1, -1, 1, -1, 1, 1, -1, 1]
        for (let i = 0; i < N; i++) {
          for (let k = 0; k < 4; k++) { P[i * 12 + k * 3] = esq[2 * k]; P[i * 12 + k * 3 + 1] = esq[2 * k + 1] }
          I.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3], 6 * i)
        }
        const m = new B.Mesh(nombre, scene); const vd = new B.VertexData(); vd.positions = P; vd.indices = I; vd.applyToMesh(m, false)
        m.setVerticesData('a0', A0, true, 4); m.setVerticesData('a1', A1, true, 4); m.setVerticesData('a2', A2, true, 4)
        m.alwaysSelectAsActiveMesh = true; m.isPickable = false
        const mat = new B.ShaderMaterial(nombre, scene, { vertexSource: VS_P, fragmentSource: FS_P }, {
          attributes: ['position', 'a0', 'a1', 'a2'], uniforms: ['viewProjection', 'uT', 'uDer', 'uArr', 'uArriba', 'uAbajo', 'uCol', 'uCentro'],
          defines: modo ? [`#define ${modo}`] : [], needAlphaBlending: true,
        })
        mat.alphaMode = B.Engine.ALPHA_ONEONE; mat.disableDepthWrite = true; mat.backFaceCulling = false; mat.setColor3('uCol', col)
        mat.setFloat('uArriba', H0 - 0.6 * EG * 1000); mat.setFloat('uAbajo', FJ.cuba.z_resina + 0.02); mat.setVector3('uCentro', B.Vector3.Zero())
        m.material = mat
        return { m, mat, A0, A1, A2, N, i: 0 }
      }
      const NP = movil ? 700 : 1600
      const polvo = sistema('polvo', NP, 'POLVO', new B.Color3(0.35, 0.65, 1.0))
      for (let i = 0; i < NP; i++) {
        const v0 = [Math.random() * 6.283, 0.4 + Math.random() * 1.2, 0.05 + Math.random() * 0.3, Math.random()]
        const v1 = [Math.random(), Math.random() ** 2, 0, 3.5 + Math.random() * 3.5], v2 = [0, 0, 0, 0.006 + Math.random() * 0.012]
        for (let k = 0; k < 4; k++) { polvo.A0.set(v0, (4 * i + k) * 4); polvo.A1.set(v1, (4 * i + k) * 4); polvo.A2.set(v2, (4 * i + k) * 4) }
      }
      polvo.m.updateVerticesData('a0', polvo.A0); polvo.m.updateVerticesData('a1', polvo.A1); polvo.m.updateVerticesData('a2', polvo.A2)
      const materia = sistema('materia', movil ? 1400 : 3200, '', new B.Color3(0.45, 0.8, 1.0))
      const NO = movil ? 120 : 240, orbe = sistema('orbe', NO, 'ORBE', new B.Color3(0.5, 0.85, 1.0))
      for (let i = 0; i < NO; i++) {
        const v0 = [Math.random() * 6.283, (0.6 + Math.random() * 1.6) * (Math.random() < 0.5 ? 1 : -1), 0.03 + Math.random() * 0.1, Math.random()], v2 = [0, 0, 0, 0.009 + Math.random() * 0.014]
        for (let k = 0; k < 4; k++) { orbe.A0.set(v0, (4 * i + k) * 4); orbe.A2.set(v2, (4 * i + k) * 4) }
      }
      orbe.m.updateVerticesData('a0', orbe.A0); orbe.m.updateVerticesData('a2', orbe.A2)
      const palmaW = (lado: 'd' | 'i') => B.Vector3.TransformCoordinates(lado === 'd' ? PALMA_D : PALMA_I, nBrazo[lado === 'd' ? 'brazo_d' : 'brazo_i'].getWorldMatrix())
      const dePalmas = () => { const p = palmaW(Math.random() < 0.5 ? 'd' : 'i'); return [p.x + (Math.random() - 0.5) * 0.06, p.y + Math.random() * 0.05, p.z + (Math.random() - 0.5) * 0.06] }
      const enCuba = () => { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (FJ.cuba.r - 0.15); return [Math.cos(a) * r, FJ.cuba.z_resina + 0.02, Math.sin(a) * r] }
      const sucios = new Set<ReturnType<typeof sistema>>()
      const volar = (n: number, de: () => number[], a: () => number[], t0: number, dur: number, curva = 0.8, tam = 0.012, S = materia) => {
        for (let j = 0; j < n; j++) {
          const p0 = de(), p1 = a(), t = t0 + Math.random() * dur * 0.35, d = dur * (0.65 + Math.random() * 0.35)
          const c = [(p0[0] + p1[0]) / 2 + (Math.random() - 0.5) * curva, Math.max(p0[1], p1[1]) + curva * (0.3 + Math.random()), (p0[2] + p1[2]) / 2 + (Math.random() - 0.5) * curva]
          const i = S.i; S.i = (S.i + 1) % S.N
          for (let k = 0; k < 4; k++) { const o = (4 * i + k) * 4; S.A0.set([p0[0], p0[1], p0[2], t], o); S.A1.set([p1[0], p1[1], p1[2], d], o); S.A2.set([c[0], c[1], c[2], tam * (0.6 + Math.random() * 0.8)], o) }
        }
        sucios.add(S)
      }

      // halo de la brasa (cartel que mira a la cámara) y chispas cálidas
      const halo = B.MeshBuilder.CreatePlane('halo', { size: 1 }, scene); halo.billboardMode = B.Mesh.BILLBOARDMODE_ALL; halo.isPickable = false
      const matHalo = new B.ShaderMaterial('halo', scene, {
        vertexSource: 'precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection; varying vec2 vUV; void main() { vUV = uv * 2.0 - 1.0; gl_Position = worldViewProjection * vec4(position, 1.0); }',
        fragmentSource: 'precision highp float; varying vec2 vUV; uniform float uK; uniform float uT; void main() { float d = length(vUV); float a = exp(-d * d * 7.0) * 1.4 + exp(-d * 3.2) * 0.35; float r = 0.9 + 0.1 * sin(atan(vUV.y, vUV.x) * 7.0 + uT * 2.0); gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * a * r * uK, 1.0); }',
      }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'uK', 'uT'], needAlphaBlending: true })
      matHalo.alphaMode = B.Engine.ALPHA_ONEONE; matHalo.disableDepthWrite = true; matHalo.backFaceCulling = false; matHalo.setFloat('uK', 0); halo.material = matHalo; halo.setEnabled(false)
      const chispas = sistema('chispas', movil ? 200 : 420, '', new B.Color3(1.0, 0.5, 0.18))
      let tChispa = 0

      // ---------- estado ----------
      const st = {
        t: 0, entrada: 0, mira: new B.Vector3(0, H0, -6), yaw: 0, pitch: 0, ojos: 1, scan: 0, scanP: B.Vector3.Zero(), hover: false,
        onda: 0, ondaP: B.Vector3.Zero(), abre: 0, abreT: -100, eco: -100, ultimoEco: 0, merkFlash: 0, glow: 1, arma: 0, tArma: 0,
        pulsoB: -100, gesto: -100, gestoP: B.Vector3.Zero(), brazoD: 0, brazoI: 0,
      }
      const ondas: number[] = new Array(24).fill(0); let iOnda = 0
      const salpica = (x: number, z: number, w = 1) => { ondas.splice(iOnda * 4, 4, x, z, st.t, w); iOnda = (iOnda + 1) % 6 }

      // ---------- cámara y posproceso ----------
      const cam = new B.ArcRotateCamera('cam', -Math.PI / 2 + 0.25, 1.47, movil ? 6.8 : 5.0, new B.Vector3(0, H0 - 0.72, 0), scene)
      cam.fov = movil ? 0.9 : 0.72; cam.minZ = 0.05; cam.maxZ = 90; cam.lowerBetaLimit = 0.95; cam.upperBetaLimit = 1.62; cam.lowerRadiusLimit = 2.4; cam.upperRadiusLimit = 13
      cam.attachControl(canvas, true); cam.inputs.removeByType('ArcRotateCameraMouseWheelInput'); cam.panningSensibility = 0
      cam.angularSensibilityX = 2400; cam.angularSensibilityY = 2800; cam.inertia = 0.86
      let ultimoArrastre = -100
      const ip = scene.imageProcessingConfiguration
      ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.35; ip.contrast = 1.15
      ip.vignetteEnabled = true; ip.vignetteWeight = 2.2; ip.vignetteColor = new B.Color4(0, 0, 0, 0)
      const pp = new B.DefaultRenderingPipeline('pp', true, scene, [cam])
      pp.samples = movil ? 1 : 4; pp.fxaaEnabled = movil
      pp.bloomEnabled = true; pp.bloomThreshold = 0.72; pp.bloomWeight = 0.6; pp.bloomKernel = movil ? 32 : 64; pp.bloomScale = 0.5
      pp.grainEnabled = true; pp.grain.intensity = 6; pp.grain.animated = true
      pp.chromaticAberrationEnabled = !quieto && !movil; pp.chromaticAberration.aberrationAmount = 5; pp.chromaticAberration.radialIntensity = 1

      // ---------- interacción ----------
      const rayo = (ex: number, ey: number) => { const r = canvas.getBoundingClientRect(); return scene.createPickingRay(ex - r.left, ey - r.top, B.Matrix.Identity(), cam) }
      const invRaiz = new B.Matrix()
      const aLocal = (w: V3) => { raiz.getWorldMatrix().invertToRef(invRaiz); return B.Vector3.TransformCoordinates(w, invRaiz) }
      const tocaGenos = (ex: number, ey: number) => scene.pickWithRay(rayo(ex, ey), (m) => m === g.cabeza || m === g.torso || m === g.brazo_d || m === g.brazo_i)
      const tocaFrag = (ex: number, ey: number) => {
        const pr = rayo(ex, ey); let mejor: Frag | null = null, dm = 1e9
        for (const f of frags) {
          if (f.estado !== 'vivo') continue
          const c = f.nodo.position, oc = c.subtract(pr.origin), t = B.Vector3.Dot(oc, pr.direction); if (t < 0) continue
          const d = oc.subtract(pr.direction.scale(t)).length(); if (d < 0.26 && t < dm) { dm = t; mejor = f }
        }
        return mejor
      }
      const enElAire = (ex: number, ey: number) => {                                    // punto en el plano que pasa por Genos, de frente a la cámara
        const pr = rayo(ex, ey), nrm = cam.position.subtract(CENTRO).normalize()
        const den = B.Vector3.Dot(pr.direction, nrm); if (Math.abs(den) < 1e-4) return null
        const t = B.Vector3.Dot(CENTRO.subtract(pr.origin), nrm) / den; if (t < 0) return null
        const p = pr.origin.add(pr.direction.scale(t)), d = p.subtract(CENTRO)
        const L = d.length(); if (L > 2.6) p.copyFrom(CENTRO.add(d.scale(2.6 / L)))
        p.y = clamp(p.y, 0.9, H0 + 1.4); return p
      }
      const fabricar = (p: V3) => {
        let libre = frags.find((f) => f.estado === 'fuera' && st.t - f.tCambio > 1.2 && !f.desde)
        if (frags.filter((f) => f.estado !== 'fuera').length >= (movil ? 9 : 11)) {
          const viejo = frags.filter((f) => f.estado === 'vivo').sort((a, b) => a.nace - b.nace)[0]; if (viejo) desarmar(viejo, false)
        }
        if (!libre) {
          const f = nuevoFrag(tipos[Math.floor(Math.random() * tipos.length)], nFrag++); if (!f) return
          f.estado = 'fuera'; f.aparece = 0; frags.push(f); libre = f
        }
        const f = libre, dur = 1.7
        f.R = clamp(B.Vector3.Distance(p, CENTRO), 1.2, 2.4); f.f0 = Math.random() * 6.28 - f.w * (st.t + dur + 2.4)
        f.desde = [p.x, p.y, p.z]; f.mezcla = 0; f.nace = st.t
        f.nodo.position.copyFrom(p); f.estado = 'llega'; f.tCambio = st.t + dur
        volar(movil ? 160 : 320, dePalmas, () => [p.x + (Math.random() - 0.5) * 0.25, p.y + (Math.random() - 0.5) * 0.25, p.z + (Math.random() - 0.5) * 0.25], st.t + 0.35, dur - 0.35, 0.7)
        st.mira.copyFrom(p); st.ojos = 2.2; st.merkFlash = 1; st.pulsoB = st.t; st.gesto = st.t; st.gestoP.copyFrom(p); son()?.campana()
      }
      const desarmar = (f: Frag, volver = true) => {
        if (f.estado !== 'vivo') return
        const c = f.nodo.position.clone()
        f.estado = 'fuera'; f.tCambio = st.t; f.desde = null
        volar(movil ? 130 : 260, () => [c.x + (Math.random() - 0.5) * 0.3, c.y + (Math.random() - 0.5) * 0.3, c.z + (Math.random() - 0.5) * 0.3], enCuba, st.t, 1.9, 0.6, 0.011)
        st.mira.copyFrom(c); son()?.polvo()
        for (let k = 0; k < 2; k++) { const p = enCuba(); salpica(p[0], p[2], 0.8) }
        if (volver) window.setTimeout(() => { if (!disposed && f.estado === 'fuera') rearmar(f) }, 5200 + Math.random() * 2500)
      }
      const rearmar = (f: Frag) => {
        const dur = 1.8, dest = orbita(f, st.t + dur, new B.Vector3())
        f.estado = 'llega'; f.tCambio = st.t + dur; f.desde = null; f.mezcla = 1; f.nace = st.t
        volar(movil ? 140 : 280, dePalmas, () => [dest.x + (Math.random() - 0.5) * 0.22, dest.y + (Math.random() - 0.5) * 0.22, dest.z + (Math.random() - 0.5) * 0.22], st.t + 0.35, dur - 0.35, 0.7)
        st.pulsoB = st.t
        son()?.campana(0.5)
      }
      const abrirPecho = () => { if (st.t - st.abreT < 6.5) return; st.abreT = st.t; son()?.calor() }
      const ondaEn = (pl: V3) => { st.onda = 0.001; st.ondaP.copyFrom(pl); son()?.onda(); st.ojos = 1.8 }
      const ecoAhora = () => { if (!NECOS || st.t - st.eco < 4) return; st.eco = st.t; ecos.forEach((e, i) => { e.t0 = st.t + i * 0.25; e.ang = (NECOS === 1 ? (Math.random() < 0.5 ? -1 : 1) * 0.3 : (i - (NECOS - 1) / 2) * 0.36) + (Math.random() - 0.5) * 0.08; e.alt = (Math.random() - 0.5) * 0.12 }) }

      let down: { x: number; y: number; t: number; genos: boolean } | null = null, largo = 0, ultimoHover = 0
      const onMove = (e: PointerEvent) => {
        st.entrada = st.t
        if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { ultimoArrastre = st.t; clearTimeout(largo) }
        const p = enElAire(e.clientX, e.clientY); if (p) st.mira.copyFrom(p)
        const ahora = performance.now(); if (e.pointerType !== 'mouse' || ahora - ultimoHover < 45) return
        ultimoHover = ahora
        const hit = tocaGenos(e.clientX, e.clientY)
        if (hit?.hit && hit.pickedPoint) { st.hover = true; st.scanP.copyFrom(aLocal(hit.pickedPoint)) } else st.hover = false
        const f = tocaFrag(e.clientX, e.clientY); for (const x of frags) x.hover = x === f ? 1 : 0
        canvas.style.cursor = st.hover || f ? 'pointer' : 'crosshair'
      }
      const onDown = (e: PointerEvent) => {
        st.entrada = st.t
        const hit = tocaGenos(e.clientX, e.clientY); down = { x: e.clientX, y: e.clientY, t: performance.now(), genos: !!hit?.hit }
        if (hit?.hit && e.pointerType !== 'mouse') largo = window.setTimeout(() => { abrirPecho(); down = null }, 650)   // mantener apretado: abre el pecho
      }
      const onUp = (e: PointerEvent) => {
        clearTimeout(largo)
        if (!down) return
        const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 450, sobre = down.genos; down = null
        if (!click) return
        const f = tocaFrag(e.clientX, e.clientY)
        if (f) { desarmar(f); return }
        if (sobre) { const hit = tocaGenos(e.clientX, e.clientY); if (hit?.pickedPoint) ondaEn(aLocal(hit.pickedPoint)); return }
        const p = enElAire(e.clientX, e.clientY); if (p) fabricar(p)
      }
      const onDbl = (e: MouseEvent) => { if (tocaGenos(e.clientX, e.clientY)?.hit) abrirPecho() }
      const onKey = (e: KeyboardEvent) => {
        st.entrada = st.t
        if (e.key === 'Enter') { const a = Math.random() * 6.28; fabricar(new B.Vector3(CENTRO.x + Math.cos(a) * 1.7, CENTRO.y + (Math.random() - 0.3) * 0.8, CENTRO.z + Math.sin(a) * 1.7)); e.preventDefault() }
        else if (e.key === ' ') { abrirPecho(); e.preventDefault() }
        else if (e.key === 'd' || e.key === 'D') { const v = frags.filter((f) => f.estado === 'vivo'); if (v.length) desarmar(v[Math.floor(Math.random() * v.length)]) }
        else if (e.key === 'e' || e.key === 'E') ecoAhora()
      }
      const onLeave = () => { st.hover = false; for (const x of frags) x.hover = 0 }
      canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp)
      canvas.addEventListener('dblclick', onDbl); canvas.addEventListener('keydown', onKey); canvas.addEventListener('pointerleave', onLeave)

      // ---------- vida ----------
      const tmp = new B.Vector3(), tmpL = new B.Vector3()
      const vivir = (dt: number) => {
        const t = st.t, lento = quieto ? 0.3 : 1
        // armado inicial: la materia sube de la cuba y Genos aparece
        if (st.arma < 1) {
          if (st.tArma === 0) {
            st.tArma = t
            const P = g.torso ? conv(partes.get('g_torso')!.P) : null
            if (P) volar(movil ? 500 : 1100, enCuba, () => { const i = Math.floor(Math.random() * (P.length / 3)); tmp.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]); const w = B.Vector3.TransformCoordinates(tmp, raiz.getWorldMatrix()); return [w.x, w.y, w.z] }, t, 2.2, 1.4)
            son()?.campana(0.5)
          }
          st.arma = clamp((t - st.tArma - 0.9) / 2.6, 0, 1)
        }
        // flota, respira
        raiz.position.y = H0 + 0.035 * Math.sin(t * 0.7 * lento)
        raiz.rotation.y = 0.05 * Math.sin(t * 0.21 * lento)
        if (g.torso) { const r = Math.sin(t * 1.1 * lento); g.torso.scaling.set(1 + 0.004 * r, 1, 1 + 0.008 * r) }
        // brazos: se mecen; al fabricar, el del lado del objetivo se levanta hacia él; al abrir el pecho se abren
        const ag = t - st.gesto, gw = sst(0, 0.45, ag) * (1 - sst(2.2, 3.2, ag))
        const gl = aLocal(st.gestoP)
        for (const [k, sgn] of [['brazo_d', 1], ['brazo_i', -1]] as const) {
          const n = nBrazo[k]; if (!n) continue
          const h = k === 'brazo_d' ? HOMBRO_D : HOMBRO_I, mio = sgn * gl.x > -40
          const alza = clamp(0.16 + (gl.y - (h.y - 300)) / 1400, 0.04, 0.34) * (mio ? 1 : 0.35)
          const giro = clamp(Math.atan2(-(gl.x - h.x), -(gl.z - h.z)) * 0.55, -0.5, 0.5) * (mio ? 1 : 0.2)
          const ox = 0.035 * Math.sin(t * 0.6 * lento + sgn) + alza * gw, oy = giro * gw, oz = sgn * (0.02 * Math.sin(t * 0.45 * lento) + 0.16 * st.abre)
          n.rotation.x += (ox - n.rotation.x) * (1 - Math.exp(-dt * 4)); n.rotation.y += (oy - n.rotation.y) * (1 - Math.exp(-dt * 4)); n.rotation.z += (oz - n.rotation.z) * (1 - Math.exp(-dt * 3))
        }
        const ap = t - st.pulsoB; mBrazo.setVector2('uPulsoB', new B.Vector2(ap < 1.3 ? 1 - ap / 1.3 : 0, ap * 700))
        // mirada: hacia el cursor, hacia lo que fabrica, o al pecho si lo abre
        const abierto = st.t - st.abreT < 5.2
        st.abre += ((abierto ? 1 : 0) - st.abre) * (1 - Math.exp(-dt * (abierto ? 2.2 : 3)))
        tmpL.copyFrom(aLocal(st.mira)).subtractInPlace(PIVOTE)
        let yaw = Math.atan2(-tmpL.x, -tmpL.z), pitch = Math.atan2(tmpL.y - 150, Math.hypot(tmpL.x, tmpL.z))
        if (t - st.entrada > 7) { yaw = 0.18 * Math.sin(t * 0.17); pitch = 0.04 * Math.sin(t * 0.23) }
        yaw = clamp(yaw, -0.3, 0.3); pitch = clamp(pitch, -0.26, 0.18)
        if (st.abre > 0.05) { yaw *= 1 - st.abre; pitch = pitch * (1 - st.abre) - 0.3 * st.abre }
        const k = 1 - Math.exp(-dt * 1.6)
        st.yaw += (yaw - st.yaw) * k; st.pitch += (pitch - st.pitch) * k
        nCabeza.rotation.set(-st.pitch, st.yaw, 0)
        st.ojos += (1 - st.ojos) * (1 - Math.exp(-dt * 1.2))
        // el pecho: compuertas, brasa
        const ab = sst(0, 1, st.abre)
        g.compuerta_d?.position.set(11 * ab, 0, 0); g.compuerta_i?.position.set(-11 * ab, 0, 0)
        const fl = 0.85 + 0.15 * Math.sin(t * 9.0) * Math.sin(t * 5.3)
        const latido = 1 + 0.18 * Math.max(0, Math.sin(t * 7.2)) ** 8 + 0.1 * Math.max(0, Math.sin(t * 7.2 - 0.9)) ** 8
        mBrasa.setFloat('uEmis', 0.15 + 0.5 * ab * fl * latido)
        g.brasa?.scaling.setAll(1 + 2.4 * ab * latido)
        const bw = B.Vector3.TransformCoordinates(BRASA_L, raiz.getWorldMatrix())
        halo.setEnabled(ab > 0.01); halo.position.set(bw.x, bw.y, bw.z - 0.06); halo.scaling.setAll(0.32 + 0.14 * ab * latido)
        matHalo.setFloat('uK', ab * fl * latido); matHalo.setFloat('uT', t)
        tChispa -= dt
        if (ab > 0.5 && tChispa < 0) { tChispa = 0.12; volar(movil ? 4 : 8, () => [bw.x + (Math.random() - 0.5) * 0.04, bw.y + (Math.random() - 0.5) * 0.04, bw.z - 0.05], () => [bw.x + (Math.random() - 0.5) * 0.9, bw.y + 0.4 + Math.random() * 0.9, bw.z - 0.2 - Math.random() * 0.5], t, 2.2, 0.3, 0.007, chispas) }
        for (const m of matsF) m.setVector4('uBrasa', new B.Vector4(bw.x, bw.y, bw.z - 0.05, 0.9 * ab * fl))
        // escaneo, onda
        st.scan += ((st.hover ? 1 : 0) - st.scan) * (1 - Math.exp(-dt * 6))
        if (st.onda > 0) { st.onda += dt / 1.6; if (st.onda >= 1) st.onda = 0 }
        st.glow = 1 + 0.15 * Math.sin(t * 0.8) + 0.3 * st.merkFlash
        for (const m of matsG) {
          m.setVector3('uCam', cam.position); m.setFloat('uT', t)
          m.setVector4('uScan', new B.Vector4(st.scanP.x, st.scanP.y, st.scanP.z, st.scan)); m.setVector4('uBrasaL', new B.Vector4(BRASA_L.x, BRASA_L.y, BRASA_L.z, ab * fl))
          m.setFloat('uOnda', st.onda); m.setVector3('uOndaP', st.ondaP); m.setFloat('uOjos', st.ojos); m.setFloat('uArma', st.arma)
        }
        mPiel.setFloat('uEmis', 1.15 * (1 - 0.5 * ab)); mPiel.setFloat('uRim', 1.6 * (1 - 0.35 * ab))
        // ecos: él en varios tiempos a la vez
        if (NECOS && st.arma >= 1 && t - st.eco > 14 && t - st.entrada > 9) ecoAhora()
        for (const e of ecos) {
          const a = t - e.t0, vis = a > 0 && a < e.dur
          e.nodo.setEnabled(vis); if (!vis) continue
          const s = a / e.dur, w = Math.sin(Math.PI * s)
          const ang = e.ang * sst(0, 0.5, s); e.nodo.position.set(Math.sin(ang) * 1.4, raiz.position.y + e.alt * w, (1 - Math.cos(ang)) * 1.4)
          e.nodo.rotation.set(0, raiz.rotation.y + ang * 0.8, 0); e.cab.rotation.set(-st.pitch * 0.5, st.yaw * 0.5 - ang * 0.5, 0)
          mEco.setFloat('uEco', 0.95 * w)
        }
        // merkaba, órbitas
        if (merkaba) { merkaba.rotation.y += dt * 0.07 * lento; merkaba.rotation.x = 0.06 * Math.sin(t * 0.13) }
        if (orbitas) orbitas.rotation.y -= dt * 0.04 * lento
        st.merkFlash = Math.max(0, st.merkFlash - dt * 0.8)
        matMerk?.setFloat('uK', 0.6 + 1.4 * st.merkFlash)
        // fragmentos
        for (const f of frags) {
          if (f.estado === 'llega' && t >= f.tCambio) { f.estado = 'vivo'; for (let k = 0; k < 2; k++) salpica(...(enCuba().filter((_, i) => i !== 1) as [number, number]), 0.5) }
          const objetivo = f.estado === 'fuera' ? 0 : f.estado === 'llega' ? (t > f.tCambio - 0.35 ? 1 : 0) : 1
          f.aparece += (objetivo - f.aparece) * (1 - Math.exp(-dt * (objetivo ? 3.5 : 7)))
          f.malla.setEnabled(f.aparece > 0.01)
          orbita(f, t, tmp)
          if (f.desde) {
            if (f.estado === 'vivo') f.mezcla = Math.min(1, f.mezcla + dt / 2.6)
            const m = sst(0, 1, f.mezcla); f.nodo.position.set(f.desde[0] + (tmp.x - f.desde[0]) * m, f.desde[1] + (tmp.y - f.desde[1]) * m, f.desde[2] + (tmp.z - f.desde[2]) * m)
            if (f.mezcla >= 1) f.desde = null
          } else if (f.estado !== 'fuera' || f.aparece > 0.01) f.nodo.position.copyFrom(tmp)
          f.nodo.rotation.x += f.rot[0] * dt * lento; f.nodo.rotation.y += f.rot[1] * dt * lento; f.nodo.rotation.z += f.rot[2] * dt * lento
          const esc = 1 + 0.25 * f.hover; f.nodo.scaling.setAll(f.nodo.scaling.x + (esc - f.nodo.scaling.x) * (1 - Math.exp(-dt * 8)))
          f.mat.setFloat('uAparece', f.aparece); f.mat.setFloat('uEmis', 1 + 1.2 * f.hover)
        }
      }

      // ---------- efectos por cuadro ----------
      const efectos = () => {
        const t = st.t
        const view = cam.getViewMatrix(); const der = new B.Vector3(view.m[0], view.m[4], view.m[8]), arr = new B.Vector3(view.m[1], view.m[5], view.m[9])
        for (const S of [polvo, materia, chispas, orbe]) { S.mat.setFloat('uT', t); S.mat.setVector3('uDer', der); S.mat.setVector3('uArr', arr) }
        const pd = palmaW('d'), pi = palmaW('i'); orbe.mat.setVector3('uCentro', pd.add(pi).scale(0.5).addInPlaceFromFloats(0, 0.07, 0))
        const fresco = Math.max(0, 1 - (t - st.gesto) / 2.5); orbe.mat.setColor3('uCol', new B.Color3(0.5, 0.85, 1.0).scale(st.arma * (0.8 + 1.6 * fresco)))
        for (const S of sucios) { S.m.updateVerticesData('a0', S.A0); S.m.updateVerticesData('a1', S.A1); S.m.updateVerticesData('a2', S.A2) }
        sucios.clear()
        const pecho = B.Vector3.TransformCoordinates(nucleoL, raiz.getWorldMatrix())
        for (const m of matsF) { m.setVector3('uCam', cam.position); m.setFloat('uT', t); m.setFloat('uGlowG', st.glow); m.setVector3('uGenos', pecho) }
        matResina.setArray4('uOndas', ondas)
        matHaz.setVector3('uCam', cam.position); matHaz.setFloat('uT', t); matHaz.setFloat('uK', 0.2 + 0.04 * Math.sin(t * 0.5))
        if (Math.random() < 0.04) { const p = enCuba(); salpica(p[0] * 0.3, p[2] * 0.3, 0.35) }            // gotas del polvo que cae
      }

      // ---------- cámara: deriva lenta, planos cuando nadie toca ----------
      const camara = (dt: number) => {
        const t = st.t
        const objetivoT = new B.Vector3(0, H0 - 0.72, 0)
        if (t - ultimoArrastre > 5) {
          let rad = movil ? 6.8 : 5.0, beta = 1.47, aOff = 0.25 * Math.sin(t * 0.05)
          if (t - st.entrada > 18 && !quieto) {
            const plano = Math.floor((t - st.entrada) / 10) % 4
            if (plano === 1) { rad = 2.5; beta = 1.52; objetivoT.y = H0 - 0.05 } else if (plano === 2) { rad = 8.5; beta = 1.55; aOff = 0.6; objetivoT.y = H0 - 0.9 } else if (plano === 3) { rad = 6.0; beta = 1.12; aOff = -0.5 }
          }
          if (st.abre > 0.3) { rad = movil ? 3.4 : 2.7; beta = 1.5; objetivoT.y = H0 - 0.6; aOff = 0.1 }
          const k = 1 - Math.exp(-dt * (quieto ? 0.05 : st.abre > 0.3 ? 0.9 : 0.25))
          cam.alpha += (-Math.PI / 2 + aOff - cam.alpha) * k * 0.6
          cam.beta += (beta - cam.beta) * k; cam.radius += (rad - cam.radius) * k
          B.Vector3.LerpToRef(cam.target, objetivoT, k, cam.target)
        }
        if (cam.position.y < 0.4) cam.beta = Math.min(cam.beta, 1.55)
      }

      // ---------- calidad que se adapta ----------
      const fps: number[] = []; let calidadLista = false
      const calidad = () => {
        if (calidadLista || st.t < 1.5) return
        fps.push(engine.getFps())
        if (st.t < 6) return
        calidadLista = true
        const prom = fps.reduce((a, b) => a + b, 0) / fps.length
        if (prom < 32) { escala *= 1.35; engine.setHardwareScalingLevel(escala); pp.chromaticAberrationEnabled = false; pp.grainEnabled = false }
        if (prom < 22) { for (const m of matsG) m.setFloat('uRet', 0); pp.bloomKernel = 32; for (const e of ecos) e.nodo.setEnabled(false); ecos.length = 0 }
      }

      let visible = true, corriendo = false
      const loop = () => scene.render()
      const arrancar = () => { if (!corriendo && visible && !document.hidden) { engine.runRenderLoop(loop); corriendo = true } }
      const parar = () => { if (corriendo) { engine.stopRenderLoop(loop); corriendo = false } }
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) arrancar(); else parar() }, { threshold: 0.02 })
      io.observe(box)
      const onVis = () => { if (document.hidden) parar(); else arrancar() }
      document.addEventListener('visibilitychange', onVis)
      const ro = new ResizeObserver(() => engine.resize()); ro.observe(box)
      cleanup = () => {
        canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown); window.removeEventListener('pointerup', onUp)
        canvas.removeEventListener('dblclick', onDbl); canvas.removeEventListener('keydown', onKey); canvas.removeEventListener('pointerleave', onLeave); clearTimeout(largo)
        document.removeEventListener('visibilitychange', onVis); io.disconnect(); ro.disconnect(); engine.dispose()
      }

      scene.registerBeforeRender(() => {
        const dt = Math.min(engine.getDeltaTime() / 1000, 0.1); st.t += dt
        vivir(dt)
        efectos()
        camara(dt)
        calidad()
      })
      await scene.whenReadyAsync()
      if (disposed) return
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

  return (
    <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100svh', minHeight: 520, overflow: 'hidden', background: '#010205' }}>
      <img src={config.poster} alt={fase === 'error' ? 'La Forja de Genos: el cyborg de luz azul flota sobre la cuba de resina dentro de un hexagrama' : ''} aria-hidden={fase !== 'error'}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: fase === 'listo' ? 0 : 1, transition: 'opacity 1200ms ease', pointerEvents: 'none', zIndex: 1 }} />
      <canvas ref={canvasRef} role="img" tabIndex={0}
        aria-label="La Forja de Genos: el cyborg de luz flota sobre la cuba de resina y fabrica materia en el aire. Te sigue con la mirada; pasá el cursor sobre su cuerpo para escanearlo; hacé clic en el vacío para que fabrique una pieza, clic en una pieza para desarmarla, clic sobre él para mandar una onda por su retícula, doble clic (o mantener apretado) para abrirle el pecho. Con el teclado: Enter fabrica, Espacio abre el pecho, D desarma una pieza, E muestra sus ecos."
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', outline: 'none', cursor: 'crosshair', opacity: fase === 'listo' ? 1 : 0, transition: 'opacity 1200ms ease' }} />
      {fase === 'listo' && (
        <button type="button" onClick={alternarSonido} aria-pressed={conSonido} aria-label={conSonido ? 'Apagar el sonido de la Forja' : 'Encender el sonido de la Forja'}
          style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 3, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: '#000a18cc', border: `1px solid ${conSonido ? '#5f95c9' : '#5f95c955'}`, color: '#8fc4ff', cursor: 'pointer', padding: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M4 9h4l5-4v14l-5-4H4z" />
            {conSonido ? <><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></> : <path d="M17 9l5 6M22 9l-5 6" />}
          </svg>
        </button>
      )}
      <div aria-hidden style={{ position: 'absolute', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 2, pointerEvents: 'none', color: '#8fc4ff88', fontSize: 18, lineHeight: 1, animation: 'gns-bajar 2.4s ease-in-out infinite' }}>⌄</div>
      <style>{'@keyframes gns-bajar{0%,100%{transform:translate(-50%,0);opacity:.35}50%{transform:translate(-50%,6px);opacity:.8}}'}</style>
    </div>
  )
}
