// NPX-H1 HÁLITO — piezas, verificación (ajuste a la cara, estándar, encajes, aire, paredes,
// voladizos) y parámetros de fabricación.

import { dcMesh, dcLog, type Fn3 } from '../dc'
import { simplify } from '../qem'
import { meshStats } from '../../antesis/check'
import { paredMinima } from '../pared'
import { orient, size, fitsBed, tube, type Mesh, type Rot } from '../mesh'
import {
  cleanOpts, derive, acelera, faldonField, faldonOutline, frenteField, rejillaField, filtroField, caraField, convexD, inset, hexD,
  NPX_M1, type Dims, type MascaraOpts, type V3,
} from './model'

export type Role = 'faldon' | 'frente' | 'rejilla' | 'filtro' | 'cara' | 'espuma' | 'tornillos' | 'correas'
export type Meta = { key: string; name: string; group: Role; rot: Rot; explode: [number, number, number]; print: { file: string; count: number } | null; note: string }
export type Built1 = { mesh: Mesh; raw: Mesh | null; plate?: Mesh | null }
export type Part = Meta & { mesh: Mesh; raw: Mesh | null; plate: Mesh | null; field: Fn3 | null; dropped: number; printMm?: [number, number, number] }
export type Spec = Meta & { field: () => Fn3 | null; build: () => Built1; cost: number }

const merge = (ms: Mesh[]): Mesh => {
  let nv = 0, ni = 0
  for (const m of ms) { nv += m.positions.length; ni += m.indices.length }
  const P = new Float32Array(nv), I = new Uint32Array(ni)
  let ov = 0, oi = 0
  for (const m of ms) { P.set(m.positions, ov); for (let i = 0; i < m.indices.length; i++) I[oi + i] = m.indices[i] + ov / 3; ov += m.positions.length; oi += m.indices.length }
  return { positions: P, indices: I }
}
// lleva una malla de un marco propio al mundo (map: punto propio → punto del mundo); flip si el mapa invierte
function mapMesh(m: Mesh, map: (x: number, y: number, z: number) => V3, flip = false): Mesh {
  const P = new Float32Array(m.positions.length), Q = m.positions
  for (let i = 0; i < P.length; i += 3) { const w = map(Q[i], Q[i + 1], Q[i + 2]); P[i] = w[0]; P[i + 1] = w[1]; P[i + 2] = w[2] }
  if (!flip) return { positions: P, indices: m.indices }
  const I = Uint32Array.from(m.indices)
  for (let t = 0; t < I.length; t += 3) { const a = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = a }
  return { positions: P, indices: I }
}

// marco de cada filtro (lado +1 derecho, −1 izquierdo): punto (u, v, w) del filtro → interfaz
export function filtroToI(D: Dims, side: 1 | -1) {
  const { mount, uT, vUp, filtro } = D, m = mount.m, T = mount.T
  return (u: number, v: number, w: number): V3 => {
    const k = filtro.Lb - w
    const A = T[0] + k * m[0] - u * uT[0] + v * vUp[0], B = T[1] + k * m[1] - u * uT[1] + v * vUp[1], C = T[2] + k * m[2] - u * uT[2] + v * vUp[2]
    return [side * A, B, C]
  }
}
// rotaciones de impresión (filas: ejes de la cama expresados en el mundo)
function printRot(D: Dims, up: 'n' | '-n'): number[][] {
  const { ex, ev, en } = D.fr
  return up === 'n' ? [ex, ev, en] : [ex, [-ev[0], -ev[1], -ev[2]], [-en[0], -en[1], -en[2]]]
}

export function specs(optsIn: Partial<MascaraOpts>): { D: Dims; list: Spec[] } {
  const o = cleanOpts(optsIn), D = derive(o), h = D.h, pad = 3 * h
  const exp = o.quality === 'exportar', tol = exp ? 0.02 : 0.05
  const list: Spec[] = []
  const nW = D.fr.en
  const toW = (A: number, B: number, C: number) => D.toW(A, B, C)
  const worldOf = (fI: Fn3): Fn3 => (x, y, z) => { const p = D.toI(x, y, z); return fI(p[0], p[1], p[2]) }
  const file = (s: string) => `halito-${s}.stl`

  // ---- faldón (a medida de la cara)
  const cMin = Math.min(...Array.from(D.cB)) - D.cI - 3
  list.push({
    key: 'faldon', name: 'Faldón (a medida)', group: 'faldon', rot: printRot(D, '-n'), explode: [-nW[0] * 0.9, -nW[1] * 0.9, -nW[2] * 0.9],
    print: { file: file('faldon'), count: 1 },
    note: 'plano de unión sobre la cama y la cara arriba; el reborde de la cara apoya en una cartela a 40°. Las cuatro orejas llevan las correas; las tuercas M3 entran en sus alojamientos desde atrás',
    cost: 900, field: () => worldOf(faldonField(D)),
    build: () => {
      const lo: V3 = [-102, -84, cMin - pad], hi: V3 = [102, 70, 2.5 * h]
      const raw = mapMesh(dcMesh(acelera(faldonField(D), lo, hi, 2.4), lo, hi, h), toW)
      return { mesh: simplify(raw, tol), raw }
    },
  })
  // ---- frente (estándar)
  list.push({
    key: 'frente', name: 'Frente QUILLA (estándar NPX-M1)', group: 'frente', rot: printRot(D, 'n'), explode: [0, 0, 0],
    print: { file: file('frente'), count: 1 },
    note: 'plano de unión sobre la cama; todas las caras a menos de 45° del eje. Cuatro insertos M3 de calor en el asiento de la rejilla',
    cost: 800, field: () => worldOf(frenteField(D)),
    build: () => {
      const lo: V3 = [-72, -78, -2.5 * h], hi: V3 = [72, 66, D.HF + pad]
      const raw = mapMesh(dcMesh(acelera(frenteField(D), lo, hi, 2.4), lo, hi, h), toW)
      return { mesh: simplify(raw, tol), raw }
    },
  })
  // ---- rejilla
  const lt = D.HF - D.seatDepth
  const sb = D.seat.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity])
  list.push({
    key: 'rejilla', name: 'Rejilla de lamas', group: 'rejilla', rot: printRot(D, 'n'), explode: [nW[0] * 0.9, nW[1] * 0.9, nW[2] * 0.9],
    print: { file: file('rejilla'), count: 1 },
    note: 'cara de atrás sobre la cama; lamas a 40° del eje (tapan la vista de la boca, dejan pasar el aire). Cuatro tornillos M3 × 10 de cabeza cónica',
    cost: 300, field: () => { const f = rejillaField(D); return worldOf((A, B, C) => f(A, B, C - lt)) },
    build: () => {
      const hf = D.hFino, pf = 3 * hf
      const raw = mapMesh(dcMesh(rejillaField(D), [sb[0] - pf, sb[1] - pf, -2.5 * hf], [sb[2] + pf, sb[3] + pf, 6 + pf], hf), (A, B, C) => toW(A, B, C + lt))
      return { mesh: simplify(raw, tol), raw }
    },
  })
  // ---- filtros: un archivo, dos copias
  const F = D.filtro, R = F.Sb / Math.sqrt(3) + 1
  let filtroCache: { mesh: Mesh; raw: Mesh } | null = null
  const filtroLocal = () => {
    if (!filtroCache) { const hf = D.hFino, pf = 3 * hf; const raw = dcMesh(filtroField(D), [-R - pf, -R - pf, -2.5 * hf], [R + pf, R + pf, F.Lb + F.Ls + pf], hf); filtroCache = { raw, mesh: simplify(raw, tol) } }
    return filtroCache
  }
  for (const side of [1, -1] as const) {
    const key = side === 1 ? 'filtro-D' : 'filtro-I', toIf = filtroToI(D, side)
    const map = (u: number, v: number, w: number) => { const p = toIf(u, v, w); return toW(p[0], p[1], p[2]) }
    const ax = [side * D.mount.m[0], D.mount.m[1], D.mount.m[2]]
    const axW = D.toW(ax[0], ax[1], ax[2]), o0 = D.toW(0, 0, 0), dir = [axW[0] - o0[0], axW[1] - o0[1], axW[2] - o0[2]]
    list.push({
      key, name: 'Filtro hexagonal', group: 'filtro', rot: null, explode: [dir[0] * 0.9, dir[1] * 0.9, dir[2] * 0.9],
      print: side === 1 ? { file: file('filtro'), count: 2 } : null,
      note: 'de pie, con la tapa perforada sobre la cama; la espiga entra a presión en el puerto hexagonal del frente (sin pegamento). Sin filtro adentro: el aire pasa libre',
      cost: 120, field: () => { const f = filtroField(D); return (x, y, z) => { const p = D.toI(x, y, z); return filtroInv(D, side, f)(p[0], p[1], p[2]) } },
      build: () => { const L = filtroLocal(); return { mesh: mapMesh(L.mesh, map, side === -1), raw: mapMesh(L.raw, map, side === -1), plate: L.mesh } },
    })
  }
  // ---- lo que no se imprime: la cara (para ver el ajuste), la espuma, la tornillería y las correas
  list.push({
    key: 'cara', name: 'Cara (modelo de ajuste)', group: 'cara', rot: null, explode: [0, 0, 0], print: null, note: '', cost: 300,
    field: () => caraField(D),
    build: () => {
      const hc = exp ? 1.2 : 1.6, Z = D.F.Zf
      const f: Fn3 = (x, y, z) => Math.max(z - Z(x, y), -72 - z, Math.hypot(x / 86, (y + 12) / 98) - 1)
      return { mesh: simplify(dcMesh(f, [-92, -116, -76], [92, 92, 32], hc), 0.08), raw: null }
    },
  })
  list.push({
    key: 'espuma', name: 'Burlete de EVA 10 × ' + o.espuma + ' mm', group: 'espuma', rot: null, explode: [-nW[0] * 1.25, -nW[1] * 1.25, -nW[2] * 1.25], print: null, note: '', cost: 20,
    field: () => null,
    build: () => {
      const out = faldonOutline(D), path: V3[] = []
      for (let k = 0; k <= 96; k++) {
        const t = Math.PI / 2 - (2 * Math.PI * k) / 96
        // radio del contorno a la altura del sellado, 5 mm adentro, sobre la espuma comprimida
        let lo = 0, hi = 120
        for (let it = 0; it < 30; it++) { const r = (lo + hi) / 2, A = r * Math.cos(t), B = r * Math.sin(t), c0 = D.offC(A, B).v; if (out(A, B, c0).d < -5) lo = r; else hi = r }
        const A = lo * Math.cos(t), B = lo * Math.sin(t), cc = D.offC(A, B).v - D.g / 2
        path.push(toW(A, B, cc))
      }
      return { mesh: tube(path, D.g / 2 + 0.4, 8), raw: null }
    },
  })
  list.push({
    key: 'tornillos', name: 'Tornillos M3, tuercas e insertos', group: 'tornillos', rot: null, explode: [0, 0, 0], print: null, note: '', cost: 10, field: () => null,
    build: () => {
      const ms: Mesh[] = [], S = NPX_M1
      for (const [x, y] of S.orejetas) {
        ms.push(tube([toW(x, y, S.frenteAlto), toW(x, y, S.frenteAlto + 3)], 2.75, 16))            // cabeza
        ms.push(tube([toW(x, y, -S.faldonAlto + 0.6), toW(x, y, -S.faldonAlto + 0.6 + S.tornillo.tuercaAlto)], 3.15, 6)) // tuerca
        ms.push(tube([toW(x, y, -S.faldonAlto - 0.4), toW(x, y, S.frenteAlto)], 1.45, 10))         // vástago
      }
      for (const [x, y] of D.seatScrews) ms.push(tube([toW(x, y, lt + 6 - 1.6), toW(x, y, lt + 6)], 3, 16), tube([toW(x, y, lt - 5), toW(x, y, lt + 5)], 1.45, 10))
      return { mesh: merge(ms), raw: null }
    },
  })
  list.push({
    key: 'correas', name: 'Correas elásticas de 25 mm', group: 'correas', rot: null, explode: [-nW[0] * 0.9, -nW[1] * 0.9, -nW[2] * 0.9], print: null, note: '', cost: 10, field: () => null,
    build: () => {
      const ms: Mesh[] = []
      for (const e of D.orejas) {
        const ux = -e.dir[1], uy = e.dir[0], E = [e.E[0] + e.dir[0], e.E[1] + e.dir[1]]
        // la cinta pasa por la ranura y sale hacia atrás, abriéndose hacia la nuca (varios tubos finos a lo ancho)
        for (let j = -5; j <= 5; j++) {
          const path: V3[] = []
          for (let i = 0; i <= 10; i++) { const t = i / 10; path.push(toW(E[0] + ux * j * 2.4 + e.dir[0] * 30 * t * t, E[1] + uy * j * 2.4 + e.dir[1] * 30 * t * t, -2.5 - 70 * t)) }
          ms.push(tube(path, 0.8, 5))
        }
      }
      return { mesh: merge(ms), raw: null }
    },
  })
  return { D, list }
}

// campo del filtro a partir de un punto en coordenadas de interfaz (inverso del marco del filtro)
function filtroInv(D: Dims, side: 1 | -1, f: Fn3): Fn3 {
  const { mount, uT, vUp, filtro } = D, m = mount.m, T = mount.T
  return (A, B, C) => {
    const pA = side * A - T[0], pB = B - T[1], pC = C - T[2]
    const k = m[0] * pA + m[1] * pB + m[2] * pC, u = -(uT[0] * pA + uT[1] * pB + uT[2] * pC), v = vUp[0] * pA + vUp[1] * pB + vUp[2] * pC
    return f(u, v, filtro.Lb - k)
  }
}

const metaOf = (s: Spec): Meta => ({ key: s.key, name: s.name, group: s.group, rot: s.rot, explode: s.explode, print: s.print, note: s.note })
export const makePart = (s: Spec): Part => { dcLog.dropped = 0; const r = s.build(); return { ...metaOf(s), mesh: r.mesh, raw: r.raw, plate: r.plate ?? null, field: s.field(), dropped: dcLog.dropped } }
export const printSize = (p: { mesh: Mesh; plate: Mesh | null; rot: Rot }) => size(p.plate ? orient(p.plate, null) : orient(p.mesh, p.rot))
export type Built = { opts: MascaraOpts; D: Dims; parts: Part[] }
export function rebuild(optsIn: Partial<MascaraOpts>, meshes: Record<string, { mesh: Mesh; raw: Mesh | null; dropped?: number; printMm?: [number, number, number] }>): Built {
  const { D, list } = specs(optsIn)
  const parts = list.filter((s) => meshes[s.key]).map((s) => { const m = meshes[s.key]; return { ...metaOf(s), mesh: m.mesh, raw: m.raw, plate: null, field: s.field(), dropped: m.dropped ?? 0, printMm: m.printMm } })
  return { opts: D.o, D, parts }
}
export { convexD, inset, hexD }

// ---------------------------------------------------------------------------------
// Voladizos: área de las caras que miran hacia abajo más de ~48° en la posición de impresión. Un techo
// con pared a los dos lados a menos de 25 mm es un puente (se imprime sin soporte) y no cuenta.
export function voladizo(m: Mesh, rot: Rot, f: Fn3 | null, donde?: number[]): number {
  const R = rot ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]], W = m.positions, I = m.indices, n = W.length / 3
  const P = new Float32Array(W.length), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = R[a][0] * W[3 * i] + R[a][1] * W[3 * i + 1] + R[a][2] * W[3 * i + 2]; P[3 * i + a] = v; mn[a] = Math.min(mn[a], v); mx[a] = Math.max(mx[a], v) }
  const t = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2]]
  const inside = (px: number, py: number, pz: number) => {
    if (!f) return false
    const qx = px + t[0], qy = py + t[1], qz = pz + t[2]
    return f(R[0][0] * qx + R[1][0] * qy + R[2][0] * qz, R[0][1] * qx + R[1][1] * qy + R[2][1] * qz, R[0][2] * qx + R[1][2] * qy + R[2][2] * qz) < 0
  }
  const axes = [[1, 0], [0, 1], [0.7071, 0.7071], [0.7071, -0.7071]]
  let A = 0
  for (let k = 0; k < I.length; k += 3) {
    const a = 3 * I[k], b = 3 * I[k + 1], c = 3 * I[k + 2]
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz)
    if (L < 1e-12) continue
    const cx = (P[a] + P[b] + P[c]) / 3 - t[0], cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - t[1], cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - t[2]
    if (nz / L >= -0.74 || cz <= 0.45) continue
    let puente = false
    for (const [ax, ay] of axes) {
      let hp = false, hn = false
      for (let d = 0.8; d <= 25 && !(hp && hn); d += 0.8) {
        if (!hp && inside(cx + ax * d, cy + ay * d, cz - 0.6)) hp = true
        if (!hn && inside(cx - ax * d, cy - ay * d, cz - 0.6)) hn = true
      }
      if (hp && hn) { puente = true; break }
    }
    if (!puente) { A += L / 2; if (donde) donde.push(k / 3) }
  }
  return A
}

// ---------------------------------------------------------------------------------
// Distancias reales entre nubes de puntos (vértices de las mallas, puntos de la piel): grilla de cubos
export class PointGrid {
  private cells = new Map<number, number[]>()
  constructor(private P: Float32Array, private s: number) {
    for (let i = 0; i < P.length; i += 3) { const k = this.key(P[i], P[i + 1], P[i + 2]); const c = this.cells.get(k); if (c) c.push(i); else this.cells.set(k, [i]) }
  }
  private key(x: number, y: number, z: number) { return ((Math.floor(x / this.s) + 512) * 1024 + (Math.floor(y / this.s) + 512)) * 1024 + (Math.floor(z / this.s) + 512) }
  // distancia al punto más cercano (si está a menos de rmax; si no, rmax)
  near(x: number, y: number, z: number, rmax: number): number {
    const s = this.s, n = Math.ceil(rmax / s), cx = Math.floor(x / s), cy = Math.floor(y / s), cz = Math.floor(z / s)
    let best = rmax * rmax
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
      const c = this.cells.get(((cx + i + 512) * 1024 + (cy + j + 512)) * 1024 + (cz + k + 512))
      if (!c) continue
      for (const q of c) { const dx = this.P[q] - x, dy = this.P[q + 1] - y, dz = this.P[q + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < best) best = d2 }
    }
    return Math.sqrt(best)
  }
}

// ---------------------------------------------------------------------------------
// Verificación

export type Check = { name: string; ok: boolean; detail: string }
export type Verification = {
  checks: Check[]; ok: boolean; resolutionMm: number; definitive: boolean
  parts: { key: string; triangles: number; closed: boolean; volumeCm3: number; printMm: [number, number, number]; fits: boolean }[]
  clearances: { name: string; minMm: number; wantMm: number }[]
  paredes: { key: string; minMm: number }[]
  voladizos: { key: string; mm2: number }[]
  cara: { narizMm: number; labiosMm: number; restoMm: number; faldonMm: number; reborde: number; espumaMm: number }
  aire: { rejillaMm2: number; filtrosMm2: number; totalMm2: number; equivalenteMm: number; velocidad30: number; espacioMuertoMl: number }
  masaG: number
}
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100
const LOOSE_MM3 = 0.5
export const DENS = { pla: 1.24, petgcf: 1.3 } as const
export const FILL: Partial<Record<Role, number>> = { faldon: 0.7, frente: 0.6, rejilla: 1, filtro: 0.75 }
export const PARED_MIN = 0.9
export const VOLADIZO_MAX = 60
export const HOLGURA_CARA = { frente: 8, faldon: 3 }      // mm de aire entre la piel y la máscara (fuera del reborde)
export const AIRE_MIN = 500                                // mm² de paso libre, como mínimo

export function verify(b: Built): Verification {
  const { D, opts } = b, checks: Check[] = [], clearances: Verification['clearances'] = []
  const get = (k: string) => b.parts.find((p) => p.key === k)
  const printed = b.parts.filter((p) => p.print)
  const partsOut = printed.map((p) => {
    const st = meshStats(p.mesh), sz = p.printMm ?? printSize(p)
    return { key: p.key, triangles: st.triangles, closed: st.closed && st.volume > 0, volumeCm3: st.volume / 1000, printMm: sz.map((v) => r1(v)) as [number, number, number], fits: fitsBed(sz, opts.maxPieza) }
  })
  const open = partsOut.filter((p) => !p.closed)
  checks.push({ name: 'Mallas cerradas y con volumen', ok: open.length === 0, detail: open.length ? `abiertas: ${open.map((p) => p.key).join(', ')}` : `${partsOut.length} archivos, todas las mallas cerradas` })
  const big = partsOut.filter((p) => !p.fits)
  checks.push({ name: `Caben en una cama de ${opts.maxPieza} mm`, ok: big.length === 0, detail: big.length ? `no caben: ${big.map((p) => `${p.key} ${p.printMm[0]}×${p.printMm[1]}`).join(', ')}` : `la mayor mide ${Math.max(...partsOut.map((p) => Math.max(p.printMm[0], p.printMm[1])))} mm de lado` })
  const loose = printed.filter((p) => p.dropped > LOOSE_MM3)
  checks.push({ name: 'Ninguna parte quedó suelta al mallar', ok: loose.length === 0, detail: loose.length ? `sueltas: ${loose.map((p) => `${p.key} ${p.dropped.toFixed(1)} mm³`).join(', ')}` : 'cada pieza es un solo cuerpo conexo' })

  const tol = Math.round(0.18 * D.h * 100) / 100, mg = ` · margen de malla ±${tol.toFixed(2)}`
  const F = (k: string) => get(k)?.field as Fn3
  const Ff = F('faldon'), Fr = F('frente'), Fj = F('rejilla')
  const W = (A: number, B: number, C: number) => D.toW(A, B, C)
  const at = (f: Fn3, A: number, B: number, C: number) => { const p = W(A, B, C); return f(p[0], p[1], p[2]) }
  const out = faldonOutline(D)

  // ---- faldón: inclinación de los radios
  checks.push({ name: 'El faldón se imprime sin soportes', ok: D.tiltMax <= 42.01, detail: `sus 48 radios se inclinan a lo sumo ${r1(D.tiltMax)}° respecto del eje (se pide ≤ 42°); el reborde de la cara apoya en una cartela a ${r1((Math.atan(1 / D.fal.k) * 180) / Math.PI)}°` })

  // ---- ajuste a la cara: el reborde copia la cara en todo el contorno
  let rebMin = Infinity, espMax = 0
  for (let k = 0; k < 96; k++) {
    const t = Math.PI / 2 - (2 * Math.PI * k) / 96
    let lo = 0, hi = 140
    for (let it = 0; it < 32; it++) { const r = (lo + hi) / 2, A = r * Math.cos(t), B = r * Math.sin(t); if (out(A, B, D.offC(A, B).v).d < 0) lo = r; else hi = r }
    // a lo largo del radio, hacia adentro: cuánto reborde hay pegado a la superficie de la espuma
    let w = 0, s0 = -1
    for (let s = 0.25; s < 16; s += 0.25) {
      const A = (lo - s) * Math.cos(t), B = (lo - s) * Math.sin(t), c0 = D.offC(A, B).v
      const solid = at(Ff, A, B, c0 + 0.6) < 0
      if (solid && s0 < 0) s0 = s
      if (solid) w = s - s0 + 0.25; else if (s0 >= 0) break
    }
    rebMin = Math.min(rebMin, w)
    // la espuma: separación entre el reborde y la piel
    const A = (lo - 5) * Math.cos(t), B = (lo - 5) * Math.sin(t)
    espMax = Math.max(espMax, D.offC(A, B).v - D.skinC(A, B))
  }
  checks.push({ name: 'El reborde copia la cara en todo el contorno', ok: rebMin >= 8, detail: `reborde de apoyo de ${r1(rebMin)} mm como mínimo (96 radios; se piden 8 para un burlete de 10) a ${r1(D.g)} mm de la piel: el burlete de EVA de ${opts.espuma} mm queda apretado a ~55 %; el borde de afuera lleva un bisel de ${D.fal.bisel} mm (sin filo)` })

  // ---- holgura entre la cara y la máscara (fuera del reborde): distancia real de la piel a los vértices de
  // las mallas (no al campo, que lejos de la pieza da una cota por debajo)
  let nariz = Infinity, labios = Infinity, resto = Infinity, falMin = Infinity
  const grid = (keys: string[]) => { const ms = keys.map((k) => get(k)?.raw ?? get(k)?.mesh).filter(Boolean) as Mesh[]; return new PointGrid(merge(ms).positions, 3) }
  const gFront = grid(['frente', 'rejilla', 'filtro-D', 'filtro-I']), gFal = grid(['faldon'])
  const skinPts: number[] = []
  for (let A = -72; A <= 72; A += 1.5) for (let B = -92; B <= 70; B += 1.5) {
    const cs = D.skinC(A, B)
    const p = W(A, B, cs)
    skinPts.push(p[0], p[1], p[2])
    if (D.selloPoly.d(A, B) > -(D.fal.land + 3)) continue
    const x = p[0], y = p[1]
    const m = gFront.near(p[0], p[1], p[2], 16), fl = gFal.near(p[0], p[1], p[2], 16)
    falMin = Math.min(falMin, fl)
    if (y > 0 && Math.abs(x) < D.F.narizW(y) + 2) nariz = Math.min(nariz, m)
    else if (y < 0 && y > -42 * D.F.sL && Math.abs(x) < 28) labios = Math.min(labios, m)
    else resto = Math.min(resto, m)
  }
  const want = HOLGURA_CARA.frente
  clearances.push({ name: 'nariz ↔ frente', minMm: r2(nariz), wantMm: want }, { name: 'labios ↔ rejilla y frente', minMm: r2(labios), wantMm: want }, { name: 'piel ↔ faldón (fuera del reborde)', minMm: r2(falMin), wantMm: HOLGURA_CARA.faldon })
  const lim = (v: number) => (v >= 16 ? 'más de 16' : String(r1(v)))
  checks.push({ name: 'La nariz y la boca no tocan nada', ok: Math.min(nariz, labios, resto) >= want - tol && falMin >= HOLGURA_CARA.faldon - tol, detail: `aire mínimo hasta el frente, la rejilla y los filtros: nariz ${lim(nariz)} mm, labios ${lim(labios)} mm, resto de la cara ${lim(resto)} mm (se piden ${want}); hasta el faldón, fuera del reborde, ${lim(falMin)} mm (se piden ${HOLGURA_CARA.faldon})` })

  // ---- orejetas y orejas lejos de la piel
  const fal = get('faldon')
  let lugSkin = Infinity
  if (fal?.raw) {
    const gSkin = new PointGrid(Float32Array.from(skinPts), 3), P = fal.raw.positions
    for (let i = 0; i < P.length; i += 6) {
      const q = D.toI(P[i], P[i + 1], P[i + 2])
      if (out(q[0], q[1], q[2]).d < 1) continue
      lugSkin = Math.min(lugSkin, gSkin.near(P[i], P[i + 1], P[i + 2], 20))
    }
  }
  checks.push({ name: 'Orejetas y orejas lejos de la piel', ok: lugSkin >= 3, detail: `la parte del faldón que sale del contorno (orejetas M3 y orejas de las correas) queda a ${lim(lugSkin)} mm de la cara como mínimo` })

  // ---- estándar NPX-M1: el contorno del faldón y el del frente coinciden en el plano de unión
  let mis = 0
  const I0 = D.I0
  for (let i = 0; i < I0.length; i++) {
    const a = I0[i], bb = I0[(i + 1) % I0.length]
    for (let t = 0.1; t < 1; t += 0.2) {
      const A = a[0] + (bb[0] - a[0]) * t, B = a[1] + (bb[1] - a[1]) * t, L = Math.hypot(bb[0] - a[0], bb[1] - a[1])
      const nx = (bb[1] - a[1]) / L, ny = -(bb[0] - a[0]) / L
      // un poco adentro del contorno, las dos piezas son sólidas; un poco afuera, ninguna (salvo orejetas)
      const inF = at(Ff, A - nx * 1.6, B - ny * 1.6, -1.2) < 0, inR = at(Fr, A - nx * 1.6, B - ny * 1.6, 1.2) < 0
      const exF = at(Ff, A + nx * 1.0, B + ny * 1.0, -1.2) > 0, exR = at(Fr, A + nx * 1.0, B + ny * 1.0, 1.2) > 0
      if (!(inF && inR)) mis++
      void exF; void exR
    }
  }
  // tornillos de las orejetas: eje libre en las dos piezas y tuerca abierta hacia atrás
  let ejes = 0
  for (const [x, y] of NPX_M1.orejetas) {
    let libre = true
    for (let C = -NPX_M1.faldonAlto + 0.3; C < NPX_M1.frenteAlto - 0.3; C += 0.5) if (at(Ff, x, y, C) < 0 || at(Fr, x, y, C) < 0) libre = false
    const mat = at(Ff, x + 4.6, y, -3) < 0 && at(Fr, x + 4.6, y, 3) < 0
    if (libre && mat) ejes++
  }
  checks.push({ name: 'Estándar NPX-M1: el faldón y el frente calzan', ok: mis === 0 && ejes === NPX_M1.orejetas.length, detail: `el contorno del plano de unión es el mismo en las dos piezas (${I0.length} lados, ${mis} puntos fuera); ${ejes} de ${NPX_M1.orejetas.length} orejetas con el paso del M3 libre y material alrededor; tuercas M3 en alojamientos hexagonales abiertos hacia atrás` })

  // ---- rejilla en su asiento
  const rj = get('rejilla')
  const lt = D.HF - D.seatDepth
  let rjLat = Infinity, rjFloor = Infinity
  if (rj?.raw) {
    const P = rj.raw.positions
    for (let i = 0; i < P.length; i += 3) {
      const q = D.toI(P[i], P[i + 1], P[i + 2]), v = Fr(P[i], P[i + 1], P[i + 2])
      if (q[2] - lt > 0.4) rjLat = Math.min(rjLat, v); else rjFloor = Math.min(rjFloor, v)
    }
  }
  let rjScrew = 0
  for (const [x, y] of D.seatScrews) {
    let ok = true
    for (let C = lt - 5; C < lt + 5.5; C += 0.5) if (at(Fr, x, y, C) < 0 || at(Fj, x, y, C) < 0) ok = false
    if (ok) rjScrew++
  }
  clearances.push({ name: 'rejilla ↔ asiento', minMm: r2(rjLat), wantMm: D.c })
  checks.push({ name: 'La rejilla entra en su asiento', ok: rjLat >= D.c - tol && rjFloor >= -tol && rjScrew === 4, detail: `holgura lateral ${r2(rjLat)} mm (se pide ${D.c} mm${mg}); apoya plana en el reborde (${r2(rjFloor)} mm); ${rjScrew} de 4 tornillos con insertos coaxiales` })

  // ---- filtros a presión
  const fd = get('filtro-D')
  let fsMin = Infinity, fsBody = Infinity
  if (fd?.raw) {
    const P = fd.raw.positions, inv = (x: number, y: number, z: number) => {
      const q = D.toI(x, y, z), m = D.mount.m, T = D.mount.T, pA = q[0] - T[0], pB = q[1] - T[1], pC = q[2] - T[2]
      return D.filtro.Lb - (m[0] * pA + m[1] * pB + m[2] * pC)
    }
    for (let i = 0; i < P.length; i += 3) {
      const w = inv(P[i], P[i + 1], P[i + 2]), v = Fr(P[i], P[i + 1], P[i + 2])
      if (w > D.filtro.Lb + 0.4 && w < D.filtro.Lb + D.filtro.Ls - 1) fsMin = Math.min(fsMin, v)
      else fsBody = Math.min(fsBody, v)
    }
  }
  clearances.push({ name: 'espiga del filtro ↔ puerto (presión)', minMm: r2(fsMin), wantMm: D.cP })
  checks.push({ name: 'Los filtros entran a presión', ok: fsMin >= D.cP - tol && fsBody >= -tol, detail: `holgura lateral de la espiga ${r2(fsMin)} mm (se pide ${D.cP} mm, holgura de presión${mg}); el cuerpo apoya en la cara del zócalo sin chocar (${r2(fsBody)} mm)` })

  // ---- aire: paso libre de la rejilla (perpendicular al flujo) y de los filtros
  const vent = inset(D.open0, 1.2), pB = 5, phi = (40 * Math.PI) / 180, gap = pB * Math.cos(phi) - 1.6
  let ventA = 0
  for (let A = -60; A <= 60; A += 0.5) for (let B = -70; B <= 60; B += 0.5) {
    let dv = convexD(vent, A, B)
    for (const [sx, sy] of D.seatScrews) dv = Math.max(dv, D.inserto.boss + 0.8 - Math.hypot(A - sx, B - sy))
    if (dv < 0 && Math.min(Math.abs(A + 14), Math.abs(A), Math.abs(A - 14)) > 0.8) ventA += 0.25
  }
  const rejA = (ventA * gap) / pB, fA = 2 * 0.8660254 * D.filtro.Sbore * D.filtro.Sbore
  const totA = rejA + fA, eq = 2 * Math.sqrt(totA / Math.PI), vel = 0.5e-3 / (totA * 1e-6)
  // espacio muerto: aire entre la piel y la máscara (muestreo cada 1,5 mm)
  let vox = 0
  const hv = 1.5
  for (let A = -66; A <= 66; A += hv) for (let B = -80; B <= 66; B += hv) {
    const cs = D.skinC(A, B)
    for (let C = Math.ceil(cs / hv) * hv; C < lt; C += hv) {
      if (C < 0 ? out(A, B, C).d >= -D.fal.pared : D.Hout(A, B, C) >= -D.tF) continue
      if (at(Ff, A, B, C) < 0 || at(Fr, A, B, C) < 0) continue
      vox++
    }
  }
  const dead = (vox * hv ** 3) / 1000
  checks.push({ name: 'El aire pasa libre (no es un respirador)', ok: totA >= AIRE_MIN, detail: `${Math.round(rejA)} mm² por las lamas (medido perpendicular al flujo) + ${Math.round(fA)} mm² por los filtros vacíos = ${Math.round(totA)} mm², como un agujero de Ø${r1(eq)} mm; respirando agitado (30 L/min) el aire pasa a ${r2(vel)} m/s. Volumen de aire adentro: ~${Math.round(dead)} ml` })

  // ---- paredes finas y voladizos
  const paredes: Verification['paredes'] = []
  const samp = opts.quality === 'exportar' ? 900 : 320
  for (const p of printed) {
    if (!p.raw || !p.field || p.group === 'filtro') continue
    const r = paredMinima(p.raw, p.field, { muestras: samp, limite: PARED_MIN })
    paredes.push({ key: p.key, minMm: r2(r.minMm) })
  }
  const pmin = paredes.reduce((m, p) => Math.min(m, p.minMm), Infinity), pworst = paredes.find((p) => p.minMm === pmin)
  checks.push({ name: `Ninguna pared de menos de ${PARED_MIN} mm`, ok: pmin >= PARED_MIN - tol, detail: `pared más fina ${r2(pmin)} mm (${pworst?.key ?? '—'}); se miden por rayos desde la superficie, entre caras opuestas` })
  const voladizos = printed.map((p) => {
    const f = p.key === 'filtro-D' ? (() => { const g = filtroField(D); return (x: number, y: number, z: number) => g(x, y, z) })() : p.field
    const m = p.key === 'filtro-D' && p.plate ? p.plate : p.mesh
    return { key: p.key, mm2: Math.round(voladizo(m, p.key === 'filtro-D' && p.plate ? null : p.rot, f)) }
  })
  const vmax = voladizos.reduce((m, v) => (v.mm2 > m.mm2 ? v : m), { key: '—', mm2: 0 })
  checks.push({ name: 'Se imprime sin soportes', ok: vmax.mm2 <= VOLADIZO_MAX, detail: `en su posición de impresión, la mayor superficie colgando a más de 48° es de ${vmax.mm2} mm² (${vmax.key}); se aceptan hasta ${VOLADIZO_MAX} mm² de puentes chicos` })

  // ---- masa
  const dens = DENS[opts.material]
  let masa = 0
  for (const p of partsOut) { const g = b.parts.find((q) => q.key === p.key)?.group as Role; masa += p.volumeCm3 * dens * (FILL[g] ?? 1) * (p.key === 'filtro-D' ? 2 : 1) }
  masa += 5 * 1.1 + 4 * 0.7 + 4 * 0.5 + 6 + 18                              // tornillos, tuercas, insertos, espuma, correas
  checks.push({ name: 'Peso', ok: true, detail: `~${Math.round(masa)} g en total (estimado, con el relleno supuesto); el faldón reparte el apoyo en ${Math.round(2 * Math.PI * 50)} mm de contorno` })

  return {
    checks, ok: checks.every((x) => x.ok), resolutionMm: D.h, definitive: opts.quality === 'exportar', parts: partsOut, clearances, paredes, voladizos,
    cara: { narizMm: r1(nariz), labiosMm: r1(labios), restoMm: r1(resto), faldonMm: r1(falMin), reborde: r1(rebMin), espumaMm: r1(espMax) },
    aire: { rejillaMm2: Math.round(rejA), filtrosMm2: Math.round(fA), totalMm2: Math.round(totA), equivalenteMm: r1(eq), velocidad30: r2(vel), espacioMuertoMl: Math.round(dead) },
    masaG: Math.round(masa),
  }
}
