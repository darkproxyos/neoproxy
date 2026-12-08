'use client'
import { useEffect, useRef, useState } from 'react'

// Expansión de dominio de Snake: su perfil entero es su territorio. Una selva digital (troncos de cables trenzados,
// raíces de circuito por donde corren pulsos de datos, hojas de borde luminoso que se mecen, monolitos, rayos de luz
// entre las copas) hecha en Blender y exportada en 'NPX2' (tools/3d/recetas/snake/d3_web.py), y Snake en modo serpiente:
// el cuerpo es un tubo que se rehace en cada cuadro sobre el rastro que deja la cabeza (ondula de verdad, se alabea en
// las curvas, respira, la cola no se queda quieta), con placas dorsales instanciadas que un pulso de luz recorre.
// Pasea esquivando árboles y deja un rastro de luz en el suelo; si apuntás al suelo se acerca, recoge el cuello, se
// yergue y te mira; un clic cerca es un ataque con amague y latigazo; tocarla la molesta y a la tercera ataca hacia
// la cámara; doble clic (o mantener apretado en el teléfono) la hace mudar de piel; a ratos se enrosca en el nido,
// descansa y el dominio se enciende. Sonido opcional (WebAudio), apagado de inicio.
export type AgentDomainConfig = { base: string; poster: string }

const ESC = 0.006                      // mm de la serpiente → metros del dominio (10 m de largo)
const LARGO_MM = 1700, LARGO = LARGO_MM * ESC, CIRC_MM = 2 * Math.PI * 30
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }

// el mismo terreno que d1_selva.py (coordenadas del dominio: x, y en el piso, z arriba)
function altura(x: number, y: number) {
  const r = Math.hypot(x, y)
  const h = (0.45 * Math.sin(0.23 * x + 0.4) * Math.cos(0.19 * y - 0.7) + 0.3 * Math.sin(0.13 * x - 0.11 * y + 1.3) + 0.18 * Math.sin(0.41 * x + 0.37 * y)) * sst(3, 14, r)
  return h - 0.25 * (1 - sst(0, 6, r)) + 1.6 * sst(24, 42, r)
}
// escena: y arriba, mano derecha → (X, Y, Z) = (x, z, −y)
const suelo = (X: number, Z: number) => altura(X, -Z)
function radioMM(s: number) {
  const t = clamp(s / LARGO_MM, 0, 1)
  const sube = 21 + 13 * (1 - (1 - clamp(t / 0.32, 0, 1)) ** 2)
  const cola = clamp((t - 0.62) / 0.38, 0, 1)
  return sube * (1 - cola ** 1.6) + 4.2 * cola ** 1.6
}

type Parte = { nombre: string; inst: boolean; P: Float32Array; C: Float32Array; E: Float32Array; MR?: Float32Array; F?: Float32Array; I: Uint16Array | Uint32Array; M?: Float32Array }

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
    const kind = u32(), fl = u32(), nv = u32(), nt = u32()
    const lo = [f32(), f32(), f32()], hi = [f32(), f32(), f32()]
    const q = new Uint16Array(buf, o, nv * 3); o += nv * 6; al()
    const P = new Float32Array(nv * 3)
    for (let i = 0; i < nv * 3; i++) { const k = i % 3; P[i] = lo[k] + (q[i] / 65535) * (hi[k] - lo[k]) }
    const c8 = new Uint8Array(buf, o, nv * 4); o += nv * 4
    const C = new Float32Array(nv * 4), E = new Float32Array(nv)
    for (let i = 0; i < nv; i++) { C[4 * i] = lin[c8[4 * i]]; C[4 * i + 1] = lin[c8[4 * i + 1]]; C[4 * i + 2] = lin[c8[4 * i + 2]]; C[4 * i + 3] = 1; E[i] = c8[4 * i + 3] / 255 }
    const pt: Parte = { nombre, inst: kind === 1, P, C, E, I: new Uint16Array(0) }
    if (fl & 4) { const m8 = new Uint8Array(buf, o, nv * 4); o += nv * 4; pt.MR = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { pt.MR[2 * i] = m8[4 * i] / 255; pt.MR[2 * i + 1] = m8[4 * i + 1] / 255 } }
    if (fl & 8) { const esc = f32(); const f16 = new Uint16Array(buf, o, nv); o += nv * 2; al(); pt.F = Float32Array.from(f16, (v) => v * esc) }
    if (fl & 16) { pt.I = new Uint32Array(buf.slice(o, o + nt * 12)); o += nt * 12 } else { pt.I = new Uint16Array(buf.slice(o, o + nt * 6)); o += nt * 6; al() }
    for (let t = 0; t < pt.I.length; t += 3) { const k = pt.I[t + 1]; pt.I[t + 1] = pt.I[t + 2]; pt.I[t + 2] = k }   // horario = frente en Babylon
    if (kind === 1) { const ni = u32(); pt.M = new Float32Array(buf.slice(o, o + ni * 48)); o += ni * 48 }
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


// ---------------- shader de la selva ----------------
// VIENTO: hojas, helechos, plantas y lianas se mecen; SUELO: textura, brillo húmedo, rastro de luz de la serpiente,
// ondas de los clics y mira del cursor; FASE: pulsos de datos por las trazas; HONGO: los hongos respiran.
const VS = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute float emis;
#ifdef FASE
attribute float fase;
#endif
uniform mat4 world; uniform mat4 viewProjection; uniform float uT; uniform float uViento;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying float vF;
void main() {
  vec4 p = world * vec4(position, 1.0);
#ifdef VIENTO
  float alto = clamp((p.y + 0.5) * 0.08, 0.0, 0.9);
  p.x += (sin(uT * 0.9 + p.x * 0.31 + p.z * 0.17) * 0.09 + sin(uT * 4.7 + p.x * 2.3 + p.z * 1.9) * 0.014) * uViento * alto;
  p.z += (cos(uT * 0.8 + p.z * 0.27 + p.x * 0.21) * 0.09 + cos(uT * 5.1 + p.z * 2.1 + p.x * 1.7) * 0.014) * uViento * alto;
  p.y += sin(uT * 3.3 + p.x * 1.7 + p.z * 2.2) * 0.012 * uViento * alto;
#endif
  vPos = p.xyz; vN = normalize(mat3(world) * normal); vC = color.rgb; vE = emis;
#ifdef FASE
  vF = fase;
#else
  vF = -1.0;
#endif
  gl_Position = viewProjection * p;
}`
const FS = `precision highp float;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying float vF;
uniform vec3 uLuzDir; uniform vec3 uLuzCol; uniform vec3 uCielo; uniform vec3 uSuelo; uniform vec3 uGlow; uniform float uEmis;
uniform vec3 uNiebla; uniform float uDens; uniform vec3 uCam; uniform float uT; uniform vec3 uSerp; uniform float uDoble; uniform float uPulso;
uniform float uNido; uniform float uNidoK; uniform vec4 uRastro[24]; uniform vec4 uOndas[4]; uniform vec4 uRet;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec3 n = normalize(vN);
  vec3 alb = vC * (1.0 - 0.92 * clamp(vE * 1.5, 0.0, 1.0));
#ifdef SUELO
  float m = ruido(vPos.xz * 0.6) * 0.6 + ruido(vPos.xz * 2.3) * 0.4;
  alb *= 0.6 + 0.8 * m;
#endif
  vec3 v = normalize(uCam - vPos);
  float d1 = dot(n, -uLuzDir);
  float dif = uDoble > 0.5 ? abs(d1) * 0.8 : max(d1, 0.0);
  float h = uDoble > 0.5 ? 0.7 : 0.5 + 0.5 * n.y;
  float rim = pow(1.0 - abs(dot(n, v)), 3.0);
  vec3 col = alb * (uLuzCol * dif * 2.6 + mix(uSuelo, uCielo, h) * 2.0) + uCielo * rim * 0.35;
#ifdef SUELO
  vec3 hv = normalize(-uLuzDir + v);
  col += uLuzCol * pow(max(dot(n, hv), 0.0), 60.0) * smoothstep(0.55, 0.8, ruido(vPos.xz * 0.35)) * 0.45;
#endif
  float dn = length(vPos - vec3(0.0, 0.3, 0.0)); col += alb * vec3(0.2, 1.0, 0.45) * (2.2 + 2.5 * uNido) / (1.0 + dn * dn * 0.2);
  float ds = length(vPos - uSerp); col += alb * vec3(0.2, 1.0, 0.45) * 0.8 / (1.0 + ds * ds * 0.8);
  float e = vE;
#ifdef HONGO
  e *= 0.7 + 0.4 * sin(uT * 1.7 + vPos.x * 2.1 + vPos.z * 1.3);
#endif
  if (vF >= 0.0) { float p = fract((vF + uT * (2.4 + 2.0 * uNido)) / 7.0); e *= 0.12 + uPulso * (2.6 + 1.6 * uNido) * smoothstep(0.0, 0.04, p) * (1.0 - smoothstep(0.04, 0.32, p)); }
  col += uGlow * e * uEmis * (1.0 + uNido * uNidoK);
#ifdef SUELO
  float g = 0.0;
  for (int i = 0; i < 24; i++) { vec4 r = uRastro[i]; if (r.w <= 0.0) continue; vec2 dd = vPos.xz - r.xy; g += r.w * exp(-dot(dd, dd) * 7.0); }
  g = 0.55 * (1.0 - exp(-g * 1.6)) * (0.75 + 0.25 * sin(uT * 3.0 - length(vPos.xz) * 4.0));
  for (int i = 0; i < 4; i++) { vec4 o = uOndas[i]; float a = uT - o.z; if (o.w <= 0.0 || a < 0.0 || a > 2.2) continue; float dd = abs(length(vPos.xz - o.xy) - a * 5.5); g += (1.0 - a / 2.2) * exp(-dd * dd * 18.0) * 1.6; }
  if (uRet.z > 0.0) { float dd = abs(length(vPos.xz - uRet.xy) - 0.42 - 0.05 * sin(uT * 6.0)); float c = length(vPos.xz - uRet.xy); g += uRet.z * (exp(-dd * dd * 900.0) * 1.3 + exp(-c * c * 60.0) * 0.35); }
  col += vec3(0.25, 1.0, 0.45) * g;
#endif
  float dist = length(vPos - uCam);
  float bruma = exp(-max(vPos.y + 0.2, 0.0) * 1.1) * (1.0 - exp(-dist * 0.09)) * 0.55;
  col = mix(col, uNiebla * 1.6, bruma);
  gl_FragColor = vec4(mix(uNiebla, col, exp(-pow(uDens * dist, 2.0))), 1.0);
}`

// piel mudada: brillo de borde + rombos de escama, se deshace en celdas de la cola a la cabeza
const VS_MUDA = `precision highp float; attribute vec3 position; attribute vec3 normal; attribute vec2 uv; uniform mat4 world; uniform mat4 worldViewProjection;
varying vec3 vP; varying vec3 vN; varying vec2 vUV;
void main(){ vec4 w = world * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(world) * normal); vUV = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`
const FS_MUDA = `precision highp float; varying vec3 vP; varying vec3 vN; varying vec2 vUV; uniform vec3 uCam; uniform float uA; uniform float uDis;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 q = vUV * 9.0;
  vec2 c = vec2(q.x + q.y, q.x - q.y); vec2 f = fract(c);
  float linea = max(1.0 - smoothstep(0.0, 0.09, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, 0.09, min(f.y, 1.0 - f.y)));
  float celda = hash(floor(c));
  float avance = vUV.y / 9.0;
  if (celda * 0.7 + (1.0 - avance) * 0.3 < uDis * 1.05) discard;
  float rim = pow(1.0 - abs(dot(normalize(uCam - vP), normalize(vN))), 2.0);
  vec3 col = vec3(0.3, 1.0, 0.6) * (0.05 + rim * 0.55 + linea * 0.35) * uA;
  gl_FragColor = vec4(col, 1.0);
}`

// ---------------- sonido (WebAudio, apagado de inicio) ----------------
function crearSonido() {
  let ctx: AudioContext | null = null, master: GainNode | null = null, rept: GainNode | null = null, ruido: AudioBuffer | null = null, pitido = 0
  const activar = () => {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
      ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.7; lp.connect(master)
      for (const [f, g] of [[55, 0.05], [82.6, 0.035], [110.4, 0.02]] as const) {             // zumbido grave que respira
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const gn = ctx.createGain(); gn.gain.value = g
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.08; const lg = ctx.createGain(); lg.gain.value = g * 0.6
        lfo.connect(lg); lg.connect(gn.gain); lfo.start(); o.connect(gn); gn.connect(lp); o.start()
      }
      const src = ctx.createBufferSource(); src.buffer = ruido; src.loop = true                    // roce del cuerpo, sigue a la velocidad
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6
      rept = ctx.createGain(); rept.gain.value = 0; src.connect(bp); bp.connect(rept); rept.connect(master); src.start()
      pitido = window.setInterval(() => {                                                         // pitidos digitales sueltos
        if (!ctx || !master || Math.random() > 0.6) return
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), pn = ctx.createStereoPanner()
        o.frequency.setValueAtTime(1800 + Math.random() * 2600, t); o.frequency.exponentialRampToValueAtTime(900 + Math.random() * 800, t + 0.09)
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
        pn.pan.value = Math.random() * 2 - 1; o.connect(g); g.connect(pn); pn.connect(master); o.start(t); o.stop(t + 0.15)
      }, 2300)
    }
    void ctx.resume(); master!.gain.setTargetAtTime(0.55, ctx.currentTime, 0.4)
  }
  const apagar = () => { if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.2) }
  const silbido = (k = 1) => {
    if (!ctx || !master || !ruido) return
    const t = ctx.currentTime, s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), bp = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = ruido; hp.type = 'highpass'; hp.frequency.value = 2600; bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.9
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3 * k, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9 + 0.4 * k)
    s.connect(hp); hp.connect(bp); bp.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 1.6)
  }
  const golpe = () => {
    if (!ctx || !master) return
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.3)
    g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.45)
  }
  const reptar = (v: number) => { if (ctx && rept) rept.gain.setTargetAtTime(Math.min(0.09, v * 0.04), ctx.currentTime, 0.15) }
  const cerrar = () => { if (pitido) clearInterval(pitido); void ctx?.close(); ctx = null }
  return { activar, apagar, silbido, golpe, reptar, cerrar }
}

type Modo = 'deambula' | 'acecha' | 'enrosca' | 'descansa' | 'molesta'

export default function SnakeDomain({ config }: { config: AgentDomainConfig }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const flashRef = useRef<HTMLDivElement>(null)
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
      let engine: InstanceType<typeof B.Engine>
      try { engine = new B.Engine(canvas, true, { stencil: true, powerPreference: 'high-performance' }, false) } catch { setFase('error'); return }
      cleanup = () => engine.dispose()
      const movil = window.matchMedia('(hover: none)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
      let escala = 1 / Math.min(window.devicePixelRatio || 1, movil ? 1.25 : 1.75)
      engine.setHardwareScalingLevel(escala)
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const scene = new B.Scene(engine)
      scene.useRightHandedSystem = true
      const NIEBLA = new B.Color3(0.010, 0.030, 0.025)
      scene.clearColor = new B.Color4(NIEBLA.r, NIEBLA.g, NIEBLA.b, 1)
      scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogDensity = 0.045; scene.fogColor = NIEBLA

      const partes = await bajar(`${config.base}.bin.gz`).then(parseNPX2).catch(() => null)
      if (!partes || disposed) { if (!partes && !disposed) setFase('error'); engine.dispose(); return }

      const conv = (src: Float32Array, k = 1) => {
        const out = new Float32Array(src.length)
        for (let i = 0; i < src.length; i += 3) { out[i] = src[i] * k; out[i + 1] = src[i + 2] * k; out[i + 2] = -src[i + 1] * k }
        return out
      }
      const mallaDe = (nombre: string, P: Float32Array, I: Uint16Array | Uint32Array | number[], C?: Float32Array, extra?: Record<string, [Float32Array, number]>) => {
        const m = new B.Mesh(nombre, scene); const vd = new B.VertexData()
        vd.positions = P; vd.indices = I; const N = new Float32Array(P.length); B.VertexData.ComputeNormals(P, I, N); vd.normals = N
        if (C) vd.colors = C
        vd.applyToMesh(m, false)
        if (extra) for (const k in extra) m.setVerticesData(k, extra[k][0], false, extra[k][1])
        return m
      }

      // ---------- luces y materiales de la selva ----------
      const LUZ_DIR = new B.Vector3(-0.35, -0.85, 0.4).normalize()
      const moon = new B.DirectionalLight('luna', LUZ_DIR, scene); moon.intensity = 1.8; moon.diffuse = new B.Color3(0.55, 0.8, 1.0)
      const hemi = new B.HemisphericLight('cielo', new B.Vector3(0, 1, 0), scene); hemi.intensity = 0.6; hemi.diffuse = new B.Color3(0.25, 0.5, 0.45); hemi.groundColor = new B.Color3(0.02, 0.05, 0.03)
      const nido = new B.PointLight('nido', new B.Vector3(0, 0.6, 0), scene); nido.diffuse = new B.Color3(0.2, 1, 0.45); nido.intensity = 2.5; nido.range = 9
      // luz de recorte que sólo ve la serpiente (la selva usa su propio shader)
      const clave = new B.DirectionalLight('clave', new B.Vector3(0, -1, 0), scene); clave.intensity = 1.6; clave.diffuse = new B.Color3(0.75, 1, 0.9); clave.specular = new B.Color3(0.6, 1, 0.8)
      const ojosLuz = new B.PointLight('ojosLuz', new B.Vector3(0, 1, 0), scene); ojosLuz.diffuse = new B.Color3(0.25, 1, 0.5); ojosLuz.intensity = 1.2; ojosLuz.range = 3.5
      const mats: InstanceType<typeof B.ShaderMaterial>[] = []
      const matSelva = (nombre: string, glow: [number, number, number], emis: number, doble: boolean, o: { fase?: boolean; suelo?: boolean; viento?: boolean; hongo?: boolean; nidoK?: number } = {}) => {
        const defs = [o.fase && '#define FASE', o.suelo && '#define SUELO', o.viento && '#define VIENTO', o.hongo && '#define HONGO'].filter(Boolean) as string[]
        const m = new B.ShaderMaterial(nombre, scene, { vertexSource: VS, fragmentSource: FS }, {
          attributes: ['position', 'normal', 'color', 'emis', ...(o.fase ? ['fase'] : [])],
          uniforms: ['world', 'viewProjection', 'uLuzDir', 'uLuzCol', 'uCielo', 'uSuelo', 'uGlow', 'uEmis', 'uNiebla', 'uDens', 'uCam', 'uT', 'uSerp', 'uDoble', 'uPulso',
            'uNido', 'uNidoK', 'uViento', 'uRastro', 'uOndas', 'uRet'],
          defines: defs,
        })
        m.setVector3('uLuzDir', LUZ_DIR); m.setColor3('uLuzCol', new B.Color3(0.62, 0.85, 1.0)); m.setColor3('uCielo', new B.Color3(0.10, 0.22, 0.20)); m.setColor3('uSuelo', new B.Color3(0.02, 0.045, 0.035))
        m.setColor3('uGlow', new B.Color3(...glow)); m.setFloat('uEmis', emis); m.setColor3('uNiebla', NIEBLA); m.setFloat('uDens', 0.045); m.setFloat('uDoble', doble ? 1 : 0)
        m.setFloat('uPulso', quieto ? 0.3 : 1); m.setFloat('uNidoK', o.nidoK ?? 0); m.setFloat('uViento', quieto ? 0.25 : 1); m.setFloat('uNido', 0)
        m.setArray4('uRastro', new Array(96).fill(0)); m.setArray4('uOndas', new Array(16).fill(0)); m.setVector4('uRet', new B.Vector4(0, 0, 0, 0))
        m.backFaceCulling = !doble
        mats.push(m); return m
      }
      const VERDE: [number, number, number] = [0.25, 1, 0.45], HOJA: [number, number, number] = [0.3, 1, 0.5]
      const MAT: Record<string, InstanceType<typeof B.ShaderMaterial>> = {
        suelo: matSelva('suelo', VERDE, 1, false, { suelo: true }), trazas: matSelva('trazas', VERDE, 1.5, false, { fase: true, nidoK: 0.6 }),
        troncos: matSelva('troncos', VERDE, 1.6, false), hojas: matSelva('hojas', HOJA, 1.1, true, { viento: true }),
        lianas: matSelva('lianas', [0.7, 0.3, 1.0], 1.8, false, { viento: true }), rocas: matSelva('rocas', VERDE, 1.6, false),
        nucleo: matSelva('nucleo', VERDE, 0.45, false, { nidoK: 4 }), helecho: matSelva('helecho', HOJA, 1.0, true, { viento: true }),
        planta: matSelva('planta', HOJA, 1.1, true, { viento: true }), hongo: matSelva('hongo', [0.35, 1, 0.75], 2.2, false, { hongo: true }),
      }
      for (const [nm, p] of partes) {
        if (nm.startsWith('sk_') || p.inst) continue
        const grupo = nm.replace(/_\d+$/, ''); const mat = MAT[grupo]; if (!mat) continue
        const extra: Record<string, [Float32Array, number]> = { emis: [p.E, 1] }; if (p.F) extra.fase = [p.F, 1]
        const m = mallaDe(nm, conv(p.P), p.I, p.C, extra); m.material = mat; m.isPickable = false; m.freezeWorldMatrix()
      }
      for (const [nm, p] of partes) {                                                         // prototipos: se expanden acá
        if (!p.inst || !p.M) continue
        const grupo = nm.replace(/_\d+$/, ''); const mat = MAT[grupo]; if (!mat) continue
        const nv = p.P.length / 3, ni = p.M.length / 12, usar: number[] = []
        for (let k = 0; k < ni; k++) { const x = p.M[12 * k + 9], y = p.M[12 * k + 10]; if (!movil || Math.hypot(x, y) < 22) usar.push(k) }
        if (!usar.length) continue
        const P = new Float32Array(usar.length * nv * 3), C = new Float32Array(usar.length * nv * 4), E = new Float32Array(usar.length * nv), I = new Uint32Array(usar.length * p.I.length)
        usar.forEach((k, j) => {
          const M = p.M!.subarray(12 * k, 12 * k + 12)
          for (let i = 0; i < nv; i++) {
            const x = p.P[3 * i], y = p.P[3 * i + 1], z = p.P[3 * i + 2], o = (j * nv + i) * 3
            P[o] = M[0] * x + M[1] * y + M[2] * z + M[9]; P[o + 1] = M[6] * x + M[7] * y + M[8] * z + M[11]; P[o + 2] = -(M[3] * x + M[4] * y + M[5] * z + M[10])
          }
          C.set(p.C, j * nv * 4); E.set(p.E, j * nv)
          for (let t = 0; t < p.I.length; t++) I[j * p.I.length + t] = p.I[t] + j * nv
        })
        const m = mallaDe(nm, P, I, C, { emis: [E, 1] }); m.material = mat; m.isPickable = false; m.freezeWorldMatrix()
      }
      // rayos de luz entre las copas: volumen aditivo, borde suave, polvo que cae, se desvanecen al acercarse la cámara
      const matRayo = new B.ShaderMaterial('rayo', scene, {
        vertexSource: `precision highp float; attribute vec3 position; attribute vec3 normal; uniform mat4 world; uniform mat4 worldViewProjection;
varying vec3 vP; varying vec3 vN; varying float vY;
void main(){ vec4 w = world * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(world) * normal); vY = position.y / 15.0 + 0.5; gl_Position = worldViewProjection * vec4(position, 1.0); }`,
        fragmentSource: `precision highp float; varying vec3 vP; varying vec3 vN; varying float vY; uniform vec3 uCam; uniform float uT; uniform float uK; uniform float uSem;
void main(){
  vec3 v = uCam - vP; float d = length(v); v /= d;
  float f = pow(abs(dot(v, normalize(vN))), 3.0);
  float alto = smoothstep(0.0, 0.3, vY) * (0.45 + 0.55 * vY) * (1.0 - smoothstep(0.92, 1.0, vY));
  float polvo = 0.7 + 0.3 * sin(vY * 34.0 + uT * 1.3 + uSem) * sin(vP.x * 3.1 + vP.z * 2.7 - uT * 0.4);
  float cerca = smoothstep(2.5, 9.0, d) * exp(-d * 0.035);
  gl_FragColor = vec4(vec3(0.30, 0.85, 0.62) * f * alto * polvo * cerca * uK, 1.0);
}`,
      }, { attributes: ['position', 'normal'], uniforms: ['world', 'worldViewProjection', 'uCam', 'uT', 'uK', 'uSem'], needAlphaBlending: true })
      matRayo.alphaMode = B.Engine.ALPHA_ONEONE; matRayo.disableDepthWrite = true; matRayo.backFaceCulling = false
      matRayo.setFloat('uK', 0.16); matRayo.setFloat('uSem', 0)
      for (let k = 0; k < (movil ? 3 : 6); k++) {
        const a = k * 1.9 + 0.6, r = 6 + (k % 3) * 2.6, x = Math.cos(a) * r, z = Math.sin(a) * r
        const c = B.MeshBuilder.CreateCylinder(`rayo${k}`, { height: 15, diameterTop: 0.5, diameterBottom: 1.6 + 0.6 * (k % 2), tessellation: 24, cap: B.Mesh.NO_CAP }, scene)
        c.position.set(x + LUZ_DIR.x * -2, suelo(x, z) + 7.5, z + LUZ_DIR.z * -2); c.rotation.set(-LUZ_DIR.z * 0.35, 0, LUZ_DIR.x * 0.35)
        c.material = matRayo; c.isPickable = false
      }

      // ---------- la serpiente ----------
      const brillo = (nombre: string, c = new B.Color3(0.25, 1, 0.45), k = 1.6) => {
        const m = new B.StandardMaterial(nombre, scene); m.disableLighting = true; m.emissiveColor = c.scale(k); m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black()
        return m
      }
      const pbr = (nombre: string, metal: number, rough: number, coat = 0) => {
        const m = new B.PBRMaterial(nombre, scene); m.metallic = metal; m.roughness = rough; m.albedoColor = B.Color3.White(); m.maxSimultaneousLights = 6
        if (coat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = coat; m.clearCoat.roughness = 0.25 }
        return m
      }
      const M_METAL = pbr('sk_metal', 0.85, 0.32), M_PIEL = pbr('sk_piel', 0, 0.5, 0.35), M_NEGRO = pbr('sk_negro', 0.1, 0.25)
      const M_BRILLO = brillo('sk_brillo', undefined, 0.72), M_FOCO = brillo('sk_foco', undefined, 1.2), M_OJO = brillo('sk_ojo', new B.Color3(0.35, 1, 0.5), 1.0)
      const M_LENTE = brillo('sk_lente', undefined, 1.2), M_PLACA = brillo('sk_placa', undefined, 1.25)
      type Grupos = { brillo?: Malla; metal?: Malla; piel?: Malla }
      const lista = (g: Grupos) => [g.brillo, g.metal, g.piel].filter(Boolean) as Malla[]
      // separa las caras de una pieza en brillo / metal / piel (por mayoría de sus vértices)
      const separar = (p: Parte, padre: InstanceType<typeof B.TransformNode> | null, off: [number, number, number], forzar?: InstanceType<typeof B.Material>, mb = M_BRILLO): Grupos => {
        const P = conv(p.P, ESC); for (let i = 0; i < P.length; i += 3) { P[i] -= off[0]; P[i + 1] -= off[1]; P[i + 2] -= off[2] }
        const cls = (i: number) => (forzar ? 0 : p.E[i] > 0.5 ? 1 : p.MR && p.MR[2 * i] > 0.5 ? 2 : 0)
        const grupos: number[][] = [[], [], []]
        for (let t = 0; t < p.I.length; t += 3) {
          const a = cls(p.I[t]), b = cls(p.I[t + 1]), c = cls(p.I[t + 2]); const k = a === b || a === c ? a : b === c ? b : a
          grupos[k].push(p.I[t], p.I[t + 1], p.I[t + 2])
        }
        const out: Grupos = {}
        grupos.forEach((g, k) => {
          if (!g.length) return
          const m = mallaDe(`${p.nombre}_${k}`, P, Uint32Array.from(g), p.C); if (padre) m.parent = padre
          m.material = forzar ?? (k === 1 ? mb : k === 2 ? M_METAL : M_PIEL); m.isPickable = false
          out[k === 1 ? 'brillo' : k === 2 ? 'metal' : 'piel'] = m
        })
        return out
      }
      const cabeza = new B.TransformNode('cabeza', scene); cabeza.rotationQuaternion = B.Quaternion.Identity()
      const C_LOC: [number, number, number] = [0, 0, 22 * ESC]                       // collar (0, −22, 0) mm → escena (0, 0, 22)·ESC
      const mand = new B.TransformNode('mandibula', scene); mand.parent = cabeza
      const piv = new B.Vector3(0, -6 * ESC, 6 * ESC).subtract(new B.Vector3(...C_LOC)); mand.position.copyFrom(piv)   // bisagra (0, −6, −6) mm
      const lengua = new B.TransformNode('lengua', scene); lengua.parent = mand
      const baseLengua = new B.Vector3(0, (-5 + 0.04 * 34 - 1.4) * ESC, -34 * ESC).subtract(new B.Vector3(...C_LOC)).subtract(piv)
      lengua.position.copyFrom(baseLengua)
      const sk = (n: string) => partes.get(`sk_${n}`)
      for (const n of ['cabeza', 'monoculo', 'monoculo_lente', 'cable', 'fosetas', 'ojos', 'pupilas', 'colmillos']) {
        const p = sk(n); if (!p) continue
        const forz = n === 'ojos' ? M_OJO : n === 'pupilas' ? M_NEGRO : n === 'fosetas' ? M_FOCO : n === 'monoculo_lente' ? M_LENTE : n === 'colmillos' ? M_METAL : undefined
        separar(p, cabeza, C_LOC, forz)
      }
      const pm = sk('mandibula'); if (pm) separar(pm, mand, [C_LOC[0] + piv.x, C_LOC[1] + piv.y, C_LOC[2] + piv.z])
      const pl = sk('lengua'); if (pl) separar(pl, lengua, [C_LOC[0] + piv.x + baseLengua.x, C_LOC[1] + piv.y + baseLengua.y, C_LOC[2] + piv.z + baseLengua.z], pbr('sk_lengua', 0, 0.3))

      // cuerpo: tubo que se rehace en cada cuadro
      const NR = movil ? 110 : 150, NA = 22, NV = NR * (NA + 1)
      const posB = new Float32Array(NV * 3), norB = new Float32Array(NV * 3), uvB = new Float32Array(NV * 2), idxB: number[] = []
      const sA = new Float32Array(NR); for (let i = 0; i < NR; i++) sA[i] = (i / (NR - 1)) * LARGO
      const rA = Float32Array.from(sA, (s) => radioMM(s / ESC) * ESC)
      for (let i = 0; i < NR; i++) for (let j = 0; j <= NA; j++) { const v = i * (NA + 1) + j; uvB[2 * v] = j / NA + 0.5; uvB[2 * v + 1] = (sA[i] / ESC) / CIRC_MM }
      for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1; idxB.push(a, b, c, b, d, c) }
      const cuerpo = new B.Mesh('cuerpo', scene); const vdB = new B.VertexData()
      vdB.positions = posB; vdB.normals = norB; vdB.uvs = uvB; vdB.indices = idxB; vdB.applyToMesh(cuerpo, true)
      cuerpo.alwaysSelectAsActiveMesh = true; cuerpo.isPickable = false
      const tex = (n: string, srgb: boolean) => { const t = new B.Texture(`${config.base}_escamas_${n}.webp`, scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE); t.gammaSpace = srgb; t.anisotropicFilteringLevel = 8; return t }
      const mc = new B.PBRMaterial('escamas', scene)
      mc.albedoTexture = tex('color', true); mc.bumpTexture = tex('normal', false); mc.metallicTexture = tex('orm', false)
      mc.useRoughnessFromMetallicTextureGreen = true; mc.useMetallnessFromMetallicTextureBlue = true; mc.useRoughnessFromMetallicTextureAlpha = false
      mc.metallic = 1; mc.roughness = 1; mc.emissiveTexture = tex('emis', false); mc.emissiveColor = new B.Color3(0.25, 1, 0.45).scale(1.4)
      mc.clearCoat.isEnabled = true; mc.clearCoat.intensity = 0.4; mc.clearCoat.roughness = 0.2; mc.maxSimultaneousLights = 6
      mc.iridescence.isEnabled = true; mc.iridescence.intensity = 0.45; mc.iridescence.minimumThickness = 150; mc.iridescence.maximumThickness = 480; mc.iridescence.indexOfRefraction = 1.35   // brillo tornasol de pitón
      cuerpo.material = mc
      // placas dorsales y conector: instancias delgadas que se mueven con el cuerpo
      const PASO = 24 * ESC, NPL = Math.floor((LARGO - 150 * ESC - PASO * 0.6) / PASO)
      const placa: Grupos = sk('placa') ? separar(sk('placa')!, null, [0, 0, 0], undefined, M_PLACA) : {}
      const matPl = new Float32Array(NPL * 16), colPl = new Float32Array(NPL * 4).fill(1)
      for (const m of lista(placa)) { m.thinInstanceSetBuffer('matrix', matPl, 16, false); m.alwaysSelectAsActiveMesh = true }
      if (placa.brillo) placa.brillo.thinInstanceSetBuffer('color', colPl, 4, false)
      const conector: Grupos = sk('conector') ? separar(sk('conector')!, null, [0, 0, 0], undefined, M_FOCO) : {}
      const matCo = new Float32Array(16); for (const m of lista(conector)) { m.thinInstanceSetBuffer('matrix', matCo, 16, false); m.alwaysSelectAsActiveMesh = true }
      // sombra de contacto: cinta suave bajo el cuerpo (borde transparente, centro oscuro)
      const sombra = new B.Mesh('sombra', scene); const posS = new Float32Array(NR * 9), colS = new Float32Array(NR * 12), idxS: number[] = []
      for (let i = 0; i < NR - 1; i++) { const a = 3 * i, b = a + 3; idxS.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1) }
      const vdS = new B.VertexData(); vdS.positions = posS; vdS.colors = colS; vdS.indices = idxS; vdS.applyToMesh(sombra, true)
      const ms = new B.StandardMaterial('sombra', scene); ms.disableLighting = true; ms.diffuseColor = B.Color3.Black(); ms.emissiveColor = B.Color3.Black(); ms.backFaceCulling = false
      sombra.hasVertexAlpha = true; sombra.material = ms; sombra.alwaysSelectAsActiveMesh = true; sombra.isPickable = false

      // ---------- estado ----------
      type Pt = { x: number; z: number; s: number }
      const rastro: Pt[] = []
      const st = {
        x: 3.5, z: 2.0, psi: Math.PI * 0.8, vel: 1.0, fase: 0, alza: 0.35, alzaT: 0.35, mand: 0, tLengua: 1.2, t: 0,
        modo: 'deambula' as Modo, obj: { x: 0, z: 0 }, tModo: 0, yaw: 0, pitch: 0,
        ataque: -10, furia: -10, golpeado: true, atX: 0, atZ: 0, apX: 0, apZ: 0, apT: -100, ultimoEnrosque: 0,
        hover: false, pokes: [] as number[], flash: 0, flashPantalla: 0, sacudida: 0, olfatea: 0, tOlf: 6, ultimaMuda: -100,
        entrada: 0, nido: 0, retA: 0, mudasEnNido: 0, vuelta: 0, angNido: 0, ondA: 0.42,
      }
      for (let i = 0; i <= 400; i++) {                                                     // rastro inicial: una S detrás de la cabeza
        const s = (i / 400) * (LARGO + 1.5), a = st.psi + Math.PI + 0.5 * Math.sin(s * 0.9), prev = rastro[i - 1]
        rastro.push({ x: prev ? prev.x + Math.cos(a) * ((LARGO + 1.5) / 400) : st.x, z: prev ? prev.z + Math.sin(a) * ((LARGO + 1.5) / 400) : st.z, s })
      }
      const OBST: { x: number; z: number; r: number }[] = []
      try {
        const man = await fetch(`${config.base}.json`).then((r) => r.json())
        for (const o of man.selva?.obstaculos ?? []) OBST.push({ x: o.p[0], z: -o.p[1], r: o.r })
      } catch { /* sin obstáculos */ }
      const nuevoObjetivo = () => {
        for (let k = 0; k < 30; k++) {
          const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 9, x = Math.cos(a) * r, z = Math.sin(a) * r
          if (OBST.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 1.5)) { st.obj = { x, z }; return }
        }
        st.obj = { x: 0, z: 0 }
      }
      nuevoObjetivo()
      const cambiar = (m: Modo) => { st.modo = m; st.tModo = st.t; if (m === 'deambula') nuevoObjetivo(); if (m === 'enrosca') { st.vuelta = 0; st.angNido = Math.atan2(st.z, st.x) } }

      // ---------- cámara y posproceso ----------
      const cam = new B.ArcRotateCamera('cam', -Math.PI / 2 - 0.5, 1.3, 7.5, new B.Vector3(st.x, 1, st.z), scene)
      cam.fov = 0.72; cam.minZ = 0.05; cam.maxZ = 120; cam.lowerBetaLimit = 0.75; cam.upperBetaLimit = 1.48; cam.lowerRadiusLimit = 3.5; cam.upperRadiusLimit = 16
      cam.attachControl(canvas, true); cam.inputs.removeByType('ArcRotateCameraMouseWheelInput'); cam.panningSensibility = 0
      cam.angularSensibilityX = 2200; cam.angularSensibilityY = 2600; cam.inertia = 0.85
      let ultimoArrastre = -100
      const ip = scene.imageProcessingConfiguration
      ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.5; ip.contrast = 1.2
      ip.vignetteEnabled = true; ip.vignetteWeight = 2.4; ip.vignetteColor = new B.Color4(0, 0, 0, 0)
      const pp = new B.DefaultRenderingPipeline('pp', true, scene, [cam])
      pp.samples = movil ? 1 : 4; pp.fxaaEnabled = movil
      pp.bloomEnabled = true; pp.bloomThreshold = 0.82; pp.bloomWeight = 0.45; pp.bloomKernel = movil ? 32 : 64; pp.bloomScale = 0.5
      pp.grainEnabled = true; pp.grain.intensity = 7; pp.grain.animated = true
      pp.chromaticAberrationEnabled = !quieto; pp.chromaticAberration.aberrationAmount = 6; pp.chromaticAberration.radialIntensity = 1
      const glow = new B.GlowLayer('glow', scene, { blurKernelSize: movil ? 24 : 48, mainTextureRatio: movil ? 0.3 : 0.5 }); glow.intensity = 0.55
      for (const m of scene.meshes) if (m.material === M_OJO || m.material === M_FOCO || m.material === M_LENTE) glow.addIncludedOnlyMesh(m as Malla)

      // ---------- atmósfera ----------
      const punto = new B.DynamicTexture('punto', 64, scene, false); const g2 = punto.getContext() as CanvasRenderingContext2D
      const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
      g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); punto.update(); punto.hasAlpha = true
      const lucie = new B.ParticleSystem('luciernagas', movil ? 140 : 320, scene); lucie.particleTexture = punto
      lucie.emitter = new B.Vector3(0, 0, 0); const caja = new B.BoxParticleEmitter(); caja.minEmitBox = new B.Vector3(-16, 0.3, -16); caja.maxEmitBox = new B.Vector3(16, 4, 16); lucie.particleEmitterType = caja
      lucie.color1 = new B.Color4(0.3, 1, 0.5, 1); lucie.color2 = new B.Color4(0.5, 1, 0.9, 0.8); lucie.colorDead = new B.Color4(0, 0.3, 0.1, 0)
      lucie.minSize = 0.03; lucie.maxSize = 0.09; lucie.minLifeTime = 4; lucie.maxLifeTime = 9; lucie.emitRate = movil ? 25 : 55
      lucie.direction1 = new B.Vector3(-0.15, 0.05, -0.15); lucie.direction2 = new B.Vector3(0.15, 0.2, 0.15); lucie.minEmitPower = 0.1; lucie.maxEmitPower = 0.35
      lucie.blendMode = B.ParticleSystem.BLENDMODE_ADD; lucie.start()
      const lluvia = new B.ParticleSystem('lluvia', movil ? 90 : 200, scene); lluvia.particleTexture = punto
      lluvia.emitter = new B.Vector3(0, 0, 0); const caja2 = new B.BoxParticleEmitter(); caja2.minEmitBox = new B.Vector3(-18, 9, -18); caja2.maxEmitBox = new B.Vector3(18, 14, 18); lluvia.particleEmitterType = caja2
      lluvia.color1 = new B.Color4(0.25, 1, 0.45, 0.5); lluvia.color2 = new B.Color4(0.6, 0.35, 1, 0.35); lluvia.colorDead = new B.Color4(0, 0.2, 0.05, 0)
      lluvia.minSize = 0.025; lluvia.maxSize = 0.05; lluvia.minScaleY = 14; lluvia.maxScaleY = 26; lluvia.minLifeTime = 2.5; lluvia.maxLifeTime = 3.5; lluvia.emitRate = movil ? 30 : 60
      lluvia.direction1 = new B.Vector3(0, -1, 0); lluvia.direction2 = new B.Vector3(0, -1, 0); lluvia.minEmitPower = 3.5; lluvia.maxEmitPower = 5
      lluvia.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED; lluvia.blendMode = B.ParticleSystem.BLENDMODE_ADD; lluvia.start()

      // ---------- anillos del cuerpo (se llenan en cada cuadro) ----------
      const rcx = new Float32Array(NR), rcy = new Float32Array(NR), rcz = new Float32Array(NR), lat0 = new Float32Array(NR)
      const fT = new Float32Array(NR * 3), fN = new Float32Array(NR * 3), fB = new Float32Array(NR * 3)

      // ---------- interacción ----------
      const rayo = (ex: number, ey: number) => { const r = canvas.getBoundingClientRect(); return scene.createPickingRay(ex - r.left, ey - r.top, B.Matrix.Identity(), cam) }
      const alSuelo = (ex: number, ey: number) => {
        const pr = rayo(ex, ey); let t0 = 0, t1 = 0, hit = false
        for (let k = 1; k <= 80; k++) { const t = k * 0.6, p = pr.origin.add(pr.direction.scale(t)); if (p.y < suelo(p.x, p.z)) { t0 = t - 0.6; t1 = t; hit = true; break } }
        if (!hit) return null
        for (let k = 0; k < 12; k++) { const tm = (t0 + t1) / 2, p = pr.origin.add(pr.direction.scale(tm)); if (p.y < suelo(p.x, p.z)) t1 = tm; else t0 = tm }
        return pr.origin.add(pr.direction.scale(t1))
      }
      const sobreSerpiente = (ex: number, ey: number) => {                              // el rayo pasa cerca de algún anillo
        const pr = rayo(ex, ey), o = pr.origin, d = pr.direction
        for (let i = 0; i < NR; i += 2) {
          const px = rcx[i] - o.x, py = rcy[i] - o.y, pz = rcz[i] - o.z, al = px * d.x + py * d.y + pz * d.z
          if (al < 0) continue
          const qx = px - d.x * al, qy = py - d.y * al, qz = pz - d.z * al
          if (Math.hypot(qx, qy, qz) < rA[i] * 1.5 + (i < 4 ? 0.3 : 0.06)) return true
        }
        return false
      }
      const ondas: number[] = new Array(16).fill(0); let ondaI = 0
      const onda = (x: number, z: number) => { ondas[4 * ondaI] = x; ondas[4 * ondaI + 1] = z; ondas[4 * ondaI + 2] = st.t; ondas[4 * ondaI + 3] = 1; ondaI = (ondaI + 1) % 4 }
      const atacar = (x: number, z: number, furia = false) => {
        if (st.t - st.ataque < 1.05) return
        st.ataque = st.t; st.atX = x; st.atZ = z; st.golpeado = false
        if (furia) { st.furia = st.t; st.flashPantalla = 1 }
        son()?.silbido(furia ? 1.4 : 1)
      }
      const mudas: { m: Malla; mat: InstanceType<typeof B.ShaderMaterial>; t0: number }[] = []
      const mudar = () => {                                                                // muda de piel: queda una camisa translúcida de escamas que se deshace
        if (st.t - st.ultimaMuda < 6) return
        st.ultimaMuda = st.t; st.flash = 1.2
        const m = new B.Mesh('muda', scene); const vd = new B.VertexData(), pos = Float32Array.from(posB)
        for (let i = 0; i < NR; i++) for (let j = 0; j <= NA; j++) {                          // un poco más ancha que el cuerpo
          const o = 3 * (i * (NA + 1) + j); pos[o] += (pos[o] - rcx[i]) * 0.06; pos[o + 1] += (pos[o + 1] - rcy[i]) * 0.06; pos[o + 2] += (pos[o + 2] - rcz[i]) * 0.06
        }
        vd.positions = pos; vd.normals = Float32Array.from(norB); vd.uvs = Float32Array.from(uvB); vd.indices = idxB; vd.applyToMesh(m, false)
        const mat = new B.ShaderMaterial('muda', scene, { vertexSource: VS_MUDA, fragmentSource: FS_MUDA },
          { attributes: ['position', 'normal', 'uv'], uniforms: ['world', 'worldViewProjection', 'uCam', 'uA', 'uDis'], needAlphaBlending: true })
        mat.alphaMode = B.Engine.ALPHA_ONEONE; mat.disableDepthWrite = true; mat.backFaceCulling = false
        mat.setFloat('uA', 1); mat.setFloat('uDis', 0); mat.setVector3('uCam', cam.position)
        m.material = mat; m.isPickable = false
        const ps = new B.ParticleSystem('mudaP', 600, scene); ps.particleTexture = punto; ps.emitter = m; ps.particleEmitterType = new B.MeshParticleEmitter(m)
        ps.color1 = new B.Color4(0.3, 1, 0.55, 1); ps.color2 = new B.Color4(0.6, 1, 0.85, 0.7); ps.colorDead = new B.Color4(0, 0.2, 0.05, 0)
        ps.minSize = 0.02; ps.maxSize = 0.05; ps.minLifeTime = 1.2; ps.maxLifeTime = 3; ps.emitRate = 700; ps.minEmitPower = 0.05; ps.maxEmitPower = 0.25
        ps.gravity = new B.Vector3(0, 0.35, 0); ps.blendMode = B.ParticleSystem.BLENDMODE_ADD; ps.targetStopDuration = 2.5; ps.disposeOnStop = true; ps.start()
        mudas.push({ m, mat, t0: st.t })
        son()?.silbido(0.5)
      }
      const provocar = (aCamara = false) => {
        st.pokes = st.pokes.filter((t0) => st.t - t0 < 5); st.pokes.push(st.t)
        if (aCamara || st.pokes.length >= 3) {                                             // tercera vez: furia, ataca hacia la cámara
          st.pokes = []; const d = cam.position.subtract(cabeza.position); d.y = 0; d.normalize()
          atacar(cabeza.position.x + d.x * 2.4, cabeza.position.z + d.z * 2.4, true)
        } else { cambiar('molesta'); st.flash = 1; son()?.silbido(0.8) }
      }
      let down: { x: number; y: number; t: number; serp: boolean } | null = null, largo = 0
      const onMove = (e: PointerEvent) => {
        st.entrada = st.t
        if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { ultimoArrastre = st.t; clearTimeout(largo) }
        if (e.pointerType === 'mouse') { st.hover = sobreSerpiente(e.clientX, e.clientY); canvas.style.cursor = st.hover ? 'pointer' : 'crosshair' }
        const p = alSuelo(e.clientX, e.clientY); if (!p || Math.hypot(p.x, p.z) > 17) { st.retA = 0; return }
        st.apX = p.x; st.apZ = p.z; st.apT = st.t; st.retA = 1
      }
      const onDown = (e: PointerEvent) => {
        st.entrada = st.t
        const serp = sobreSerpiente(e.clientX, e.clientY); down = { x: e.clientX, y: e.clientY, t: performance.now(), serp }
        if (serp && e.pointerType !== 'mouse') largo = window.setTimeout(() => { mudar(); down = null }, 650)   // mantener apretado: muda
      }
      const onUp = (e: PointerEvent) => {
        clearTimeout(largo)
        if (!down) return
        const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 450, serp = down.serp; down = null
        if (!click) return
        if (serp) { provocar(); return }
        const p = alSuelo(e.clientX, e.clientY); if (!p) return
        st.apX = p.x; st.apZ = p.z; st.apT = st.t; onda(p.x, p.z)
        if (Math.hypot(p.x - st.x, p.z - st.z) < 4.5) atacar(p.x, p.z); else cambiar('acecha')
        if (e.pointerType !== 'mouse') st.retA = 1
      }
      const onDbl = (e: MouseEvent) => { if (sobreSerpiente(e.clientX, e.clientY)) mudar() }
      const onKey = (e: KeyboardEvent) => {
        st.entrada = st.t
        if (e.key === 'Enter') { const f = cam.target; st.apX = f.x; st.apZ = f.z; st.apT = st.t; onda(f.x, f.z); cambiar('acecha'); e.preventDefault() }
        else if (e.key === ' ') { provocar(); e.preventDefault() }
        else if (e.key === 'm' || e.key === 'M') mudar()
      }
      canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp)
      canvas.addEventListener('dblclick', onDbl); canvas.addEventListener('keydown', onKey)
      const onLeave = () => { st.retA = 0; st.hover = false }
      canvas.addEventListener('pointerleave', onLeave)

      // ---------- mente: modos, rumbo, velocidad ----------
      const pensar = (dt: number) => {
        const t = st.t
        const apuntando = t - st.apT < 3 && Math.hypot(st.apX, st.apZ) < 17
        if (st.modo === 'molesta') { if (t - st.tModo > 2.8) cambiar(apuntando ? 'acecha' : 'deambula') }
        else if (apuntando && st.modo !== 'acecha') cambiar('acecha')
        else if (!apuntando && st.modo === 'acecha' && t - st.tModo > 1.5) cambiar('deambula')
        else if (st.modo === 'deambula' && t - st.ultimoEnrosque > 38 && t > 14) { cambiar('enrosca'); st.ultimoEnrosque = t }
        else if (st.modo === 'enrosca' && (st.vuelta > Math.PI * 2.3 || t - st.tModo > 45)) cambiar('descansa')
        else if (st.modo === 'descansa' && t - st.tModo > 16) cambiar('deambula')
        // en el nido, cada tanto muda de piel sola
        if (st.modo === 'descansa' && t - st.tModo > 7 && st.mudasEnNido < 1 + Math.floor(t / 240)) { st.mudasEnNido++; mudar() }
        let objX = st.obj.x, objZ = st.obj.z, velT = 1.05 * (0.78 + 0.32 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1.7)), parar = 0.6
        if (st.modo === 'acecha') { objX = st.apX; objZ = st.apZ; velT = 1.9; parar = 2.7 }
        if (st.modo === 'enrosca') {                                                      // llega al nido de costado y se enrolla en espiral hacia adentro
          const rr0 = Math.hypot(st.x, st.z), an = Math.atan2(st.z, st.x)
          if (rr0 < 2.9) { st.vuelta += Math.max(0, wrap(an - st.angNido)) }
          st.angNido = an
          const k = clamp(st.vuelta / (Math.PI * 2.3), 0, 1), rad = rr0 > 2.9 ? 2.1 : 2.05 - 0.95 * k
          objX = Math.cos(an + 0.55) * rad; objZ = Math.sin(an + 0.55) * rad; velT = rr0 > 2.9 ? 1.0 : 0.7 - 0.35 * k
        }
        if (st.modo === 'descansa' || st.modo === 'molesta') velT = 0
        const dx = objX - st.x, dz = objZ - st.z, dist = Math.hypot(dx, dz)
        if (st.modo === 'deambula' && dist < 1.2) nuevoObjetivo()
        let des = Math.atan2(dz, dx), rx = 0, rz = 0
        for (const o of OBST) {                                                            // esquivar troncos y monolitos
          const ox = st.x - o.x, oz = st.z - o.z, d = Math.hypot(ox, oz), ahead = (o.x - st.x) * Math.cos(st.psi) + (o.z - st.z) * Math.sin(st.psi)
          if (d < o.r + 2.4 && ahead > -0.5) { const w = (o.r + 2.4 - d) / (o.r + 2.4); rx += (ox / d) * w * 2.5; rz += (oz / d) * w * 2.5 }
        }
        const rr = Math.hypot(st.x, st.z); if (rr > 14) { rx -= (st.x / rr) * (rr - 14); rz -= (st.z / rr) * (rr - 14) }
        if (rx || rz) des = Math.atan2(Math.sin(des) + rz, Math.cos(des) + rx)
        const dpsi = wrap(des - st.psi)
        const objV = (st.modo === 'acecha' ? velT * sst(parar, parar + 1.6, dist) : velT) * (1 - 0.45 * clamp(Math.abs(dpsi) / 1.5, 0, 1))   // frena en las curvas cerradas
        st.vel += (objV - st.vel) * (1 - Math.exp(-dt * 2.2))
        const giro = 1.6 * dt * (0.4 + st.vel)
        st.psi += clamp(dpsi, -giro, giro)
        if (st.vel > 0.02) {
          st.fase += st.vel * dt * 2.1
          st.ondA += ((st.modo === 'enrosca' && Math.hypot(st.x, st.z) < 3.2 ? 0.12 : 0.42) - st.ondA) * (1 - Math.exp(-dt * 1.5))
          const mov = st.psi + st.ondA * Math.sin(st.fase)
          st.x += Math.cos(mov) * st.vel * dt; st.z += Math.sin(mov) * st.vel * dt
        }
        const h0 = rastro[0]
        if (Math.hypot(st.x - h0.x, st.z - h0.z) > 0.03) {
          rastro.unshift({ x: st.x, z: st.z, s: 0 })
          for (let i = 1; i < rastro.length; i++) rastro[i].s = rastro[i - 1].s + Math.hypot(rastro[i].x - rastro[i - 1].x, rastro[i].z - rastro[i - 1].z)
          while (rastro.length > 2 && rastro[rastro.length - 2].s > LARGO + 0.5) rastro.pop()
        } else { h0.x = st.x; h0.z = st.z }
        // olfatear: quieta, cada tanto levanta la cabeza y saca la lengua seguido
        st.tOlf -= dt
        if (st.tOlf < 0) st.tOlf = 6 + Math.random() * 6
        st.olfatea += ((st.vel < 0.35 && st.tOlf < 1.8 ? 1 : 0) - st.olfatea) * (1 - Math.exp(-dt * 3))
        st.alzaT = st.modo === 'molesta' ? 1.35 : st.modo === 'acecha' ? (st.vel < 0.5 ? 1.05 : 0.45) : st.modo === 'enrosca' ? 0.4 : st.modo === 'descansa' ? 0.5 : 0.32
        st.alzaT += 0.3 * st.olfatea
        if (st.hover && st.vel < 0.6) st.alzaT = Math.max(st.alzaT, 0.85)
        st.alza += (st.alzaT - st.alza) * (1 - Math.exp(-dt * (st.modo === 'molesta' ? 5 : 2)))
        st.nido += ((st.modo === 'descansa' && Math.hypot(st.x, st.z) < 4.5 ? 1 : 0) - st.nido) * (1 - Math.exp(-dt * 0.8))
      }

      // ---------- cuerpo, cabeza y piezas ----------
      const up = new B.Vector3(0, 1, 0), Tm = new B.Vector3(), Nm = new B.Vector3(), Bm = new B.Vector3(), tmpM = new B.Matrix()
      const L_CUELLO = 2.1
      const muestra = (s: number, out: { x: number; z: number }, k0: number) => {          // punto del rastro a la distancia s de la cabeza
        let k = k0
        while (k < rastro.length - 2 && rastro[k + 1].s < s) k++
        const a = rastro[k], b = rastro[Math.min(k + 1, rastro.length - 1)], f = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0
        out.x = a.x + (b.x - a.x) * f; out.z = a.z + (b.z - a.z) * f; return k
      }
      const tmpP = { x: 0, z: 0 }, ancla = { x: 0, z: 0 }
      const cuerpoYCabeza = (dt: number) => {
        const t = st.t, ta = t - st.ataque, furia = st.furia >= st.ataque - 0.01 && ta < 1.2
        // ataque: amague hacia atrás, latigazo, sostiene, vuelve
        const lunge = ta < 1.0 ? (ta < 0.22 ? -0.35 * sst(0, 0.22, ta) : ta < 0.36 ? -0.35 + 1.35 * sst(0.22, 0.36, ta) : ta < 0.46 ? 1 : 1 - sst(0.46, 1.0, ta)) : 0
        if (!st.golpeado && ta > 0.33) { st.golpeado = true; st.sacudida = furia ? 1 : 0.5; son()?.golpe() }
        const alcance = furia ? 2.0 : 1.35, atDir = Math.atan2(st.atZ - st.z, st.atX - st.x)
        const alzaN = clamp(st.alza / 1.35, 0, 1), quietud = 1 - clamp(st.vel / 0.6, 0, 1)
        muestra(L_CUELLO, ancla, 0)
        let k = 0
        for (let i = 0; i < NR; i++) {
          const s = sA[i]; k = muestra(s, tmpP, k); let x = tmpP.x, z = tmpP.z
          if (s < L_CUELLO) { const w = 1 - s / L_CUELLO, kk = 1 - 0.42 * alzaN * w; x = ancla.x + (x - ancla.x) * kk; z = ancla.z + (z - ancla.z) * kk }   // al erguirse el cuello se recoge
          const wl = 1 - sst(0, 1.8, s)
          if (lunge) { x += Math.cos(atDir) * lunge * alcance * wl; z += Math.sin(atDir) * lunge * alcance * wl }
          const c = clamp(1 - s / L_CUELLO, 0, 1), forma = c * c * (3 - 2 * c)
          const resp = 0.012 * Math.sin(t * 2.2 - s * 1.5) * forma
          rcx[i] = x; rcz[i] = z
          rcy[i] = suelo(x, z) + 0.74 * rA[i] + st.alza * forma + (lunge < 0 ? -lunge * 0.5 * wl : 0) + resp
          lat0[i] = 0.06 * Math.sin(t * 2.4 - s * 3.2) * sst(0.82 * LARGO, LARGO, s) * (0.4 + 0.6 * quietud)   // la cola no se queda quieta
        }
        // marcos con alabeo en las curvas
        for (let i = 0; i < NR; i++) {
          const i0 = Math.max(0, i - 1), i1 = Math.min(NR - 1, i + 1)
          Tm.set(rcx[i1] - rcx[i0], rcy[i1] - rcy[i0], rcz[i1] - rcz[i0]).normalize()
          Nm.copyFrom(up).subtractInPlace(Tm.scale(B.Vector3.Dot(up, Tm))).normalize(); B.Vector3.CrossToRef(Tm, Nm, Bm)
          const ax = rcx[i1] - rcx[i], az = rcz[i1] - rcz[i], bx = rcx[i] - rcx[i0], bz = rcz[i] - rcz[i0]
          const curva = (bx * az - bz * ax) / (Math.hypot(ax, az) * Math.hypot(bx, bz) + 1e-6)
          const roll = clamp(curva * 9 * (0.3 + st.vel), -0.35, 0.35) * (1 - sst(0, 1.2, -sA[i] + 1.2))
          const cr = Math.cos(roll), sr = Math.sin(roll)
          const bx2 = Bm.x * cr + Nm.x * sr, by2 = Bm.y * cr + Nm.y * sr, bz2 = Bm.z * cr + Nm.z * sr
          const nx2 = Nm.x * cr - Bm.x * sr, ny2 = Nm.y * cr - Bm.y * sr, nz2 = Nm.z * cr - Bm.z * sr
          fT.set([Tm.x, Tm.y, Tm.z], 3 * i); fB.set([bx2, by2, bz2], 3 * i); fN.set([nx2, ny2, nz2], 3 * i)
          rcx[i] += bx2 * lat0[i]; rcz[i] += bz2 * lat0[i]
        }
        // tubo
        for (let i = 0; i < NR; i++) {
          const rM = rA[i] * (1 + 0.025 * quietud * Math.sin(t * 1.4 - sA[i] * 0.6))      // respira
          const B0 = 3 * i
          for (let j = 0; j <= NA; j++) {
            const th = (j / NA) * Math.PI * 2, lat = 1.12 * rM * Math.sin(th), ver = Math.max(0.92 * rM * Math.cos(th), -0.74 * rM)
            const o = 3 * (i * (NA + 1) + j)
            posB[o] = rcx[i] + lat * fB[B0] + ver * fN[B0]; posB[o + 1] = rcy[i] + lat * fB[B0 + 1] + ver * fN[B0 + 1]; posB[o + 2] = rcz[i] + lat * fB[B0 + 2] + ver * fN[B0 + 2]
            const plano = 0.92 * rM * Math.cos(th) < -0.74 * rM
            const nl = plano ? 0 : Math.sin(th) / 1.12, nv = plano ? -1 : Math.cos(th) / 0.92, ln = Math.hypot(nl, nv)
            norB[o] = (nl * fB[B0] + nv * fN[B0]) / ln; norB[o + 1] = (nl * fB[B0 + 1] + nv * fN[B0 + 1]) / ln; norB[o + 2] = (nl * fB[B0 + 2] + nv * fN[B0 + 2]) / ln
          }
          // sombra suave: borde, centro, borde
          const g = suelo(rcx[i], rcz[i]) + 0.015, w = rA[i] * 2.1, alt = rcy[i] - suelo(rcx[i], rcz[i]), al = 0.6 * clamp(1 - (alt - 0.74 * rA[i]) / 1.0, 0, 1)
          const bxs = fB[B0], bzs = fB[B0 + 2]
          posS.set([rcx[i] - bxs * w, g, rcz[i] - bzs * w, rcx[i], g, rcz[i], rcx[i] + bxs * w, g, rcz[i] + bzs * w], 9 * i)
          colS[12 * i + 3] = 0; colS[12 * i + 7] = al; colS[12 * i + 11] = 0
        }
        // cabeza: rumbo suavizado sobre los primeros anillos (no cabecea con cada ondulación)
        Tm.set(rcx[5] - rcx[0], rcy[5] - rcy[0], rcz[5] - rcz[0]).normalize()
        Nm.copyFrom(up).subtractInPlace(Tm.scale(B.Vector3.Dot(up, Tm))).normalize()
        const fw = Tm.scale(-1), der = B.Vector3.Cross(fw, Nm)
        B.Matrix.FromValuesToRef(der.x, der.y, der.z, 0, Nm.x, Nm.y, Nm.z, 0, Tm.x, Tm.y, Tm.z, 0, 0, 0, 0, 1, tmpM)
        const hpos = new B.Vector3(rcx[0], rcy[0], rcz[0])
        let tgt: InstanceType<typeof B.Vector3>
        if (ta < 0.9) tgt = new B.Vector3(st.atX, suelo(st.atX, st.atZ) + (furia ? 1.2 : 0.3), st.atZ)
        else if (st.modo === 'molesta' || st.hover || (st.modo === 'acecha' && st.vel < 0.6)) tgt = cam.position
        else if (st.vel < 0.35) {                                                          // quieta: recorre el claro con la mirada
          const a = 0.55 * Math.sin(t * 0.35) + 0.2 * Math.sin(t * 1.1)
          tgt = hpos.add(fw.scale(3 * Math.cos(a))).add(der.scale(3 * Math.sin(a))).add(new B.Vector3(0, -0.2 + 0.6 * st.olfatea, 0))
        } else tgt = hpos.add(fw.scale(3)).add(new B.Vector3(0, -0.3, 0))
        const dl = tgt.subtract(hpos).normalize()
        const yawD = clamp(Math.atan2(B.Vector3.Dot(dl, der), B.Vector3.Dot(dl, fw)), -0.75, 0.75)
        const pitD = clamp(Math.asin(clamp(B.Vector3.Dot(dl, Nm), -1, 1)), -0.45, 0.6)
        const kk = ta < 0.5 ? 0.3 : 0.07
        st.yaw += (yawD - st.yaw) * kk; st.pitch += (pitD - st.pitch) * kk
        B.Matrix.RotationYawPitchRoll(-st.yaw, st.pitch, 0).multiplyToRef(tmpM, tmpM)
        cabeza.rotationQuaternion = B.Quaternion.FromRotationMatrix(tmpM); cabeza.position.copyFrom(hpos)
        ojosLuz.position.set(hpos.x + fw.x * 0.4, hpos.y + 0.2, hpos.z + fw.z * 0.4)
        // conector de la cola
        const iC = NR - 1, sc = Math.max(rA[iC] / (4.2 * ESC), 0.8) * ESC
        B.Matrix.FromValuesToRef(fB[3 * iC] * sc, fB[3 * iC + 1] * sc, fB[3 * iC + 2] * sc, 0, fN[3 * iC] * sc, fN[3 * iC + 1] * sc, fN[3 * iC + 2] * sc, 0,
          -fT[3 * iC] * sc, -fT[3 * iC + 1] * sc, -fT[3 * iC + 2] * sc, 0, rcx[iC] - fT[3 * iC] * 3 * ESC, rcy[iC] - fT[3 * iC + 1] * 3 * ESC, rcz[iC] - fT[3 * iC + 2] * 3 * ESC, 1, tmpM)
        tmpM.copyToArray(matCo, 0)
        // placas: siguen al cuerpo; un pulso de luz las recorre de la cabeza a la cola
        const pulso = (t * 2.8) % (LARGO + 4)
        for (let p = 0; p < NPL; p++) {
          const s = PASO * 0.6 + p * PASO, u = (s / LARGO) * (NR - 1), i = Math.min(NR - 2, Math.floor(u)), f = u - i
          const x = rcx[i] + (rcx[i + 1] - rcx[i]) * f, y = rcy[i] + (rcy[i + 1] - rcy[i]) * f, z = rcz[i] + (rcz[i + 1] - rcz[i]) * f
          const sc2 = (radioMM(s / ESC) / 30) * ESC, b = 3 * i
          matPl.set([fB[b] * sc2, fB[b + 1] * sc2, fB[b + 2] * sc2, 0, fN[b] * sc2, fN[b + 1] * sc2, fN[b + 2] * sc2, 0, -fT[b] * sc2, -fT[b + 1] * sc2, -fT[b + 2] * sc2, 0, x, y, z, 1], p * 16)
          const v = clamp(0.42 + 0.58 * Math.exp(-((s - pulso) ** 2) * 1.6) + st.flash * 0.6, 0, 1)
          colPl[4 * p] = v; colPl[4 * p + 1] = v; colPl[4 * p + 2] = v
        }
        cuerpo.updateVerticesData(B.VertexBuffer.PositionKind, posB); cuerpo.updateVerticesData(B.VertexBuffer.NormalKind, norB)
        sombra.updateVerticesData(B.VertexBuffer.PositionKind, posS); sombra.updateVerticesData(B.VertexBuffer.ColorKind, colS)
        for (const m of lista(placa)) m.thinInstanceBufferUpdated('matrix')
        if (placa.brillo) placa.brillo.thinInstanceBufferUpdated('color')
        for (const m of lista(conector)) m.thinInstanceBufferUpdated('matrix')
        // mandíbula: abierta al atacar, amenaza entreabierta si la molestan
        const mandT = ta < 0.75 ? sst(0.15, 0.3, ta) * (1 - sst(0.45, 0.72, ta)) * 0.78 : st.modo === 'molesta' ? 0.3 + 0.06 * Math.sin(t * 9) : 0
        st.mand += (mandT - st.mand) * (1 - Math.exp(-dt * 18))
        mand.rotation.x = -st.mand
        // lengua: más seguido al acechar, al olfatear o si la molestan
        st.tLengua -= dt
        if (st.tLengua < 0) st.tLengua = (st.modo === 'acecha' || st.modo === 'molesta' || st.olfatea > 0.5 ? 0.7 : 2.6) + Math.random() * 1.8
        const fl = st.tLengua < 0.4 ? Math.sin((st.tLengua / 0.4) * Math.PI) : 0
        lengua.scaling.set(1, 1, 0.15 + 0.85 * fl); lengua.rotation.x = 0.15 * Math.sin(t * 40) * fl
        // brillos: ojos que laten y arden al atacar, lente del monóculo que barre, placas que destellan
        const ard = 1 + 2 * Math.max(lunge, 0) + 0.6 * st.flash + 0.12 * Math.sin(t * 2.3)
        M_OJO.emissiveColor.set(0.35 * ard, ard, 0.5 * ard)
        const barrido = 1 + 1.2 * Math.max(0, Math.sin(t * 1.1)) ** 8
        M_LENTE.emissiveColor.set(0.25 * 1.2 * barrido, 1.2 * barrido, 0.45 * 1.2 * barrido)
        st.flash = Math.max(0, st.flash - dt * 1.4)
        return { lunge, furia }
      }

      // ---------- efectos del dominio ----------
      const rastroLuz: number[] = new Array(96).fill(0); let rI = 0, rX = 1e9, rZ = 1e9
      const efectos = (dt: number, lunge: number) => {
        const t = st.t
        const kR = Math.floor(NR * 0.1)                                                  // una marca cada 0.45 m recorridos, no por tiempo
        if (Math.hypot(rcx[kR] - rX, rcz[kR] - rZ) > 0.45) { rX = rcx[kR]; rZ = rcz[kR]; rastroLuz[4 * rI] = rX; rastroLuz[4 * rI + 1] = rZ; rastroLuz[4 * rI + 2] = t; rI = (rI + 1) % 24 }
        const ras = rastroLuz.slice()
        for (let i = 0; i < 24; i++) { const a = t - rastroLuz[4 * i + 2]; ras[4 * i + 3] = rastroLuz[4 * i + 2] > 0 ? clamp(a / 0.5, 0, 1) * clamp(1 - a / 8, 0, 1) * 0.3 : 0 }
        const mSuelo = MAT.suelo
        mSuelo.setArray4('uRastro', ras); mSuelo.setArray4('uOndas', ondas)
        if (st.retA === 0 || t - st.entrada > 2.5) st.retA = Math.max(0, st.retA - dt * 2)
        mSuelo.setVector4('uRet', new B.Vector4(st.apX, st.apZ, quieto ? 0 : st.retA, 0))
        const serp = new B.Vector3(rcx[0], rcy[0], rcz[0])
        for (const m of mats) { m.setVector3('uCam', cam.position); m.setFloat('uT', t); m.setVector3('uSerp', serp); m.setFloat('uNido', st.nido) }
        nido.intensity = 2.5 + 3 * st.nido
        matRayo.setVector3('uCam', cam.position); matRayo.setFloat('uT', t); matRayo.setFloat('uK', 0.5 + 0.14 * Math.sin(t * 0.6) + 0.08 * Math.sin(t * 1.7))
        for (let i = mudas.length - 1; i >= 0; i--) {                                    // la piel mudada sube un poco y se apaga
          const a = t - mudas[i].t0; mudas[i].mat.setFloat('uA', Math.pow(clamp(1 - a / 7, 0, 1), 1.4)); mudas[i].mat.setFloat('uDis', sst(1.5, 7, a)); mudas[i].mat.setVector3('uCam', cam.position)
          mudas[i].m.position.y = a * 0.015
          if (a > 7) { mudas[i].m.dispose(); mudas[i].mat.dispose(); mudas.splice(i, 1) }
        }
        st.flashPantalla = Math.max(0, st.flashPantalla - dt * 2.2)
        if (flashRef.current) flashRef.current.style.opacity = String(quieto ? 0 : st.flashPantalla * 0.7)
        pp.chromaticAberration.aberrationAmount = quieto ? 0 : 6 + 22 * Math.max(lunge, 0) + 60 * st.flashPantalla
        son()?.reptar(st.vel)
      }

      // ---------- cámara: sigue, se aparta de los troncos, planos de cine cuando nadie toca ----------
      const centro = new B.Vector3()
      const camara = (dt: number) => {
        const t = st.t
        centro.set(rcx[0] * 0.7 + rcx[Math.floor(NR * 0.25)] * 0.3, rcy[0] * 0.6 + 0.35, rcz[0] * 0.7 + rcz[Math.floor(NR * 0.25)] * 0.3)
        B.Vector3.LerpToRef(cam.target, centro, 1 - Math.exp(-dt * 1.4), cam.target)
        if (st.sacudida > 0 && !quieto) { cam.target.x += (Math.random() - 0.5) * 0.08 * st.sacudida; cam.target.y += (Math.random() - 0.5) * 0.06 * st.sacudida }
        st.sacudida = Math.max(0, st.sacudida - dt * 3)
        if (t - ultimoArrastre > 5) {
          let aOff = Math.PI * 0.62, beta = 1.32, rad = st.modo === 'acecha' || st.modo === 'molesta' ? 5.8 : movil ? 6.6 : 7.5
          if (t - st.entrada > 16 && !quieto) {                                            // nadie toca: planos que se alternan
            const plano = Math.floor((t - st.entrada) / 9) % 3
            if (plano === 1) { aOff = 0.15; beta = 1.42; rad = 4.6 } else if (plano === 2) { aOff = Math.PI * 0.9; beta = 1.02; rad = 10.5 }
          }
          const k = 1 - Math.exp(-dt * (quieto ? 0.05 : 0.14))
          cam.alpha += wrap(st.psi + aOff - cam.alpha) * k
          cam.beta += (beta - cam.beta) * k * 2; cam.radius += (rad - cam.radius) * (1 - Math.exp(-dt * 0.5))
        }
        const cp = cam.position
        for (const o of OBST) if (Math.hypot(cp.x - o.x, cp.z - o.z) < o.r + 0.7) cam.radius = Math.max(3.5, cam.radius - dt * 4)
        if (cp.y < suelo(cp.x, cp.z) + 0.45) cam.beta = Math.max(0.75, cam.beta - dt * 0.8)
        const vd = cam.target.subtract(cam.position).normalize(); clave.direction.set(vd.x * 0.6 + vd.z * 0.35, -0.75, vd.z * 0.6 - vd.x * 0.35)
      }

      // ---------- calidad que se adapta ----------
      const fps: number[] = []; let calidadLista = false
      const calidad = () => {
        if (calidadLista || st.t < 1.5) return
        fps.push(engine.getFps())
        if (st.t < 5.5) return
        calidadLista = true
        const prom = fps.reduce((a, b) => a + b, 0) / fps.length
        if (prom < 30) { escala *= 1.4; engine.setHardwareScalingLevel(escala); pp.chromaticAberrationEnabled = false; pp.grainEnabled = false; lluvia.emitRate *= 0.5 }
        if (prom < 20) { glow.isEnabled = false; pp.bloomKernel = 32; lucie.emitRate *= 0.5 }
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
        pensar(dt)
        const { lunge } = cuerpoYCabeza(dt)
        efectos(dt, lunge)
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
    <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100svh', minHeight: 520, overflow: 'hidden', background: '#010403' }}>
      <img src={config.poster} alt={fase === 'error' ? 'El dominio de Snake: selva digital con la serpiente cyborg' : ''} aria-hidden={fase !== 'error'}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: fase === 'listo' ? 0 : 1, transition: 'opacity 1200ms ease', pointerEvents: 'none', zIndex: 1 }} />
      <canvas ref={canvasRef} role="img" tabIndex={0}
        aria-label="El dominio de Snake: una selva digital donde la serpiente cyborg pasea. Apuntá al suelo para llamarla, hacé clic para que ataque, tocala para provocarla, doble clic para que mude de piel. Con el teclado: Enter la llama, Espacio la provoca, M la hace mudar."
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', outline: 'none', cursor: 'crosshair', opacity: fase === 'listo' ? 1 : 0, transition: 'opacity 1200ms ease' }} />
      <div ref={flashRef} aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', opacity: 0, mixBlendMode: 'screen',
        background: 'radial-gradient(circle at 50% 55%, rgba(80,255,160,0.55), rgba(0,40,20,0.15) 55%, rgba(0,0,0,0) 75%)' }} />
      {fase === 'listo' && (
        <button type="button" onClick={alternarSonido} aria-pressed={conSonido} aria-label={conSonido ? 'Apagar el sonido del dominio' : 'Encender el sonido del dominio'}
          style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 3, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: '#00110acc', border: `1px solid ${conSonido ? '#00ff9d' : '#00ff9d44'}`, color: '#00ff9d', cursor: 'pointer', padding: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M4 9h4l5-4v14l-5-4H4z" />
            {conSonido ? <><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></> : <path d="M17 9l5 6M22 9l-5 6" />}
          </svg>
        </button>
      )}
      <div aria-hidden style={{ position: 'absolute', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 2, pointerEvents: 'none', color: '#00ff9d88', fontSize: 18, lineHeight: 1, animation: 'snk-bajar 2.4s ease-in-out infinite' }}>⌄</div>
      <style>{'@keyframes snk-bajar{0%,100%{transform:translate(-50%,0);opacity:.35}50%{transform:translate(-50%,6px);opacity:.8}}'}</style>
    </div>
  )
}
