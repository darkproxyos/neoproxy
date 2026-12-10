'use client'
import { useEffect, useRef, useState } from 'react'
import type { AgentDomainConfig } from './SnakeDomain'

// El Taller de Genos (v3): un cyborg mecánico de miles de piezas que se arma delante tuyo, colgado de los mazos de cables
// que le salen de la espalda y de la nuca hasta el aro del techo, en un cuarto cerrado lleno de racks con LEDs, pilas de
// monitores CRT con texto y cables por el piso y el techo. Cada pieza (placas, costillas, vértebras, pistones, engranajes,
// placas de circuito, cables, tornillos) lleva su centro y su orden de ensamble, y la GPU la hace volar a su lugar: al
// llegar está al rojo y se enfría. Modelo y cuarto en Blender (tools/3d/recetas/genos, g7 → g9 → g11), formato 'NPX3'.
// Interacción: te sigue con la mirada; pasar sobre él marca la pieza que apuntás; clic sobre él lo despieza (y otro clic
// lo arma); clic en el vacío fabrica una pieza en el aire con chispas que salen de su palma; clic en una pieza la desarma;
// doble clic (o mantener apretado) le abre el pecho: la brasa del 0.01%. Las pantallas del cuarto muestran lo que hace.
// Sonido opcional, apagado de inicio.

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

type Parte = {
  nombre: string; P: Float32Array; C: Float32Array; E: Float32Array; MR: Float32Array; X: Float32Array
  K?: Uint16Array; PZ?: Float32Array; UV?: Float32Array; I: Uint16Array | Uint32Array
}

function parseNPX3(buf: ArrayBuffer): Map<string, Parte> {
  const dv = new DataView(buf), td = new TextDecoder()
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'NPX3') throw new Error('formato')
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
    const MR = new Float32Array(nv * 2), X = new Float32Array(nv)
    if (fl & 4) { const m8 = new Uint8Array(buf, o, nv * 4); o += nv * 4; for (let i = 0; i < nv; i++) { MR[2 * i] = m8[4 * i] / 255; MR[2 * i + 1] = m8[4 * i + 1] / 255; X[i] = m8[4 * i + 2] / 255 } }
    else MR.fill(0.4)
    const pt: Parte = { nombre, P, C, E, MR, X, I: new Uint16Array(0) }
    if (fl & 32) { pt.K = new Uint16Array(buf.slice(o, o + nv * 2)); o += nv * 2; al(); const np = u32(); pt.PZ = new Float32Array(buf.slice(o, o + np * 16)); o += np * 16 }
    if (fl & 64) { const u = new Uint16Array(buf, o, nv * 2); o += nv * 4; pt.UV = new Float32Array(nv * 2); for (let i = 0; i < nv * 2; i++) pt.UV[i] = u[i] / 65535 }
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
// luz común: llave fría, el aro azul del techo, relleno verde de las pantallas y el reflejo del cuarto en el metal
const LUZ = `
uniform vec3 uCam; uniform vec3 uLuzDir; uniform vec3 uNiebla; uniform float uDens; uniform vec3 uAro; uniform float uAroK;
uniform vec3 uPant[3]; uniform float uPantK; uniform vec4 uBrasa;
vec3 entorno(vec3 r, float rug) {
  float y = r.y, az = atan(r.z, r.x), nit = 1.0 - rug * 0.85;
  vec3 c = mix(vec3(0.010, 0.012, 0.018), vec3(0.028, 0.038, 0.06), smoothstep(-0.3, 0.6, y));
  c += vec3(0.3, 0.55, 1.0) * smoothstep(0.78 - 0.35 * rug, 0.97, y) * 1.4 * uAroK;
  float banda = exp(-pow((y + 0.05) * (5.0 - 3.0 * rug), 2.0));
  c += vec3(0.1, 0.55, 0.3) * banda * mix(0.5, smoothstep(0.3, 0.9, 0.5 + 0.5 * sin(az * 7.0)), nit) * 0.7 * uPantK;
  c += vec3(0.9, 0.95, 1.0) * pow(max(dot(r, -uLuzDir), 0.0), mix(60.0, 5.0, rug)) * 1.3;
  return c;
}
vec3 iluminar(vec3 pos, vec3 n, vec3 v, vec3 alb, float met, float rug) {
  float ndv = max(dot(n, v), 0.0); vec3 f0 = mix(vec3(0.04), alb, met); vec3 dif = alb * (1.0 - met);
  vec3 l = -uLuzDir; float nl = max(dot(n, l), 0.0); float ex = 2.0 / (rug * rug * rug + 0.004);
  vec3 col = (dif * vec3(0.8, 0.86, 1.0) + f0 * pow(max(dot(n, normalize(l + v)), 0.0), ex) * (1.0 - 0.6 * rug) * 2.0) * nl;
  vec3 la = uAro - pos; float da = length(la); la /= da; float na = max(dot(n, la), 0.0);
  col += (dif + f0 * pow(max(dot(n, normalize(la + v)), 0.0), ex) * 1.5) * na * vec3(0.3, 0.55, 1.0) * 2.6 * uAroK / (1.0 + da * da * 0.3);
  for (int i = 0; i < 3; i++) { vec3 lp = uPant[i] - pos; float dp = length(lp); lp /= dp; col += dif * vec3(0.2, 0.9, 0.5) * uPantK * max(dot(n, lp), 0.0) * 0.9 / (1.0 + dp * dp * 0.35); }
  vec3 lb = uBrasa.xyz - pos; float db = length(lb); lb /= db; col += dif * vec3(1.0, 0.45, 0.15) * uBrasa.w * max(dot(n, lb), 0.0) * 0.5 / (1.0 + db * db * 18.0);
  float fr = pow(1.0 - ndv, 5.0); vec3 F = f0 + (1.0 - f0) * fr * (1.0 - rug);
  col += entorno(reflect(-v, n), rug) * F * (0.3 + 0.7 * met);
  col += dif * mix(vec3(0.005, 0.007, 0.012), vec3(0.026, 0.04, 0.07), 0.5 + 0.5 * n.y);
  return col;
}
vec3 niebla(vec3 col, vec3 pos) { float d = length(pos - uCam); return mix(uNiebla, col, exp(-pow(uDens * d, 2.0))); }`

// el cuerpo: cada pieza vuela a su lugar según su orden (pc.w = inicio), girando, y llega al rojo; el despiece la separa
// del centro de su zona; la pieza bajo el cursor se marca entera
const VS_G = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute float emis; attribute vec2 mr; attribute vec4 pc;
uniform mat4 world; uniform mat4 viewProjection; uniform float uArma; uniform float uDesp; uniform vec3 uCentro; uniform vec4 uScan;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying float vCal; varying float vSel;
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 rotar(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
void main() {
  vec3 c = pc.xyz; float ini = pc.w; float h = h1(floor(c * 0.37) + 0.5);
  float a = clamp((uArma - ini) / 0.14, 0.0, 1.0), e = 1.0 - pow(1.0 - a, 3.0);
  vec3 d = c - uCentro; float L = length(d); vec3 dir = L > 0.5 ? d / L : vec3(0.0, 1.0, 0.0);
  vec3 eje = normalize(vec3(h1(c.yzx + 1.3), h1(c.zxy + 7.1), h1(c + 3.7)) - 0.5 + 0.001);
  float ang = (1.0 - e) * (2.0 + 3.5 * h) + uDesp * (h - 0.5) * 0.6;
  vec3 q = rotar(position - c, eje, ang) * smoothstep(0.0, 0.3, a); vec3 n = rotar(normal, eje, ang);
  vec3 vuelo = (dir * (380.0 + 520.0 * h) + vec3(0.0, 300.0 * (h - 0.25), 0.0)) * (1.0 - e);
  vec3 sep = dir * uDesp * (30.0 + 300.0 * ini + 50.0 * h);
  vec4 w = world * vec4(c + q + vuelo + sep, 1.0);
  vPos = w.xyz; vN = normalize(mat3(world) * n); vC = color.rgb; vE = emis * 4.0; vMR = mr;
  vCal = a < 1.0 ? 0.3 * a : 1.0 - clamp((uArma - ini - 0.14) / 0.1, 0.0, 1.0);          // tibia en vuelo, al rojo al encajar
  vSel = uScan.w * exp(-dot(c - uScan.xyz, c - uScan.xyz) / 3200.0);
  gl_Position = viewProjection * w;
}`
const FS_G = `precision highp float;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying float vCal; varying float vSel;
uniform float uEmis; uniform float uOjos; uniform float uT;
${LUZ}
void main() {
  vec3 n = normalize(vN); vec3 v = normalize(uCam - vPos); if (dot(n, v) < 0.0) n = -n;
  vec3 col = iluminar(vPos, n, v, vC, vMR.x, clamp(vMR.y, 0.08, 1.0));
  float e = vE;
#ifdef OJO
  e *= uOjos;
#endif
  col += vC * e * uEmis;
  col += vec3(1.0, 0.36, 0.08) * vCal * vCal * 1.6 + vec3(1.0, 0.85, 0.6) * pow(vCal, 10.0) * 1.2;     // recién llegada: al rojo
  col += vec3(0.3, 0.65, 1.0) * vSel * (0.35 + 0.9 * pow(1.0 - max(dot(n, v), 0.0), 2.0));
  gl_FragColor = vec4(niebla(col, vPos), 1.0);
}`

// el cuarto: LED (parpadeo por fase), PANTALLA (texto de un lienzo con curvatura, líneas de barrido y parpadeo)
const VS_Q = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute float emis; attribute vec2 mr; attribute float xs;
#ifdef PANTALLA
attribute vec2 uv; varying vec2 vUV;
#endif
uniform mat4 world; uniform mat4 viewProjection; uniform float uAparece;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying float vX; varying vec3 vL;
void main() {
  vec4 w = world * vec4(position, 1.0); vPos = w.xyz; vN = normalize(mat3(world) * normal); vC = color.rgb; vE = emis * 4.0; vMR = mr; vX = xs; vL = position;
#ifdef PANTALLA
  vUV = uv;
#endif
  gl_Position = viewProjection * w;
}`
const FS_Q = `precision highp float;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vMR; varying float vX; varying vec3 vL;
#ifdef PANTALLA
varying vec2 vUV; uniform sampler2D uTex;
#endif
uniform float uEmis; uniform float uT; uniform float uAparece; uniform float uEnc;
${LUZ}
float hs(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
void main() {
#ifdef FAB
  float nf = fract(sin(dot(floor(vL * 90.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  if (nf > uAparece * 1.15) discard;
  float borde = 1.0 - smoothstep(0.0, 0.12, uAparece * 1.15 - nf);
#endif
  vec3 n = normalize(vN); vec3 v = normalize(uCam - vPos); if (dot(n, v) < 0.0) n = -n;
  vec3 col = iluminar(vPos, n, v, vC, vMR.x, clamp(vMR.y, 0.08, 1.0));
  float e = vE;
#ifdef LED
  float f = 0.25 + 3.0 * hs(vX * 7.0); float on = step(0.45, fract(uT * f + vX * 3.1)) * step(hs(floor(uT * 0.2 + vX * 5.0) + vX), 0.93);
  e *= (0.06 + 0.94 * on) * uEnc;
#endif
#ifdef PANTALLA
  float sem = floor(vX * 100.0 + 0.5), tile = mod(sem, 16.0);
  vec2 u = vUV * 2.0 - 1.0; u *= 1.0 + 0.08 * dot(u, u); vec2 uv = u * 0.5 + 0.5;
  float dentro = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  vec2 tc = (vec2(mod(tile, 4.0), floor(tile / 4.0)) + clamp(uv, 0.0, 1.0) * vec2(1.0, -1.0) + vec2(0.0, 1.0)) * 0.25;
  float txt = texture2D(uTex, vec2(tc.x, 1.0 - tc.y)).r;
  float barrido = 0.78 + 0.22 * sin(uv.y * 340.0) + 0.12 * exp(-pow(fract(uv.y - uT * 0.23 + hs(sem)) * 7.0 - 3.5, 2.0));
  float vin = smoothstep(1.25, 0.55, length(u)); float parp = 0.92 + 0.08 * sin(uT * 59.0 + sem);
  float on = uEnc * step(hs(sem + 3.0) * 1.15, uEnc + 0.12);
  col = col * 0.25 + vC * (0.05 + txt * 1.7) * barrido * vin * parp * dentro * 1.5 * on + vec3(0.6, 0.8, 1.0) * pow(1.0 - max(dot(n, v), 0.0), 4.0) * 0.08;
  e = 0.0;
#endif
  col += vC * e * uEmis;
#ifdef FAB
  col += vec3(1.0, 0.55, 0.2) * borde * 3.0;
#endif
  gl_FragColor = vec4(niebla(col, vPos), 1.0);
}`

// partículas en GPU: cuadros que miran a la cámara. MOTA: polvo suspendido en el haz del aro. Sin define: vuelos de un
// punto a otro (curva de Bézier) que se programan con a0/a1/a2 (chispas de soldadura, chispas al llegar cada pieza)
const VS_P = `precision highp float;
attribute vec3 position; attribute vec4 a0; attribute vec4 a1; attribute vec4 a2;
uniform mat4 viewProjection; uniform float uT; uniform vec3 uDer; uniform vec3 uArr; uniform float uArriba; uniform float uAbajo;
varying vec2 vUV; varying float vA;
void main() {
  vec3 c; float a; float sz = a2.w;
#ifdef MOTA
  float alto = uArriba - uAbajo;
  c = a0.xyz + vec3(sin(uT * 0.13 + a0.w * 6.28), 0.0, cos(uT * 0.11 + a0.w * 5.0)) * a1.x;
  c.y = uAbajo + mod(a0.y - uAbajo - uT * 0.025 * (0.4 + a1.y), alto);
  float r = length(c.xz), rad = mix(1.6, 0.85, (c.y - uAbajo) / alto);
  a = (0.25 + 0.75 * pow(sin(uT * 0.9 + a0.w * 30.0), 2.0)) * smoothstep(rad, rad * 0.35, r) * smoothstep(0.0, 0.6, c.y - uAbajo);
#else
  float s = a1.w > 0.0 ? (uT - a0.w) / a1.w : -1.0;
  if (s < 0.0 || s > 1.15) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUV = vec2(0.0); vA = 0.0; return; }
  float e = clamp(s, 0.0, 1.0); float eo = 1.0 - (1.0 - e) * (1.0 - e);
  c = mix(mix(a0.xyz, a2.xyz, eo), mix(a2.xyz, a1.xyz, eo), eo);
  a = smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.7, 1.15, s));
  sz *= 1.3 - 0.8 * e;
#endif
  vUV = position.xy; vA = a;
  gl_Position = viewProjection * vec4(c + (uDer * position.x + uArr * position.y) * sz, 1.0);
}`
const FS_P = `precision highp float; varying vec2 vUV; varying float vA; uniform vec3 uCol;
void main() { float d = dot(vUV, vUV); if (d > 1.0) discard; gl_FragColor = vec4(uCol * exp(-d * 4.0) * vA, 1.0); }`

// haz del aro del techo
const VS_H = `precision highp float; attribute vec3 position; attribute vec3 normal; uniform mat4 world; uniform mat4 worldViewProjection; uniform float uAlto;
varying vec3 vP; varying vec3 vN; varying float vY;
void main() { vec4 w = world * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(world) * normal); vY = position.y / uAlto + 0.5; gl_Position = worldViewProjection * vec4(position, 1.0); }`
const FS_H = `precision highp float; varying vec3 vP; varying vec3 vN; varying float vY; uniform vec3 uCam; uniform float uT; uniform float uK;
void main() {
  vec3 v = uCam - vP; float d = length(v); v /= d;
  float f = pow(abs(dot(v, normalize(vN))), 3.0);
  float alto = smoothstep(0.0, 0.5, vY) * (1.0 - smoothstep(0.92, 1.0, vY));
  float polvo = 0.75 + 0.25 * sin(vY * 40.0 - uT * 1.1) * sin(vP.x * 4.0 + vP.z * 3.0 + uT * 0.3);
  gl_FragColor = vec4(vec3(0.3, 0.55, 1.0) * f * alto * polvo * smoothstep(1.0, 4.0, d) * uK, 1.0);
}`

// ---------------- sonido (WebAudio, apagado de inicio) ----------------
function crearSonido() {
  let ctx: AudioContext | null = null, master: GainNode | null = null, ruidoB: AudioBuffer | null = null, ultimoGolpe = 0
  const activar = () => {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
      ruidoB = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = ruidoB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.connect(master)
      for (const [f, g] of [[50, 0.05], [100, 0.03], [150, 0.012], [61.7, 0.02]] as const) {           // zumbido de red y de los racks
        const o = ctx.createOscillator(); o.type = f === 61.7 ? 'sawtooth' : 'sine'; o.frequency.value = f; const gn = ctx.createGain(); gn.gain.value = g
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.05; const lg = ctx.createGain(); lg.gain.value = g * 0.4
        lfo.connect(lg); lg.connect(gn.gain); lfo.start(); o.connect(gn); gn.connect(lp); o.start()
      }
      const vent = ctx.createBufferSource(); vent.buffer = ruidoB; vent.loop = true                    // ventiladores
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.7; const vg = ctx.createGain(); vg.gain.value = 0.035
      vent.connect(bp); bp.connect(vg); vg.connect(master); vent.start()
    }
    void ctx.resume(); master!.gain.setTargetAtTime(0.5, ctx.currentTime, 0.5)
  }
  const apagar = () => { if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.25) }
  const listo = () => !!(ctx && master && master.gain.value > 0.01)
  const golpe = (k = 1) => {                                                     // pieza que encaja: golpe metálico inarmónico
    if (!listo() || !ctx || !master || !ruidoB) return
    const t = ctx.currentTime; if (t - ultimoGolpe < 0.06) return; ultimoGolpe = t
    const f = (280 + Math.random() * 700) * k, g = ctx.createGain(); g.connect(master)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45)
    for (const [r, a] of [[1, 1], [2.76, 0.5], [5.4, 0.3], [8.9, 0.15]] as const) {
      const o = ctx.createOscillator(); o.frequency.value = f * r; const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.5)
    }
    const s = ctx.createBufferSource(); s.buffer = ruidoB; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.04, t); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
    s.connect(hp); hp.connect(sg); sg.connect(master); s.start(t, Math.random()); s.stop(t + 0.06)
  }
  const soldar = (dur = 1.2) => {                                                // fabricar: chisporroteo de arco
    if (!listo() || !ctx || !master || !ruidoB) return
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = ruidoB; s.loop = true
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t)
    for (let k = 0; k < dur * 30; k++) g.gain.setValueAtTime(Math.random() < 0.6 ? 0.03 + Math.random() * 0.05 : 0.004, t + k / 30)
    g.gain.setTargetAtTime(0, t + dur, 0.05)
    s.connect(hp); hp.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.4)
  }
  const servo = (sube = true) => {                                               // despiece: servos que barren
    if (!listo() || !ctx || !master) return
    const t = ctx.currentTime, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain()
    o.type = 'sawtooth'; o.frequency.setValueAtTime(sube ? 180 : 420, t); o.frequency.exponentialRampToValueAtTime(sube ? 420 : 180, t + 0.9)
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 3
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.08); g.gain.setTargetAtTime(0, t + 0.85, 0.08)
    o.connect(bp); bp.connect(g); g.connect(master); o.start(t); o.stop(t + 1.3)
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
  const cerrar = () => { if (ctx) void ctx.close(); ctx = null }
  return { activar, apagar, golpe, soldar, servo, calor, cerrar }
}

// ---------------- pantallas: un lienzo de 4×4 baldosas con texto que se reescribe ----------------
const LINEAS = [
  'pieza original: ?', 'carne restante 0.01%', 'torque 2.4 Nm ... ok', 'conectado', 'capa 07 :: cable', 'la resina no miente',
  'servo C3 12.4°', 'temp núcleo 41.2 °C', 'ensamble en curso', 'geometría -> resina', 'resina -> objeto', '¿quién mira?',
  'D: sin respuesta', 'mazo dorsal 13/13', 'enlace aro: estable', 'sigo fabricando', 'neoproxy.art', 'NPX3 // G∃NOS',
]
function crearPantallas(lado: number) {
  const cv = document.createElement('canvas'); cv.width = cv.height = lado
  const g = cv.getContext('2d')!; const T = lado / 4, f = Math.max(7, Math.round(T / 17))
  g.fillStyle = '#000'; g.fillRect(0, 0, lado, lado)
  const hex = () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase()
  let turno = 0
  const dibujar = (i: number, est: { piezas: number; total: number; desp: number; abre: number; t: number; fab: number }) => {
    const x0 = (i % 4) * T, y0 = Math.floor(i / 4) * T
    g.save(); g.beginPath(); g.rect(x0, y0, T, T); g.clip(); g.fillStyle = '#000'; g.fillRect(x0, y0, T, T)
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.font = `${f}px ui-monospace, Menlo, Consolas, monospace`; g.textBaseline = 'top'
    const tipo = i % 8, m = f * 0.6
    if (tipo === 0) {
      g.font = `bold ${f * 2.6}px ui-monospace, Menlo, monospace`; g.fillText('G∃NOS', x0 + m, y0 + m)
      g.font = `${f}px ui-monospace, Menlo, monospace`
      g.fillText(`piezas ${est.piezas}/${est.total}`, x0 + m, y0 + f * 4); g.fillText(est.desp > 0.5 ? 'estado: DESPIECE' : est.piezas < est.total ? 'estado: ENSAMBLE' : 'estado: armado', x0 + m, y0 + f * 5.3)
      g.fillText(`fabricadas ${est.fab}`, x0 + m, y0 + f * 6.6)
      const w = (T - 2 * m) * est.piezas / Math.max(1, est.total); g.strokeRect(x0 + m, y0 + f * 8.4, T - 2 * m, f); g.fillRect(x0 + m, y0 + f * 8.4, w, f)
    } else if (tipo === 1 || tipo === 5) {
      for (let k = 0; k < 15; k++) {
        const n = (Math.floor(est.t * 6) + k * 37 + i * 11) % Math.max(1, est.total)
        g.fillText(`${String(n).padStart(4, '0')} ${['placa', 'costilla', 'vértebra', 'pistón', 'tornillo', 'cable', 'engranaje', 'pcb'][(n * 7) % 8].padEnd(9)} ${n < est.piezas ? 'OK' : '..'}`, x0 + m, y0 + m + k * f * 1.08)
      }
    } else if (tipo === 2) {
      g.lineWidth = Math.max(1, f / 7); g.beginPath()
      for (let k = 0; k <= 64; k++) { const x = x0 + m + (T - 2 * m) * k / 64; const y = y0 + T / 2 + Math.sin(k * 0.35 + est.t * 4 + i) * T * 0.18 * (0.5 + 0.5 * Math.sin(est.t * 0.7)) + (Math.random() - 0.5) * f * 0.6; if (k) g.lineTo(x, y); else g.moveTo(x, y) }
      g.stroke(); g.fillText(est.abre > 0.3 ? 'pulso: 0.01%' : 'pulso: —', x0 + m, y0 + m); g.fillText(`${(41 + Math.sin(est.t) * 0.6).toFixed(1)} °C`, x0 + m, y0 + T - f * 1.6)
    } else if (tipo === 3) {
      for (let k = 0; k < 15; k++) g.fillText(Array.from({ length: 7 }, hex).join(' '), x0 + m, y0 + m + k * f * 1.08)
    } else if (tipo === 4) {
      const cx = x0 + T / 2, cy = y0 + T / 2, r = T * 0.34; g.lineWidth = Math.max(1, f / 8)
      for (const s of [0, Math.PI]) { g.beginPath(); for (let k = 0; k < 4; k++) { const a = s + est.t * 0.4 + (k * 2 * Math.PI) / 3 - Math.PI / 2; if (k) g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); else g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) } g.stroke() }
      g.beginPath(); g.arc(cx, cy, r * 1.12, 0, Math.PI * 2); g.stroke(); g.fillText('núcleo', x0 + m, y0 + m)
    } else if (tipo === 6) {
      for (let k = 0; k < 8; k++) { const v = 0.5 + 0.45 * Math.sin(est.t * (0.6 + k * 0.23) + k); g.fillText(['CPU', 'GPU', 'SRV', 'MEM', 'I/O', 'TRQ', 'VOL', 'TMP'][k], x0 + m, y0 + m + k * f * 1.7); g.fillRect(x0 + m + f * 2.6, y0 + m + k * f * 1.7 + f * 0.15, (T - 2 * m - f * 2.6) * v, f * 0.75) }
    } else {
      for (let k = 0; k < 9; k++) g.fillText(LINEAS[(Math.floor(est.t * 0.5) + k + i * 3) % LINEAS.length], x0 + m, y0 + m + k * f * 1.5)
      if (Math.floor(est.t * 2) % 2) g.fillRect(x0 + m, y0 + m + 9 * f * 1.5, f * 0.6, f)
    }
    g.restore()
  }
  const actualizar = (est: Parameters<typeof dibujar>[1], n = 4) => { for (let k = 0; k < n; k++) { dibujar(turno, est); turno = (turno + 1) % 16 } }
  return { cv, actualizar, todo: (est: Parameters<typeof dibujar>[1]) => { for (let i = 0; i < 16; i++) dibujar(i, est) } }
}

type Frag = {
  nodo: InstanceType<typeof import('@babylonjs/core').TransformNode>; malla: InstanceType<typeof import('@babylonjs/core').Mesh>
  mat: InstanceType<typeof import('@babylonjs/core').ShaderMaterial>
  R: number; inc: number; giro: number; w: number; f0: number; bob: number; rot: [number, number, number]
  estado: 'vivo' | 'fuera' | 'llega'; aparece: number; tCambio: number; desde: number[] | null; mezcla: number; nace: number; hover: number
}

export default function GenosTaller({ config }: { config: AgentDomainConfig }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const sonidoRef = useRef<ReturnType<typeof crearSonido> | null>(null)
  const accionesRef = useRef<{ despiece: () => void; rearmar: () => void } | null>(null)
  const [fase, setFase] = useState<'carga' | 'listo' | 'error'>('carga')
  const [conSonido, setConSonido] = useState(false)
  const [despiezado, setDespiezado] = useState(false)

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
      type TN = InstanceType<typeof B.TransformNode>
      let engine: InstanceType<typeof B.Engine>
      try { engine = new B.Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' }, false) } catch { setFase('error'); return }
      cleanup = () => engine.dispose()
      const movil = window.matchMedia('(hover: none)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
      let escala = 1 / Math.min(window.devicePixelRatio || 1, movil ? 1.25 : 1.75)
      engine.setHardwareScalingLevel(escala)
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const scene = new B.Scene(engine)
      scene.useRightHandedSystem = true; scene.skipPointerMovePicking = true
      const NIEBLA = new B.Color3(0.004, 0.007, 0.009)
      scene.clearColor = new B.Color4(NIEBLA.r, NIEBLA.g, NIEBLA.b, 1)

      const [partes, man] = await Promise.all([
        bajar(`${config.base}.bin.gz`).then(parseNPX3).catch(() => null),
        fetch(`${config.base}.json`).then((r) => r.json()).catch(() => null),
      ])
      if (!partes || !man || disposed) { if (!disposed) setFase('error'); engine.dispose(); return }
      const CQ = man.cuarto, GD = man.genos
      const H0: number = CQ.H0, EG: number = CQ.escala_cuerpo, ALTO: number = CQ.techo
      const cv = (p: number[]) => new B.Vector3(p[0], p[2], -p[1])                       // (x, y, z) del taller → (x, z, −y)
      const conv = (src: Float32Array, piv?: V3) => {
        const out = new Float32Array(src.length), px = piv?.x ?? 0, py = piv?.y ?? 0, pz = piv?.z ?? 0
        for (let i = 0; i < src.length; i += 3) { out[i] = src[i] - px; out[i + 1] = src[i + 2] - py; out[i + 2] = -src[i + 1] - pz }
        return out
      }
      const ARO = cv(CQ.aro), R_ARO: number = CQ.r_aro

      // ---------- materiales ----------
      const LUZ_DIR = new B.Vector3(0.5, -0.55, 0.67).normalize()                       // de arriba, adelante y a la izquierda
      const PANT = [new B.Vector3(-3.2, 1.1, 1.6), new B.Vector3(2.6, 1.0, 2.2), new B.Vector3(2.4, 1.0, -2.4)]
      const mats: SM[] = []
      const luzComun = (m: SM) => {
        m.setVector3('uLuzDir', LUZ_DIR); m.setColor3('uNiebla', NIEBLA); m.setFloat('uDens', 0.05); m.setVector3('uAro', ARO.add(new B.Vector3(0, -0.15, 0))); m.setFloat('uAroK', 1)
        m.setArray3('uPant', PANT.flatMap((p) => [p.x, p.y, p.z])); m.setFloat('uPantK', 1); m.setVector4('uBrasa', new B.Vector4(0, H0, 0, 0)); m.setFloat('uEmis', 1)
        mats.push(m)
      }
      const UNI = ['uCam', 'uLuzDir', 'uNiebla', 'uDens', 'uAro', 'uAroK', 'uPant', 'uPantK', 'uBrasa', 'uEmis', 'uT']
      const matCuerpo = (nombre: string, defs: string[] = []) => {
        const m = new B.ShaderMaterial(nombre, scene, { vertexSource: VS_G, fragmentSource: FS_G }, {
          attributes: ['position', 'normal', 'color', 'emis', 'mr', 'pc'],
          uniforms: ['world', 'viewProjection', 'uArma', 'uDesp', 'uCentro', 'uScan', 'uOjos', ...UNI], defines: defs.map((d) => `#define ${d}`),
        })
        luzComun(m); m.setFloat('uArma', 0); m.setFloat('uDesp', 0); m.setVector3('uCentro', B.Vector3.Zero()); m.setVector4('uScan', B.Vector4.Zero()); m.setFloat('uOjos', 1)
        m.backFaceCulling = false; return m
      }
      const matCuarto = (nombre: string, defs: string[] = []) => {
        const m = new B.ShaderMaterial(nombre, scene, { vertexSource: VS_Q, fragmentSource: FS_Q }, {
          attributes: ['position', 'normal', 'color', 'emis', 'mr', 'xs', ...(defs.includes('PANTALLA') ? ['uv'] : [])],
          uniforms: ['world', 'viewProjection', 'uAparece', 'uEnc', ...UNI], samplers: defs.includes('PANTALLA') ? ['uTex'] : [], defines: defs.map((d) => `#define ${d}`),
        })
        luzComun(m); m.setFloat('uAparece', 1); m.setFloat('uEnc', 0); m.backFaceCulling = false; return m
      }
      const malla = (nombre: string, pt: Parte, piv?: V3, conPiezas = false) => {
        const P = conv(pt.P, piv), nv = P.length / 3
        const m = new B.Mesh(nombre, scene); const vd = new B.VertexData()
        vd.positions = P; vd.indices = pt.I; const N = new Float32Array(P.length); B.VertexData.ComputeNormals(P, pt.I, N); vd.normals = N
        vd.colors = pt.C; if (pt.UV) vd.uvs = pt.UV; vd.applyToMesh(m, false)
        m.setVerticesData('emis', pt.E, false, 1); m.setVerticesData('mr', pt.MR, false, 2); m.setVerticesData('xs', pt.X, false, 1)
        if (conPiezas && pt.K && pt.PZ) {
          const PC = new Float32Array(nv * 4), Z = pt.PZ
          for (let i = 0; i < nv; i++) { const k = pt.K[i] * 4; PC[4 * i] = Z[k] - (piv?.x ?? 0); PC[4 * i + 1] = Z[k + 2] - (piv?.y ?? 0); PC[4 * i + 2] = -Z[k + 1] - (piv?.z ?? 0); PC[4 * i + 3] = Z[k + 3] }
          m.setVerticesData('pc', PC, false, 4)
        }
        m.isPickable = false
        return m
      }

      // ---------- el cuarto ----------
      const pantallas = crearPantallas(movil ? 512 : 1024)
      const texP = new B.DynamicTexture('pantallas', pantallas.cv, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE)
      const mQ = matCuarto('cuarto'), mLed = matCuarto('leds', ['LED']), mPant = matCuarto('pantallas', ['PANTALLA']); mPant.setTexture('uTex', texP)
      mLed.setFloat('uEmis', 1.3)
      for (const [nm, pt] of partes) {
        if (!nm.startsWith('q_') || nm.startsWith('q_fab_')) continue
        const m = malla(nm, pt); m.material = nm === 'q_leds' ? mLed : nm === 'q_pantallas' ? mPant : mQ; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true
      }
      const haz = B.MeshBuilder.CreateCylinder('haz', { height: ALTO - 0.3, diameterTop: R_ARO * 2, diameterBottom: 3.2, tessellation: 40, cap: B.Mesh.NO_CAP }, scene)
      haz.position.set(ARO.x, (ALTO - 0.3) / 2, ARO.z); haz.isPickable = false
      const matHaz = new B.ShaderMaterial('haz', scene, { vertexSource: VS_H, fragmentSource: FS_H }, { attributes: ['position', 'normal'], uniforms: ['world', 'worldViewProjection', 'uCam', 'uT', 'uK', 'uAlto'], needAlphaBlending: true })
      matHaz.alphaMode = B.Engine.ALPHA_ONEONE; matHaz.disableDepthWrite = true; matHaz.backFaceCulling = false; matHaz.setFloat('uK', 0); matHaz.setFloat('uAlto', ALTO - 0.3); haz.material = matHaz

      // ---------- Genos: zonas colgadas de pivotes (torso fijo; brazos en el hombro; cabeza en la base del cuello) ----------
      const raiz = new B.TransformNode('genos', scene); raiz.position.set(0, H0, 0); raiz.scaling.setAll(EG)
      const PIVOTE = GD.cuello ? cv(GD.cuello) : new B.Vector3(0, -150, 45)              // base del cuello (v4: viene en el manifiesto)
      const HOMBRO_D = cv(GD.hombro), HOMBRO_I = new B.Vector3(-HOMBRO_D.x, HOMBRO_D.y, HOMBRO_D.z)
      const zonas: Record<string, { nodo: TN; piv: V3; mat: SM; centro: V3; n: number; lo: V3; hi: V3 }> = {}
      for (const [z, piv] of [['to', B.Vector3.Zero()], ['bd', HOMBRO_D], ['bi', HOMBRO_I], ['cb', PIVOTE]] as const) {
        const nodo = new B.TransformNode('z_' + z, scene); nodo.parent = raiz; nodo.position.copyFrom(piv)
        zonas[z] = { nodo, piv, mat: matCuerpo('m_' + z), centro: B.Vector3.Zero(), n: 0, lo: new B.Vector3(1e9, 1e9, 1e9), hi: new B.Vector3(-1e9, -1e9, -1e9) }
      }
      const mOjo = matCuerpo('ojo', ['OJO']), mBrasa = matCuerpo('brasa')
      const ABRE: number = GD.version >= 4 ? 30 : 13                                       // cuánto se corren las compuertas del pecho
      const nucleoL = cv(GD.nucleo), BRASA_L = new B.Vector3(nucleoL.x, nucleoL.y, -((GD.piso_nucleo as number) + 1.5))
      // llegadas: cuándo encaja cada pieza (para chispas y golpes) y dónde
      const llegadas: { t: number; z: string; c: V3 }[] = []
      let semilla = 7; const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647 }
      const g: Record<string, Malla> = {}
      let totalPiezas = 0
      for (const [nm, pt] of partes) {
        const info = man.partes[nm]; if (!info || info.zona === 'cuarto' || !pt.PZ) continue
        const zona = zonas[info.zona as string]; const base = nm.split('#')[0]
        const esBrasa = base === 'g_brasa', piv = esBrasa ? BRASA_L.clone() : zona.piv
        for (let k = 0; k < pt.PZ.length; k += 4) { pt.PZ[k + 3] = clamp(pt.PZ[k + 3] * 0.8 + azar() * 0.05, 0, 0.86) }   // orden → inicio
        const m = malla(nm, pt, piv, true)
        m.parent = esBrasa ? raiz : zona.nodo; if (esBrasa) m.position.copyFrom(BRASA_L)
        m.material = base === 'g_ojo_hex' ? mOjo : esBrasa ? mBrasa : zona.mat
        m.alwaysSelectAsActiveMesh = true                                                    // las piezas vuelan fuera de su caja
        g[nm] = m
        const Z = pt.PZ
        for (let k = 0; k < Z.length; k += 4) {
          const c = new B.Vector3(Z[k], Z[k + 2], -Z[k + 1]).subtract(piv)
          if (!esBrasa) { zona.centro.addInPlace(c); zona.n++; zona.lo.minimizeInPlace(c); zona.hi.maximizeInPlace(c) }
          if (azar() < 0.35) llegadas.push({ t: Z[k + 3] + 0.14, z: esBrasa ? 'brasa' : info.zona, c })
          totalPiezas++
        }
      }
      llegadas.sort((a, b) => a.t - b.t)
      for (const z of Object.values(zonas)) { z.centro.scaleInPlace(1 / Math.max(1, z.n)); z.mat.setVector3('uCentro', z.centro) }
      mOjo.setVector3('uCentro', zonas.cb.centro); mBrasa.setVector3('uCentro', B.Vector3.Zero())
      const matsG = [...Object.values(zonas).map((z) => z.mat), mOjo, mBrasa]
      // cuerpos invisibles para apuntar (elipsoides del tamaño de cada zona): mucho más barato que apuntar a medio millón de triángulos
      const proxis: Malla[] = []
      for (const [k, z] of Object.entries(zonas)) {
        const s = B.MeshBuilder.CreateSphere('px_' + k, { diameter: 1, segments: 12 }, scene)
        s.parent = z.nodo; s.position.copyFrom(z.lo.add(z.hi).scale(0.5)); s.scaling.copyFrom(z.hi.subtract(z.lo).add(new B.Vector3(60, 60, 60)))
        s.isVisible = false; s.isPickable = true; s.metadata = k; proxis.push(s)
      }

      // cables de la nuca: van de la cabeza al aro y se rehacen cuando la cabeza gira
      const anclasNuca = (man.mecanico.anclas as [number[], number[], number, string][]).filter((a) => a[3] === 'nuca')
      const LADOS = 7, SEG = 24
      const nuca = anclasNuca.length ? (() => {
        const nV = anclasNuca.length * (SEG + 1) * LADOS, P = new Float32Array(nV * 3), N = new Float32Array(nV * 3), I: number[] = []
        for (let c = 0; c < anclasNuca.length; c++) for (let i = 0; i < SEG; i++) for (let j = 0; j < LADOS; j++) {
          const a = (c * (SEG + 1) + i) * LADOS + j, b = (c * (SEG + 1) + i) * LADOS + ((j + 1) % LADOS); I.push(a, a + LADOS, b, b, a + LADOS, b + LADOS)
        }
        const m = new B.Mesh('nuca', scene); const vd = new B.VertexData(); vd.positions = P; vd.normals = N; vd.indices = I
        const n = nV, C = new Float32Array(n * 4); for (let i = 0; i < n; i++) C.set([0.012, 0.013, 0.015, 1], 4 * i)
        vd.colors = C; vd.applyToMesh(m, true); m.setVerticesData('emis', new Float32Array(n), false, 1); m.setVerticesData('mr', new Float32Array(n * 2).fill(0.3), false, 2); m.setVerticesData('xs', new Float32Array(n), false, 1)
        m.material = mQ; m.isPickable = false; m.alwaysSelectAsActiveMesh = true
        return { m, P, N }
      })() : null
      const tA = new B.Vector3(), tB = new B.Vector3(), tT = new B.Vector3(), tN = new B.Vector3(), tBi = new B.Vector3()
      const rehacerNuca = () => {
        if (!nuca) return
        const W = zonas.cb.nodo.getWorldMatrix(); let o = 0
        for (const [p, d, r] of anclasNuca) {
          const w = B.Vector3.TransformCoordinates(cv(p).subtract(PIVOTE), W), dd = B.Vector3.TransformNormal(cv(d), W).normalize()
          const ang = Math.atan2(w.z - ARO.z, w.x - ARO.x), top = new B.Vector3(ARO.x + Math.cos(ang) * R_ARO, ARO.y, ARO.z + Math.sin(ang) * R_ARO)
          const c1 = w.add(dd.scale(0.35)), c2 = top.add(new B.Vector3(0, -0.5, 0)), R = r * EG
          let prevN: V3 | null = null
          for (let i = 0; i <= SEG; i++) {
            const s = i / SEG, u = 1 - s
            tA.set(u * u * u * w.x + 3 * u * u * s * c1.x + 3 * u * s * s * c2.x + s * s * s * top.x, u * u * u * w.y + 3 * u * u * s * c1.y + 3 * u * s * s * c2.y + s * s * s * top.y, u * u * u * w.z + 3 * u * u * s * c1.z + 3 * u * s * s * c2.z + s * s * s * top.z)
            tT.set(3 * u * u * (c1.x - w.x) + 6 * u * s * (c2.x - c1.x) + 3 * s * s * (top.x - c2.x), 3 * u * u * (c1.y - w.y) + 6 * u * s * (c2.y - c1.y) + 3 * s * s * (top.y - c2.y), 3 * u * u * (c1.z - w.z) + 6 * u * s * (c2.z - c1.z) + 3 * s * s * (top.z - c2.z)).normalize()
            if (!prevN) { B.Vector3.CrossToRef(tT, Math.abs(tT.y) < 0.9 ? B.Axis.Y : B.Axis.X, tN); tN.normalize(); prevN = tN.clone() }
            else { tN.copyFrom(prevN).subtractInPlace(tT.scale(B.Vector3.Dot(prevN, tT))).normalize(); prevN.copyFrom(tN) }
            B.Vector3.CrossToRef(tT, tN, tBi)
            for (let j = 0; j < LADOS; j++) {
              const a = (j / LADOS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a)
              tB.set(tN.x * ca + tBi.x * sa, tN.y * ca + tBi.y * sa, tN.z * ca + tBi.z * sa)
              nuca.P[o] = tA.x + tB.x * R; nuca.P[o + 1] = tA.y + tB.y * R; nuca.P[o + 2] = tA.z + tB.z * R
              nuca.N[o] = tB.x; nuca.N[o + 1] = tB.y; nuca.N[o + 2] = tB.z; o += 3
            }
          }
        }
        nuca.m.updateVerticesData(B.VertexBuffer.PositionKind, nuca.P); nuca.m.updateVerticesData(B.VertexBuffer.NormalKind, nuca.N)
      }

      // ---------- piezas que fabrica ----------
      const tipos: string[] = CQ.fabrica
      const protos = new Map<string, Malla>()
      for (const t of tipos) { const pt = partes.get('q_fab_' + t); if (pt) { const m = malla('p_' + t, pt); m.setEnabled(false); protos.set(t, m) } }
      const frags: Frag[] = []
      const CENTRO = new B.Vector3(0, H0 - 0.45, 0)
      const nuevoFrag = (tipo: string, i: number): Frag | null => {
        const p = protos.get(tipo); if (!p) return null
        const nodo = new B.TransformNode('frag' + i, scene); nodo.scaling.setAll(2.4)
        const malla_ = p.clone('f' + i, nodo); malla_.setEnabled(true); malla_.isPickable = false
        const mat = matCuarto('mf' + i, ['FAB']); malla_.material = mat
        return { nodo, malla: malla_, mat, R: 1.25 + Math.random() * 0.7, inc: (Math.random() - 0.5) * 0.6, giro: Math.random() * Math.PI, w: (0.1 + Math.random() * 0.08) * (i % 2 ? 1 : -1),
          f0: Math.random() * Math.PI * 2, bob: Math.random() * 6, rot: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5].map((x) => x * 0.9) as [number, number, number],
          estado: 'fuera', aparece: 0, tCambio: -100, desde: null, mezcla: 1, nace: 0, hover: 0 }
      }
      let nFrag = 0, fabricadas = 0
      const orbita = (f: Frag, t: number, out: V3) => {
        const a = f.f0 + f.w * t, x = Math.cos(a) * f.R, z = Math.sin(a) * f.R
        const y = Math.sin(a) * f.R * Math.sin(f.inc), z2 = z * Math.cos(f.inc), cg = Math.cos(f.giro), sg = Math.sin(f.giro)
        out.set(CENTRO.x + x * cg - z2 * sg, CENTRO.y + y + 0.06 * Math.sin(t * 0.9 + f.bob), CENTRO.z + x * sg + z2 * cg)
        return out
      }

      // ---------- partículas ----------
      const sistema = (nombre: string, N: number, modo: '' | 'MOTA', col: InstanceType<typeof B.Color3>) => {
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
          attributes: ['position', 'a0', 'a1', 'a2'], uniforms: ['viewProjection', 'uT', 'uDer', 'uArr', 'uArriba', 'uAbajo', 'uCol'],
          defines: modo ? [`#define ${modo}`] : [], needAlphaBlending: true,
        })
        mat.alphaMode = B.Engine.ALPHA_ONEONE; mat.disableDepthWrite = true; mat.backFaceCulling = false; mat.setColor3('uCol', col)
        mat.setFloat('uArriba', ALTO - 0.3); mat.setFloat('uAbajo', 0)
        m.material = mat
        return { m, mat, A0, A1, A2, N, i: 0 }
      }
      const NM = movil ? 500 : 1200
      const motas = sistema('motas', NM, 'MOTA', new B.Color3(0.32, 0.55, 0.9))
      for (let i = 0; i < NM; i++) {
        const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 1.6
        const v0 = [ARO.x + Math.cos(a) * r, Math.random() * (ALTO - 0.3), ARO.z + Math.sin(a) * r, Math.random()], v1 = [0.05 + Math.random() * 0.2, Math.random(), 0, 0], v2 = [0, 0, 0, 0.004 + Math.random() * 0.008]
        for (let k = 0; k < 4; k++) { motas.A0.set(v0, (4 * i + k) * 4); motas.A1.set(v1, (4 * i + k) * 4); motas.A2.set(v2, (4 * i + k) * 4) }
      }
      motas.m.updateVerticesData('a0', motas.A0); motas.m.updateVerticesData('a1', motas.A1); motas.m.updateVerticesData('a2', motas.A2)
      const chispas = sistema('chispas', movil ? 900 : 2200, '', new B.Color3(1.0, 0.55, 0.2))
      const arco = sistema('arco', movil ? 700 : 1600, '', new B.Color3(0.55, 0.8, 1.0))
      const sucios = new Set<ReturnType<typeof sistema>>()
      const volar = (S: ReturnType<typeof sistema>, n: number, de: () => number[], a: () => number[], t0: number, dur: number, curva = 0.5, tam = 0.008) => {
        for (let j = 0; j < n; j++) {
          const p0 = de(), p1 = a(), t = t0 + Math.random() * dur * 0.3, d = dur * (0.6 + Math.random() * 0.4)
          const c = [(p0[0] + p1[0]) / 2 + (Math.random() - 0.5) * curva, Math.max(p0[1], p1[1]) + curva * Math.random() * 0.6, (p0[2] + p1[2]) / 2 + (Math.random() - 0.5) * curva]
          const i = S.i; S.i = (S.i + 1) % S.N
          for (let k = 0; k < 4; k++) { const o = (4 * i + k) * 4; S.A0.set([p0[0], p0[1], p0[2], t], o); S.A1.set([p1[0], p1[1], p1[2], d], o); S.A2.set([c[0], c[1], c[2], tam * (0.6 + Math.random() * 0.8)], o) }
        }
        sucios.add(S)
      }
      const chisporroteo = (w: V3, n: number, t: number, alcance = 0.35) => volar(chispas, n, () => [w.x, w.y, w.z], () => [w.x + (Math.random() - 0.5) * alcance, w.y - Math.random() * alcance * 1.6, w.z + (Math.random() - 0.5) * alcance], t, 0.7, 0.25, 0.006)
      const PALMA_D = cv(GD.palma).subtract(HOMBRO_D).add(cv(GD.normal_palma).scale(16)), PALMA_I = new B.Vector3(-PALMA_D.x, PALMA_D.y, PALMA_D.z)
      const palmaW = (lado: 'd' | 'i') => B.Vector3.TransformCoordinates(lado === 'd' ? PALMA_D : PALMA_I, zonas[lado === 'd' ? 'bd' : 'bi'].nodo.getWorldMatrix())

      // halo de la brasa
      const halo = B.MeshBuilder.CreatePlane('halo', { size: 1 }, scene); halo.billboardMode = B.Mesh.BILLBOARDMODE_ALL; halo.isPickable = false
      const matHalo = new B.ShaderMaterial('halo', scene, {
        vertexSource: 'precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection; varying vec2 vUV; void main() { vUV = uv * 2.0 - 1.0; gl_Position = worldViewProjection * vec4(position, 1.0); }',
        fragmentSource: 'precision highp float; varying vec2 vUV; uniform float uK; uniform float uT; void main() { float d = length(vUV); float a = exp(-d * d * 7.0) * 1.4 + exp(-d * 3.2) * 0.35; float r = 0.9 + 0.1 * sin(atan(vUV.y, vUV.x) * 7.0 + uT * 2.0); gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * a * r * uK, 1.0); }',
      }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'uK', 'uT'], needAlphaBlending: true })
      matHalo.alphaMode = B.Engine.ALPHA_ONEONE; matHalo.disableDepthWrite = true; matHalo.backFaceCulling = false; matHalo.setFloat('uK', 0); halo.material = matHalo; halo.setEnabled(false)

      // ---------- estado ----------
      const DUR_ARMA = quieto ? 3 : 9.5
      const st = {
        t: 0, entrada: 0, mira: new B.Vector3(0, H0, -6), yaw: 0, pitch: 0, ojos: 1, scan: 0, scanZ: '', scanP: B.Vector3.Zero(), hover: false,
        abre: 0, abreT: -100, arma: 0, tArma: -1, sentido: 1, desp: 0, despObj: 0, enc: 0, iLlegada: 0, gesto: -100, gestoP: B.Vector3.Zero(), autoFab: 0, nucaYaw: 99, nucaPitch: 99, nucaDesp: 99,
      }

      // ---------- cámara y posproceso ----------
      const OBJ_T = new B.Vector3(0, H0 - 0.42, 0)
      const RAD0 = movil ? 4.9 : 4.1
      const cam = new B.ArcRotateCamera('cam', -Math.PI / 2 + 0.3, 1.5, RAD0, OBJ_T.clone(), scene)
      cam.fov = movil ? 0.95 : 0.78; cam.minZ = 0.03; cam.maxZ = 60; cam.lowerBetaLimit = 0.75; cam.upperBetaLimit = 1.9; cam.lowerRadiusLimit = 1.3; cam.upperRadiusLimit = 6
      cam.lowerAlphaLimit = -Math.PI / 2 - 1.2; cam.upperAlphaLimit = -Math.PI / 2 + 1.2
      cam.attachControl(canvas, true); cam.inputs.removeByType('ArcRotateCameraMouseWheelInput'); cam.panningSensibility = 0
      cam.angularSensibilityX = 2400; cam.angularSensibilityY = 2800; cam.inertia = 0.86
      let ultimoArrastre = -100
      const ip = scene.imageProcessingConfiguration
      ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.4; ip.contrast = 1.2
      ip.vignetteEnabled = true; ip.vignetteWeight = 2.6; ip.vignetteColor = new B.Color4(0, 0, 0, 0)
      const pp = new B.DefaultRenderingPipeline('pp', true, scene, [cam])
      pp.samples = movil ? 1 : 4; pp.fxaaEnabled = movil
      pp.bloomEnabled = true; pp.bloomThreshold = 0.62; pp.bloomWeight = 0.7; pp.bloomKernel = movil ? 32 : 64; pp.bloomScale = 0.5
      pp.grainEnabled = true; pp.grain.intensity = 8; pp.grain.animated = true
      pp.chromaticAberrationEnabled = !quieto && !movil; pp.chromaticAberration.aberrationAmount = 6; pp.chromaticAberration.radialIntensity = 1

      // ---------- interacción ----------
      const rayo = (ex: number, ey: number) => { const r = canvas.getBoundingClientRect(); return scene.createPickingRay(ex - r.left, ey - r.top, B.Matrix.Identity(), cam) }
      const inv = new B.Matrix()
      const aLocalDe = (n: TN, w: V3) => { n.getWorldMatrix().invertToRef(inv); return B.Vector3.TransformCoordinates(w, inv) }
      const tocaGenos = (ex: number, ey: number) => scene.pickWithRay(rayo(ex, ey), (m) => proxis.includes(m as Malla))
      const tocaFrag = (ex: number, ey: number) => {
        const pr = rayo(ex, ey); let mejor: Frag | null = null, dm = 1e9
        for (const f of frags) {
          if (f.estado !== 'vivo') continue
          const c = f.nodo.position, oc = c.subtract(pr.origin), t = B.Vector3.Dot(oc, pr.direction); if (t < 0) continue
          const d = oc.subtract(pr.direction.scale(t)).length(); if (d < 0.24 && t < dm) { dm = t; mejor = f }
        }
        return mejor
      }
      const enElAire = (ex: number, ey: number) => {
        const pr = rayo(ex, ey), nrm = cam.position.subtract(CENTRO).normalize()
        const den = B.Vector3.Dot(pr.direction, nrm); if (Math.abs(den) < 1e-4) return null
        const t = B.Vector3.Dot(CENTRO.subtract(pr.origin), nrm) / den; if (t < 0) return null
        const p = pr.origin.add(pr.direction.scale(t)), d = p.subtract(CENTRO)
        const L = d.length(); if (L > 2.2) p.copyFrom(CENTRO.add(d.scale(2.2 / L)))
        p.y = clamp(p.y, 0.7, ALTO - 0.7); return p
      }
      const listoArmado = () => st.arma >= 1.1
      const fabricar = (p: V3) => {
        if (!listoArmado()) return
        let libre = frags.find((f) => f.estado === 'fuera' && st.t - f.tCambio > 1.2 && !f.desde)
        if (frags.filter((f) => f.estado !== 'fuera').length >= (movil ? 7 : 10)) { const viejo = frags.filter((f) => f.estado === 'vivo').sort((a, b) => a.nace - b.nace)[0]; if (viejo) desarmar(viejo, false) }
        if (!libre) { const f = nuevoFrag(tipos[nFrag % tipos.length], nFrag++); if (!f) return; frags.push(f); libre = f }
        const f = libre, dur = 1.6, lado = aLocalDe(raiz, p).x >= 0 ? 'd' : 'i'
        f.R = clamp(B.Vector3.Distance(p, CENTRO), 1.15, 2.1); f.f0 = Math.random() * 6.28 - f.w * (st.t + dur + 2.4)
        f.desde = [p.x, p.y, p.z]; f.mezcla = 0; f.nace = st.t; f.aparece = 0
        f.nodo.position.copyFrom(p); f.estado = 'llega'; f.tCambio = st.t + dur
        const pa = palmaW(lado)
        volar(arco, movil ? 160 : 340, () => [pa.x, pa.y, pa.z], () => [p.x + (Math.random() - 0.5) * 0.2, p.y + (Math.random() - 0.5) * 0.2, p.z + (Math.random() - 0.5) * 0.2], st.t, dur * 0.8, 0.35, 0.006)
        st.mira.copyFrom(p); st.ojos = 2.4; st.gesto = st.t; st.gestoP.copyFrom(p); fabricadas++; son()?.soldar(dur * 0.8)
      }
      const desarmar = (f: Frag, volver = true) => {
        if (f.estado !== 'vivo') return
        const c = f.nodo.position.clone(); f.estado = 'fuera'; f.tCambio = st.t; f.desde = null
        chisporroteo(c, movil ? 60 : 140, st.t, 0.6); st.mira.copyFrom(c); son()?.golpe(0.7)
        if (volver) window.setTimeout(() => { if (!disposed && f.estado === 'fuera') { orbita(f, st.t + 1.6, tA); fabricar(tA.clone()) } }, 5200 + Math.random() * 2500)
      }
      const despiece = (on?: boolean) => {
        if (!listoArmado()) return
        st.despObj = on === undefined ? (st.despObj > 0.5 ? 0 : 1) : on ? 1 : 0; son()?.servo(st.despObj > 0.5); setDespiezado(st.despObj > 0.5)
      }
      const rearmar = () => { if (!listoArmado()) return; st.sentido = -1; st.despObj = 0; setDespiezado(false); son()?.servo(false) }   // se desarma al revés y se vuelve a armar
      accionesRef.current = { despiece: () => despiece(), rearmar }
      const abrirPecho = () => { if (!listoArmado() || st.t - st.abreT < 6.5) return; st.abreT = st.t; st.despObj = 0; setDespiezado(false); son()?.calor() }

      let down: { x: number; y: number; t: number; genos: boolean } | null = null, largo = 0, ultimoHover = 0
      const onMove = (e: PointerEvent) => {
        st.entrada = st.t
        if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { ultimoArrastre = st.t; clearTimeout(largo) }
        const p = enElAire(e.clientX, e.clientY); if (p) st.mira.copyFrom(p)
        const ahora = performance.now(); if (e.pointerType !== 'mouse' || ahora - ultimoHover < 45) return
        ultimoHover = ahora
        const hit = tocaGenos(e.clientX, e.clientY)
        if (hit?.hit && hit.pickedPoint && hit.pickedMesh) { st.hover = true; st.scanZ = hit.pickedMesh.metadata as string; st.scanP.copyFrom(aLocalDe(zonas[st.scanZ].nodo, hit.pickedPoint)) } else st.hover = false
        const f = tocaFrag(e.clientX, e.clientY); for (const x of frags) x.hover = x === f ? 1 : 0
        canvas.style.cursor = st.hover || f ? 'pointer' : 'crosshair'
      }
      const onDown = (e: PointerEvent) => {
        st.entrada = st.t
        const hit = tocaGenos(e.clientX, e.clientY); down = { x: e.clientX, y: e.clientY, t: performance.now(), genos: !!hit?.hit }
        if (hit?.hit && e.pointerType !== 'mouse') largo = window.setTimeout(() => { abrirPecho(); down = null }, 650)
      }
      let clicGenos = 0
      const onUp = (e: PointerEvent) => {
        clearTimeout(largo)
        if (!down) return
        const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 450, sobre = down.genos; down = null
        if (!click) return
        const f = tocaFrag(e.clientX, e.clientY)
        if (f) { desarmar(f); return }
        if (sobre) { window.clearTimeout(clicGenos); clicGenos = window.setTimeout(() => despiece(), 260); return }   // espera por si es doble clic
        const p = enElAire(e.clientX, e.clientY); if (p) fabricar(p)
      }
      const onDbl = (e: MouseEvent) => { if (tocaGenos(e.clientX, e.clientY)?.hit) { window.clearTimeout(clicGenos); abrirPecho() } }
      const onKey = (e: KeyboardEvent) => {
        st.entrada = st.t
        if (e.key === 'Enter') { const a = Math.random() * 6.28; fabricar(new B.Vector3(CENTRO.x + Math.cos(a) * 1.5, CENTRO.y + (Math.random() - 0.3) * 0.7, CENTRO.z - Math.abs(Math.sin(a)) * 1.2)); e.preventDefault() }
        else if (e.key === ' ') { abrirPecho(); e.preventDefault() }
        else if (e.key === 'x' || e.key === 'X') despiece()
        else if (e.key === 'r' || e.key === 'R') rearmar()
        else if (e.key === 'd' || e.key === 'D') { const v = frags.filter((f) => f.estado === 'vivo'); if (v.length) desarmar(v[Math.floor(Math.random() * v.length)]) }
      }
      const onLeave = () => { st.hover = false; for (const x of frags) x.hover = 0 }
      canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp)
      canvas.addEventListener('dblclick', onDbl); canvas.addEventListener('keydown', onKey); canvas.addEventListener('pointerleave', onLeave)

      // ---------- vida ----------
      const tmp = new B.Vector3(), tmpL = new B.Vector3()
      let hudT = 0, pantT = 0
      const vivir = (dt: number) => {
        const t = st.t, lento = quieto ? 0.3 : 1
        // encendido del cuarto, después el ensamble
        st.enc = Math.min(1, st.enc + dt / 2.2)
        if (st.tArma < 0) st.tArma = t + 1.6
        const armaAntes = st.arma
        if (st.sentido < 0) {
          st.arma = Math.max(0, st.arma - dt * 0.55)
          if (st.arma === 0) { st.sentido = 1; st.tArma = t + 0.6; st.iLlegada = 0 }
        } else if (st.arma < 1.15 && t > st.tArma) st.arma = Math.min(1.15, st.arma + (dt / DUR_ARMA) * (0.55 + 0.9 * sst(0, 0.5, st.arma)))
        // chispas y golpes de las piezas que encajan
        while (st.sentido > 0 && st.iLlegada < llegadas.length && llegadas[st.iLlegada].t <= st.arma) {
          const L = llegadas[st.iLlegada++]
          if (armaAntes === 0 && st.arma > 0.5) continue
          const w = B.Vector3.TransformCoordinates(L.c, L.z === 'brasa' ? raiz.getWorldMatrix() : zonas[L.z].nodo.getWorldMatrix())
          if (Math.random() < (movil ? 0.25 : 0.5)) chisporroteo(w, movil ? 4 : 7, t, 0.25)
          if (Math.random() < 0.3) son()?.golpe(L.z === 'cb' ? 1.3 : L.z === 'to' ? 0.8 : 1)
        }
        // cuelga: respira apenas (el torso no se mueve, así los mazos de la espalda siguen enchufados)
        const ag = t - st.gesto, gw = sst(0, 0.45, ag) * (1 - sst(2.2, 3.2, ag))
        const gl = aLocalDe(raiz, st.gestoP)
        st.desp += (st.despObj - st.desp) * (1 - Math.exp(-dt * 2.2))
        const dsp = sst(0, 1, st.desp)
        for (const [k, sgn] of [['bd', 1], ['bi', -1]] as const) {
          const z = zonas[k], h = z.piv, mio = sgn * gl.x > -40
          const alza = clamp(0.2 + (gl.y - (h.y - 300)) / 1300, 0.04, 0.4) * (mio ? 1 : 0.3)
          const giro = clamp(Math.atan2(-(gl.x - h.x), -(gl.z - h.z)) * 0.5, -0.5, 0.5) * (mio ? 1 : 0.2)
          const ox = 0.03 * Math.sin(t * 0.5 * lento + sgn) + alza * gw, oy = giro * gw, oz = sgn * (0.015 * Math.sin(t * 0.4 * lento) + 0.12 * st.abre)
          const n = z.nodo
          n.rotation.x += (ox - n.rotation.x) * (1 - Math.exp(-dt * 4)); n.rotation.y += (oy - n.rotation.y) * (1 - Math.exp(-dt * 4)); n.rotation.z += (oz - n.rotation.z) * (1 - Math.exp(-dt * 3))
          n.position.set(h.x + sgn * 170 * dsp, h.y, h.z)
        }
        // mirada
        const abierto = t - st.abreT < 5.2
        st.abre += ((abierto ? 1 : 0) - st.abre) * (1 - Math.exp(-dt * (abierto ? 2.2 : 3)))
        tmpL.copyFrom(aLocalDe(raiz, st.mira)).subtractInPlace(PIVOTE)
        let yaw = Math.atan2(-tmpL.x, -tmpL.z), pitch = Math.atan2(tmpL.y - 150, Math.hypot(tmpL.x, tmpL.z))
        if (t - st.entrada > 7) { yaw = 0.2 * Math.sin(t * 0.17); pitch = 0.05 * Math.sin(t * 0.23) }
        yaw = clamp(yaw, -0.32, 0.32); pitch = clamp(pitch, -0.26, 0.18)
        if (st.abre > 0.05) { yaw *= 1 - st.abre; pitch = pitch * (1 - st.abre) - 0.3 * st.abre }
        if (st.arma < 1) { yaw *= st.arma; pitch = pitch * st.arma - 0.25 * (1 - st.arma) }
        const kk = 1 - Math.exp(-dt * 1.8)
        st.yaw += (yaw - st.yaw) * kk; st.pitch += (pitch - st.pitch) * kk
        zonas.cb.nodo.rotation.set(-st.pitch, st.yaw, 0); zonas.cb.nodo.position.set(PIVOTE.x, PIVOTE.y + 150 * dsp, PIVOTE.z)
        if (Math.abs(st.yaw - st.nucaYaw) + Math.abs(st.pitch - st.nucaPitch) + Math.abs(dsp - st.nucaDesp) > 0.002) { st.nucaYaw = st.yaw; st.nucaPitch = st.pitch; st.nucaDesp = dsp; rehacerNuca() }
        st.ojos += (1 - st.ojos) * (1 - Math.exp(-dt * 1.2))
        // el pecho: compuertas, brasa, halo, chispas cálidas
        const ab = sst(0, 1, st.abre)
        for (const [k, s] of [['g_compuerta_d', 1], ['g_compuerta_i', -1]] as const) g[k]?.position.set(s * ABRE * ab, 0, -4 * ab)
        const fl = 0.85 + 0.15 * Math.sin(t * 9.0) * Math.sin(t * 5.3)
        const latido = 1 + 0.18 * Math.max(0, Math.sin(t * 7.2)) ** 8 + 0.1 * Math.max(0, Math.sin(t * 7.2 - 0.9)) ** 8
        mBrasa.setFloat('uEmis', 0.2 + 0.6 * ab * fl * latido)
        g.g_brasa?.scaling.setAll(1 + 2.2 * ab * latido)
        const bw = B.Vector3.TransformCoordinates(BRASA_L, raiz.getWorldMatrix())
        halo.setEnabled(ab > 0.01); halo.position.set(bw.x, bw.y, bw.z - 0.05); halo.scaling.setAll(0.28 + 0.12 * ab * latido)
        matHalo.setFloat('uK', ab * fl * latido); matHalo.setFloat('uT', t)
        if (ab > 0.5 && Math.random() < dt * 8) volar(chispas, movil ? 3 : 6, () => [bw.x, bw.y, bw.z - 0.04], () => [bw.x + (Math.random() - 0.5) * 0.7, bw.y + 0.3 + Math.random() * 0.6, bw.z - 0.2 - Math.random() * 0.4], t, 2.0, 0.3, 0.005)
        // escaneo de piezas
        st.scan += ((st.hover ? 1 : 0) - st.scan) * (1 - Math.exp(-dt * 6))
        for (const [k, z] of Object.entries(zonas)) z.mat.setVector4('uScan', k === st.scanZ ? new B.Vector4(st.scanP.x, st.scanP.y, st.scanP.z, st.scan * (0.6 + 0.4 * dsp)) : B.Vector4.Zero())
        const bra = new B.Vector4(bw.x, bw.y, bw.z - 0.04, 0.9 * ab * fl)
        for (const m of matsG) { m.setFloat('uArma', st.arma); m.setFloat('uDesp', st.desp) }
        mOjo.setFloat('uOjos', st.ojos * sst(0.95, 1.1, st.arma))
        for (const m of mats) { m.setVector3('uCam', cam.position); m.setFloat('uT', t); m.setVector4('uBrasa', bra); m.setFloat('uAroK', 0.15 + 0.85 * sst(0, 1, st.enc)); m.setFloat('uPantK', st.enc) }
        mLed.setFloat('uEnc', st.enc); mPant.setFloat('uEnc', st.enc)
        // fabrica solo: tres piezas al terminar de armarse y, si nadie toca, una cada tanto
        if (listoArmado() && (st.autoFab < 3 ? t - st.autoFab * 1.8 - st.tArma - DUR_ARMA > 1.0 : t - st.entrada > 12 && Math.random() < dt / 9)) {
          if (st.autoFab < 3) st.autoFab++
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4; fabricar(new B.Vector3(CENTRO.x + Math.cos(a) * 1.5, CENTRO.y + (Math.random() - 0.4) * 0.8, CENTRO.z + Math.sin(a) * 1.2))
        }
        // fragmentos
        for (const f of frags) {
          if (f.estado === 'llega' && t >= f.tCambio) { f.estado = 'vivo'; chisporroteo(f.nodo.position, movil ? 20 : 40, t, 0.4); son()?.golpe(1.4) }
          const objetivo = f.estado === 'fuera' ? 0 : f.estado === 'llega' ? clamp(1 - (f.tCambio - t) / 1.2, 0, 1) : 1
          f.aparece += (objetivo - f.aparece) * (1 - Math.exp(-dt * (objetivo ? 4 : 8)))
          f.malla.setEnabled(f.aparece > 0.01)
          orbita(f, t, tmp)
          if (f.desde) {
            if (f.estado === 'vivo') f.mezcla = Math.min(1, f.mezcla + dt / 2.6)
            const m = sst(0, 1, f.mezcla); f.nodo.position.set(f.desde[0] + (tmp.x - f.desde[0]) * m, f.desde[1] + (tmp.y - f.desde[1]) * m, f.desde[2] + (tmp.z - f.desde[2]) * m)
            if (f.mezcla >= 1) f.desde = null
          } else if (f.estado !== 'fuera' || f.aparece > 0.01) f.nodo.position.copyFrom(tmp)
          f.nodo.rotation.x += f.rot[0] * dt * lento; f.nodo.rotation.y += f.rot[1] * dt * lento; f.nodo.rotation.z += f.rot[2] * dt * lento
          const esc = 2.4 * (1 + 0.25 * f.hover); f.nodo.scaling.setAll(f.nodo.scaling.x + (esc - f.nodo.scaling.x) * (1 - Math.exp(-dt * 8)))
          f.mat.setFloat('uAparece', f.aparece); f.mat.setFloat('uEmis', 1 + 1.5 * f.hover)
        }
        // pantallas y contador
        const piezas = Math.round(totalPiezas * clamp(st.arma / 1.0, 0, 1))
        pantT -= dt
        if (pantT < 0 && st.enc > 0.2) { pantT = movil ? 0.2 : 0.1; pantallas.actualizar({ piezas, total: totalPiezas, desp: st.desp, abre: st.abre, t, fab: fabricadas }, movil ? 2 : 4); texP.update(false) }
        hudT -= dt
        if (hudT < 0 && hudRef.current) { hudT = 0.12; hudRef.current.textContent = `${st.desp > 0.5 ? 'DESPIECE' : piezas < totalPiezas ? 'ENSAMBLE' : 'G∃NOS'} · ${String(piezas).padStart(4, '0')}/${totalPiezas} piezas` }
      }

      // ---------- efectos por cuadro ----------
      const efectos = () => {
        const t = st.t
        const view = cam.getViewMatrix(); const der = new B.Vector3(view.m[0], view.m[4], view.m[8]), arr = new B.Vector3(view.m[1], view.m[5], view.m[9])
        for (const S of [motas, chispas, arco]) { S.mat.setFloat('uT', t); S.mat.setVector3('uDer', der); S.mat.setVector3('uArr', arr) }
        motas.mat.setColor3('uCol', new B.Color3(0.32, 0.55, 0.9).scale(st.enc))
        for (const S of sucios) { S.m.updateVerticesData('a0', S.A0); S.m.updateVerticesData('a1', S.A1); S.m.updateVerticesData('a2', S.A2) }
        sucios.clear()
        matHaz.setVector3('uCam', cam.position); matHaz.setFloat('uT', t); matHaz.setFloat('uK', (0.075 + 0.015 * Math.sin(t * 0.5)) * st.enc)
      }

      // ---------- cámara: deriva lenta, planos cuando nadie toca ----------
      const camara = (dt: number) => {
        const t = st.t
        const objT = OBJ_T.clone()
        if (t - ultimoArrastre > 5) {
          let rad = RAD0, beta = 1.5, aOff = 0.3 * Math.sin(t * 0.05)
          if (st.arma < 1.1) { rad = RAD0 * (1.15 - 0.15 * sst(0, 1, st.arma)); beta = 1.42 }
          else if (t - st.entrada > 16 && !quieto) {
            const plano = Math.floor((t - st.entrada) / 9) % 4
            if (plano === 1) { rad = 1.7; beta = 1.55; objT.y = H0 - 0.02; aOff = -0.2 }                     // la cara
            else if (plano === 2) { rad = 3.4; beta = 1.85; objT.y = H0 + 0.2; aOff = 0.45 }                // desde abajo: cables y aro
            else if (plano === 3) { rad = 5.6; beta = 1.38; aOff = -0.7 }                                    // el cuarto
          }
          if (st.desp > 0.3) { rad = Math.max(rad, movil ? 6 : 4.8); beta = 1.45 }
          if (st.abre > 0.3) { rad = movil ? 3.0 : 2.2; beta = 1.52; objT.y = H0 - 0.48; aOff = 0.08 }
          const k = 1 - Math.exp(-dt * (quieto ? 0.05 : st.abre > 0.3 ? 0.9 : 0.25))
          cam.alpha += (-Math.PI / 2 + aOff - cam.alpha) * k * 0.6
          cam.beta += (beta - cam.beta) * k; cam.radius += (rad - cam.radius) * k
          B.Vector3.LerpToRef(cam.target, objT, k, cam.target)
        }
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
        if (prom < 22) { pp.bloomKernel = 32; motas.m.setEnabled(false); haz.setEnabled(false) }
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
        canvas.removeEventListener('dblclick', onDbl); canvas.removeEventListener('keydown', onKey); canvas.removeEventListener('pointerleave', onLeave); clearTimeout(largo); clearTimeout(clicGenos)
        document.removeEventListener('visibilitychange', onVis); io.disconnect(); ro.disconnect(); accionesRef.current = null; engine.dispose()
      }

      pantallas.todo({ piezas: 0, total: totalPiezas, desp: 0, abre: 0, t: 0, fab: 0 }); texP.update(false)
      rehacerNuca()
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
  const boton = (activo: boolean): React.CSSProperties => ({
    height: 40, padding: '0 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: '#00080acc',
    border: `1px solid ${activo ? '#5f95c9' : '#5f95c955'}`, color: '#8fc4ff', cursor: 'pointer', font: '11px ui-monospace, Menlo, monospace', letterSpacing: '0.08em', textTransform: 'uppercase',
  })

  return (
    <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100svh', minHeight: 520, overflow: 'hidden', background: '#010203' }}>
      <img src={config.poster} alt={fase === 'error' ? 'El taller de Genos: un cyborg mecánico de miles de piezas cuelga de mazos de cables en un cuarto lleno de racks y monitores' : ''} aria-hidden={fase !== 'error'}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: fase === 'listo' ? 0 : 1, transition: 'opacity 1200ms ease', pointerEvents: 'none', zIndex: 1 }} />
      <canvas ref={canvasRef} role="img" tabIndex={0}
        aria-label="El taller de Genos: un cyborg mecánico de miles de piezas que se arma delante tuyo, colgado de los cables del techo. Te sigue con la mirada; pasá el cursor sobre él para marcar la pieza que apuntás; hacé clic sobre él para despiezarlo (y otro clic para armarlo), clic en el vacío para que fabrique una pieza, clic en una pieza para desarmarla, doble clic (o mantener apretado) para abrirle el pecho. Con el teclado: Enter fabrica, X despieza, R lo vuelve a armar, Espacio abre el pecho, D desarma una pieza."
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', outline: 'none', cursor: 'crosshair', opacity: fase === 'listo' ? 1 : 0, transition: 'opacity 1200ms ease' }} />
      {fase === 'listo' && (
        <>
          <div ref={hudRef} aria-hidden style={{ position: 'absolute', left: 16, bottom: 64, zIndex: 3, color: '#7fd8a6', font: '11px ui-monospace, Menlo, monospace', letterSpacing: '0.08em', textShadow: '0 0 6px #2f8f5c', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 3, display: 'flex', gap: 8 }}>
            <button type="button" onClick={alternarSonido} aria-pressed={conSonido} aria-label={conSonido ? 'Apagar el sonido del taller' : 'Encender el sonido del taller'}
              style={{ ...boton(conSonido), width: 40, padding: 0 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M4 9h4l5-4v14l-5-4H4z" />
                {conSonido ? <><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></> : <path d="M17 9l5 6M22 9l-5 6" />}
              </svg>
            </button>
            <button type="button" onClick={() => accionesRef.current?.despiece()} aria-pressed={despiezado} style={boton(despiezado)}>{despiezado ? 'armar' : 'despiezar'}</button>
            <button type="button" onClick={() => accionesRef.current?.rearmar()} style={boton(false)}>rearmar</button>
          </div>
        </>
      )}
      <div aria-hidden style={{ position: 'absolute', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 2, pointerEvents: 'none', color: '#8fc4ff88', fontSize: 18, lineHeight: 1, animation: 'gns-bajar 2.4s ease-in-out infinite' }}>⌄</div>
      <style>{'@keyframes gns-bajar{0%,100%{transform:translate(-50%,0);opacity:.35}50%{transform:translate(-50%,6px);opacity:.8}}'}</style>
    </div>
  )
}
