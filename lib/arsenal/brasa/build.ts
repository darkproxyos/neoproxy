// NPX-04 BRASA — piezas, verificación de encajes y balance, parámetros de fabricación.

import { dcMesh, dcLog, type Fn3 } from '../dc'
import { simplify } from '../qem'
import { meshStats } from '../../antesis/check'
import { cero, momentosMalla, sumaMalla, sumaPunto, sumaBarra, dinamica, type Dinamica } from '../dinamica'
import { huella, ORIGEN, filamento } from '../traza'
import { mirrorZ, orient, size, fitsBed, minField, tube, RX180, AXIS_UP_X, translate, type Mesh, type Rot } from '../mesh'
import { cleanOpts, derive, bladeField, insertField, cuerpoField, plateField, pistonField, gripField, bladeTop, type Dims, type BrasaOpts, type Side } from './model'

export type Role = 'hoja' | 'filo' | 'cuerpo' | 'placa' | 'piston' | 'mango' | 'varilla' | 'tornillos' | 'manguera' | 'electronica'
export type Meta = { key: string; name: string; group: Role; side: Side | null; rot: Rot; explode: [number, number, number]; print: { file: string; count: number } | null; note: string; onlyLit?: boolean }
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
// curva de Bézier cúbica como polilínea
const bez = (p: [number, number, number][], n = 40): [number, number, number][] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), d = t ** 3
  return [0, 1, 2].map((k) => a * p[0][k] + b * p[1][k] + c * p[2][k] + d * p[3][k]) as [number, number, number]
})

export function specs(optsIn: Partial<BrasaOpts>): { D: Dims; list: Spec[] } {
  const o = cleanOpts(optsIn), D = derive(o), h = D.h, pad = 3 * h
  const exp = o.quality === 'exportar', tol = exp ? 0.02 : 0.05
  const list: Spec[] = []
  const half = (f: Fn3, x0: number, y0: number, x1: number, y1: number, zTop: number) => dcMesh(f, [x0 - pad, y0 - pad, -2.5 * h], [x1 + pad, y1 + pad, zTop + pad], h)
  const fin = (raw: Mesh, side: Side | null) => { const s = simplify(raw, tol); return side === 'B' ? { mesh: mirrorZ(s), raw: mirrorZ(raw) } : { mesh: s, raw } }
  const file = (s: string) => `brasa-${s}.stl`
  const world = (fu: Fn3, side: Side | null) => (side === 'B' ? flipZ(fu) : fu)
  const yT = D.yT

  // ---- hoja: láminas A y B (la raíz va dentro del cuerpo)
  for (const side of ['A', 'B'] as Side[]) {
    const b = side === 'A' ? D.bA : D.bB, n = b.length - 1
    for (let k = 0; k < n; k++) {
      const key = `hoja-${side}${k + 1}`, x0 = k === 0 ? D.xT0 - 1 : b[k] - 4, x1 = k === n - 1 ? D.L + 1 : b[k + 1] + D.Dd + 1
      list.push({
        key, name: `Hoja ${side}${k + 1}${k === 0 ? ' (raíz y espiga)' : k === n - 1 ? ' (punta)' : ''}`, group: 'hoja', side,
        rot: side === 'A' ? null : RX180, explode: [0.12 * k, 0, side === 'A' ? 0.7 : -0.7], print: { file: file(key), count: 1 },
        note: `lámina ${side}, cara de corte sobre la cama (las marcas grabadas quedan arriba)${k < n - 1 ? '; cola de milano adelante' : ''}${k > 0 ? '; mortaja atrás' : ''}`,
        cost: (x1 - x0) * 3, field: () => world(bladeField(D, side, k, exp), side),
        build: () => fin(half(bladeField(D, side, k, exp), x0, -yT - 1, x1, yT + 1, D.Th), side),
      })
    }
  }
  // ---- filo de luz
  for (let j = 0; j < D.nI; j++) {
    const key = `filo-${j + 1}`, x0 = j === 0 ? D.xI0 - 1 : D.iCuts[j - 1] - 1, x1 = j === D.nI - 1 ? D.xI1 + 1 : D.iCuts[j] + 1
    list.push({
      key, name: `Filo de luz ${j + 1} de ${D.nI}`, group: 'filo', side: null, rot: null, explode: [0, -0.45, 0], print: { file: file(key), count: 1 },
      note: 'plano sobre la cama, en PETG o PLA translúcido del color de la luz; su lengüeta entra en la ranura entre las dos láminas',
      cost: (x1 - x0) * 0.5, field: () => insertField(D, j),
      build: () => { const raw = dcMesh(insertField(D, j), [x0 - pad, -yT - 2, -D.ti - pad], [x1 + pad, 0.1 * yT, D.ti + pad], h); return { mesh: simplify(raw, tol), raw } },
    })
  }
  // ---- cuerpo: mitad A con cabezas, mitad B con tuercas (cara de afuera sobre la cama)
  for (const side of ['A', 'B'] as Side[]) {
    const key = `cuerpo-${side}`
    list.push({
      key, name: `Cuerpo, mitad ${side}`, group: 'cuerpo', side, rot: side === 'A' ? RX180 : null, explode: [-0.2, 0, side === 'A' ? 1.6 : -1.6], print: { file: file(key), count: 1 },
      note: `cara de afuera sobre la cama (la cavidad de la raíz queda arriba, sin puentes); ${side === 'A' ? 'asientos de las cabezas de 4 tornillos M3 × 20' : 'trampas de 4 tuercas M3'}`,
      cost: 600, field: () => world(cuerpoField(D, side === 'B'), side),
      build: () => fin(half(cuerpoField(D, side === 'B'), -13, -yT - 20, D.xF + 10, yT + 10, D.Tf), side),
    })
  }
  // ---- placas de color: la de la cara B es la imagen espejo (otro archivo; la marca grabada se lee al derecho)
  for (let i = 0; i < 2; i++) for (const side of ['A', 'B'] as Side[]) {
    const key = `placa-${i + 1}${side}`
    const place = (m: Mesh) => { const t = translate(m, 0, 0, D.Tf - D.PR); return side === 'A' ? t : mirrorZ(t) }
    const P = D.plates[i], fl = side === 'B'
    list.push({
      key, name: `Placa ${i + 1}${side}`, group: 'placa', side, rot: side === 'A' ? null : RX180, explode: [-0.2, 0, side === 'A' ? 2.4 : -2.4],
      print: { file: file(key), count: 1 }, note: `plana sobre la cama, del color de acento; se pega en su asiento de la cara ${side} del cuerpo`,
      cost: 40, field: () => { const f0 = plateField(D, i, fl); return world((x, y, z) => f0(x, y, z - (D.Tf - D.PR)), side) },
      build: () => { const raw = dcMesh(plateField(D, i, fl), [P.bx0 - pad, P.by0 - pad, -2.5 * h], [P.bx1 + pad, P.by1 + pad, D.PT + pad], h); return { mesh: place(simplify(raw, tol)), raw: place(raw) } },
    })
  }
  // ---- pistón (de pie)
  list.push({
    key: 'piston', name: 'Pistón', group: 'piston', side: null, rot: AXIS_UP_X, explode: [0, 0.6, 0], print: { file: file('piston'), count: 1 },
    note: 'de pie sobre el muñón de atrás, con borde (brim); en PLA plata o pintado. Sus muñones calzan en las cunas de la raíz: queda atrapado al cerrar las láminas', cost: 90,
    field: () => pistonField(D),
    build: () => { const raw = dcMesh(pistonField(D), [D.xW0 - 5, D.yPc - 10, -10], [D.xW1 + 5, D.yPc + 10, 10], h); return { mesh: simplify(raw, tol), raw } },
  })
  // ---- mango con garra
  for (const side of ['A', 'B'] as Side[]) {
    const key = `mango-${side}`
    list.push({
      key, name: `Mango y garra, mitad ${side}`, group: 'mango', side, rot: side === 'A' ? null : RX180, explode: [-0.8, 0, side === 'A' ? 0.8 : -0.8],
      print: { file: file(key), count: 1 }, note: `cara de corte sobre la cama; adentro: bahía de la 18650, módulo de carga USB-C, canal de cables; ${side === 'A' ? 'cabezas' : 'tuercas'} de 3 tornillos M3`,
      cost: 800, field: () => world(gripField(D, side === 'B'), side),
      build: () => fin(half(gripField(D, side === 'B'), -253, -31, D.xG0 + 1, 22, 15), side),
    })
  }
  // ---- piezas que no se imprimen
  list.push({
    key: 'varilla', name: 'Varilla de 4 mm (carbono o acero)', group: 'varilla', side: null, rot: null, explode: [0, 0, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => ({ mesh: tube([[D.rod.x[0], D.rod.y[0], 0], [D.rod.x[1], D.rod.y[1], 0]], 2, 10), raw: null }),
  })
  list.push({
    key: 'tornillos', name: 'Tornillos M3 y tuercas', group: 'tornillos', side: null, rot: null, explode: [-0.2, 0, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => {
      const ms: Mesh[] = []
      for (const [x, y] of D.screws) { ms.push(tube([[x, y, D.Tf - 3.2], [x, y, D.Tf - 0.4]], 2.75, 16)); ms.push(tube([[x, y, -D.Tf + 2.6], [x, y, -D.Tf + 0.4]], 3.1, 6)) }
      const ztop = 12.5 + 1.5
      for (const [x, y] of D.gripScrews) { ms.push(tube([[x, y, ztop - 3.4], [x, y, ztop - 0.9]], 2.75, 16)); ms.push(tube([[x, y, -ztop + 3.0], [x, y, -ztop + 0.9]], 3.1, 6)) }
      return { mesh: merge(ms), raw: null }
    },
  })
  list.push({
    key: 'manguera', name: 'Manguera de silicona de 6 mm (lleva los cables)', group: 'manguera', side: null, rot: null, explode: [0, 0.3, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => {
      const gy = D.ycG(D.xHose) + 14 + 2.5 * Math.sin(Math.PI * D.uG(D.xHose))
      return { mesh: tube(bez([[D.xPort, yT + 2, 0], [D.xPort - 6, yT + 34, 0], [D.xHose + 10, gy + 40, 0], [D.xHose, gy - 1, 0]], 48), 3, 14), raw: null }
    },
  })
  list.push({
    key: 'electronica', name: 'Tira LED lateral, 18650, módulo de carga y botón', group: 'electronica', side: null, rot: null, explode: [0, -0.3, 0], print: null, note: '', cost: 4, field: () => null, onlyLit: true,
    build: () => {
      const ms: Mesh[] = []
      const a0: [number, number, number] = [D.xB0 + 3, D.ycG(D.xB0 + 3), 0], a1: [number, number, number] = [D.xB0 + 68, D.ycG(D.xB0 + 68), 0]
      ms.push(tube([a0, a1], 9.25, 20))
      ms.push(box(-202, D.ycG(-202), 0, 24, 17, 4))
      ms.push(tube([[D.xBtn, D.ycG(D.xBtn) + 9, 0], [D.xBtn, D.ycG(D.xBtn) + 17, 0]], 3.3, 12))
      const strip: [number, number, number][] = []
      for (let x = D.xI0 + 6; x < D.chEnd - 3; x += 8) strip.push([x, D.yEdge(x) + D.wI + D.tg + 4, 0])
      ms.push(tube(strip, 1.1, 6))
      return { mesh: merge(ms), raw: null }
    },
  })
  return { D, list }
}

const metaOf = (s: Spec): Meta => ({ key: s.key, name: s.name, group: s.group, side: s.side, rot: s.rot, explode: s.explode, print: s.print, note: s.note, onlyLit: s.onlyLit })
// dropped: volumen (mm³) de las partes sueltas que el mallado descartó al quedarse con la mayor
export const makePart = (s: Spec): Part => { dcLog.dropped = 0; const r = s.build(); return { ...metaOf(s), ...r, field: s.field(), dropped: dcLog.dropped } }
export type Built = { opts: BrasaOpts; D: Dims; parts: Part[]; ms: number }
export function rebuild(optsIn: Partial<BrasaOpts>, meshes: Record<string, { mesh: Mesh; raw: Mesh | null; dropped?: number }>): Built {
  const { D, list } = specs(optsIn)
  const parts = list.filter((s) => meshes[s.key]).map((s) => { const m = meshes[s.key]; return { ...metaOf(s), mesh: m.mesh, raw: m.raw, field: s.field(), dropped: m.dropped ?? 0 } })
  return { opts: D.o, D, parts, ms: 0 }
}

// ---------------------------------------------------------------------------------
// Verificación y balance

export type Check = { name: string; ok: boolean; detail: string }
export type Balance = { masaG: number; puntoMm: number; objetivoMm: number; lastreG: number; nota: string; dinamica: Dinamica }
export type Verification = {
  checks: Check[]; ok: boolean; resolutionMm: number; definitive: boolean
  parts: { key: string; triangles: number; closed: boolean; volumeCm3: number; printMm: [number, number, number]; fits: boolean }[]
  clearances: { name: string; minMm: number; wantMm: number }[]
  balance: Balance
}
const r2 = (v: number) => Math.round(v * 100) / 100
// densidad (g/cm³) y fracción sólida supuesta de cada pieza (3 perímetros y giroide de ~20 %)
const DENS = { pla: 1.24, petgcf: 1.3 } as const
const FILL: Partial<Record<Role, number>> = { hoja: 0.6, filo: 1, cuerpo: 0.5, placa: 1, piston: 0.7, mango: 0.45 }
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
  const blades = b.parts.filter((p) => p.group === 'hoja')
  const bladeMin = (x: number, y: number, z: number) => { let m = 1e9; for (const p of blades) m = Math.min(m, (p.field as Fn3)(x, y, z)); return m }

  // colas de milano
  let dv = Infinity, nj = 0
  for (const s of ['A', 'B'] as Side[]) {
    const bb = s === 'A' ? D.bA : D.bB
    for (let k = 0; k < bb.length - 2; k++) {
      const j = bb[k + 1]; nj++
      dv = Math.min(dv, minField(R(`hoja-${s}${k + 1}`), (x, _y, z) => x > j + 0.3 && x < j + D.Dd + 0.3 && Math.abs(z) > 0.05 && Math.abs(z) < D.Th - 0.05, F(`hoja-${s}${k + 2}`)))
    }
  }
  if (nj) { clear('cola de milano ↔ mortaja', dv, c); checks.push({ name: 'Las colas de milano entran en sus mortajas', ok: okGap(dv), detail: `holgura mínima ${dv.toFixed(2)} mm (se pide ${c} mm${mg}), ${nj} uniones` }) }
  // filo de luz en su ranura
  let fi = Infinity
  for (const p of b.parts.filter((q) => q.group === 'filo')) fi = Math.min(fi, minField(p.raw as Mesh, () => true, bladeMin))
  clear('filo de luz ↔ ranura', fi, c)
  checks.push({ name: 'El filo de luz entra en la ranura de las láminas', ok: okGap(fi), detail: `holgura mínima ${fi.toFixed(2)} mm (se pide ${c} mm${mg}); ${D.nI} tramos de ${2 * D.ti} mm` })
  // raíz en el cuerpo
  let rc = Infinity
  for (const s of ['A', 'B'] as Side[]) for (const cs of ['A', 'B'] as Side[]) rc = Math.min(rc, minField(R(`hoja-${s}1`), (x) => x < D.xF + 9, F(`cuerpo-${cs}`)))
  for (const p of b.parts.filter((q) => q.group === 'filo')) for (const cs of ['A', 'B'] as Side[]) rc = Math.min(rc, minField(p.raw as Mesh, (x) => x < D.xF + 9, F(`cuerpo-${cs}`)))
  clear('raíz ↔ cuerpo', rc, c)
  checks.push({ name: 'La raíz de la hoja calza en el cuerpo', ok: okGap(rc), detail: `holgura mínima ${rc.toFixed(2)} mm (se pide ${c} mm${mg})` })
  // espiga en el mango, mango ↔ cuerpo
  let tg = Infinity, gc = Infinity
  for (const s of ['A', 'B'] as Side[]) for (const g of ['A', 'B'] as Side[]) tg = Math.min(tg, minField(R(`hoja-${s}1`), (x) => x < D.xG0 + 0.5, F(`mango-${g}`)))
  for (const g of ['A', 'B'] as Side[]) for (const cs of ['A', 'B'] as Side[]) gc = Math.min(gc, minField(R(`mango-${g}`), (x) => x > D.xG0 - 3, F(`cuerpo-${cs}`)))
  clear('espiga ↔ mango', tg, c); clear('mango ↔ cuerpo', gc, c / 2)
  checks.push({ name: 'Espiga, mango y cuerpo calzan', ok: okGap(tg) && gc >= c / 2 - tol, detail: `espiga ↔ mango ${tg.toFixed(2)} mm, mango ↔ cuerpo ${gc.toFixed(2)} mm` })
  // pistón: muñones en sus cunas y cuerpo de pie dentro de la ventana
  let pc = Infinity
  const pist = R('piston')
  if (pist) { pc = minField(pist, () => true, bladeMin); for (const cs of ['A', 'B'] as Side[]) pc = Math.min(pc, minField(pist, () => true, F(`cuerpo-${cs}`))) }
  clear('pistón ↔ cunas y ventana', pc, c)
  checks.push({ name: 'El pistón calza en sus cunas y pasa libre por la ventana', ok: okGap(pc), detail: `holgura mínima ${pc.toFixed(2)} mm (se pide ${c} mm${mg})` })
  // placas en sus asientos
  let pl = Infinity
  for (const p of b.parts.filter((q) => q.group === 'placa')) pl = Math.min(pl, minField(p.raw as Mesh, (_x, _y, z) => Math.abs(z) > D.Tf - D.PR + 0.3, F(`cuerpo-${p.side}`)))
  clear('placas ↔ asientos', pl, c)
  checks.push({ name: 'Las placas entran en sus asientos', ok: okGap(pl), detail: `holgura lateral mínima ${pl.toFixed(2)} mm (se pide ${c} mm${mg}); apoyan en el fondo del asiento` })
  // canal de la luz: libre de punta a punta
  let ch = Infinity, chN = 0, wall = Infinity
  for (let x = D.xI0 + 6; x < D.chEnd - 2; x += 3) {
    const y = D.yEdge(x) + D.wI + D.tg + 4.5
    for (const z of [0, 0.9, -0.9]) { ch = Math.min(ch, bladeMin(x, y, z)); chN++ }
    wall = Math.min(wall, D.wallOver(x))
  }
  checks.push({ name: 'El canal de la luz está libre y cubierto', ok: ch > 0.3 - tol && wall >= 1.2 - tol, detail: `${Math.round(D.chEnd - D.xI0 - 4)} mm para una tira LED lateral de 8 × 2,2 mm (o fibra de 3 mm); ${chN} muestras, holgura mínima ${ch.toFixed(2)} mm; pared encima del canal de al menos ${wall.toFixed(1)} mm` })
  // varilla
  let rod = Infinity
  const rx0 = D.rod.x[0], ry0 = D.rod.y[0], rx1 = D.rod.x[1], ry1 = D.rod.y[1], len = Math.hypot(rx1 - rx0, ry1 - ry0)
  for (let s = 2; s < len - 2; s += 2.5) {
    const x = rx0 + ((rx1 - rx0) * s) / len, y = ry0 + ((ry1 - ry0) * s) / len
    for (let a = 0; a < 8; a++) { const th = (2 * Math.PI * a) / 8; rod = Math.min(rod, bladeMin(x, y + 2 * Math.cos(th), 2 * Math.sin(th))) }
  }
  checks.push({ name: 'El canal de la varilla pasa libre', ok: rod >= D.rr - 2 - tol, detail: `Ø4 mm × ${Math.round(len)} mm; holgura mínima ${rod.toFixed(2)} mm` })
  // tornillos del cuerpo: pasan por las dos mitades y la raíz
  let sc = Infinity
  for (const [sx, sy] of D.screws) for (let z = -D.Tf + 0.5; z < D.Tf - 0.5; z += 0.7) for (let a = 0; a < 6; a++) {
    const th = (2 * Math.PI * a) / 6, x = sx + 1.5 * Math.cos(th), y = sy + 1.5 * Math.sin(th)
    sc = Math.min(sc, bladeMin(x, y, z), F('cuerpo-A')(x, y, z), F('cuerpo-B')(x, y, z))
  }
  checks.push({ name: 'Los 4 tornillos del cuerpo pasan', ok: sc >= 0.1 - tol, detail: `M3 × 20; holgura mínima ${sc.toFixed(2)} mm en el agujero` })
  // hoja: espesor mínimo en la punta (filo romo)
  const tipT = 2 * bladeTop(D, D.L - 3, D.yEdge(D.L - 3) + 0.3)
  checks.push({ name: 'Filo romo (pieza de exhibición)', ok: tipT >= 1.0, detail: `el filo de luz mide ${(2 * D.ti).toFixed(1)} mm de espesor; la punta, ${tipT.toFixed(1)} mm` })

  // balance: centro de masa medido desde la cara de atrás del cuerpo (donde apoya la mano)
  const dens = DENS[opts.material], fill = FILL
  const S = cero()
  for (const p of b.parts) {
    if (!p.print || !fill[p.group]) continue
    sumaMalla(S, momentosMalla(p.mesh), (dens / 1000) * (fill[p.group] as number))
  }
  sumaBarra(S, (Math.PI * 4 * len * 1.6) / 1000, rx0, rx1)
  sumaPunto(S, 12, 40)                                     // tornillería
  sumaPunto(S, 4, 0)                                       // manguera
  if (opts.estado === 1) { sumaPunto(S, 46, (D.xB0 + D.xB1) / 2); sumaPunto(S, 6, -202); sumaBarra(S, 12, D.xI0, D.chEnd) }   // 18650, módulo, tira LED
  const M = S.m, MX = S.mx
  const face = -12, target = face + 130, xcw = (D.xB0 + D.xB1) / 2
  const xbar = MX / M
  const lastre = Math.max(0, (M * (xbar - target)) / (target - xcw))
  const capBay = (Math.PI * D.rb * D.rb * 70 / 1000) * 0.6 * 7.8
  // apagada, el lastre va en la bahía (hasta lo que cabe); encendida, la bahía es de la batería: solo se informa
  const puesto = opts.estado === 0 ? Math.min(lastre, capBay) : 0
  sumaPunto(S, puesto, xcw)
  const din = dinamica(S, face - 45, face, D.L)                         // la mano, 45 mm detrás del cuerpo
  const balance: Balance = {
    masaG: Math.round(M + puesto), puntoMm: Math.round(((M * xbar + puesto * xcw) / (M + puesto)) - face), objetivoMm: 130, lastreG: Math.round(puesto),
    dinamica: din,
    nota: lastre < 1 ? `el balance queda a ${Math.round(xbar - face)} mm de la guarda, sin lastre` : opts.estado === 1
      ? `queda a ${Math.round(xbar - face)} mm de la guarda con la batería; para llevarlo a 130 mm harían falta ${Math.round(lastre)} g más en el mango`
      : lastre <= capBay ? `con ${Math.round(lastre)} g de perdigones en la bahía (en una bolsita), queda a 130 mm de la guarda` : `harían falta ${Math.round(lastre)} g de lastre: más de lo que cabe en la bahía`,
  }
  checks.push({ name: 'Balance', ok: true, detail: `${balance.masaG} g en total (estimado); ${balance.nota}` })
  checks.push({ name: 'Inercia y centro de percusión', ok: true, detail: `alrededor de la mano (${-din.pivoteMm} mm detrás del cuerpo): ${din.inerciaKgCm2} kg·cm²; el centro de percusión queda a ${din.percusionMm} mm del cuerpo (${din.percusionPct} % de la hoja): ahí el golpe no le devuelve sacudida a la mano` })
  return { checks, ok: checks.every((x) => x.ok), resolutionMm: D.h, definitive: opts.quality === 'exportar', parts: partsOut, clearances, balance }
}

// ---------------------------------------------------------------------------------
// Colores, luces y parámetros de fabricación

export const LUCES: Record<string, { nombre: string; color: string }> = {
  roja: { nombre: 'Roja', color: '#ff2236' }, cian: { nombre: 'Cian', color: '#16e2ff' }, ambar: { nombre: 'Ámbar', color: '#ffa424' },
}
export const PALETAS = {
  grafito: { nombre: 'Grafito', hoja: '#767c85', cuerpo: '#555a62', placa: '#8a1c25', piston: '#e4e7ec', mango: '#1e2125', varilla: '#202226', tornillos: '#c3c8cf', manguera: '#1d1f22', electronica: '#c21d2b' },
  acero: { nombre: 'Acero', hoja: '#b4bbc4', cuerpo: '#6a717a', placa: '#1d5870', piston: '#eef0f3', mango: '#202328', varilla: '#202226', tornillos: '#d3d8de', manguera: '#26292d', electronica: '#c21d2b' },
  hueso: { nombre: 'Hueso', hoja: '#d6cfc1', cuerpo: '#3a3d43', placa: '#b05a1d', piston: '#c9ced6', mango: '#25282c', varilla: '#202226', tornillos: '#9da3ab', manguera: '#2a2d31', electronica: '#c21d2b' },
} as const

export function paramsJson(b: Built, v: Verification | null) {
  const { D, opts } = b, pal = PALETAS[opts.paleta]
  const printed = b.parts.filter((p) => p.print)
  return {
    proyecto: 'NeoProxy · Arsenal · NPX-04 BRASA — la espada de Genos',
    version: '1.1',
    generador: { url: 'https://neoproxy.art/arsenal/espadas/brasa', version: '1.1', huella: huella(opts), fecha: new Date().toISOString().slice(0, 10) },
    origenDeLosDatos: ORIGEN,
    holguras: { deslizaMm: D.c, presionMm: D.cP, pasoMm: D.cF, fuente: D.hol.fuente, donde: { desliza: 'colas de milano, filo de luz, raíz en el cuerpo, espiga, pistón, placas, varilla', paso: 'tornillos M3' } },
    laminador: {
      capaMm: 0.2, boquillaMm: 0.4,
      supuesto: 'las masas suponen estas fracciones sólidas; con otro relleno cambian el balance y la inercia',
      fraccionSolida: FILL,
      receta: '3 perímetros y giroide del 20 % en todo; filo de luz y placas macizos (son finos); sin soportes; el pistón con borde (brim)',
    },
    filamento: v ? filamento(printed.map((p) => ({ group: p.group, print: p.print, volumeCm3: v.parts.find((q) => q.key === p.key)?.volumeCm3 ?? 0 })), DENS[opts.material], FILL as Record<string, number>) : null,
    aviso: 'Pieza de exhibición: filo romo (la tira de luz es el filo). No es un arma.',
    medidas: { largoHojaMm: D.L, anchoMm: D.W, largoTotalMm: Math.round(D.L - (D.xG1 - 43)), espesorHojaMm: 2 * D.Th, espesorCuerpoMm: 2 * D.Tf, holguraMm: D.c, resolucionMm: D.h, punta: opts.punta },
    laminas: { tramosPorLamina: D.bA.length - 1, uniones: { A: D.bA.slice(1, -1).map((x) => Math.round(x)), B: D.bB.slice(1, -1).map((x) => Math.round(x)) } },
    filoDeLuz: { tramos: D.nI, espesorMm: 2 * D.ti, expuestoMm: D.wI, lengueta: D.tg, canalLed: `${D.chW} × ${(2 * D.chD).toFixed(1)} mm` },
    piezas: printed.map((p) => ({ archivo: p.print?.file, copias: p.print?.count, nombre: p.name, color: pal[p.group as keyof typeof pal] ?? LUCES[opts.luz].color, nota: p.note })),
    luz: { color: LUCES[opts.luz].nombre, encendida: opts.estado === 1 },
    herrajes: ['varilla de 4 mm (carbono o acero) × ' + Math.round(Math.hypot(D.rod.x[1] - D.rod.x[0], D.rod.y[1] - D.rod.y[0])) + ' mm', '4 tornillos M3 × 20 y tuercas (cuerpo)', '3 tornillos M3 × 25 y tuercas (mango)', 'manguera de silicona de 6 mm × ~250 mm', 'pegamento (láminas, placas, filo de luz)'],
    electrico: opts.estado === 1 ? [
      '18650 con protección en la bahía del mango',
      'módulo de carga USB-C con protección y elevador a 5 V, al fondo de la garra',
      'botón de enclavamiento de 7 mm en el lomo del mango',
      'tira LED lateral de 5 V (8 × 2,2 mm) en el canal, detrás del filo de luz; los cables suben por la raíz y van al mango por la manguera',
      'si la tira supera ~1 A: tramo más corto o regulador adecuado; GND común',
    ] : ['apagada: el filo de luz es una tira translúcida; el canal y la bahía quedan listos para el estado encendido'],
    balance: v?.balance ?? null,
    verificacion: v ? { ok: v.ok, resolucionMm: v.resolutionMm, comprobaciones: v.checks, holguras: v.clearances, piezas: v.parts } : null,
  }
}
