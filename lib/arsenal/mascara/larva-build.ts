// NPX-L1 LARVA — piezas, verificación (impresión sin soportes, paredes, holgura con la cara, insertos,
// micas, visión, aire) y parámetros de fabricación.

import { dcMesh, dcLog, type Fn3 } from '../dc'
import { simplify } from '../qem'
import { meshStats } from '../../antesis/check'
import { huella, ORIGEN, filamento } from '../traza'
import { paredMinima } from '../pared'
import { orient, size, type Mesh, type Rot } from '../mesh'
import { acelera, type V3 } from './model'
import { PointGrid } from './build'
import {
  cleanOpts, derive, larvaField, exteriorField, insertoField, insertoToW, micaFrame, micaField, polyD, MICA,
  type Dims, type LarvaOpts,
} from './larva'

export type Role = 'mascara' | 'placas' | 'inserto' | 'mica' | 'cara' | 'correas'
export type Meta = { key: string; name: string; group: Role; rot: Rot; explode: [number, number, number]; print: { file: string; count: number } | null; note: string; mitad?: boolean }
export type Built1 = { mesh: Mesh; raw: Mesh | null; plate?: Mesh | null; mitad?: boolean }
export type Part = Meta & { mesh: Mesh; raw: Mesh | null; plate: Mesh | null; field: Fn3 | null; dropped: number; printMm?: [number, number, number] }
export type Spec = Meta & { field: () => Fn3 | null; build: () => Built1; cost: number }

// de pie, apoyada en el corte de abajo: el eje y del mundo es la vertical de la impresora
export const DE_PIE: number[][] = [[1, 0, 0], [0, 0, -1], [0, 1, 0]]

export const merge = (ms: Mesh[]): Mesh => {
  let nv = 0, ni = 0
  for (const m of ms) { nv += m.positions.length; ni += m.indices.length }
  const P = new Float32Array(nv), I = new Uint32Array(ni)
  let ov = 0, oi = 0
  for (const m of ms) { P.set(m.positions, ov); for (let i = 0; i < m.indices.length; i++) I[oi + i] = m.indices[i] + ov / 3; ov += m.positions.length; oi += m.indices.length }
  return { positions: P, indices: I }
}
function mapMesh(m: Mesh, map: (x: number, y: number, z: number) => V3, flip = false): Mesh {
  const P = new Float32Array(m.positions.length), Q = m.positions
  for (let i = 0; i < P.length; i += 3) { const w = map(Q[i], Q[i + 1], Q[i + 2]); P[i] = w[0]; P[i + 1] = w[1]; P[i + 2] = w[2] }
  if (!flip) return { positions: P, indices: m.indices }
  const I = Uint32Array.from(m.indices)
  for (let t = 0; t < I.length; t += 3) { const a = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = a }
  return { positions: P, indices: I }
}
const bbox = (m: Mesh) => {
  const P = m.positions, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[i + a]); mx[a] = Math.max(mx[a], P[i + a]) }
  return { mn, mx }
}
// bandeja: piezas planas en filas, cada una con su piso en z = 0
function tray(ms: Mesh[], bed: number): Mesh {
  const gap = 4, out: Mesh[] = []
  let x = 0, y = 0, rowH = 0
  for (const m of ms) {
    const b = bbox(m), w = b.mx[0] - b.mn[0], hh = b.mx[1] - b.mn[1]
    if (x > 0 && x + w > bed - 10) { x = 0; y += rowH + gap; rowH = 0 }
    out.push(mapMesh(m, (a, b2, c) => [a + x - b.mn[0], b2 + y - b.mn[1], c - b.mn[2]]))
    x += w + gap; rowH = Math.max(rowH, hh)
  }
  return merge(out)
}
// la otra mitad de la máscara (vista previa): espejo en x, sin la tapa del plano medio
export function mirrorHalf(m: Mesh): Mesh {
  const P = m.positions, I = m.indices, keep: number[] = []
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2]
    if (Math.abs(P[3 * a]) < 0.02 && Math.abs(P[3 * b]) < 0.02 && Math.abs(P[3 * c]) < 0.02) continue
    keep.push(a, b, c)
  }
  const half: Mesh = { positions: P, indices: Uint32Array.from(keep) }
  return merge([half, mapMesh(half, (x, y, z) => [-x, y, z], true)])
}

export function specs(optsIn: Partial<LarvaOpts>): { D: Dims; list: Spec[] } {
  const o = cleanOpts(optsIn), D = derive(o), h = D.h, exp = o.quality === 'exportar', tol = exp ? 0.02 : 0.06
  const list: Spec[] = []
  const file = (s: string) => `larva-${s}.stl`
  list.push({
    key: 'mascara', name: 'Máscara (una pieza)', group: 'mascara', rot: DE_PIE, explode: [0, 0, 0], print: { file: file('mascara'), count: 1 }, mitad: !exp,
    note: 'de pie, apoyada en el corte de abajo del mentón (el corte tiene un bisel de 0,8 mm contra la pata de elefante); sin soportes',
    cost: 1000, field: () => larvaField(D),
    build: () => {
      const f = larvaField(D), x0 = exp ? -88 : -2.5 * h
      const lo: V3 = [x0, D.yBed - 2.5 * h, D.zBack - 3 * h], hi: V3 = [88, D.yTop + 3 * h, 72]
      // en la vista previa se malla la mitad derecha (la máscara es simétrica) y se espeja al mostrarla
      const fn: Fn3 = exp ? f : (x, y, z) => Math.max(f(x, y, z), -x)
      const raw = dcMesh(acelera(fn, lo, hi, 2.4), lo, hi, h)
      return { mesh: simplify(raw, tol), raw, mitad: !exp }
    },
  })
  // insertos: una bandeja plana, en el color de acento (el del mentón, claro)
  const insertos = D.insertos
  list.push({
    key: 'insertos', name: `Insertos de acento (${insertos.length})`, group: 'inserto', rot: null, explode: [0, 0, 26], print: { file: file('insertos'), count: 1 },
    note: 'una bandeja plana, cara de atrás sobre la cama; cada inserto entra en su bolsillo (paredes a 45°) con holgura de deslizar y se pega',
    cost: 80, field: () => null,
    build: () => {
      const hf = exp ? 0.2 : 0.3, raws: Mesh[] = [], flats: Mesh[] = [], placed: Mesh[] = []
      for (const I of insertos) {
        const f = insertoField(D, I), H = I.prof + 0.8
        const raw = dcMesh(f, [-16, -16, -2.5 * hf], [16, 16, H + 3 * hf], hf), m = simplify(raw, 0.02)
        flats.push(m); raws.push(mapMesh(raw, insertoToW(I))); placed.push(mapMesh(m, insertoToW(I)))
      }
      return { mesh: merge(placed), raw: merge(raws), plate: tray(flats, o.maxPieza) }
    },
  })
  list.push({
    key: 'micas', name: 'Micas de los ojos (2)', group: 'mica', rot: null, explode: [0, 0, -14], print: { file: file('micas'), count: 1 },
    note: `planas, de ${MICA.esp} mm, en PETG translúcido (o acrílico ahumado cortado con el mismo contorno); se pegan por dentro en el piso de cada cuenca`,
    cost: 40, field: () => null,
    build: () => {
      const hf = 0.3, flats: Mesh[] = [], placed: Mesh[] = []
      for (const k of [0, 1]) {
        const fr = micaFrame(D, k), m = simplify(dcMesh(micaField(D, k), [-40, -25, -2.5 * hf], [40, 25, MICA.esp + 3 * hf], hf), 0.02)
        flats.push(m); placed.push(mapMesh(m, fr.toW, false))
      }
      return { mesh: merge(placed), raw: merge(placed), plate: tray(flats, o.maxPieza) }
    },
  })
  list.push({
    key: 'cara', name: 'Cara (modelo de ajuste)', group: 'cara', rot: null, explode: [0, 0, 0], print: null, note: '', cost: 300, field: () => null,
    build: () => {
      const Z = D.F.Zf, hc = exp ? 1.2 : 1.7
      const f: Fn3 = (x, y, z) => Math.max(z - Z(x, y), -80 - z, Math.hypot(x / 88, (y - 6) / 112) - 1)
      return { mesh: simplify(dcMesh(f, [-94, -114, -84], [94, 124, 34], hc), 0.1), raw: null }
    },
  })
  list.push({
    key: 'correas', name: 'Correas elásticas de 25 mm', group: 'correas', rot: null, explode: [0, 0, -20], print: null, note: '', cost: 10, field: () => null,
    build: () => {
      const ms: Mesh[] = []
      for (const sx of [1, -1]) for (const s of D.correas) {
        // la cinta sale de la ranura hacia atrás, por encima y por debajo de la oreja
        const x0 = sx * 72 * D.sW
        for (let j = -5; j <= 5; j++) {
          const path: V3[] = []
          for (let i = 0; i <= 10; i++) { const t = i / 10; path.push([x0 + sx * (8 * t), s.y + j * 2.4, s.z - 4 - 70 * t]) }
          ms.push(tubeLite(path, 0.8))
        }
      }
      return { mesh: merge(ms), raw: null }
    },
  })
  return { D, list }
}
// tubo liviano (sólo para la vista)
function tubeLite(path: V3[], r: number): Mesh {
  const pos: number[] = [], idx: number[] = [], n = path.length, sides = 5
  for (let i = 0; i < n; i++) for (let s = 0; s < sides; s++) { const a = (2 * Math.PI * s) / sides; pos.push(path[i][0] + r * Math.cos(a), path[i][1] + r * Math.sin(a), path[i][2]) }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + ((s + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides) }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) }
}

const metaOf = (s: Spec): Meta => ({ key: s.key, name: s.name, group: s.group, rot: s.rot, explode: s.explode, print: s.print, note: s.note, mitad: s.mitad })
export const makePart = (s: Spec): Part => { dcLog.dropped = 0; const r = s.build(); return { ...metaOf(s), mitad: r.mitad ?? s.mitad, mesh: r.mesh, raw: r.raw, plate: r.plate ?? null, field: s.field(), dropped: dcLog.dropped } }
// medidas de impresión: la bandeja si la hay; si no, la pieza en su posición (la media máscara, al doble de ancho)
export const printSize = (p: { mesh: Mesh; plate: Mesh | null; rot: Rot; mitad?: boolean }): [number, number, number] => {
  if (p.plate) return size(orient(p.plate, null))
  if (p.mitad) { const b = bbox(p.mesh); const s = size(orient(p.mesh, p.rot)); return [2 * Math.max(Math.abs(b.mn[0]), Math.abs(b.mx[0])), s[1], s[2]] }
  return size(orient(p.mesh, p.rot))
}
export type Built = { opts: LarvaOpts; D: Dims; parts: Part[] }
export function rebuild(optsIn: Partial<LarvaOpts>, meshes: Record<string, { mesh: Mesh; raw: Mesh | null; plate?: Mesh | null; dropped?: number; printMm?: [number, number, number]; mitad?: boolean }>): Built {
  const { D, list } = specs(optsIn)
  const parts = list.filter((s) => meshes[s.key]).map((s) => { const m = meshes[s.key]; return { ...metaOf(s), mitad: m.mitad ?? s.mitad, mesh: m.mesh, raw: m.raw, plate: m.plate ?? null, field: s.field(), dropped: m.dropped ?? 0, printMm: m.printMm } })
  return { opts: D.o, D, parts }
}

// clasificación para la vista: los triángulos que están por fuera de la cáscara base son placas (otro tono)
export function esPlaca(D: Dims) {
  const ext = exteriorField(D)
  return (m: Mesh): Uint8Array => {
    const P = m.positions, I = m.indices, out = new Uint8Array(I.length / 3), nv = P.length / 3
    const fv = new Float32Array(nv)
    for (let v = 0; v < nv; v++) fv[v] = ext(P[3 * v], P[3 * v + 1], P[3 * v + 2])
    // un triángulo es de placa si alguno de sus vértices está por encima de la cáscara (el borde del bisel
    // queda entero en la placa, sin dientes) y ninguno está en la cara de adentro
    for (let t = 0; t < I.length; t += 3) {
      const a = fv[I[t]], b = fv[I[t + 1]], c = fv[I[t + 2]]
      out[t / 3] = Math.max(a, b, c) > 0.3 && Math.min(a, b, c) > -0.4 ? 1 : 0
    }
    return out
  }
}

// ---------------------------------------------------------------------------------
// Voladizos en la posición de impresión: área de las caras que miran hacia abajo más de ~48°. Un techo
// con material a los dos lados a menos de 25 mm, en alguna de 16 direcciones horizontales, es un puente
// (también en paredes inclinadas); el primer milímetro es el bisel de la cama.
export function voladizo(m: Mesh, rot: Rot, f: Fn3 | null, donde?: number[]): number {
  const R = rot ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]], W = m.positions, I = m.indices, n = W.length / 3
  const P = new Float32Array(W.length), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = R[a][0] * W[3 * i] + R[a][1] * W[3 * i + 1] + R[a][2] * W[3 * i + 2]; P[3 * i + a] = v; mn[a] = Math.min(mn[a], v); mx[a] = Math.max(mx[a], v) }
  const t = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2]]
  const solid = (px: number, py: number, pz: number) => {
    if (!f) return false
    const qx = px + t[0], qy = py + t[1], qz = pz + t[2]
    return f(R[0][0] * qx + R[1][0] * qy + R[2][0] * qz, R[0][1] * qx + R[1][1] * qy + R[2][1] * qz, R[0][2] * qx + R[1][2] * qy + R[2][2] * qz) < 1.2
  }
  const dirs = Array.from({ length: 8 }, (_, k) => [Math.cos((Math.PI * k) / 8), Math.sin((Math.PI * k) / 8)])
  let A = 0
  for (let k = 0; k < I.length; k += 3) {
    const a = 3 * I[k], b = 3 * I[k + 1], c = 3 * I[k + 2]
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz)
    if (L < 1e-12) continue
    const cx = (P[a] + P[b] + P[c]) / 3 - t[0], cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - t[1], cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - t[2]
    if (nz / L >= -0.74 || cz <= 1.0) continue
    let puente = false
    for (const [ax, ay] of dirs) {
      let hp = false, hn = false
      for (let d = 1.2; d <= 25 && !(hp && hn); d += 0.8) {
        if (!hp && solid(cx + ax * d, cy + ay * d, cz - 0.6)) hp = true
        if (!hn && solid(cx - ax * d, cy - ay * d, cz - 0.6)) hn = true
      }
      if (hp && hn) { puente = true; break }
    }
    if (!puente) { A += L / 2; if (donde) donde.push(k / 3) }
  }
  return A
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
  cara: { narizMm: number; labiosMm: number; ojosMm: number; restoMm: number; almohadillas: { donde: string; mm: number }[] }
  masaG: number
}
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100
const LOOSE_MM3 = 0.5
export const DENS = { pla: 1.24, petgcf: 1.3 } as const
export const FILL: Partial<Record<Role, number>> = { mascara: 0.85, inserto: 1, mica: 1 }
export const PARED_MIN = 0.9
export const VOLADIZO_MAX = 60
export const HOLGURA = { nariz: 6, labios: 6, resto: 3 }

export function verify(b: Built): Verification {
  const { D, opts } = b, checks: Check[] = [], clearances: Verification['clearances'] = []
  const get = (k: string) => b.parts.find((p) => p.key === k)
  const printed = b.parts.filter((p) => p.print)
  const partsOut = printed.map((p) => {
    const st = meshStats(p.mesh), sz = p.printMm ?? printSize(p), k = p.mitad ? 2 : 1
    const fits = Math.max(sz[0], sz[1]) <= opts.maxPieza - 2 && sz[2] <= Math.max(opts.maxPieza, 250)
    return { key: p.key, triangles: st.triangles * k, closed: st.closed && st.volume > 0, volumeCm3: (st.volume * k) / 1000, printMm: sz.map((v) => r1(v)) as [number, number, number], fits }
  })
  const open = partsOut.filter((p) => !p.closed)
  checks.push({ name: 'Mallas cerradas y con volumen', ok: open.length === 0, detail: open.length ? `abiertas: ${open.map((p) => p.key).join(', ')}` : `${partsOut.length} archivos, todas las mallas cerradas` })
  const big = partsOut.filter((p) => !p.fits), mk = partsOut.find((p) => p.key === 'mascara')
  checks.push({ name: `Caben en una cama de ${opts.maxPieza} mm`, ok: big.length === 0, detail: big.length ? `no caben: ${big.map((p) => `${p.key} ${p.printMm.join('×')}`).join(', ')}` : `la máscara ocupa ${mk?.printMm[0]} × ${mk?.printMm[1]} mm de cama y ${mk?.printMm[2]} mm de alto` })
  const loose = printed.filter((p) => p.dropped > LOOSE_MM3 * (p.key === 'insertos' ? 6 : 1))
  checks.push({ name: 'Ninguna parte quedó suelta al mallar', ok: loose.length === 0, detail: loose.length ? `sueltas: ${loose.map((p) => `${p.key} ${p.dropped.toFixed(1)} mm³`).join(', ')}` : 'cada pieza es un solo cuerpo conexo' })

  const tol = Math.round(0.18 * D.h * 100) / 100, mg = ` · margen de malla ±${tol.toFixed(2)}`
  const mask = get('mascara'), Fm = mask?.field as Fn3
  // ---- sin soportes
  const vol = printed.map((p) => {
    const m = p.plate ?? p.mesh
    return { key: p.key, mm2: Math.round(voladizo(m, p.plate ? null : p.rot, p.plate ? null : p.field) * (p.mitad ? 2 : 1)) }
  })
  const vmax = vol.reduce((m, v) => (v.mm2 > m.mm2 ? v : m), { key: '—', mm2: 0 })
  checks.push({ name: 'Se imprime sin soportes', ok: vmax.mm2 <= VOLADIZO_MAX, detail: `de pie sobre el corte del mentón; la mayor superficie colgando a más de 48° es de ${vmax.mm2} mm² (${vmax.key}); se aceptan hasta ${VOLADIZO_MAX} mm² (los techos de las ranuras son puentes cortos)` })
  // ---- paredes
  const paredes: Verification['paredes'] = []
  if (mask?.raw && Fm) {
    const r = paredMinima(mask.raw, Fm, { muestras: opts.quality === 'exportar' ? 1600 : 500, limite: PARED_MIN, ignorar: (x) => Math.abs(x) < 1 })
    paredes.push({ key: 'mascara', minMm: r2(r.minMm) })
  }
  const pmin = paredes.reduce((m, p) => Math.min(m, p.minMm), Infinity)
  checks.push({ name: `Ninguna pared de menos de ${PARED_MIN} mm`, ok: pmin >= PARED_MIN - tol, detail: `cáscara de ${D.t} mm; pared más fina medida ${r2(pmin)} mm (por rayos desde la superficie, entre caras opuestas)` })

  // ---- la cara adentro: distancia real de la piel a la malla de la máscara
  const Z = D.F.Zf, sL = D.sL, sW = D.sW
  let nariz = Infinity, labios = Infinity, ojos = Infinity, resto = Infinity
  const pads: { donde: string; mm: number }[] = []
  if (mask) {
    const src = mask.raw ?? mask.mesh, grid = new PointGrid(src.positions, 3)
    const near = (x: number, y: number, z: number) => grid.near(mask.mitad ? Math.abs(x) : x, y, z, 30)
    for (let x = -66 * sW; x <= 66 * sW; x += 1.5) for (let y = D.yBed + 4; y <= D.yTop - 4; y += 1.5) {
      const z = Z(x, y)
      if (z < D.zBack + 6 || D.debajo(x, y)) continue
      const d = near(x, y, z)
      const enNariz = y > 0 && y < D.F.ys && Math.abs(x) < D.F.narizW(y) + 2
      const enBoca = y < 0 && y > -42 * sL && Math.abs(x) < 28 * sW
      const enOjo = Math.abs(Math.abs(x) - 32 * sW) < 15 * sW && Math.abs(y - (D.F.ys - 4 * sL)) < 10 * sL
      if (enNariz) nariz = Math.min(nariz, d); else if (enBoca) labios = Math.min(labios, d); else if (enOjo) ojos = Math.min(ojos, d); else resto = Math.min(resto, d)
    }
    // almohadillas: espuma en la frente, los pómulos y el mentón
    for (const [donde, x, y] of [['frente', 0, 92], ['pómulos', 44, 18], ['mentón', 0, -60]] as [string, number, number][]) {
      const X = x * sW, Y = y * sL
      pads.push({ donde, mm: r1(near(X, Y, Z(X, Y)) - D.t * 0) })
    }
  }
  clearances.push({ name: 'nariz ↔ máscara', minMm: r2(nariz), wantMm: HOLGURA.nariz }, { name: 'labios ↔ máscara', minMm: r2(labios), wantMm: HOLGURA.labios })
  const lim = (v: number) => (v >= 30 ? 'más de 30' : String(r1(v)))
  checks.push({
    name: 'La cara entra sin tocar', ok: nariz >= HOLGURA.nariz - tol && labios >= HOLGURA.labios - tol && Math.min(ojos, resto) >= HOLGURA.resto - tol,
    detail: `aire hasta la cáscara: nariz ${lim(nariz)} mm (se piden ${HOLGURA.nariz}), labios ${lim(labios)} mm (se piden ${HOLGURA.labios}), ojos ${lim(ojos)} mm, resto ${lim(resto)} mm (se piden ${HOLGURA.resto}); almohadillas de espuma: ${pads.map((p) => `${p.donde} ${p.mm} mm`).join(', ')}`,
  })
  // ---- visión: desde cada pupila, hacia adelante, se ve por la ranura
  let vista = 0
  if (Fm) for (const sx of [1, -1]) {
    const x = sx * 32 * sW, y = D.F.ys - 4 * sL
    let libre = true
    for (let z = Z(x, y) + 4; z < 70; z += 0.5) if (Fm(x, y, z) < 0) { libre = false; break }
    if (libre) vista++
  }
  checks.push({ name: 'Se ve por las ranuras', ok: vista === 2, detail: `la línea recta desde cada pupila hacia adelante pasa libre por la ranura del ojo (${vista} de 2)` })
  // ---- insertos en sus bolsillos
  const ins = get('insertos')
  let inLat = Infinity, inFondo = Infinity
  if (ins?.raw && Fm) {
    const P = ins.raw.positions
    for (let i = 0; i < P.length; i += 3) {
      const v = Fm(P[i], P[i + 1], P[i + 2])
      // los vértices de la cara de atrás apoyan en el piso; el resto mide la holgura lateral
      let fondo = false
      for (const I of D.insertos) { const p: V3 = [P[i] - I.F.o[0], P[i + 1] - I.F.o[1], P[i + 2] - I.F.o[2]]; const w = p[0] * I.F.n[0] + p[1] * I.F.n[1] + p[2] * I.F.n[2]; if (Math.abs(w + I.prof) < 0.25 && Math.hypot(p[0], p[1], p[2]) < 20) fondo = true }
      if (fondo) inFondo = Math.min(inFondo, v); else inLat = Math.min(inLat, v)
    }
  }
  clearances.push({ name: 'inserto ↔ bolsillo', minMm: r2(inLat), wantMm: D.c })
  checks.push({ name: 'Los insertos entran en sus bolsillos', ok: inLat >= D.c * 0.7 - tol && inFondo >= -tol - 0.05, detail: `${D.insertos.length} insertos; holgura en las paredes a 45° ${r2(inLat)} mm (la de deslizar, ${D.c} mm, medida en horizontal${mg}); apoyan planos en el piso (${r2(inFondo)} mm)` })
  // ---- micas: cubren la ranura y apoyan en el piso sin chocar con las paredes de la cuenca
  const mi = get('micas')
  let miMin = Infinity
  if (mi && Fm) { const P = mi.mesh.positions; for (let i = 0; i < P.length; i += 3) miMin = Math.min(miMin, Fm(P[i], P[i + 1], P[i + 2])) }
  checks.push({ name: 'Las micas cubren los ojos y apoyan planas', ok: miMin >= -tol - 0.05, detail: `placas planas de ${MICA.esp} mm que pasan ${MICA.borde} mm el borde de la ranura; apoyan por dentro en el piso de la cuenca (separación mínima con la máscara ${r2(miMin)} mm)` })
  // ---- aire: dientes del hocico (en proyección frontal) y ranuras de los flancos y la mandíbula
  let aire = 0
  for (let x = -20; x <= 20; x += 0.5) for (let y = -45; y <= 0; y += 0.5) { for (const P of D.dientes) if (P.d(x, y) < 0) { aire += 0.25; break } }
  const area = (P: [number, number][]) => { let A = 0; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; A += a[0] * c[1] - c[0] * a[1] } return Math.abs(A) / 2 }
  const flancos = D.ranuras.slice(1).filter((_, i) => i % 3 !== 2).reduce((s, R) => s + R.formas.reduce((t, P) => t + area(P), 0), 0)
  checks.push({ name: 'Respira', ok: aire + flancos >= 250, detail: `~${Math.round(aire)} mm² entre los dientes del hocico y ~${Math.round(flancos)} mm² en las ranuras de los flancos y la mandíbula; los ojos y las sienes también dejan pasar aire. Pieza de exhibición: no filtra nada` })
  // ---- masa
  const dens = DENS[opts.material]
  let masa = 0
  for (const p of partsOut) masa += p.volumeCm3 * dens * (FILL[b.parts.find((q) => q.key === p.key)?.group as Role] ?? 1)
  masa += 18 + 6                                                    // correas y espuma
  checks.push({ name: 'Peso', ok: true, detail: `~${Math.round(masa)} g en total (estimado, cáscara con 3–4 perímetros: casi maciza)` })
  return {
    checks, ok: checks.every((x) => x.ok), resolutionMm: D.h, definitive: opts.quality === 'exportar', parts: partsOut, clearances, paredes, voladizos: vol,
    cara: { narizMm: r1(nariz), labiosMm: r1(labios), ojosMm: r1(ojos), restoMm: r1(resto), almohadillas: pads }, masaG: Math.round(masa),
  }
}

// ---------------------------------------------------------------------------------
// Colores y parámetros de fabricación

export const PALETAS = {
  daemon: { nombre: 'Daemon', mascara: '#141619', placas: '#7d848f', inserto: '#cc0000', mica: '#3a0d0d', claro: '#d9dcdf' },
  hueso: { nombre: 'Hueso', mascara: '#1a1b1e', placas: '#e2ddd2', inserto: '#cc0000', mica: '#1a1d22', claro: '#e2ddd2' },
  acero: { nombre: 'Acero', mascara: '#4a4f58', placas: '#9aa1ab', inserto: '#cc0000', mica: '#20262e', claro: '#d9dcdf' },
} as const

export function paramsJson(b: Built, v: Verification | null) {
  const { D, opts } = b, pal = PALETAS[opts.paleta]
  const printed = b.parts.filter((p) => p.print)
  return {
    proyecto: 'NeoProxy · Arsenal · NPX-L1 LARVA — la máscara de D',
    version: '1.0',
    generador: { url: 'https://neoproxy.art/arsenal/mascaras/larva', version: '1.0', huella: huella(opts), fecha: new Date().toISOString().slice(0, 10) },
    aviso: 'Pieza de exhibición: no protege, no filtra y no es un casco. Diseño original de NeoProxy.',
    origenDeLosDatos: { ...ORIGEN, cara: 'modelo paramétrico aproximado a partir de tres medidas (no es un escaneo): imprime primero y prueba; la espuma absorbe la diferencia' },
    cara: { talla: opts.talla, largoMentonRaizNarizMm: opts.largo, anchoPomulosMm: opts.ancho, narizMm: opts.nariz },
    medidas: { altoMm: r1(D.yTop - D.yBed), cascaraMm: D.t, resolucionMm: D.h },
    impresion: {
      orientacion: 'de pie, apoyada en el corte de abajo del mentón; sin soportes',
      capaMm: 0.2, boquillaMm: 0.4, perimetros: 4, relleno: '15 % (con 4 perímetros la cáscara de 2,6 mm queda casi maciza)',
      micas: 'PETG translúcido 100 % o acrílico ahumado de 1,5 mm', insertos: 'PLA en el color de acento, 100 %',
    },
    holguras: { deslizaMm: D.c, fuente: D.hol.fuente, donde: 'insertos en sus bolsillos' },
    piezas: printed.map((p) => ({ archivo: p.print?.file, copias: p.print?.count, nombre: p.name, color: p.group === 'mascara' ? pal.mascara : p.group === 'mica' ? pal.mica : pal.inserto, nota: p.note })),
    insertos: D.insertos.map((I) => ({ nombre: I.nombre, color: I.color === 'acento' ? pal.inserto : pal.claro })),
    pintura: { base: pal.mascara, placas: pal.placas, guia: 'las placas en relieve (ceño, cresta, frente, pómulos, mandíbula, mentón, quilla y tornillos) van en el segundo tono; las juntas entre placas quedan en el color de la cáscara' },
    herrajes: [
      '2 correas elásticas de 25 mm × ~35 cm con hebilla deslizante (pasan por las ranuras de los costados)',
      'espuma de EVA de 5–10 mm en tres almohadillas (frente, pómulos, mentón): el espesor lo da la verificación',
      'pegamento de contacto o cianoacrilato (insertos y micas)',
    ],
    laminador: { supuesto: 'la masa supone estas fracciones sólidas', fraccionSolida: FILL },
    filamento: v ? filamento(printed.map((p) => ({ group: p.group, print: p.print, volumeCm3: v.parts.find((q) => q.key === p.key)?.volumeCm3 ?? 0 })), DENS[opts.material], FILL as Record<string, number>) : null,
    verificacion: v ? { ok: v.ok, resolucionMm: v.resolutionMm, comprobaciones: v.checks, holguras: v.clearances, paredes: v.paredes, voladizos: v.voladizos, cara: v.cara, piezas: v.parts } : null,
  }
}
export { polyD }
