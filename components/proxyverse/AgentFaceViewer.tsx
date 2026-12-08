'use client'
import { useEffect, useRef, useState } from 'react'

// Rostro 3D en vivo de un agente para su perfil en /proxyverse/[id]. A diferencia de Agent3DViewer
// (un personaje de cuerpo entero que camina), esto es una cara: la malla esculpida de la máscara
// con texturas horneadas desde la malla de producción, más sus gestos como morph targets. La cara
// sigue al cursor (o al dedo), respira, parpadea con los ojos LED, frunce el ceño cuando te acercas,
// ruge si la tocas y se duerme si la dejas sola.
//
// Formato 'NPXD' (lo escribe tools/3d/recetas/npx-d8/g18_web.py): piezas con posiciones u16,
// normales y tangentes i8, UV u16, índices u16/u32 y, por expresión, deltas dispersos i8.
// Coordenadas de la máscara: x derecha, y adelante, z arriba, en mm.
export type AgentFaceConfig = {
  base: string          // '/models/d/d8' → d8.json, d8.bin.gz, d8_color.webp, d8_normal.webp, d8_orm.webp
  poster: string        // render fijo mientras carga o si no hay WebGL
  code: string          // 'NPX-D8'
}

const mono = "'Space Mono', monospace"
const ESC = 0.01        // mm → unidades de escena (1 u = 10 cm): las luces PBR caen con la distancia al cuadrado

type Morph = { idx: Uint32Array; dp: Float32Array; dn: Float32Array }
type Pieza = { nombre: string; P: Float32Array; N?: Float32Array; UV?: Float32Array; TG?: Float32Array; I: Uint16Array | Uint32Array; morph?: Morph[] }
type Manifiesto = {
  expresiones: string[]
  ojos: { tipo: string; lado: number; frente: [number, number, number]; normal: [number, number, number]; r: number; led: boolean }[]
  caja: [[number, number, number], [number, number, number]]
}

// ejes de la máscara a los de la escena (y arriba, mano derecha): (x, y, z) → (x, z, −y)
function parseNPXD(buf: ArrayBuffer): { expr: string[]; piezas: Pieza[] } {
  const dv = new DataView(buf), td = new TextDecoder()
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'NPXD') throw new Error('formato')
  let o = 4
  const u32 = () => { const v = dv.getUint32(o, true); o += 4; return v }
  const f32 = () => { const v = dv.getFloat32(o, true); o += 4; return v }
  const al = () => { o += (4 - (o % 4)) % 4 }
  const str = () => { const n = u32(); const s = td.decode(new Uint8Array(buf, o, n)); o += n; al(); return s }
  u32()
  const np = u32(), ne = u32()
  const expr = Array.from({ length: ne }, str)
  const piezas: Pieza[] = []
  for (let p = 0; p < np; p++) {
    const nombre = str(), fl = u32(), nv = u32(), nt = u32()
    const lo = [f32(), f32(), f32()], hi = [f32(), f32(), f32()]
    const q = new Uint16Array(buf, o, nv * 3); o += nv * 6; al()
    const P = new Float32Array(nv * 3)
    for (let i = 0; i < nv; i++) {
      const x = lo[0] + (q[3 * i] / 65535) * (hi[0] - lo[0]), y = lo[1] + (q[3 * i + 1] / 65535) * (hi[1] - lo[1]), z = lo[2] + (q[3 * i + 2] / 65535) * (hi[2] - lo[2])
      P[3 * i] = x * ESC; P[3 * i + 1] = z * ESC; P[3 * i + 2] = -y * ESC
    }
    const pz: Pieza = { nombre, P, I: new Uint16Array(0) }
    if (fl & 1) {
      const n = new Int8Array(buf, o, nv * 4); o += nv * 4
      const N = new Float32Array(nv * 3)
      for (let i = 0; i < nv; i++) { N[3 * i] = n[4 * i] / 127; N[3 * i + 1] = n[4 * i + 2] / 127; N[3 * i + 2] = -n[4 * i + 1] / 127 }
      pz.N = N
    }
    if (fl & 2) {
      const u = new Uint16Array(buf, o, nv * 2); o += nv * 4
      pz.UV = Float32Array.from(u, (v) => v / 65535)
    }
    if (fl & 4) {
      const t = new Int8Array(buf, o, nv * 4); o += nv * 4
      const TG = new Float32Array(nv * 4)
      for (let i = 0; i < nv; i++) { TG[4 * i] = t[4 * i] / 127; TG[4 * i + 1] = t[4 * i + 2] / 127; TG[4 * i + 2] = -t[4 * i + 1] / 127; TG[4 * i + 3] = t[4 * i + 3] < 0 ? -1 : 1 }
      pz.TG = TG
    }
    if (fl & 16) { pz.I = new Uint32Array(buf.slice(o, o + nt * 12)); o += nt * 12 }
    else { pz.I = new Uint16Array(buf.slice(o, o + nt * 6)); o += nt * 6; al() }
    // el binario viene en antihorario hacia afuera (trimesh/Blender); Babylon toma el horario como cara frontal
    for (let t = 0; t < pz.I.length; t += 3) { const k = pz.I[t + 1]; pz.I[t + 1] = pz.I[t + 2]; pz.I[t + 2] = k }
    if (fl & 8) {
      pz.morph = []
      for (let e = 0; e < ne; e++) {
        const c = u32(), ps = f32(), ns = f32()
        const idx = new Uint32Array(buf.slice(o, o + c * 4)); o += c * 4
        const a = new Int8Array(buf, o, c * 3); o += c * 3; al()
        const b = new Int8Array(buf, o, c * 3); o += c * 3; al()
        const dp = new Float32Array(c * 3), dn = new Float32Array(c * 3)
        for (let i = 0; i < c; i++) {
          dp[3 * i] = a[3 * i] * ps * ESC; dp[3 * i + 1] = a[3 * i + 2] * ps * ESC; dp[3 * i + 2] = -a[3 * i + 1] * ps * ESC
          dn[3 * i] = b[3 * i] * ns; dn[3 * i + 1] = b[3 * i + 2] * ns; dn[3 * i + 2] = -b[3 * i + 1] * ns
        }
        pz.morph.push({ idx, dp, dn })
      }
    }
    piezas.push(pz)
  }
  return { expr, piezas }
}

async function bajar(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(String(r.status))
  const buf = await r.arrayBuffer()
  const b = new Uint8Array(buf, 0, 2)
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf                 // el servidor ya lo descomprimió
  if (typeof DecompressionStream === 'undefined') throw new Error('gzip')
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const sst = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const ESTADOS = { vigila: 'VIGILA', sigue: 'TE SIGUE', cerca: 'DEMASIADO CERCA', furia: 'FURIA', duerme: 'DUERME' } as const
type Estado = keyof typeof ESTADOS

export default function AgentFaceViewer({ config, color }: { config: AgentFaceConfig; color: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const provocarRef = useRef<() => void>(() => {})
  const [fase, setFase] = useState<'carga' | 'listo' | 'error'>('carga')
  const [estado, setEstado] = useState<Estado>('vigila')
  const [ojos, setOjos] = useState<number[]>([])
  const [tactil, setTactil] = useState(false)
  const [verRender, setVerRender] = useState(false)

  useEffect(() => {
    setTactil(window.matchMedia('(hover: none)').matches)
    const canvas = canvasRef.current, box = boxRef.current
    if (!canvas || !box) return
    let disposed = false
    let cleanup = () => {}

    const init = async () => {
      const B = await import('@babylonjs/core')
      if (disposed) return
      let engine: InstanceType<typeof B.Engine>
      try {
        engine = new B.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true, powerPreference: 'high-performance' }, false)
      } catch {
        setFase('error'); return
      }
      cleanup = () => engine.dispose()
      const movil = window.matchMedia('(hover: none)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
      engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, movil ? 1.5 : 2))
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      const scene = new B.Scene(engine)
      scene.useRightHandedSystem = true
      scene.clearColor = new B.Color4(0, 0.006, 0.016, 1)

      const cargado = await Promise.all([
        fetch(`${config.base}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Manifiesto> }),
        bajar(`${config.base}.bin.gz`),
      ]).then(([m, bin]) => ({ man: m, datos: parseNPXD(bin) })).catch(() => null)
      if (!cargado || disposed) {
        if (!cargado && !disposed) setFase('error')
        engine.dispose(); return
      }
      const { man, datos } = cargado

      // ---------- cámara, luces, estudio ----------
      const [lo, hi] = man.caja
      const centro = new B.Vector3(0, ((lo[2] + hi[2]) / 2 - 8) * ESC, -((lo[1] + hi[1]) / 2) * ESC)
      const cam = new B.ArcRotateCamera('cam', -Math.PI / 2, 1.5, 6.2, centro.clone(), scene)
      cam.fov = 0.5; cam.minZ = 0.05; cam.maxZ = 60
      const base = { alpha: -Math.PI / 2, beta: 1.5, radio: 6.2 }

      const S = 32, caras: Uint8Array[] = []
      for (let f = 0; f < 6; f++) {
        const d = new Uint8Array(S * S * 4)
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
          const v = j / (S - 1)
          let r = 6 + 10 * (1 - v), g = r, b = r * 1.25
          if (f === 2 && Math.abs(i - S / 2) < S * 0.3 && Math.abs(j - S / 2) < S * 0.22) { r = 210; g = 200; b = 190 }   // softbox arriba
          if (f === 1 && i > 12 && i < 18 && j > 4 && j < 28) { r = 230; g = 30; b = 22 }                                 // tira roja a un lado
          if (f === 0 && i > 14 && i < 19 && j > 6 && j < 26) { r = 0; g = 150; b = 210 }                                 // tira cian al otro
          if (f === 5 && Math.abs(i - S / 2) < 8 && j > 6 && j < 20) { r = 90; g = 80; b = 80 }                              // rebote frontal
          const o = 4 * (j * S + i)
          d[o] = r; d[o + 1] = g; d[o + 2] = Math.min(255, b); d[o + 3] = 255
        }
        caras.push(d)
      }
      const env = new B.RawCubeTexture(scene, caras, S, B.Constants.TEXTUREFORMAT_RGBA, B.Constants.TEXTURETYPE_UNSIGNED_BYTE, true)
      scene.environmentTexture = env; scene.environmentIntensity = 0.6

      const key = new B.DirectionalLight('key', new B.Vector3(0.45, -0.7, 0.55), scene); key.intensity = 2.0; key.diffuse = new B.Color3(1, 0.93, 0.86)
      const rimR = new B.DirectionalLight('rimR', new B.Vector3(-0.8, -0.15, -0.6), scene); rimR.intensity = 2.2; rimR.diffuse = new B.Color3(1, 0.16, 0.1)
      const rimC = new B.DirectionalLight('rimC', new B.Vector3(0.85, 0.05, -0.5), scene); rimC.intensity = 1.5; rimC.diffuse = new B.Color3(0.1, 0.7, 1)
      const fill = new B.HemisphericLight('fill', new B.Vector3(0, 1, -0.4), scene); fill.intensity = 0.25; fill.groundColor = new B.Color3(0.05, 0.02, 0.03)

      const ip = scene.imageProcessingConfiguration
      ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES
      ip.exposure = 1.1; ip.contrast = 1.45
      ip.vignetteEnabled = true; ip.vignetteWeight = 2.2; ip.vignetteColor = new B.Color4(0, 0, 0, 0); ip.vignetteStretch = 0.4
      const pp = new B.DefaultRenderingPipeline('pp', true, scene, [cam])
      pp.samples = movil ? 1 : 4; pp.fxaaEnabled = movil
      pp.bloomEnabled = true; pp.bloomThreshold = 0.75; pp.bloomWeight = 0.4; pp.bloomKernel = 48; pp.bloomScale = 0.5
      pp.grainEnabled = true; pp.grain.intensity = 9; pp.grain.animated = true
      pp.chromaticAberrationEnabled = !quieto; pp.chromaticAberration.aberrationAmount = 6; pp.chromaticAberration.radialIntensity = 0.8
      const glow = new B.GlowLayer('glow', scene, { blurKernelSize: movil ? 24 : 40, mainTextureRatio: movil ? 0.35 : 0.5 }); glow.intensity = 1.1

      // ---------- materiales ----------
      const tex = (nombre: string, srgb: boolean) => {
        const t = new B.Texture(`${config.base}_${nombre}${movil && nombre !== 'orm' ? '_1k' : ''}.webp`, scene, false, true, B.Texture.TRILINEAR_SAMPLINGMODE)
        t.gammaSpace = srgb; t.anisotropicFilteringLevel = 8; return t
      }
      const piel = new B.PBRMaterial('piel', scene)
      piel.albedoTexture = tex('color', true)
      piel.bumpTexture = tex('normal', false); piel.bumpTexture.level = 1.0
      piel.invertNormalMapX = false; piel.invertNormalMapY = false
      piel.metallicTexture = tex('orm', false)
      piel.useRoughnessFromMetallicTextureGreen = true; piel.useMetallnessFromMetallicTextureBlue = true; piel.useRoughnessFromMetallicTextureAlpha = false
      piel.metallic = 1; piel.roughness = 1; piel.maxSimultaneousLights = 6
      const interior = new B.PBRMaterial('interior', scene)
      interior.albedoColor = new B.Color3(0.012, 0.01, 0.012); interior.metallic = 0; interior.roughness = 0.8; interior.maxSimultaneousLights = 6
      const emisivo = (nombre: string, c: [number, number, number]) => {
        const m = new B.StandardMaterial(nombre, scene)
        m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black(); m.emissiveColor = new B.Color3(...c); m.disableLighting = true
        return m
      }
      const fibra = emisivo('fibra', [1, 0.1, 0.045])
      const delta = emisivo('delta', [1, 0.12, 0.06])
      const film = emisivo('film', [0.5, 0.02, 0.015])
      // domo de vidrio rojo: uno por ojo, su brillo sigue al ojo (los de visión no tienen disco LED: brilla el vidrio)
      const lenteDe = (i: number, vision: boolean) => {
        const l = new B.PBRMaterial(`lente_${i}`, scene)
        l.albedoColor = new B.Color3(0.5, 0.03, 0.02); l.metallic = 0; l.roughness = 0.04; l.alpha = vision ? 0.62 : 0.42
        l.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND; l.emissiveColor = new B.Color3(0.25, 0.01, 0.005)
        l.environmentIntensity = 1.6; l.maxSimultaneousLights = 6
        return l
      }
      const iris = new B.PBRMaterial('iris', scene)
      iris.albedoColor = new B.Color3(0.05, 0.048, 0.055); iris.metallic = 1; iris.roughness = 0.3; iris.maxSimultaneousLights = 6
      const pintura = new B.PBRMaterial('pintura', scene)
      pintura.albedoColor = new B.Color3(0.01, 0.01, 0.012); pintura.metallic = 0; pintura.roughness = 0.6

      // ---------- mallas ----------
      const cabeza = new B.TransformNode('cabeza', scene)
      const pivote = new B.Vector3(0, -30 * ESC, -40 * ESC)                  // cuello: atrás y abajo de la cara
      cabeza.position.copyFrom(pivote)
      const conMorph: InstanceType<typeof B.MorphTargetManager>[] = []
      const malla = (pz: Pieza, mat: InstanceType<typeof B.Material>, padre: InstanceType<typeof B.TransformNode>) => {
        const m = new B.Mesh(pz.nombre, scene)
        const vd = new B.VertexData()
        const P = pz.P.slice()
        for (let i = 0; i < P.length; i += 3) { P[i] -= pivote.x; P[i + 1] -= pivote.y; P[i + 2] -= pivote.z }
        vd.positions = P; vd.indices = pz.I
        let N = pz.N
        if (!N) { N = new Float32Array(P.length); B.VertexData.ComputeNormals(P, pz.I, N) }
        vd.normals = N
        if (pz.UV) vd.uvs = pz.UV
        if (pz.TG) vd.tangents = pz.TG
        vd.applyToMesh(m, false)
        m.material = mat; m.parent = padre
        if (pz.morph) {
          const mgr = new B.MorphTargetManager(scene)
          datos.expr.forEach((k, e) => {
            const mo = pz.morph![e], pos = P.slice(), nrm = N!.slice()
            for (let j = 0; j < mo.idx.length; j++) {
              const v = 3 * mo.idx[j]
              pos[v] += mo.dp[3 * j]; pos[v + 1] += mo.dp[3 * j + 1]; pos[v + 2] += mo.dp[3 * j + 2]
              let nx = nrm[v] + mo.dn[3 * j], ny = nrm[v + 1] + mo.dn[3 * j + 1], nz = nrm[v + 2] + mo.dn[3 * j + 2]
              const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
              nrm[v] = nx; nrm[v + 1] = ny; nrm[v + 2] = nz
            }
            const t = new B.MorphTarget(k, 0, scene); t.setPositions(pos); t.setNormals(nrm)
            mgr.addTarget(t)
          })
          m.morphTargetManager = mgr; conMorph.push(mgr)
        }
        return m
      }
      const porNombre = new Map(datos.piezas.map((p) => [p.nombre, p]))
      const fijo = (n: string, mat: InstanceType<typeof B.Material>) => { const p = porNombre.get(n); return p ? malla(p, mat, cabeza) : null }
      fijo('mascara', piel); fijo('interior', interior); fijo('fibras', fibra)
      fijo('delta', delta); fijo('delta_pintura', pintura); fijo('film', film)

      // ojos: cada uno con su pivote (miran), su luz y su intensidad
      type Ojo = { pivote: InstanceType<typeof B.TransformNode>; luz: InstanceType<typeof B.StandardMaterial>; vidrio: InstanceType<typeof B.PBRMaterial>; led: boolean; lado: number; on: number }
      const OJOS: Ojo[] = man.ojos.map((o, i) => {
        const n = new B.Vector3(o.normal[0], o.normal[2], -o.normal[1])
        const f = new B.Vector3(o.frente[0] * ESC, o.frente[2] * ESC, -o.frente[1] * ESC)
        const c = f.subtract(n.scale((o.led ? 4.5 : 8) * ESC)).subtract(pivote)
        const pv = new B.TransformNode(`ojo_${i}`, scene); pv.parent = cabeza; pv.position.copyFrom(c)
        const sub = (nm: string, mat: InstanceType<typeof B.Material>, mueve: boolean) => {
          const p = porNombre.get(`${nm}_${i}`); if (!p) return null
          const m = malla(p, mat, mueve ? pv : cabeza)
          if (mueve) m.position.subtractInPlace(c)
          return m
        }
        const vidrio = lenteDe(i, !o.led); sub('lente', vidrio, false); sub('iris', iris, true)
        const lm = emisivo(`luz_${i}`, [1, 0.08, 0.03]); sub('luz', lm, true)
        return { pivote: pv, luz: lm, vidrio, led: o.led, lado: o.lado, on: 0 }
      })
      // luz roja que los ojos echan sobre la carne, una por racimo
      const luzOjo = [-1, 1].map((s) => {
        const pl = new B.PointLight(`pl${s}`, new B.Vector3(s * 0.33, 0.05, -1.32).subtract(pivote), scene)
        pl.parent = cabeza; pl.diffuse = new B.Color3(1, 0.1, 0.04); pl.specular = new B.Color3(1, 0.2, 0.1); pl.range = 1.2; pl.intensity = 0
        return pl
      })

      // ---------- estado e interacción ----------
      const st = {
        t: 0, yaw: 0, pitch: 0, tyaw: 0, tpitch: 0, near: 0, vel: 0, px: 0, py: 0, ult: performance.now(),
        rugido: -10, dormido: false, despierta: 0, parpadeo: 4, ceno: 0, grun: 0, mand: 0, entre: 0.5, shake: 0,
      }
      const despertar = () => { if (st.dormido) { st.dormido = false; st.despierta = st.t } st.ult = performance.now() }
      const apuntar = (cx: number, cy: number) => {
        const r = box.getBoundingClientRect()
        const nx = (cx - (r.left + r.width / 2)) / (r.width / 2), ny = (cy - (r.top + r.height * 0.42)) / (r.height / 2)
        st.vel = Math.min(3, st.vel + Math.hypot(nx - st.px, ny - st.py) * 2.5); st.px = nx; st.py = ny
        st.tyaw = clamp(nx * 0.42, -0.55, 0.55); st.tpitch = clamp(ny * 0.26, -0.3, 0.3)
        st.near = 1 - clamp((Math.hypot(nx, ny * 1.2) - 0.25) / 0.9, 0, 1)
        despertar()
      }
      const onMove = (e: PointerEvent) => { if (visible) apuntar(e.clientX, e.clientY) }
      const provocar = () => {
        despertar()
        if (st.t - st.rugido > 2.2) { st.rugido = st.t; setEstado('furia') }
      }
      provocarRef.current = provocar
      const onDown = (e: PointerEvent) => { apuntar(e.clientX, e.clientY); provocar() }
      window.addEventListener('pointermove', onMove, { passive: true })
      canvas.addEventListener('pointerdown', onDown)

      let visible = true, corriendo = false
      const loop = () => scene.render()
      const arrancar = () => { if (!corriendo && visible && !document.hidden) { engine.runRenderLoop(loop); corriendo = true } }
      const parar = () => { if (corriendo) { engine.stopRenderLoop(loop); corriendo = false } }
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) arrancar(); else parar() }, { threshold: 0.05 })
      io.observe(box)
      const onVis = () => { if (document.hidden) parar(); else arrancar() }
      document.addEventListener('visibilitychange', onVis)
      const ro = new ResizeObserver(() => engine.resize()); ro.observe(box)
      // desde acá, desmontar suelta todo aunque la escena siga preparándose
      cleanup = () => {
        window.removeEventListener('pointermove', onMove)
        canvas.removeEventListener('pointerdown', onDown)
        document.removeEventListener('visibilitychange', onVis)
        io.disconnect(); ro.disconnect()
        engine.dispose()
      }

      let ultEstado: Estado = 'vigila', ultOjos = ''
      scene.registerBeforeRender(() => {
        const dt = Math.min(engine.getDeltaTime() / 1000, 0.1); st.t += dt; const t = st.t
        const quietoSeg = (performance.now() - st.ult) / 1000
        if (!st.dormido && quietoSeg > 14 && t - st.rugido > 3) st.dormido = true
        // sin cursor (teléfono, o el cursor fuera): mira alrededor solo
        if (quietoSeg > 2.5) {
          st.tyaw = 0.22 * Math.sin(t * 0.31) + 0.08 * Math.sin(t * 0.83); st.tpitch = 0.06 * Math.sin(t * 0.47) + (st.dormido ? 0.16 : 0)
          st.near *= Math.pow(0.4, dt)
        }
        st.vel *= Math.pow(0.15, dt)
        const k = 1 - Math.pow(st.dormido ? 0.5 : 0.02, dt)
        st.yaw += (st.tyaw - st.yaw) * k; st.pitch += (st.tpitch - st.pitch) * k
        // rugido: gruñido 0–0.15 s, mandíbula abierta 0.12–0.9 s, cierra hasta 1.5 s
        const r = t - st.rugido
        const rug = r < 1.8 ? sst(r, 0, 0.15) * (1 - sst(r, 1.0, 1.8)) : 0
        const boca = r < 1.6 ? sst(r, 0.1, 0.28) * (1 - sst(r, 0.85, 1.5)) : 0
        if (r > 1.9 && ultEstado === 'furia') setEstado('vigila')
        // parpadeo de los ojos LED
        st.parpadeo -= dt; let parp = 1
        if (st.parpadeo < 0) { st.parpadeo = 3.5 + Math.random() * 4 }
        if (st.parpadeo < 0.14) parp = 0.1
        const acerca = st.dormido ? 0 : st.near
        st.ceno += ((acerca * 0.9 + rug) - st.ceno) * (1 - Math.pow(0.05, dt))
        st.grun += ((Math.max(rug, clamp(st.vel - 1.2, 0, 1) * 0.35, acerca > 0.8 ? 0.25 : 0)) - st.grun) * (1 - Math.pow(0.02, dt))
        st.mand += (boca * 1 - st.mand) * (1 - Math.pow(0.0005, dt))
        const entreT = st.dormido ? 1 : clamp(acerca * 0.6 + (parp < 1 ? 0.8 : 0) + rug * 0.4, 0, 1)
        st.entre += (entreT - st.entre) * (1 - Math.pow(0.0008, dt))
        const respira = (0.5 + 0.5 * Math.sin(t * Math.PI * 2 / (r < 6 ? 1.6 : st.dormido ? 4.5 : 3.2))) * (st.dormido ? 0.4 : 0.75)
        // los gestos se esculpieron a escala física (2–3 mm en una cara de 24 cm): en pantalla se amplifican para que se lean
        const pesos: Record<string, number> = { respira: respira * 1.4, ceno: st.ceno * 1.7, grunido: st.grun * 1.7, mandibula: st.mand * 1.2, entrecierra: st.entre * 1.4 }
        for (const mgr of conMorph) for (let i = 0; i < mgr.numTargets; i++) { const tg = mgr.getTarget(i); tg.influence = pesos[tg.name] ?? 0 }
        // cabeza: sigue el cursor, se balancea al respirar, tiembla al rugir
        st.shake = quieto ? 0 : rug * 0.02
        cabeza.rotation.y = -st.yaw + st.shake * Math.sin(t * 61)
        cabeza.rotation.x = st.pitch + 0.012 * Math.sin(t * Math.PI * 2 / 3.2) - boca * 0.08 + st.shake * Math.sin(t * 47)
        cabeza.rotation.z = 0.02 * Math.sin(t * 0.37)
        // ojos: encendido en cadena al despertar, mirada, furia
        const d0 = t - st.despierta, vals: number[] = []
        OJOS.forEach((o, i) => {
          const orden = o.led ? i : i + 2
          let on = st.dormido ? 0.06 : 1
          if (!st.dormido && d0 < 1.4) on = d0 > orden * 0.11 ? ((Math.floor(d0 * 30) + i) % 3 === 0 && d0 < orden * 0.11 + 0.25 ? 0.2 : 1) : 0.06
          on *= parp * (1 + acerca * 0.4) * (1 + rug * 0.9)
          o.on += (on - o.on) * (1 - Math.pow(0.0001, dt))
          o.luz.emissiveColor.set(1.0 * o.on, 0.08 * o.on, 0.03 * o.on)
          const g = o.led ? 0.2 : 0.6
          o.vidrio.emissiveColor.set(g * o.on, g * 0.06 * o.on, g * 0.025 * o.on)
          o.pivote.rotation.y = -st.yaw * 0.35; o.pivote.rotation.x = st.pitch * 0.3
          vals.push(o.on)
        })
        const m = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length)
        luzOjo.forEach((pl) => { pl.intensity = 0.9 * m })
        const fb = 0.45 + 0.55 * Math.min(1.6, m)                                            // fibra al rojo blanco, como en Cycles
        fibra.emissiveColor.set(2.0 * fb, 0.5 * fb, 0.32 * fb)
        delta.emissiveColor.set(0.4 + 0.6 * m, 0.04 + 0.08 * m, 0.02 + 0.04 * m)
        glow.intensity = 0.75 + 0.3 * rug
        pp.chromaticAberration.aberrationAmount = quieto ? 0 : 6 + 40 * rug
        // cámara: deriva lenta, empuje al rugir
        cam.alpha = base.alpha + 0.03 * Math.sin(t * 0.13); cam.beta = base.beta + 0.02 * Math.sin(t * 0.17)
        cam.radius = base.radio - 0.35 * rug + (quieto ? 0 : st.shake * 6 * Math.sin(t * 53))
        // HUD
        const e: Estado = r < 1.9 ? 'furia' : st.dormido ? 'duerme' : acerca > 0.75 ? 'cerca' : quietoSeg < 2.5 ? 'sigue' : 'vigila'
        if (e !== ultEstado) { ultEstado = e; setEstado(e) }
        const so = vals.map((v) => Math.round(clamp(v, 0, 2) * 4)).join('')
        if (so !== ultOjos) { ultOjos = so; setOjos(vals.map((v) => clamp(v, 0, 2))) }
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
    <div ref={boxRef} style={{
      maxWidth: 520, margin: '0 auto 32px', aspectRatio: '4 / 5', position: 'relative', overflow: 'hidden',
      border: `1px solid ${color}33`, background: '#000205',
    }}>
      {/* póster: el mismo rostro renderizado en Blender, mientras carga o si no hay WebGL */}
      <img src={config.poster} alt={fase === 'error' || verRender ? 'Rostro de D renderizado en Cycles' : ''} aria-hidden={!(fase === 'error' || verRender)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: fase === 'listo' && !verRender ? 0 : 1, transition: 'opacity 600ms ease', pointerEvents: 'none', zIndex: 1 }} />
      <canvas ref={canvasRef} role="img" aria-label="Rostro 3D de D en vivo: sigue el cursor; tócalo para provocarlo"
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', opacity: fase === 'listo' ? 1 : 0, transition: 'opacity 900ms ease', cursor: 'crosshair' }} />
      <div style={{ position: 'absolute', top: 10, left: 12, right: 12, display: 'flex', justifyContent: 'space-between', fontFamily: mono, fontSize: 10, letterSpacing: 2, color: `${color}aa`, pointerEvents: 'none', zIndex: 2 }}>
        <span>{config.code} // ROSTRO EN VIVO</span>
        <span aria-live="polite" style={{ color: estado === 'furia' && !verRender ? '#ff3b2f' : `${color}aa` }}>{verRender ? 'RENDER · CYCLES' : fase === 'listo' ? ESTADOS[estado] : fase === 'carga' ? 'DESPERTANDO…' : 'SIN SEÑAL 3D'}</span>
      </div>
      {fase === 'listo' && !verRender && (
        <div aria-hidden style={{ position: 'absolute', top: 30, right: 12, display: 'flex', gap: 4, pointerEvents: 'none', zIndex: 2 }}>
          {ojos.map((v, i) => (
            <span key={i} style={{ width: 6, height: 6, borderRadius: 3, background: `rgba(255,40,20,${0.15 + 0.85 * Math.min(1, v)})`, boxShadow: v > 1.2 ? '0 0 6px #ff2a14' : 'none' }} />
          ))}
        </div>
      )}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: 'linear-gradient(transparent, #000205cc)', zIndex: 2 }}>
        <span style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.6, color: '#8fb8d6', pointerEvents: 'none', minWidth: 0 }}>
          {fase === 'error' ? 'TU NAVEGADOR NO PUDO ABRIR EL VISOR 3D' : verRender ? 'MÁSCARA NPX-D8 · RENDER DE PRODUCCIÓN' : tactil ? 'MUEVE EL DEDO · TÓCALO' : 'MUEVE EL CURSOR · HAZ CLIC PARA PROVOCARLO'}
        </span>
        {fase === 'listo' && (
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button type="button" className="press" aria-pressed={verRender} onClick={() => setVerRender((v) => !v)} style={{
              minHeight: 36, padding: '0 10px', fontFamily: mono, fontSize: 10.5, letterSpacing: 1.6, cursor: 'pointer',
              background: verRender ? `${color}22` : 'transparent', border: `1px solid ${verRender ? color : '#ffffff26'}`, color: verRender ? color : '#9fb4cc',
            }}>
              {verRender ? 'EN VIVO' : 'RENDER'}
            </button>
            {!verRender && (
              <button type="button" className="press" onClick={() => provocarRef.current()} style={{
                minHeight: 36, padding: '0 12px', fontFamily: mono, fontSize: 10.5, letterSpacing: 2, cursor: 'pointer',
                background: '#ff3b2f14', border: '1px solid #ff3b2f88', color: '#ff6a5c',
              }}>
                PROVOCAR
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
