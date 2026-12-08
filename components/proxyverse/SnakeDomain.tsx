'use client'
import { useEffect, useRef, useState } from 'react'

// Expansión de dominio de Snake: su perfil entero es su territorio. Una selva digital (troncos de cables trenzados,
// raíces de circuito por donde corren pulsos de datos, hojas de borde luminoso, monolitos) hecha en Blender y exportada
// en 'NPX2' (tools/3d/recetas/snake/d3_web.py), y Snake en modo serpiente: el cuerpo es un tubo que se rehace en cada
// cuadro sobre el rastro que deja la cabeza (así ondula de verdad), con placas dorsales instanciadas, mandíbula y lengua.
// Pasea por su claro esquivando árboles; si apuntás al suelo se acerca, se yergue y te mira; si hacés clic, ataca.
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

const VS = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute float emis;
#ifdef FASE
attribute float fase;
#endif
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vPos; varying vec3 vN; varying vec3 vC; varying float vE; varying float vF;
void main() {
  vec4 p = world * vec4(position, 1.0); vPos = p.xyz; vN = normalize(mat3(world) * normal); vC = color.rgb; vE = emis;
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
void main() {
  vec3 n = normalize(vN);
  float d1 = dot(n, -uLuzDir);
  float dif = uDoble > 0.5 ? abs(d1) * 0.8 : max(d1, 0.0);
  float h = uDoble > 0.5 ? 0.7 : 0.5 + 0.5 * n.y;
  vec3 alb = vC * (1.0 - 0.92 * clamp(vE * 1.5, 0.0, 1.0));             // lo que brilla no además se ilumina
  vec3 v = normalize(uCam - vPos);
  float rim = pow(1.0 - abs(dot(n, v)), 3.0);
  vec3 col = alb * (uLuzCol * dif * 2.6 + mix(uSuelo, uCielo, h) * 2.0) + uCielo * rim * 0.35;
  float dn = length(vPos - vec3(0.0, 0.3, 0.0)); col += alb * vec3(0.2, 1.0, 0.45) * 2.2 / (1.0 + dn * dn * 0.2);
  float ds = length(vPos - uSerp); col += alb * vec3(0.2, 1.0, 0.45) * 1.2 / (1.0 + ds * ds * 0.5);
  float e = vE;
  if (vF >= 0.0) { float p = fract((vF + uT * 2.4) / 7.0); e *= 0.12 + uPulso * 2.6 * smoothstep(0.0, 0.04, p) * (1.0 - smoothstep(0.04, 0.32, p)); }
  col += uGlow * e * uEmis;
  float f = exp(-pow(uDens * length(vPos - uCam), 2.0));
  gl_FragColor = vec4(mix(uNiebla, col, f), 1.0);
}`

type Modo = 'deambula' | 'acecha' | 'enrosca'

export default function SnakeDomain({ config }: { config: AgentDomainConfig }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [fase, setFase] = useState<'carga' | 'listo' | 'error'>('carga')

  useEffect(() => {
    const canvas = canvasRef.current, box = boxRef.current
    if (!canvas || !box) return
    let disposed = false
    let cleanup = () => {}

    const init = async () => {
      const B = await import('@babylonjs/core')
      if (disposed) return
      let engine: InstanceType<typeof B.Engine>
      try { engine = new B.Engine(canvas, true, { stencil: true, powerPreference: 'high-performance' }, false) } catch { setFase('error'); return }
      cleanup = () => engine.dispose()
      const movil = window.matchMedia('(hover: none)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
      engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, movil ? 1.25 : 1.75))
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
      const mallaDe = (nombre: string, P: Float32Array, I: Uint16Array | Uint32Array, C?: Float32Array, extra?: Record<string, [Float32Array, number]>) => {
        const m = new B.Mesh(nombre, scene); const vd = new B.VertexData()
        vd.positions = P; vd.indices = I; const N = new Float32Array(P.length); B.VertexData.ComputeNormals(P, I, N); vd.normals = N
        if (C) vd.colors = C
        vd.applyToMesh(m, false)
        if (extra) for (const k in extra) m.setVerticesData(k, extra[k][0], false, extra[k][1])
        return m
      }

      // ---------- luz y material de la selva ----------
      const LUZ_DIR = new B.Vector3(-0.35, -0.85, 0.4).normalize()
      const moon = new B.DirectionalLight('luna', LUZ_DIR, scene); moon.intensity = 1.8; moon.diffuse = new B.Color3(0.55, 0.8, 1.0)
      const hemi = new B.HemisphericLight('cielo', new B.Vector3(0, 1, 0), scene); hemi.intensity = 0.6; hemi.diffuse = new B.Color3(0.25, 0.5, 0.45); hemi.groundColor = new B.Color3(0.02, 0.05, 0.03)
      const nido = new B.PointLight('nido', new B.Vector3(0, 0.6, 0), scene); nido.diffuse = new B.Color3(0.2, 1, 0.45); nido.intensity = 2.5; nido.range = 9
      // luz de recorte que sólo ve la serpiente (la selva usa su propio shader): sale de arriba y del lado de la cámara
      const clave = new B.DirectionalLight('clave', new B.Vector3(0, -1, 0), scene); clave.intensity = 1.6; clave.diffuse = new B.Color3(0.75, 1, 0.9); clave.specular = new B.Color3(0.6, 1, 0.8)
      const ojosLuz = new B.PointLight('ojosLuz', new B.Vector3(0, 1, 0), scene); ojosLuz.diffuse = new B.Color3(0.25, 1, 0.5); ojosLuz.intensity = 1.2; ojosLuz.range = 3.5
      const mats: InstanceType<typeof B.ShaderMaterial>[] = []
      const matSelva = (nombre: string, glow: [number, number, number], emis: number, doble: boolean, fase = false) => {
        const m = new B.ShaderMaterial(nombre, scene, { vertexSource: VS, fragmentSource: FS }, {
          attributes: ['position', 'normal', 'color', 'emis', ...(fase ? ['fase'] : [])],
          uniforms: ['world', 'viewProjection', 'uLuzDir', 'uLuzCol', 'uCielo', 'uSuelo', 'uGlow', 'uEmis', 'uNiebla', 'uDens', 'uCam', 'uT', 'uSerp', 'uDoble', 'uPulso'],
          defines: fase ? ['#define FASE'] : [],
        })
        m.setVector3('uLuzDir', LUZ_DIR); m.setColor3('uLuzCol', new B.Color3(0.62, 0.85, 1.0)); m.setColor3('uCielo', new B.Color3(0.10, 0.22, 0.20)); m.setColor3('uSuelo', new B.Color3(0.02, 0.045, 0.035))
        m.setColor3('uGlow', new B.Color3(...glow)); m.setFloat('uEmis', emis); m.setColor3('uNiebla', NIEBLA); m.setFloat('uDens', 0.045); m.setFloat('uDoble', doble ? 1 : 0); m.setFloat('uPulso', quieto ? 0.3 : 1)
        m.backFaceCulling = !doble
        mats.push(m); return m
      }
      const VERDE: [number, number, number] = [0.25, 1, 0.45]
      const MAT: Record<string, InstanceType<typeof B.ShaderMaterial>> = {
        suelo: matSelva('suelo', VERDE, 1, false), trazas: matSelva('trazas', VERDE, 1.5, false, true), troncos: matSelva('troncos', VERDE, 1.6, false),
        hojas: matSelva('hojas', [0.3, 1, 0.5], 1.1, true), lianas: matSelva('lianas', [0.7, 0.3, 1.0], 1.8, false), rocas: matSelva('rocas', VERDE, 1.6, false),
        nucleo: matSelva('nucleo', VERDE, 0.45, false), helecho: matSelva('helecho', [0.3, 1, 0.5], 1.0, true), planta: matSelva('planta', [0.3, 1, 0.5], 1.1, true),
        hongo: matSelva('hongo', [0.35, 1, 0.75], 2.2, false),
      }
      // mallas fijas
      for (const [nm, p] of partes) {
        if (nm.startsWith('sk_') || p.inst) continue
        const grupo = nm.replace(/_\d+$/, ''); const mat = MAT[grupo]; if (!mat) continue
        const extra: Record<string, [Float32Array, number]> = { emis: [p.E, 1] }; if (p.F) extra.fase = [p.F, 1]
        const m = mallaDe(nm, conv(p.P), p.I, p.C, extra); m.material = mat; m.isPickable = false; m.freezeWorldMatrix()
      }
      // prototipos: se expanden acá (en teléfono, sólo los cercanos)
      for (const [nm, p] of partes) {
        if (!p.inst || !p.M) continue
        const grupo = nm.replace(/_\d+$/, ''); const mat = MAT[grupo]; if (!mat) continue
        const nv = p.P.length / 3, ni = p.M.length / 12, usar: number[] = []
        for (let k = 0; k < ni; k++) { const x = p.M[12 * k + 9], y = p.M[12 * k + 10]; if (!movil || Math.hypot(x, y) < 22) usar.push(k) }
        if (!usar.length) continue
        const P = new Float32Array(usar.length * nv * 3), C = new Float32Array(usar.length * nv * 4), E = new Float32Array(usar.length * nv)
        const I = new Uint32Array(usar.length * p.I.length)
        usar.forEach((k, j) => {
          const M = p.M!.subarray(12 * k, 12 * k + 12)
          for (let i = 0; i < nv; i++) {
            const x = p.P[3 * i], y = p.P[3 * i + 1], z = p.P[3 * i + 2]
            const wx = M[0] * x + M[1] * y + M[2] * z + M[9], wy = M[3] * x + M[4] * y + M[5] * z + M[10], wz = M[6] * x + M[7] * y + M[8] * z + M[11]
            const o = (j * nv + i) * 3; P[o] = wx; P[o + 1] = wz; P[o + 2] = -wy
          }
          C.set(p.C, j * nv * 4); E.set(p.E, j * nv)
          for (let t = 0; t < p.I.length; t++) I[j * p.I.length + t] = p.I[t] + j * nv
        })
        const m = mallaDe(nm, P, I, C, { emis: [E, 1] }); m.material = mat; m.isPickable = false; m.freezeWorldMatrix()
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
      // separa las caras de una pieza en brillo / metal / piel (por mayoría de sus vértices)
      const separar = (p: Parte, padre: InstanceType<typeof B.TransformNode> | null, off: [number, number, number], forzar?: InstanceType<typeof B.Material>) => {
        const P = conv(p.P, ESC); for (let i = 0; i < P.length; i += 3) { P[i] -= off[0]; P[i + 1] -= off[1]; P[i + 2] -= off[2] }
        const cls = (i: number) => (forzar ? 0 : p.E[i] > 0.5 ? 1 : p.MR && p.MR[2 * i] > 0.5 ? 2 : 0)
        const grupos: number[][] = [[], [], []]
        for (let t = 0; t < p.I.length; t += 3) {
          const a = cls(p.I[t]), b = cls(p.I[t + 1]), c = cls(p.I[t + 2]); const k = a === b || a === c ? a : b === c ? b : a
          grupos[k].push(p.I[t], p.I[t + 1], p.I[t + 2])
        }
        const out: InstanceType<typeof B.Mesh>[] = []
        grupos.forEach((g, k) => {
          if (!g.length) return
          const m = mallaDe(`${p.nombre}_${k}`, P, Uint32Array.from(g), p.C); if (padre) m.parent = padre
          m.material = forzar ?? (k === 1 ? M_BRILLO : k === 2 ? M_METAL : M_PIEL); out.push(m)
        })
        return out
      }
      const cabeza = new B.TransformNode('cabeza', scene); cabeza.rotationQuaternion = B.Quaternion.Identity()
      const C_LOC: [number, number, number] = [0, 0, 22 * ESC]                       // collar (0, −22, 0) mm → escena (0, 0, 22)·ESC
      const mand = new B.TransformNode('mandibula', scene); mand.parent = cabeza
      // pivote de la mandíbula: (0, −6, −6) mm local → escena (0, −6, 6)·ESC, relativo al collar
      const piv = new B.Vector3(0, -6 * ESC, 6 * ESC).subtract(new B.Vector3(...C_LOC)); mand.position.copyFrom(piv)
      const lengua = new B.TransformNode('lengua', scene); lengua.parent = mand
      const baseLengua = new B.Vector3(0, (-5 + 0.04 * 34 - 1.4) * ESC, -34 * ESC).subtract(new B.Vector3(...C_LOC)).subtract(piv)
      lengua.position.copyFrom(baseLengua)
      const sk = (n: string) => partes.get(`sk_${n}`)
      const offCabeza = C_LOC
      for (const n of ['cabeza', 'monoculo', 'monoculo_lente', 'cable', 'fosetas', 'ojos', 'pupilas', 'colmillos']) {
        const p = sk(n); if (!p) continue
        const forz = n === 'ojos' ? M_OJO : n === 'pupilas' ? M_NEGRO : n === 'fosetas' || n === 'monoculo_lente' ? M_FOCO : n === 'colmillos' ? M_METAL : undefined
        separar(p, cabeza, offCabeza, forz)
      }
      const pm = sk('mandibula'); if (pm) separar(pm, mand, [offCabeza[0] + piv.x, offCabeza[1] + piv.y, offCabeza[2] + piv.z])
      const pl = sk('lengua'); if (pl) separar(pl, lengua, [offCabeza[0] + piv.x + baseLengua.x, offCabeza[1] + piv.y + baseLengua.y, offCabeza[2] + piv.z + baseLengua.z], pbr('sk_lengua', 0, 0.3))

      // cuerpo: tubo que se rehace en cada cuadro
      const NR = movil ? 110 : 150, NA = 22, NV = NR * (NA + 1)
      const posB = new Float32Array(NV * 3), norB = new Float32Array(NV * 3), uvB = new Float32Array(NV * 2), idxB: number[] = []
      const sA = new Float32Array(NR); for (let i = 0; i < NR; i++) sA[i] = (i / (NR - 1)) * LARGO
      for (let i = 0; i < NR; i++) for (let j = 0; j <= NA; j++) { const v = i * (NA + 1) + j; uvB[2 * v] = j / NA + 0.5; uvB[2 * v + 1] = (sA[i] / ESC) / CIRC_MM }
      for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1; idxB.push(a, b, c, b, d, c) }
      const cuerpo = new B.Mesh('cuerpo', scene); const vdB = new B.VertexData()
      vdB.positions = posB; vdB.normals = norB; vdB.uvs = uvB; vdB.indices = idxB; vdB.applyToMesh(cuerpo, true)
      cuerpo.alwaysSelectAsActiveMesh = true
      const tex = (n: string, srgb: boolean) => { const t = new B.Texture(`${config.base}_escamas_${n}.webp`, scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE); t.gammaSpace = srgb; t.anisotropicFilteringLevel = 8; return t }
      const mc = new B.PBRMaterial('escamas', scene)
      mc.albedoTexture = tex('color', true); mc.bumpTexture = tex('normal', false); mc.metallicTexture = tex('orm', false)
      mc.useRoughnessFromMetallicTextureGreen = true; mc.useMetallnessFromMetallicTextureBlue = true; mc.useRoughnessFromMetallicTextureAlpha = false
      mc.metallic = 1; mc.roughness = 1; mc.emissiveTexture = tex('emis', false); mc.emissiveColor = new B.Color3(0.25, 1, 0.45).scale(1.4)
      mc.clearCoat.isEnabled = true; mc.clearCoat.intensity = 0.35; mc.clearCoat.roughness = 0.25; mc.maxSimultaneousLights = 6
      cuerpo.material = mc
      // placas dorsales y conector: instancias delgadas que se mueven con el cuerpo
      const PASO = 24 * ESC, NPL = Math.floor((LARGO - 150 * ESC - PASO * 0.6) / PASO)
      const placaM: InstanceType<typeof B.Mesh>[] = []
      const pp_ = sk('placa'); if (pp_) for (const m of separar(pp_, null, [0, 0, 0])) placaM.push(m)
      const matPl = new Float32Array(NPL * 16)
      for (const m of placaM) { m.thinInstanceSetBuffer('matrix', matPl, 16, false); m.alwaysSelectAsActiveMesh = true }
      const conM: InstanceType<typeof B.Mesh>[] = []
      const pc_ = sk('conector'); if (pc_) for (const m of separar(pc_, null, [0, 0, 0])) conM.push(m)
      const matCo = new Float32Array(16); for (const m of conM) { m.thinInstanceSetBuffer('matrix', matCo, 16, false); m.alwaysSelectAsActiveMesh = true }
      // sombra de contacto: cinta oscura bajo el cuerpo
      const sombra = new B.Mesh('sombra', scene); const posS = new Float32Array(NR * 2 * 3), colS = new Float32Array(NR * 2 * 4), idxS: number[] = []
      for (let i = 0; i < NR - 1; i++) { const a = 2 * i; idxS.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
      const vdS = new B.VertexData(); vdS.positions = posS; vdS.colors = colS; vdS.indices = idxS; vdS.applyToMesh(sombra, true)
      const ms = new B.StandardMaterial('sombra', scene); ms.disableLighting = true; ms.diffuseColor = B.Color3.Black(); ms.emissiveColor = B.Color3.Black(); ms.backFaceCulling = false
      sombra.hasVertexAlpha = true; sombra.material = ms; sombra.alwaysSelectAsActiveMesh = true

      // ---------- estado de la serpiente ----------
      type Pt = { x: number; z: number; s: number }
      const rastro: Pt[] = []                                                 // rastro de la cabeza: [0] = cabeza
      const st = {
        x: 3.5, z: 2.0, psi: Math.PI * 0.8, vel: 1.0, fase: 0, alza: 0.35, alzaT: 0.35, mand: 0, lengua: 0, tLengua: 1.2, t: 0,
        modo: 'deambula' as Modo, obj: { x: 0, z: 0 }, tObj: 0, tModo: 0, mirar: new B.Vector3(), yaw: 0, pitch: 0,
        ataque: -10, atX: 0, atZ: 0, apX: 0, apZ: 0, apT: -100, ultimoEnrosque: 0,
      }
      // rastro inicial: una S detrás de la cabeza
      for (let i = 0; i <= 400; i++) {
        const s = (i / 400) * (LARGO + 1.5), a = st.psi + Math.PI + 0.5 * Math.sin(s * 0.9)
        const prev = rastro[i - 1]; const x = prev ? prev.x + Math.cos(a) * ((LARGO + 1.5) / 400) : st.x, z = prev ? prev.z + Math.sin(a) * ((LARGO + 1.5) / 400) : st.z
        rastro.push({ x, z, s })
      }
      const OBST = ([] as { x: number; z: number; r: number }[])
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

      // ---------- cámara ----------
      const cam = new B.ArcRotateCamera('cam', -Math.PI / 2 - 0.5, 1.3, 7.5, new B.Vector3(st.x, 1, st.z), scene)
      cam.fov = 0.72; cam.minZ = 0.05; cam.maxZ = 120; cam.lowerBetaLimit = 0.75; cam.upperBetaLimit = 1.48; cam.lowerRadiusLimit = 5; cam.upperRadiusLimit = 16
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
      pp.chromaticAberrationEnabled = !quieto; pp.chromaticAberration.aberrationAmount = 8; pp.chromaticAberration.radialIntensity = 1
      const glow = new B.GlowLayer('glow', scene, { blurKernelSize: movil ? 24 : 48, mainTextureRatio: movil ? 0.3 : 0.5 }); glow.intensity = 0.55
      for (const m of scene.meshes) if (m.material === M_OJO || m.material === M_FOCO) glow.addIncludedOnlyMesh(m as InstanceType<typeof B.Mesh>)   // halo sólo en ojos, fosetas y lente

      // ---------- atmósfera: luciérnagas y lluvia de luz ----------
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

      // ---------- interacción ----------
      const ray = (cx: number, cy: number) => {
        const r = canvas.getBoundingClientRect()
        const pr = scene.createPickingRay(cx - r.left, cy - r.top, B.Matrix.Identity(), cam)       // en px de CSS: Babylon descuenta el escalado
        // marcha sobre el terreno
        let t0 = 0, t1 = 0, hit = false
        for (let k = 1; k <= 80; k++) {
          const t = k * 0.6, p = pr.origin.add(pr.direction.scale(t))
          if (p.y < suelo(p.x, p.z)) { t0 = t - 0.6; t1 = t; hit = true; break }
        }
        if (!hit) return null
        for (let k = 0; k < 12; k++) { const tm = (t0 + t1) / 2, p = pr.origin.add(pr.direction.scale(tm)); if (p.y < suelo(p.x, p.z)) t1 = tm; else t0 = tm }
        return pr.origin.add(pr.direction.scale(t1))
      }
      let down: { x: number; y: number; t: number } | null = null
      const onMove = (e: PointerEvent) => {
        if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) ultimoArrastre = st.t
        const p = ray(e.clientX, e.clientY); if (!p || Math.hypot(p.x, p.z) > 17) return
        st.apX = p.x; st.apZ = p.z; st.apT = st.t
      }
      const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now() } }
      const onUp = (e: PointerEvent) => {
        if (!down) return
        const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 450; down = null
        if (!click) return
        const p = ray(e.clientX, e.clientY); if (!p) return
        st.apX = p.x; st.apZ = p.z; st.apT = st.t
        if (Math.hypot(p.x - st.x, p.z - st.z) < 4.5 && st.t - st.ataque > 1.1) { st.ataque = st.t; st.atX = p.x; st.atZ = p.z }
        else { st.modo = 'acecha'; st.tModo = st.t }
      }
      canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp)

      // ---------- simulación ----------
      const up = new B.Vector3(0, 1, 0)
      const cx = new Float32Array(NR), cy = new Float32Array(NR), cz = new Float32Array(NR)
      const Tm = new B.Vector3(), Nm = new B.Vector3(), Bm = new B.Vector3(), tmpM = new B.Matrix()
      const avanzar = (dt: number) => {
        const t = st.t
        const apuntando = t - st.apT < 3 && Math.hypot(st.apX, st.apZ) < 17
        if (apuntando && st.modo !== 'acecha') { st.modo = 'acecha'; st.tModo = t }
        if (!apuntando && st.modo === 'acecha' && t - st.tModo > 1.5) { st.modo = 'deambula'; st.tModo = t; nuevoObjetivo() }
        if (st.modo === 'deambula' && t - st.ultimoEnrosque > 32 && t > 12) { st.modo = 'enrosca'; st.tModo = t; st.ultimoEnrosque = t }
        if (st.modo === 'enrosca' && t - st.tModo > 16) { st.modo = 'deambula'; st.tModo = t; nuevoObjetivo() }
        let objX = st.obj.x, objZ = st.obj.z, velT = 1.05, parar = 0.6
        if (st.modo === 'acecha') { objX = st.apX; objZ = st.apZ; velT = 1.9; parar = 2.7 }
        if (st.modo === 'enrosca') { const a = Math.atan2(st.z, st.x) + 0.9; objX = Math.cos(a) * 3.5; objZ = Math.sin(a) * 3.5; velT = 0.9; parar = 0 }
        const dx = objX - st.x, dz = objZ - st.z, dist = Math.hypot(dx, dz)
        if (st.modo === 'deambula' && dist < 1.2) nuevoObjetivo()
        let des = Math.atan2(dz, dx)
        // esquivar troncos y monolitos, y no salir del claro
        let rx = 0, rz = 0
        for (const o of OBST) {
          const ox = st.x - o.x, oz = st.z - o.z, d = Math.hypot(ox, oz)
          const ahead = (o.x - st.x) * Math.cos(st.psi) + (o.z - st.z) * Math.sin(st.psi)
          if (d < o.r + 2.4 && ahead > -0.5) { const w = (o.r + 2.4 - d) / (o.r + 2.4); rx += (ox / d) * w * 2.5; rz += (oz / d) * w * 2.5 }
        }
        const rr = Math.hypot(st.x, st.z); if (rr > 14) { rx -= (st.x / rr) * (rr - 14); rz -= (st.z / rr) * (rr - 14) }
        if (rx || rz) des = Math.atan2(Math.sin(des) + rz, Math.cos(des) + rx)
        const objetivoVel = st.modo === 'acecha' ? velT * sst(parar, parar + 1.6, dist) : velT
        st.vel += (objetivoVel - st.vel) * (1 - Math.exp(-dt * 2.2))
        const giro = 1.6 * dt * (0.4 + st.vel)
        st.psi += clamp(wrap(des - st.psi), -giro, giro)
        if (st.vel > 0.02) {
          st.fase += st.vel * dt * 2.1
          const mov = st.psi + 0.42 * Math.sin(st.fase)
          st.x += Math.cos(mov) * st.vel * dt; st.z += Math.sin(mov) * st.vel * dt
        }
        const h0 = rastro[0], dd = Math.hypot(st.x - h0.x, st.z - h0.z)
        if (dd > 0.03) {
          rastro.unshift({ x: st.x, z: st.z, s: 0 })
          for (let i = 1; i < rastro.length; i++) rastro[i].s = rastro[i - 1].s + Math.hypot(rastro[i].x - rastro[i - 1].x, rastro[i].z - rastro[i - 1].z)
          while (rastro.length > 2 && rastro[rastro.length - 2].s > LARGO + 0.5) rastro.pop()
        } else { rastro[0].x = st.x; rastro[0].z = st.z }
        // erguirse: al acechar cerca, al enroscarse quieta; bajar al andar rápido
        st.alzaT = st.modo === 'acecha' ? (st.vel < 0.5 ? 1.05 : 0.45) : st.modo === 'enrosca' ? 0.55 : 0.32
        st.alza += (st.alzaT - st.alza) * (1 - Math.exp(-dt * 2))
      }
      const actualizar = (dt: number) => {
        const t = st.t
        // ataque: estirar el cuello hacia adelante y abrir la mandíbula
        const ta = t - st.ataque
        const lunge = ta < 0.75 ? sst(0, 0.12, ta) * (1 - sst(0.22, 0.75, ta)) : 0
        st.mand += ((ta < 0.6 ? sst(0, 0.08, ta) * (1 - sst(0.3, 0.6, ta)) : 0) * 0.72 - st.mand) * 0.5
        // anillos a lo largo del rastro
        let k = 0
        const atDir = Math.atan2(st.atZ - st.z, st.atX - st.x)
        for (let i = 0; i < NR; i++) {
          const s = sA[i]
          while (k < rastro.length - 2 && rastro[k + 1].s < s) k++
          const a = rastro[k], b = rastro[Math.min(k + 1, rastro.length - 1)], f = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0
          let x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f
          const rM = radioMM(s / ESC) * ESC
          const cuello = 1 - sst(0, 2.1, s)
          if (lunge > 0) { const w = lunge * (1 - sst(0, 1.6, s)) * 0.9; x += Math.cos(atDir) * w; z += Math.sin(atDir) * w }
          const resp = 0.012 * Math.sin(t * 2.2 - s * 1.5) * cuello
          cx[i] = x; cz[i] = z; cy[i] = suelo(x, z) + 0.74 * rM + st.alza * cuello * cuello * (3 - 2 * cuello) * (1 - 0.5 * lunge) + resp
        }
        // marcos, tubo, normales, sombra, placas
        for (let i = 0; i < NR; i++) {
          const i0 = Math.max(0, i - 1), i1 = Math.min(NR - 1, i + 1)
          Tm.set(cx[i1] - cx[i0], cy[i1] - cy[i0], cz[i1] - cz[i0]).normalize()
          Nm.copyFrom(up).subtractInPlace(Tm.scale(B.Vector3.Dot(up, Tm))).normalize()
          B.Vector3.CrossToRef(Tm, Nm, Bm)
          const rM = radioMM(sA[i] / ESC) * ESC
          for (let j = 0; j <= NA; j++) {
            const th = (j / NA) * Math.PI * 2, lat = 1.12 * rM * Math.sin(th), ver = Math.max(0.92 * rM * Math.cos(th), -0.74 * rM)
            const v = i * (NA + 1) + j, o = 3 * v
            posB[o] = cx[i] + lat * Bm.x + ver * Nm.x; posB[o + 1] = cy[i] + lat * Bm.y + ver * Nm.y; posB[o + 2] = cz[i] + lat * Bm.z + ver * Nm.z
            const plano = 0.92 * rM * Math.cos(th) < -0.74 * rM
            const nl = plano ? 0 : Math.sin(th) / 1.12, nv = plano ? -1 : Math.cos(th) / 0.92, ln = Math.hypot(nl, nv)
            norB[o] = (nl * Bm.x + nv * Nm.x) / ln; norB[o + 1] = (nl * Bm.y + nv * Nm.y) / ln; norB[o + 2] = (nl * Bm.z + nv * Nm.z) / ln
          }
          const g = suelo(cx[i], cz[i]) + 0.015, w = rM * 1.7, alt = cy[i] - suelo(cx[i], cz[i]), al = 0.55 * clamp(1 - (alt - 0.74 * rM) / 1.0, 0, 1)
          posS[6 * i] = cx[i] - Bm.x * w; posS[6 * i + 1] = g; posS[6 * i + 2] = cz[i] - Bm.z * w
          posS[6 * i + 3] = cx[i] + Bm.x * w; posS[6 * i + 4] = g; posS[6 * i + 5] = cz[i] + Bm.z * w
          colS[8 * i + 3] = al; colS[8 * i + 7] = al
          if (i === 0) {
            // cabeza: adelante = −T, arriba = N; columnas [derecha, arriba, atrás]
            const fw = Tm.scale(-1), der = B.Vector3.Cross(fw, Nm)
            B.Matrix.FromValuesToRef(der.x, der.y, der.z, 0, Nm.x, Nm.y, Nm.z, 0, Tm.x, Tm.y, Tm.z, 0, 0, 0, 0, 1, tmpM)
            // mirar: al usuario si acecha quieta, al punto del ataque si ataca
            const tgt = ta < 0.7 ? new B.Vector3(st.atX, suelo(st.atX, st.atZ) + 0.3, st.atZ) : st.modo === 'acecha' && st.vel < 0.6 ? cam.position : new B.Vector3(cx[0] + fw.x * 3, cy[0] + fw.y * 3 - 0.3, cz[0] + fw.z * 3)
            const dl = tgt.subtract(new B.Vector3(cx[0], cy[0], cz[0])).normalize()
            const yawD = clamp(Math.atan2(B.Vector3.Dot(dl, der), B.Vector3.Dot(dl, fw)), -0.7, 0.7)
            const pitD = clamp(Math.asin(clamp(B.Vector3.Dot(dl, Nm), -1, 1)), -0.45, 0.55)
            st.yaw += (yawD - st.yaw) * 0.08; st.pitch += (pitD - st.pitch) * 0.08
            const loc = B.Matrix.RotationYawPitchRoll(-st.yaw, st.pitch, 0)
            loc.multiplyToRef(tmpM, tmpM)
            cabeza.rotationQuaternion = B.Quaternion.FromRotationMatrix(tmpM)
            cabeza.position.set(cx[0], cy[0], cz[0])
            ojosLuz.position.set(cx[0] + fw.x * 0.4, cy[0] + 0.2, cz[0] + fw.z * 0.4)
          }
          if (i === NR - 1) {
            const sc = Math.max(rM / (4.2 * ESC), 0.8) * ESC
            B.Matrix.FromValuesToRef(Bm.x * sc, Bm.y * sc, Bm.z * sc, 0, Nm.x * sc, Nm.y * sc, Nm.z * sc, 0, -Tm.x * sc, -Tm.y * sc, -Tm.z * sc, 0, cx[i] - Tm.x * 3 * ESC, cy[i] - Tm.y * 3 * ESC, cz[i] - Tm.z * 3 * ESC, 1, tmpM)
            tmpM.copyToArray(matCo, 0)
          }
        }
        for (let p = 0; p < NPL; p++) {
          const s = PASO * 0.6 + p * PASO, i = Math.min(NR - 2, Math.floor((s / LARGO) * (NR - 1))), f = (s / LARGO) * (NR - 1) - i
          const x = cx[i] + (cx[i + 1] - cx[i]) * f, y = cy[i] + (cy[i + 1] - cy[i]) * f, z = cz[i] + (cz[i + 1] - cz[i]) * f
          Tm.set(cx[i + 1] - cx[i], cy[i + 1] - cy[i], cz[i + 1] - cz[i]).normalize()
          Nm.copyFrom(up).subtractInPlace(Tm.scale(B.Vector3.Dot(up, Tm))).normalize(); B.Vector3.CrossToRef(Tm, Nm, Bm)
          const sc = (radioMM(s / ESC) / 30) * ESC
          matPl.set([Bm.x * sc, Bm.y * sc, Bm.z * sc, 0, Nm.x * sc, Nm.y * sc, Nm.z * sc, 0, -Tm.x * sc, -Tm.y * sc, -Tm.z * sc, 0, x, y, z, 1], p * 16)
        }
        cuerpo.updateVerticesData(B.VertexBuffer.PositionKind, posB); cuerpo.updateVerticesData(B.VertexBuffer.NormalKind, norB)
        sombra.updateVerticesData(B.VertexBuffer.PositionKind, posS); sombra.updateVerticesData(B.VertexBuffer.ColorKind, colS)
        for (const m of placaM) m.thinInstanceBufferUpdated('matrix')
        for (const m of conM) m.thinInstanceBufferUpdated('matrix')
        // mandíbula y lengua
        mand.rotation.x = -st.mand
        st.tLengua -= dt
        if (st.tLengua < 0) st.tLengua = (st.modo === 'acecha' ? 1.2 : 2.5) + Math.random() * 2.5
        const fl = st.tLengua < 0.4 ? Math.sin((st.tLengua / 0.4) * Math.PI) : 0
        lengua.scaling.set(1, 1, 0.15 + 0.85 * fl); lengua.rotation.x = 0.15 * Math.sin(t * 40) * fl
        // brillo: los ojos arden al atacar
        M_OJO.emissiveColor.set(0.35 * (1 + 2 * lunge), 1 * (1 + 2 * lunge), 0.5 * (1 + 2 * lunge))
        pp.chromaticAberration.aberrationAmount = quieto ? 0 : 6 + 22 * lunge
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
        document.removeEventListener('visibilitychange', onVis); io.disconnect(); ro.disconnect(); engine.dispose()
      }

      const centro = new B.Vector3()
      scene.registerBeforeRender(() => {
        const dt = Math.min(engine.getDeltaTime() / 1000, 0.1); st.t += dt
        avanzar(dt); actualizar(dt)
        // la cámara sigue a la serpiente con calma; si el usuario no la mueve, se acomoda al costado
        centro.set(cx[0] * 0.7 + cx[Math.floor(NR * 0.25)] * 0.3, cy[0] * 0.6 + 0.35, cz[0] * 0.7 + cz[Math.floor(NR * 0.25)] * 0.3)
        B.Vector3.LerpToRef(cam.target, centro, 1 - Math.exp(-dt * 1.4), cam.target)
        const vd = cam.target.subtract(cam.position).normalize(); clave.direction.set(vd.x * 0.6 + vd.z * 0.35, -0.75, vd.z * 0.6 - vd.x * 0.35)
        if (st.t - ultimoArrastre > 5) {
          const lado = st.psi + Math.PI * 0.62
          cam.alpha += wrap(lado - cam.alpha) * (1 - Math.exp(-dt * 0.12))
          cam.radius += ((st.modo === 'acecha' ? 5.8 : 7.5) - cam.radius) * (1 - Math.exp(-dt * 0.5))
          cam.beta += (1.32 - cam.beta) * (1 - Math.exp(-dt * 0.3))
        }
        for (const m of mats) { m.setVector3('uCam', cam.position); m.setFloat('uT', st.t); m.setVector3('uSerp', new B.Vector3(cx[0], cy[0], cz[0])) }
      })
      await scene.whenReadyAsync()
      if (disposed) return
      setFase('listo')
      arrancar()
    }

    init().catch(() => { if (!disposed) setFase('error') })
    return () => { disposed = true; cleanup() }
  }, [config])

  return (
    <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100svh', minHeight: 520, overflow: 'hidden', background: '#010403' }}>
      <img src={config.poster} alt={fase === 'error' ? 'El dominio de Snake: selva digital con la serpiente cyborg' : ''} aria-hidden={fase !== 'error'}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: fase === 'listo' ? 0 : 1, transition: 'opacity 1200ms ease', pointerEvents: 'none', zIndex: 1 }} />
      <canvas ref={canvasRef} role="img" aria-label="El dominio de Snake: una selva digital donde la serpiente cyborg pasea; apuntá al suelo para llamarla, hacé clic para que ataque"
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', outline: 'none', opacity: fase === 'listo' ? 1 : 0, transition: 'opacity 1200ms ease' }} />
      <div aria-hidden style={{ position: 'absolute', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 2, pointerEvents: 'none', color: '#00ff9d88', fontSize: 18, lineHeight: 1, animation: 'snk-bajar 2.4s ease-in-out infinite' }}>⌄</div>
      <style>{'@keyframes snk-bajar{0%,100%{transform:translate(-50%,0);opacity:.35}50%{transform:translate(-50%,6px);opacity:.8}}'}</style>
    </div>
  )
}
