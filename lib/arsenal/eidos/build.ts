// NPX-03 EIDOS — piezas, verificación de encajes y balance, parámetros de fabricación por estado.

import { dcMesh, dcLog, type Fn3 } from '../dc'
import { simplify } from '../qem'
import { meshStats } from '../../antesis/check'
import { cero, momentosMalla, sumaMalla, sumaPunto, sumaBarra, dinamica, type Dinamica } from '../dinamica'
import { huella, ORIGEN, filamento } from '../traza'
import { mirrorZ, translate, orient, size, fitsBed, minField, tube, RX180, AXIS_UP_X, type Mesh, type Rot } from '../mesh'
import {
  cleanOpts, derive, bladeField, coreField, guardField, guardGeom, ojoField, OjoT, gripField, pommelField, cartCupField, cartLidField, CART,
  type Dims, type EidosOpts, type Side, type Estado,
} from './model'

export type Role = 'hoja' | 'nucleo' | 'guarda' | 'ojo' | 'mango' | 'pomo' | 'cartucho' | 'varilla' | 'fibra' | 'electronica'
export type Meta = { key: string; name: string; group: Role; side: Side | null; rot: Rot; explode: [number, number, number]; print: { file: string; count: number } | null; note: string; from: Estado }
export type Part = Meta & { mesh: Mesh; raw: Mesh | null; field: Fn3 | null; dropped: number }
export type Spec = Meta & { field: () => Fn3 | null; build: () => { mesh: Mesh; raw: Mesh | null }; cost: number }

const flipZ = (f: Fn3): Fn3 => (x, y, z) => f(x, y, -z)

function box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): Mesh {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2
  const P = Float32Array.from([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1])
  const I = Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7])
  return { positions: P, indices: I }
}
const merge = (ms: Mesh[]): Mesh => {
  let nv = 0, ni = 0
  for (const m of ms) { nv += m.positions.length; ni += m.indices.length }
  const P = new Float32Array(nv), I = new Uint32Array(ni)
  let ov = 0, oi = 0
  for (const m of ms) { P.set(m.positions, ov); for (let i = 0; i < m.indices.length; i++) I[oi + i] = m.indices[i] + ov / 3; ov += m.positions.length; oi += m.indices.length }
  return { positions: P, indices: I }
}

export function specs(optsIn: Partial<EidosOpts>): { D: Dims; list: Spec[] } {
  const o = cleanOpts(optsIn), D = derive(o), h = D.h, pad = 3 * h
  const exp = o.quality === 'exportar', tol = exp ? 0.02 : 0.05, labels = exp
  const list: Spec[] = []
  const half = (f: Fn3, x0: number, y0: number, x1: number, y1: number, zTop: number) => dcMesh(f, [x0 - pad, y0 - pad, -2.5 * h], [x1 + pad, y1 + pad, zTop + pad], h)
  const fin = (raw: Mesh, side: Side | null) => { const s = simplify(raw, tol); return side === 'B' ? { mesh: mirrorZ(s), raw: mirrorZ(raw) } : { mesh: s, raw } }
  const file = (s: string) => `eidos-${s}.stl`
  const world = (fu: Fn3, side: Side | null) => (side === 'B' ? flipZ(fu) : fu)

  // ---- hoja: láminas A y B
  for (const side of ['A', 'B'] as Side[]) {
    const b = side === 'A' ? D.bA : D.bB, n = b.length - 1
    for (let k = 0; k < n; k++) {
      const key = `hoja-${side}${k + 1}`, x0 = k === 0 ? D.xT0 - 1 : b[k] - 4, x1 = k === n - 1 ? D.L + 1 : b[k + 1] + D.Dd + 1
      list.push({
        key, name: `Hoja ${side}${k + 1}${k === 0 ? ' (con la espiga)' : k === n - 1 ? ' (punta)' : ''}`, group: 'hoja', side, from: 0,
        rot: side === 'A' ? null : RX180, explode: [0.1 * k, 0, side === 'A' ? 0.9 : -0.9], print: { file: file(key), count: 1 },
        note: `lámina ${side}, cara de corte sobre la cama; las costillas son puentes de ~${Math.round(2 * D.s0)} mm${k < n - 1 ? '; colas de milano adelante' : ''}${k > 0 ? '; mortajas atrás' : ''}`,
        cost: (x1 - x0) * 3, field: () => world(bladeField(D, side, k, labels), side),
        build: () => fin(half(bladeField(D, side, k, labels), x0, -D.w0 - 1, x1, D.w0 + 1, D.Th), side),
      })
    }
  }
  // ---- núcleo translúcido
  for (let j = 0; j < D.nK; j++) {
    const key = `nucleo-${j + 1}`, x0 = j === 0 ? D.kx0 - 1 : D.kCuts[j - 1] - 1, x1 = j === D.nK - 1 ? D.kx1 + 1 : D.kCuts[j] + 1
    list.push({
      key, name: `Núcleo ${j + 1} de ${D.nK}`, group: 'nucleo', side: null, from: 0, rot: null, explode: [0, 0, 0], print: { file: file(key), count: 1 },
      note: 'plano sobre la cama, en PLA translúcido o blanco; va atrapado en las bocas de los rieles (en el estado 1 se puede cambiar por acrílico de 2 mm: ver el SVG)',
      cost: (x1 - x0) * 0.6, field: () => coreField(D, j),
      build: () => { const raw = dcMesh(coreField(D, j), [x0 - pad, -D.s0 - D.mouth - pad, -D.ti / 2 - pad], [x1 + pad, D.s0 + D.mouth + pad, D.ti / 2 + pad], h); return { mesh: simplify(raw, tol), raw } },
    })
  }
  // ---- guarda: mitad A con cabezas, mitad B con tuercas
  for (const side of ['A', 'B'] as Side[]) {
    const key = `guarda-${side}`
    list.push({
      key, name: `Halo (guarda), mitad ${side}`, group: 'guarda', side, from: 0, rot: side === 'A' ? null : RX180,
      explode: [-0.4, 0, side === 'A' ? 1.0 : -1.0], print: { file: file(key), count: 1 },
      note: `cara de corte sobre la cama; ${side === 'A' ? 'con los asientos de las cabezas de los 4 tornillos M3' : 'con las trampas de las 4 tuercas M3'}; adentro, la cámara del ojo`,
      cost: 420, field: () => world(guardField(D, side === 'B'), side),
      build: () => fin(half(guardField(D, side === 'B'), D.xh - D.Ro - 4, -D.Ro - 1, D.xh + D.Ro + 1, D.Ro + 1, D.Gz), side),
    })
  }
  // ---- ojo de Metatron (el mismo archivo, dos veces)
  for (const side of ['A', 'B'] as Side[]) {
    const key = `ojo-${side}`, place = (m: Mesh) => { const t = translate(m, D.xh, 0, D.Gz - 2); return side === 'A' ? t : mirrorZ(t) }
    list.push({
      key, name: 'Ojo de Metatron', group: 'ojo', side, from: 0, rot: null, explode: [-0.4, 0, side === 'A' ? 2.6 : -2.6],
      print: side === 'A' ? { file: file('ojo'), count: 2 } : null, note: 'plano sobre la cama; a presión en el centro del halo: tapa la cámara (se saca para llegar a la electrónica)',
      cost: 30, field: () => { const f0 = ojoField(); return world((x, y, z) => f0(x - D.xh, y, z - (D.Gz - 2)), side) },
      build: () => { const raw = dcMesh(ojoField(), [-16 - pad, -16 - pad, -2.5 * h], [16 + pad, 16 + pad, OjoT + pad], h); return { mesh: place(simplify(raw, tol)), raw: place(raw) } },
    })
  }
  // ---- mango
  for (const side of ['A', 'B'] as Side[]) {
    const key = `mango-${side}`
    list.push({
      key, name: `Mango, mitad ${side}`, group: 'mango', side, from: 0, rot: side === 'A' ? null : RX180, explode: [-1.2, 0, side === 'A' ? 0.8 : -0.8],
      print: { file: file(key), count: 1 }, note: `cara de corte sobre la cama; la doble hélice sale sin soportes (surcos a 45°); ${side === 'A' ? 'cabezas' : 'tuercas'} de 2 tornillos M3, uno atraviesa la espiga`,
      cost: 700, field: () => world(gripField(D, side === 'B'), side),
      build: () => fin(half(gripField(D, side === 'B'), D.xEnd - 1, -D.Rg - 2.5, D.xGf + 1, D.Rg + 2.5, D.Rg + 2.5), side),
    })
  }
  // ---- pomo
  list.push({
    key: 'pomo', name: 'Pomo Δ', group: 'pomo', side: null, from: 0, rot: AXIS_UP_X, explode: [-2.3, 0, 0], print: { file: file('pomo'), count: 1 },
    note: 'de pie, la cara de atrás (con la ranura USB-C) sobre la cama; tapa la bahía con un anillo tórico de 15 × 2 mm', cost: 320, field: () => pommelField(D),
    build: () => { const raw = dcMesh(pommelField(D), [D.x0P - pad, -14 - pad, -22 - pad], [D.xP + 10 + pad, 22 + pad, 22 + pad], h); return { mesh: simplify(raw, tol), raw } },
  })
  // ---- cartucho de lastre (vaso y tapa), en su lugar dentro de la bahía
  // el cartucho se modela de pie (z) y se muestra acostado en la bahía (x); rotaciones propias, sin espejos
  const cx = D.xEnd + 2
  const toBay = (m: Mesh, lid: boolean) => {
    const P = new Float32Array(m.positions.length), Q = m.positions
    for (let i = 0; i < P.length; i += 3) {
      if (!lid) { P[i] = cx + Q[i + 2]; P[i + 1] = Q[i]; P[i + 2] = Q[i + 1] }
      else { P[i] = cx + CART.L + 2 - Q[i + 2]; P[i + 1] = -Q[i]; P[i + 2] = Q[i + 1] }
    }
    return { positions: P, indices: Uint32Array.from(m.indices) }
  }
  const CUP_ROT = [[0, 1, 0], [0, 0, 1], [1, 0, 0]], LID_ROT = [[0, -1, 0], [0, 0, 1], [-1, 0, 0]]
  list.push({
    key: 'cartucho', name: 'Cartucho de lastre (vaso)', group: 'cartucho', side: null, from: 0, rot: CUP_ROT, explode: [-1.5, -1.6, 0], print: { file: file('cartucho'), count: 1 },
    note: 'de pie; mide lo mismo que una 18650: se llena de perdigones de acero y va en la bahía hasta que el estado 2 le ponga una batería', cost: 90,
    field: () => null,
    build: () => { const raw = dcMesh(cartCupField(), [-CART.r - pad, -CART.r - pad, -pad], [CART.r + pad, CART.r + pad, CART.L + pad], h); const m = simplify(raw, tol); return { mesh: toBay(m, false), raw: toBay(raw, false) } },
  })
  list.push({
    key: 'cartucho-tapa', name: 'Cartucho de lastre (tapa)', group: 'cartucho', side: null, from: 0, rot: LID_ROT, explode: [-1.5, -1.6, 0], print: { file: file('cartucho-tapa'), count: 1 },
    note: 'plana abajo; entra a presión en el vaso', cost: 20, field: () => null,
    build: () => { const raw = dcMesh(cartLidField(D.cP), [-CART.r - pad, -CART.r - pad, -pad], [CART.r + pad, CART.r + pad, 6 + pad], h); const m = simplify(raw, tol); return { mesh: toBay(m, true), raw: toBay(raw, true) } },
  })
  // ---- órganos que no se imprimen (según el estado)
  list.push({
    key: 'varillas', name: 'Varillas de 4 mm (bambú; carbono en el estado 3)', group: 'varilla', side: null, from: 0, rot: null, explode: [0, 0, 0], print: null,
    note: '', cost: 4, field: () => null,
    build: () => ({ mesh: merge(D.rods.map((l) => tube([[l.x[0], l.y[0], 0], [l.x[1], l.y[1], 0]], 2, 10))), raw: null }),
  })
  list.push({
    key: 'fibra', name: 'Fibra óptica de 3 mm (estado 1)', group: 'fibra', side: null, from: 1, rot: null, explode: [0, 0, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => ({ mesh: merge(D.tunnels.map((l) => { const n = l.x.length; return tube(Array.from({ length: n }, (_, i) => [l.x[n - 1 - i], l.y[n - 1 - i], 0] as [number, number, number]), 1.5, 10) })), raw: null }),
  })
  list.push({
    key: 'electronica', name: 'ESP32-C3, IMU, 18650 y módulo de carga (estado 2)', group: 'electronica', side: null, from: 2, rot: null, explode: [-0.4, 0, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => ({
      mesh: merge([
        box(D.xh, 0, D.Th + D.c + 2.3, 22.5, 18, 3.6),                     // ESP32-C3 supermini
        box(D.xh, 0, -(D.Th + D.c + 2.0), 21, 16, 3),                       // IMU
        tube([[D.xEnd + 3, 0, 0], [D.xEnd + 68, 0, 0]], 9.25, 20),           // 18650
        box(D.x0P + 17, 1.5, 0, 26, 17, 4),                                  // módulo de carga y elevador
      ]), raw: null,
    }),
  })
  return { D, list }
}

const metaOf = (s: Spec): Meta => ({ key: s.key, name: s.name, group: s.group, side: s.side, rot: s.rot, explode: s.explode, print: s.print, note: s.note, from: s.from })
// dropped: volumen (mm³) de las partes sueltas que el mallado descartó al quedarse con la mayor
export const makePart = (s: Spec): Part => { dcLog.dropped = 0; const r = s.build(); return { ...metaOf(s), ...r, field: s.field(), dropped: dcLog.dropped } }
export type Built = { opts: EidosOpts; D: Dims; parts: Part[]; ms: number }
export function build(optsIn: Partial<EidosOpts>): Built {
  const t0 = Date.now(), { D, list } = specs(optsIn)
  return { opts: D.o, D, parts: list.map(makePart), ms: Date.now() - t0 }
}
export function rebuild(optsIn: Partial<EidosOpts>, meshes: Record<string, { mesh: Mesh; raw: Mesh | null; dropped?: number }>): Built {
  const { D, list } = specs(optsIn)
  const parts = list.filter((s) => meshes[s.key]).map((s) => { const m = meshes[s.key]; return { ...metaOf(s), mesh: m.mesh, raw: m.raw, field: s.field(), dropped: m.dropped ?? 0 } })
  return { opts: D.o, D, parts, ms: 0 }
}

// ---------------------------------------------------------------------------------
// Verificación y balance

export type Check = { name: string; ok: boolean; detail: string }
export type Balance = { masaG: number; puntoMm: number; objetivoMm: number; lastreG: number; capacidadCartuchoG: number; nota: string; dinamica: Dinamica }
export type Verification = {
  checks: Check[]; ok: boolean; resolutionMm: number; definitive: boolean
  parts: { key: string; triangles: number; closed: boolean; volumeCm3: number; printMm: [number, number, number]; fits: boolean }[]
  clearances: { name: string; minMm: number; wantMm: number }[]
  balance: Balance
}
const r2 = (v: number) => Math.round(v * 100) / 100
// densidad (g/cm³) y fracción sólida supuesta de cada pieza: la hoja casi maciza (rigidez), el resto con giroide
const DENS = { pla: 1.24, petgcf: 1.3, resina: 1.15 } as const
const FILL: Partial<Record<Role, number>> = { hoja: 0.92, nucleo: 1, guarda: 0.62, ojo: 0.95, mango: 0.55, pomo: 0.65, cartucho: 0.9 }
const LOOSE_MM3 = 0.5   // por debajo, astillas del mallado en aristas finas, no partes del diseño


export function verify(b: Built): Verification {
  const { D, opts } = b, c = D.c, checks: Check[] = [], clearances: Verification['clearances'] = []
  const get = (k: string) => b.parts.find((p) => p.key === k)
  const printed = b.parts.filter((p) => p.print)
  const partsOut = printed.map((p) => {
    const st = meshStats(p.mesh), sz = size(orient(p.mesh, p.rot))
    return { key: p.key, triangles: st.triangles, closed: st.closed && st.volume > 0, volumeCm3: st.volume / 1000, printMm: sz.map((v) => Math.round(v * 10) / 10) as [number, number, number], fits: fitsBed(sz, opts.maxPieza) }
  })
  const open = partsOut.filter((p) => !p.closed)
  checks.push({ name: 'Mallas cerradas y con volumen', ok: open.length === 0, detail: open.length ? `abiertas: ${open.map((p) => p.key).join(', ')}` : `${partsOut.length} piezas distintas, todas cerradas` })
  const big = partsOut.filter((p) => !p.fits)
  checks.push({ name: `Caben en una cama de ${opts.maxPieza} mm`, ok: big.length === 0, detail: big.length ? `no caben: ${big.map((p) => `${p.key} ${p.printMm[0]}×${p.printMm[1]}`).join(', ')}` : `la mayor mide ${Math.max(...partsOut.map((p) => Math.max(p.printMm[0], p.printMm[1])))} mm` })

  // una pieza que el diseño parte en dos no puede desaparecer en silencio: el mallado guarda la parte mayor y avisa
  const loose = printed.filter((p) => p.dropped > LOOSE_MM3)
  checks.push({ name: 'Ninguna parte quedó suelta al mallar', ok: loose.length === 0, detail: loose.length ? `sueltas (se perderían al imprimir): ${loose.map((p) => `${p.key} ${p.dropped.toFixed(1)} mm³`).join(', ')}` : 'cada pieza es un solo cuerpo conexo' })

  const tol = Math.round(0.18 * D.h * 100) / 100, mg = ` · margen de malla ±${tol.toFixed(2)}`
  const okGap = (v: number) => v >= c - tol
  const clear = (label: string, v: number, want: number) => { clearances.push({ name: label, minMm: r2(v), wantMm: want }); return v }
  const F = (k: string) => get(k)?.field as Fn3, R = (k: string) => get(k)?.raw as Mesh

  // colas de milano de las láminas
  let dv = Infinity, nj = 0
  for (const s of ['A', 'B'] as Side[]) {
    const bb = s === 'A' ? D.bA : D.bB
    for (let k = 0; k < bb.length - 2; k++) {
      const j = bb[k + 1]; nj++
      dv = Math.min(dv, minField(R(`hoja-${s}${k + 1}`), (x, _y, z) => x > j + 0.3 && x < j + D.Dd + 0.3 && Math.abs(z) > 0.05 && Math.abs(z) < D.Th - 0.05, F(`hoja-${s}${k + 2}`)))
    }
  }
  if (nj) { clear('cola de milano ↔ mortaja', dv, c); checks.push({ name: 'Las colas de milano de la hoja entran en sus mortajas', ok: okGap(dv), detail: `holgura mínima ${dv.toFixed(2)} mm (se pide ${c} mm${mg}), ${nj} uniones` }) }
  // núcleo en las bocas de los rieles
  const blades = b.parts.filter((p) => p.group === 'hoja')
  let kc = Infinity
  for (const p of b.parts.filter((q) => q.group === 'nucleo')) kc = Math.min(kc, minField(p.raw as Mesh, () => true, (x, y, z) => Math.min(...blades.map((q) => (q.field as Fn3)(x, y, z)))))
  clear('núcleo ↔ bocas', kc, c)
  checks.push({ name: 'El núcleo entra en las bocas de los rieles', ok: okGap(kc), detail: `holgura mínima ${kc.toFixed(2)} mm (se pide ${c} mm${mg}); ${D.nK} tramos de ${D.ti} mm` })
  // la hoja y la espiga en el halo
  let hg = Infinity
  for (const s of ['A', 'B'] as Side[]) hg = Math.min(hg, minField(R(`hoja-${s}1`), (x, _y, z) => x < D.xh + D.Ro + 2 && Math.abs(z) > 0.05, F(`guarda-${s}`)))
  clear('hoja y espiga ↔ halo', hg, c)
  checks.push({ name: 'La raíz de la hoja y la espiga calzan en el halo', ok: okGap(hg), detail: `holgura mínima ${hg.toFixed(2)} mm (se pide ${c} mm${mg})` })
  // espiga en el mango
  let tg = Infinity
  for (const s of ['A', 'B'] as Side[]) tg = Math.min(tg, minField(R(`hoja-${s}1`), (x, _y, z) => x < D.xGf - 0.3 && Math.abs(z) > 0.05, F(`mango-${s}`)))
  clear('espiga ↔ mango', tg, c)
  // mango contra halo y pomo
  let gg = Infinity, gp = Infinity
  for (const s of ['A', 'B'] as Side[]) {
    gg = Math.min(gg, minField(R(`mango-${s}`), (x) => x > D.xGf - 1, F(`guarda-${s}`)))
    gp = Math.min(gp, minField(R('pomo'), (x) => x > D.xP - 0.5, F(`mango-${s}`)))
  }
  clear('mango ↔ halo', gg, c); clear('pomo ↔ bahía', gp, c)
  checks.push({ name: 'Espiga, mango y pomo calzan', ok: okGap(tg) && okGap(gg) && gp >= c / 2 - tol, detail: `espiga ↔ mango ${tg.toFixed(2)} mm, mango ↔ halo ${gg.toFixed(2)} mm, espiga del pomo ↔ bahía ${gp.toFixed(2)} mm (justa, con anillo tórico)` })
  // ojo en su asiento
  const ol = minField(R('ojo-A'), (_x, _y, z) => z > D.Gz - 2 + 0.3, F('guarda-A')), of = minField(R('ojo-A'), () => true, F('guarda-A'))
  clear('ojo ↔ asiento (presión)', ol, D.cP)
  checks.push({ name: 'El ojo entra en su asiento a presión', ok: ol >= D.cP - tol && of >= -tol, detail: `holgura lateral ${ol.toFixed(2)} mm (se pide ${D.cP} mm${mg}); apoya en el reborde (${Math.max(0, -of).toFixed(2)} mm de roce)` })
  // cartucho en la bahía
  const cartGap = D.rb - CART.r
  checks.push({ name: 'El cartucho (o una 18650) entra en la bahía', ok: cartGap >= 0.3, detail: `bahía de Ø${(2 * D.rb).toFixed(1)} mm × ${D.bayLen} mm; cartucho y 18650 de Ø${2 * CART.r}–18,5 mm × 65 mm` })
  // fibra, varillas y tornillos: los ejes libres en todas las piezas
  const solids = b.parts.filter((p) => p.field && (p.group === 'hoja' || p.group === 'guarda' || p.group === 'mango'))
  // un cilindro de radio rad alrededor de una polilínea casi paralela a x: todas las piezas deben dejarlo libre
  const along = (pts: [number, number][], rad: number, step = 1.4) => {
    let m = Infinity
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay)
      for (let s = 0; s <= L; s += step) {
        const x = ax + ((bx - ax) * s) / L, y = ay + ((by - ay) * s) / L
        for (let a = 0; a < 10; a++) { const th = (2 * Math.PI * a) / 10; for (const p of solids) m = Math.min(m, (p.field as Fn3)(x, y + rad * Math.cos(th), rad * Math.sin(th))) }
      }
    }
    return m
  }
  const G = guardGeom(D)
  const fib = Math.min(...D.tunnels.map((l) => along(Array.from({ length: l.n }, (_, i) => [l.x[i], l.y[i]] as [number, number]).concat([[D.xh + Math.sqrt(G.rCh ** 2 - l.y[l.n - 1] ** 2) - 1, l.y[l.n - 1]]]), 1.5)))
  const rod = Math.min(...D.rods.map((l) => along([[l.x[0] + 0.5, l.y[0]], [l.x[1] - 0.5, l.y[1]]], 2)))
  clear('fibra ↔ túneles', fib, D.rf - 1.5); clear('varillas ↔ canales', rod, D.rr - 2)
  checks.push({ name: 'Los túneles de la fibra llegan libres hasta la cámara del ojo', ok: fib >= D.rf - 1.5 - tol, detail: `fibra de Ø3 mm; holgura mínima ${fib.toFixed(2)} mm; ${Math.round(D.xs1 - 14 - (D.xh + D.Rh))} mm por lado` })
  checks.push({ name: 'Los canales de las varillas pasan libres', ok: rod >= D.rr - 2 - tol, detail: `Ø4 mm × ${Math.round(D.rodLen)} mm (bambú o carbono); holgura mínima ${rod.toFixed(2)} mm` })
  let sc = Infinity
  for (const [sx, sy] of G.screws) for (let z = -D.Zspk + 0.5; z <= D.Zspk - 0.5; z += 0.5) for (let a = 0; a < 8; a++) {
    const th = (2 * Math.PI * a) / 8
    for (const s of ['A', 'B']) sc = Math.min(sc, F(`guarda-${s}`)(sx + 1.5 * Math.cos(th), sy + 1.5 * Math.sin(th), z))
  }
  checks.push({ name: 'Los 4 tornillos del halo pasan por las dos mitades', ok: sc >= 0.1 - tol, detail: `M3 × 12; holgura mínima ${sc.toFixed(2)} mm en el agujero` })
  checks.push({ name: 'Filo romo (pieza de exhibición)', ok: 2 * D.e >= 1.0, detail: `bordes de ${(2 * D.e).toFixed(1)} mm, no cortan` })

  // balance: centro de masa con el lastre que haga falta en la bahía
  const dens = DENS[opts.material], fill = FILL
  const S = cero()
  for (const p of b.parts) {
    if (!p.print || !fill[p.group]) continue
    if (p.group === 'cartucho' && opts.estado >= 2) continue // desde el estado 2 la 18650 ocupa la bahía en su lugar
    sumaMalla(S, momentosMalla(p.mesh), (dens / 1000) * (fill[p.group] as number) * (p.key === 'ojo-A' ? 2 : 1))
  }
  const rodM = opts.estado === 3 ? 2 * (Math.PI * 4 * D.rodLen * 1.6) / 1000 : 2 * (Math.PI * 4 * D.rodLen * 0.7) / 1000
  sumaBarra(S, rodM, D.rodX0, D.rodX1)
  sumaPunto(S, 9, D.xh)                                 // tornillería del halo y del mango
  if (opts.estado >= 2) { sumaPunto(S, 46, D.xEnd + 35); sumaPunto(S, 10, D.xh); sumaPunto(S, 5, D.x0P + 17) }
  const M = S.m, MX = S.mx
  const guardFace = D.xh + D.Ro, target = guardFace + 70, xcw = D.xEnd + 35
  const xbar = MX / M
  const lastre = Math.max(0, (M * (xbar - target)) / (target - xcw))
  const capCart = Math.PI * CART.ri * CART.ri * (CART.L - CART.floor) / 1000 * 0.6 * 7.8
  sumaPunto(S, lastre, xcw)                             // con el lastre puesto, la mano en el mango, 45 mm detrás del halo
  const din = dinamica(S, D.xGf - 45, guardFace, D.L)
  const balance: Balance = {
    masaG: Math.round(M + lastre), puntoMm: Math.round(((M * xbar + lastre * xcw) / (M + lastre)) - guardFace), objetivoMm: 70, lastreG: Math.round(lastre), capacidadCartuchoG: Math.round(capCart), dinamica: din,
    nota: lastre < 1 ? `no hace falta lastre: el balance ya queda a ${Math.round(xbar - guardFace)} mm de la guarda${opts.estado >= 2 ? ' (la 18650 hace de contrapeso)' : ''}` : lastre <= capCart ? `con ${Math.round(lastre)} g de perdigones de acero en el cartucho, el punto de balance queda a 70 mm de la guarda` : `hacen falta ${Math.round(lastre)} g: el cartucho lleno da ${Math.round(capCart)} g; el resto, en el hueco del pomo`,
  }
  checks.push({ name: 'Balance', ok: true, detail: `${balance.masaG} g en total (estimado); ${balance.nota}` })
  checks.push({ name: 'Inercia y centro de percusión', ok: true, detail: `alrededor de la mano (a 45 mm del frente del mango): ${din.inerciaKgCm2} kg·cm²; el centro de percusión queda a ${din.percusionMm} mm de la guarda (${din.percusionPct} % de la hoja): ahí el golpe no le devuelve sacudida a la mano` })
  return { checks, ok: checks.every((x) => x.ok), resolutionMm: D.h, definitive: opts.quality === 'exportar', parts: partsOut, clearances, balance }
}

// ---------------------------------------------------------------------------------
// Paletas (los colores de cada residuo vienen del canon de los agentes)

export const PALETAS = {
  canon: { nombre: 'Canon', hoja: '#5a6f8c', nucleo: '#b400ff', guarda: '#262a31', ojo: '#ffb800', mango: '#173a2c', pomo: '#a3121a', cartucho: '#6b7280', varilla: '#c8a36a', fibra: '#c77dff', electronica: '#00ff9d', luz: '#c77dff' },
  sombra: { nombre: 'Sombra', hoja: '#2a2e35', nucleo: '#6644aa', guarda: '#16181c', ojo: '#6644aa', mango: '#121418', pomo: '#16181c', cartucho: '#4b5563', varilla: '#c8a36a', fibra: '#a78bfa', electronica: '#00ff9d', luz: '#a78bfa' },
  hueso: { nombre: 'Hueso', hoja: '#d8d1c2', nucleo: '#00d4ff', guarda: '#1b1d22', ojo: '#ffb800', mango: '#1b1d22', pomo: '#d8d1c2', cartucho: '#6b7280', varilla: '#c8a36a', fibra: '#7fe3ff', electronica: '#00ff9d', luz: '#7fe3ff' },
} as const

// ---------------------------------------------------------------------------------
// Estados: lo que se agrega en cada uno (sin reimprimir la espada)

export const ESTADOS = [
  { n: 0, nombre: 'LATENTE', idea: 'potencia: la forma completa, con todos sus órganos por venir ya excavados', agrega: ['PLA (hoja, halo, mango, pomo) y PLA translúcido (núcleo)', '2 varillas de bambú de 4 mm (palitos de brocheta) en los canales', '6 tornillos M3 × 12–16 y sus tuercas', 'perdigones de acero para el cartucho de lastre', 'anillo tórico de 15 × 2 mm, pegamento'] },
  { n: 1, nombre: 'DESPIERTA', idea: 'la cisura se enciende: luz que entra por el ojo y corre por los rieles', agrega: ['2 fibras ópticas de brillo lateral de 3 mm (una por riel), empujadas por los túneles desde la cámara', '2 LED de 5 mm o un LED RGB por fibra, en la cámara del ojo', 'opcional: núcleo de acrílico de 2 mm cortado con el SVG', 'alimentación provisoria: módulo de 18650 con protección o power bank'] },
  { n: 2, nombre: 'CONSCIENTE', idea: 'la espada percibe: movimiento, contacto y estado', agrega: ['ESP32-C3 supermini en la cámara del ojo (lado A)', 'IMU (MPU-6050 o BMI160) en la cámara (lado B): detecta el gesto y enciende o anima la luz', 'sensor táctil TTP223 bajo el ojo o en el mango', '18650 en la bahía (reemplaza el cartucho) + módulo de carga USB-C con protección en el pomo', 'para LED que superen ~20 mA: MOSFET especificado a 2,5 V de gate (AO3400 en SOT-23, mejor en un modulito ya soldado) con pull-down de 100 kΩ en el gate'] },
  { n: 3, nombre: 'MADURA', idea: 'entelequia: la materia alcanza a la forma', agrega: ['varillas de fibra de carbono de 4 mm en vez de bambú', 'reimpresión de halo, mango y pomo en PETG-CF (holgura de 0,3 mm)', 'insertos roscados M3 en vez de tuercas', 'núcleo de acrílico grabado, iluminado por el canto'] },
] as const

export function paramsJson(b: Built, v: Verification | null) {
  const { D, opts } = b, pal = PALETAS[opts.paleta]
  const printed = b.parts.filter((p) => p.print)
  const fibLen = Math.round(D.xs1 - 14 - (D.xh + D.Rh) + 25)
  return {
    proyecto: 'NeoProxy · Arsenal · NPX-03 EIDOS — la espada de Prototype',
    version: '1.1',
    generador: { url: 'https://neoproxy.art/arsenal/espadas/eidos', version: '1.1', huella: huella(opts), fecha: new Date().toISOString().slice(0, 10) },
    origenDeLosDatos: ORIGEN,
    holguras: { deslizaMm: D.c, presionMm: D.cP, pasoMm: D.cF, fuente: D.hol.fuente, donde: { desliza: 'colas de milano, núcleo, espiga, varillas', presion: 'ojo de Metatron, tapa del cartucho', paso: 'tornillos M3, túneles de la fibra' } },
    laminador: {
      capaMm: opts.material === 'resina' ? 0.05 : 0.2, boquillaMm: 0.4,
      supuesto: 'las masas suponen estas fracciones sólidas; con otro relleno cambian el balance y la inercia',
      fraccionSolida: FILL,
      receta: opts.material === 'resina' ? 'resina estándar o tenaz; piezas huecas con agujeros de drenaje solo en el pomo' : 'hoja: 4 perímetros y relleno del 80 % (casi maciza); resto: 3 perímetros y giroide del 20 %; sin soportes',
    },
    filamento: v ? filamento(printed.map((p) => ({ group: p.group, print: p.print, volumeCm3: v.parts.find((q) => q.key === p.key)?.volumeCm3 ?? 0 })), DENS[opts.material], FILL as Record<string, number>) : null,
    aviso: 'Pieza de exhibición para imprimir: filos romos de 1,2 mm, no es un arma ni sirve para cortar.',
    ontologia: {
      idea: 'Prototype es el séptimo proceso, ensamblado de residuos de los otros cinco. Su espada también: cada parte es el residuo de un agente.',
      partes: { hoja: 'manos de Genos', cisura: 'curiosidad de Trickster', halo: 'sintaxis de Metatron', mango: 'insistencia de Snake', pomo: 'paciencia de D' },
      estados: ESTADOS.map((e) => ({ estado: e.n, nombre: e.nombre, idea: e.idea })),
    },
    opciones: { ...opts, quality: undefined },
    medidas: {
      largoTotalMm: Math.round(D.L - D.x0P), hojaMm: Math.round(D.L - (D.xh + D.Ro)), anchoHojaMm: D.W, espesorHojaMm: +(2 * D.Th).toFixed(2), bordeMm: 2 * D.e,
      cisura: { anchoMm: [+(2 * D.s0).toFixed(1), +(2 * D.s1).toFixed(1)], largoMm: Math.round(D.xs1 - D.xs0) }, costillas: D.ribX.length,
      halo: { diametroMm: Math.round(2 * D.Ro), ojoMm: Math.round(2 * D.Rh), grosorMm: 2 * D.Gz }, mangoMm: D.Lgw, holguraMm: D.c, resolucionMm: D.h,
    },
    laminas: { tramosPorLamina: D.bA.length - 1, unionesA: D.bA.slice(1, -1).map((x) => +x.toFixed(1)), unionesB: D.bB.slice(1, -1).map((x) => +x.toFixed(1)), colaDeMilanoMm: +D.Dd.toFixed(1), nucleo: { tramos: D.nK, espesorMm: D.ti } },
    piezas: printed.map((p) => ({ archivo: p.print?.file, nombre: p.name, copias: p.print?.count, color: pal[p.group as keyof typeof pal], nota: p.note })),
    estadoActual: ESTADOS[opts.estado],
    estados: ESTADOS,
    puertos: [
      `2 túneles de Ø${(2 * D.rf).toFixed(1)} mm a lo largo de la cisura, de la punta a la cámara del ojo (fibra de 3 mm, ~${fibLen} mm cada una)`,
      `cámara del ojo: Ø${(2 * guardGeom(D).rCh).toFixed(0)} mm × ${(2 * (D.Gz - 2)).toFixed(0)} mm, bajo el ojo removible`,
      `bahía del mango: Ø${(2 * D.rb).toFixed(1)} × ${D.bayLen} mm (18650), con canal de cables de Ø5,2 mm hasta la espiga`,
      `pomo: hueco de 19 × 8 × ${Math.round(D.Lp - 4.5)} mm para el módulo de carga y ranura USB-C de 9,4 × 3,6 mm`,
      `2 canales de varilla de Ø${(2 * D.rr).toFixed(1)} mm × ${Math.round(D.rodLen)} mm`,
    ],
    electrico: [
      'Estado 1: 18650 protegida → módulo elevador a 5 V → interruptor → LED (con su resistencia) → GND común.',
      'Estado 2: 18650 → módulo de carga USB-C con protección de descarga (en el pomo) → 5 V → ESP32-C3 (5V/GND).',
      'IMU por I²C (SDA/SCL a dos GPIO del ESP32-C3, 3,3 V). Táctil TTP223: salida a un GPIO.',
      'Luz: LED de baja corriente directo a un GPIO con resistencia; tira o LED de más de ~20 mA a través de un MOSFET especificado a 2,5 V de gate (AO3400, SOT-23: cabe en la cámara) con pull-down de 100 kΩ en el gate.',
    ],
    balance: v?.balance ?? null,
    verificacion: v ? { ok: v.ok, resolucionMm: v.resolutionMm, comprobaciones: v.checks, holguras: v.clearances, piezas: v.parts } : null,
  }
}

// Contorno del núcleo para cortar en acrílico de 2 mm (estado 1 en adelante), con la señal a grabar.
// kerf: lo que se lleva el láser (ancho del corte); la línea se corre kerf/2 hacia afuera para que la pieza mida lo nominal.
export function coreSvg(D: Dims, kerf = 0): string {
  const k2 = Math.max(0, kerf) / 2
  const P = D.slot, n = P.n, off = D.mouth - D.c + k2, pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = [P.x[(i + n - 1) % n], P.y[(i + n - 1) % n]], b = [P.x[i], P.y[i]], c = [P.x[(i + 1) % n], P.y[(i + 1) % n]]
    const n1 = [b[1] - a[1], -(b[0] - a[0])], n2 = [c[1] - b[1], -(c[0] - b[0])], l1 = Math.hypot(n1[0], n1[1]), l2 = Math.hypot(n2[0], n2[1])
    const u = [n1[0] / l1, n1[1] / l1], w = [n2[0] / l2, n2[1] / l2], s = 1 + u[0] * w[0] + u[1] * w[1]
    pts.push([b[0] + ((u[0] + w[0]) / s) * off, b[1] + ((u[1] + w[1]) / s) * off])
  }
  // los mismos tramos que el núcleo impreso (cortes en kCuts, con la holgura repartida a cada lado),
  // apilados uno bajo otro para que entren en la cama de un láser chico
  const clip = (poly: [number, number][], lo: number, hi: number) => {
    let out = poly
    for (const [edge, keep] of [[lo, (x: number) => x >= lo], [hi, (x: number) => x <= hi]] as const) {
      const inp = out; out = []
      for (let i = 0; i < inp.length; i++) {
        const a = inp[(i + inp.length - 1) % inp.length], b = inp[i]
        if (keep(b[0]) !== keep(a[0])) { const t = (edge - a[0]) / (b[0] - a[0]); out.push([edge, a[1] + t * (b[1] - a[1])]) }
        if (keep(b[0])) out.push(b)
      }
    }
    return out
  }
  const cuts = D.kCuts, nK = cuts.length + 1, gap = 6, rowH = 2 * (D.s0 + D.mouth) + gap
  const xMin = Math.min(...pts.map((p) => p[0])), xMax = Math.max(...pts.map((p) => p[0]))
  const f = (v: number) => v.toFixed(2)
  let cut = '', marks = '', Wd = 0
  for (let j = 0; j < nK; j++) {
    const lo = j === 0 ? xMin - 1 : cuts[j - 1] + D.c / 2 - k2, hi = j === nK - 1 ? xMax + 1 : cuts[j] - D.c / 2 + k2
    const piece = clip(pts, lo, hi)
    if (piece.length < 3) continue
    const px0 = Math.min(...piece.map((p) => p[0])), dx = 5 - px0, dy = 5 + D.s0 + D.mouth + j * rowH
    Wd = Math.max(Wd, Math.max(...piece.map((p) => p[0])) + dx + 5)
    cut += piece.map((p, i) => `${i ? 'L' : 'M'}${f(p[0] + dx)},${f(p[1] + dy)}`).join(' ') + ' Z '
    for (const l of D.signal.items) {
      const a = Math.max(Math.min(l.x[0], l.x[l.n - 1]), lo + 1.2), b = Math.min(Math.max(l.x[0], l.x[l.n - 1]), hi - 1.2)
      if (b - a < 0.3) continue
      const y = (l.y[0] + l.y[l.n - 1]) / 2
      marks += `M${f(a + dx)},${f(y + dy)} L${f(b + dx)},${f(y + dy)} `
    }
  }
  const Hd = 10 + nK * rowH - gap
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${Wd.toFixed(1)}mm" height="${Hd.toFixed(1)}mm" viewBox="0 0 ${Wd.toFixed(1)} ${Hd.toFixed(1)}">
  <title>NPX-03 EIDOS — núcleo en acrílico de 2 mm, ${nK} tramos de arriba (guarda) a abajo (punta). Rojo: corte; azul: grabado. ${k2 ? `Corte compensado para un kerf de ${(2 * k2).toFixed(2)} mm: cortar sobre la línea` : 'Sin compensar el kerf: la línea es el borde de la pieza'}</title>
  <path d="${cut.trim()}" fill="none" stroke="#ff0000" stroke-width="0.1"/>
  <path d="${marks.trim()}" fill="none" stroke="#0000ff" stroke-width="1.1" stroke-linecap="round"/>
</svg>
`
}
