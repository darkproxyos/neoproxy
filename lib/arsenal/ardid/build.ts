// NPX-05 ARDID — piezas, verificación de encajes, paredes y balance, parámetros de fabricación.

import { dcMesh, dcLog, type Fn3 } from '../dc'
import { simplify } from '../qem'
import { meshStats } from '../../antesis/check'
import { cero, momentosMalla, sumaMalla, sumaPunto, sumaBarra, dinamica, type Dinamica } from '../dinamica'
import { huella, ORIGEN, filamento } from '../traza'
import { paredMinima } from '../pared'
import { mirrorZ, orient, size, fitsBed, minField, tube, translate, RX180, AXIS_UP_X, type Mesh, type Rot } from '../mesh'
import {
  cleanOpts, derive, bladeField, insertField, lomoField, finField, guardField, gripField, ojoField, triField, triggerField, ceramicField, capsuleField,
  bladeTop, OjoH, type Dims, type ArdidOpts, type Side,
} from './model'

export type Role = 'hoja' | 'filo' | 'lomo' | 'aleta' | 'guarda' | 'ceramica' | 'ojo' | 'triangulo' | 'gatillo' | 'mango' | 'capsula' | 'varilla' | 'tornillos' | 'fibra' | 'borla' | 'electronica'
export type Meta = { key: string; name: string; group: Role; side: Side | null; rot: Rot; explode: [number, number, number]; print: { file: string; count: number } | null; note: string; onlyLit?: boolean }
// plate: la bandeja de impresión (varias piezas chicas acomodadas en la cama, o la pieza en su posición de impresión)
export type Built1 = { mesh: Mesh; raw: Mesh | null; plate?: Mesh | null }
export type Part = Meta & { mesh: Mesh; raw: Mesh | null; plate: Mesh | null; field: Fn3 | null; dropped: number; printMm?: [number, number, number] }
export type Spec = Meta & { field: () => Fn3 | null; build: () => Built1; cost: number }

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
// rotación en el plano (alrededor de z) y traslado
function place2D(m: Mesh, ang: number, dx: number, dy: number, dz = 0): Mesh {
  const P = new Float32Array(m.positions.length), c = Math.cos(ang), s = Math.sin(ang), Q = m.positions
  for (let i = 0; i < P.length; i += 3) { P[i] = c * Q[i] - s * Q[i + 1] + dx; P[i + 1] = s * Q[i] + c * Q[i + 1] + dy; P[i + 2] = Q[i + 2] + dz }
  return { positions: P, indices: m.indices }
}
const bbox = (m: Mesh) => {
  const P = m.positions, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[i + a]); mx[a] = Math.max(mx[a], P[i + a]) }
  return { mn, mx }
}
// bandeja: piezas planas acomodadas en filas dentro de la cama (cada una con su piso en z = 0)
function tray(ms: Mesh[], bed: number): Mesh {
  const gap = 4, out: Mesh[] = []
  let x = 0, y = 0, rowH = 0
  for (const m of ms) {
    const b = bbox(m), w = b.mx[0] - b.mn[0], hh = b.mx[1] - b.mn[1]
    if (x > 0 && x + w > bed - 10) { x = 0; y += rowH + gap; rowH = 0 }
    out.push(translate(m, x - b.mn[0], y - b.mn[1], -b.mn[2]))
    x += w + gap; rowH = Math.max(rowH, hh)
  }
  return merge(out)
}

export function specs(optsIn: Partial<ArdidOpts>): { D: Dims; list: Spec[] } {
  const o = cleanOpts(optsIn), D = derive(o), h = D.h, pad = 3 * h
  const exp = o.quality === 'exportar', tol = exp ? 0.02 : 0.05
  const list: Spec[] = []
  const half = (f: Fn3, x0: number, y0: number, x1: number, y1: number, zTop: number) => dcMesh(f, [x0 - pad, y0 - pad, -2.5 * h], [x1 + pad, y1 + pad, zTop + pad], h)
  const fin = (raw: Mesh, side: Side | null) => { const s = simplify(raw, tol); return side === 'B' ? { mesh: mirrorZ(s), raw: mirrorZ(raw) } : { mesh: s, raw } }
  const file = (s: string) => `ardid-${s}.stl`
  const world = (fu: Fn3, side: Side | null) => (side === 'B' ? flipZ(fu) : fu)
  const yMax = D.yc(D.L) + D.W / 2 + 2, yMin = -D.W / 2 - 2

  // ---- hoja: láminas A y B
  for (const side of ['A', 'B'] as Side[]) {
    const b = side === 'A' ? D.bA : D.bB, n = b.length - 1
    for (let k = 0; k < n; k++) {
      const key = `hoja-${side}${k + 1}`, x0 = k === 0 ? D.xT0 - 1 : b[k] - 4, x1 = k === n - 1 ? D.L + 1 : b[k + 1] + D.Dd + 1
      list.push({
        key, name: `Hoja ${side}${k + 1}${k === 0 ? ' (espiga)' : k === n - 1 ? ' (punta)' : ''}`, group: 'hoja', side,
        rot: side === 'A' ? null : RX180, explode: [0.12 * k, 0, side === 'A' ? 0.7 : -0.7], print: { file: file(key), count: 1 },
        note: `lámina ${side}, cara de corte sobre la cama (las marcas grabadas quedan arriba)${k < n - 1 ? '; cola de milano adelante' : ''}${k > 0 ? '; mortaja atrás' : ''}`,
        cost: (x1 - x0) * 3, field: () => world(bladeField(D, side, k, exp), side),
        build: () => fin(half(bladeField(D, side, k, exp), x0, yMin, x1, x1 > 0 ? yMax : D.W / 2 + 1, D.Th), side),
      })
    }
  }
  // ---- filo de luz (el hamon) y lomo de luz
  for (let j = 0; j < D.nI; j++) {
    const key = `filo-${j + 1}`, x0 = j === 0 ? D.xI0 - 1 : D.iCuts[j - 1] - 1, x1 = j === D.nI - 1 ? D.xI1 + 1 : D.iCuts[j] + 1
    list.push({
      key, name: `Filo de luz ${j + 1} de ${D.nI}`, group: 'filo', side: null, rot: null, explode: [0, -0.45, 0], print: { file: file(key), count: 1 },
      note: 'plano sobre la cama, en PETG translúcido del color de la luz; su borde ondulado es el hamon. La lengüeta entra en la ranura entre las láminas',
      cost: (x1 - x0) * 0.5, field: () => insertField(D, j),
      build: () => { const raw = dcMesh(insertField(D, j), [x0 - pad, D.insert.by0 - pad, -D.ti - pad], [x1 + pad, D.insert.by1 + pad, D.ti + pad], h); return { mesh: simplify(raw, tol), raw } },
    })
  }
  for (let j = 0; j < D.nL; j++) {
    const key = `lomo-${j + 1}`, x0 = j === 0 ? D.xL0 - 1 : D.lCuts[j - 1] - 1, x1 = j === D.nL - 1 ? D.xL1 + 1 : D.lCuts[j] + 1
    list.push({
      key, name: `Lomo de luz ${j + 1} de ${D.nL}`, group: 'lomo', side: null, rot: null, explode: [0, 0.5, 0], print: { file: file(key), count: 1 },
      note: 'plano sobre la cama, en PETG translúcido; asoma 2,2 mm entre las aletas y lo enciende la fibra que corre debajo',
      cost: (x1 - x0) * 0.4, field: () => lomoField(D, j),
      build: () => { const raw = dcMesh(lomoField(D, j), [x0 - pad, D.lomo.by0 - pad, -D.ti - pad], [x1 + pad, D.lomo.by1 + pad, D.ti + pad], h); return { mesh: simplify(raw, tol), raw } },
    })
  }
  // ---- aletas: cada una se malla aparte; en la vista van en su lugar, para imprimir van todas en una bandeja
  list.push({
    key: 'aletas', name: `Aletas del lomo (${D.fins.length}, de mayor a menor)`, group: 'aleta', side: null, rot: null, explode: [0, 1.1, 0], print: { file: file('aletas'), count: 1 },
    note: `una bandeja con las ${D.fins.length} aletas, de cara sobre la cama, en negro; cada una monta sobre el lomo de luz por su muesca y se pega al lomo`,
    cost: 360, field: () => { const fs = D.fins.map((_, k) => finField(D, k)); return (x, y, z) => { let m = 1e9; for (const f of fs) m = Math.min(m, f(x, y, z)); return m } },
    build: () => {
      const raws: Mesh[] = [], meshes: Mesh[] = [], flat: Mesh[] = []
      D.fins.forEach((F, k) => {
        const b = F.poly
        const raw = dcMesh(finField(D, k), [b.bx0 - pad, b.by0 - pad, -D.Tp - pad], [b.bx1 + pad, b.by1 + pad, D.Tp + pad], h)
        const m = simplify(raw, tol)
        raws.push(raw); meshes.push(m); flat.push(m)
      })
      return { mesh: merge(meshes), raw: merge(raws), plate: tray(flat, o.maxPieza) }
    },
  })
  // ---- guarda: mitad A con cabezas, mitad B con tuercas (cara de afuera sobre la cama)
  const gx0 = D.xBs0 - 2, gx1 = 4, gy0 = D.yCb - 30, gy1 = D.yg + D.Rg + 30
  for (const side of ['A', 'B'] as Side[]) {
    const key = `guarda-${side}`
    list.push({
      key, name: `Guarda, mitad ${side}`, group: 'guarda', side, rot: side === 'A' ? RX180 : null, explode: [-0.25, 0, side === 'A' ? 1.5 : -1.5], print: { file: file(key), count: 1 },
      note: `cara de afuera sobre la cama (los asientos del ojo y la cerámica abajo; la cavidad de la raíz arriba, sin puentes largos); ${side === 'A' ? 'cabezas' : 'tuercas'} de 4 tornillos M3; ranura del gatillo y alojamiento del pulsador`,
      cost: 900, field: () => world(guardField(D, side === 'B'), side),
      build: () => fin(half(guardField(D, side === 'B'), gx0, gy0, gx1, gy1, 15.5), side),
    })
  }
  for (let i = 0; i < 2; i++) for (const side of ['A', 'B'] as Side[]) {
    const key = `ceramica-${i + 1}${side}`, P = D.ceramics[i]
    const place = (m: Mesh) => { const t = translate(m, 0, 0, D.Gz - D.PR); return side === 'A' ? t : mirrorZ(t) }
    list.push({
      key, name: `Cerámica ${i + 1}${side}`, group: 'ceramica', side, rot: side === 'A' ? null : RX180, explode: [-0.25, 0, side === 'A' ? 2.3 : -2.3], print: { file: file(key), count: 1 },
      note: `plana sobre la cama, en blanco; se pega en su asiento de la cara ${side} del disco`,
      cost: 30, field: () => { const f0 = ceramicField(D, i); return world((x, y, z) => f0(x, y, z - (D.Gz - D.PR)), side) },
      build: () => { const raw = dcMesh(ceramicField(D, i), [P.bx0 - pad, P.by0 - pad, -2.5 * h], [P.bx1 + pad, P.by1 + pad, D.PT + pad], h); return { mesh: place(simplify(raw, tol)), raw: place(raw) } },
    })
  }
  for (const side of ['A', 'B'] as Side[]) {
    const key = `ojo-${side}`, place = (m: Mesh) => { const t = translate(m, D.xg, D.yg, D.Gz - D.eyeSeat); return side === 'A' ? t : mirrorZ(t) }
    list.push({
      key, name: 'Ojo', group: 'ojo', side, rot: null, explode: [-0.25, 0, side === 'A' ? 2.8 : -2.8], print: side === 'A' ? { file: file('ojo'), count: 2 } : null,
      note: 'plano sobre la cama, en PETG translúcido; entra a presión en el centro del disco (holgura de presión) y lo enciende un LED en la cámara de atrás',
      cost: 20, field: () => { const f0 = ojoField(D); return world((x, y, z) => f0(x - D.xg, y - D.yg, z - (D.Gz - D.eyeSeat)), side) },
      build: () => { const raw = dcMesh(ojoField(D), [-D.Re - pad, -D.Re - pad, -2.5 * h], [D.Re + pad, D.Re + pad, OjoH + 1.6 + pad], h); return { mesh: place(simplify(raw, tol)), raw: place(raw) } },
    })
  }
  // ---- triángulos: el mismo archivo tres veces, en arco alrededor del ojo, sobre pasadores de filamento
  const triPose = D.tri.angles.map((a) => { const r = (a * Math.PI) / 180; return { ang: r - Math.PI / 2, x: D.xg + D.tri.Rt * Math.cos(r), y: D.yg + D.tri.Rt * Math.sin(r) } })
  list.push({
    key: 'triangulos', name: 'Triángulos (3)', group: 'triangulo', side: null, rot: null, explode: [-0.3, 0.9, 0], print: { file: file('triangulo'), count: 3 },
    note: `planos sobre la cama, en blanco; cada uno va sobre un trozo de filamento de 1,75 mm de ${Math.round(D.tri.depth + (D.tri.Rt - 3.6 - D.Rg) + 4.5)} mm de largo, clavado en el borde del disco: parecen flotar`,
    cost: 20, field: () => { const f0 = triField(D); return (x, y, z) => { let m = 1e9; for (const p of triPose) { const c = Math.cos(-p.ang), s = Math.sin(-p.ang), dx = x - p.x, dy = y - p.y; m = Math.min(m, f0(c * dx - s * dy, s * dx + c * dy + 3.6, z)) } return m } },
    build: () => {
      const s = D.tri.side, raw0 = dcMesh(triField(D), [-s / 2 - pad, -pad, -D.tri.half - pad], [s / 2 + pad, s + pad, D.tri.half + pad], h)
      const m0 = simplify(raw0, tol)
      const put = (m: Mesh) => merge(triPose.map((p) => place2D(translate(m, 0, -3.6, 0), p.ang, p.x, p.y)))
      return { mesh: put(m0), raw: put(raw0), plate: translate(m0, 0, 0, D.tri.half) }
    },
  })
  list.push({
    key: 'gatillo', name: 'Gatillo', group: 'gatillo', side: null, rot: null, explode: [-0.2, -0.9, 0], print: { file: file('gatillo'), count: 1 },
    note: 'plano sobre la cama; gira sobre un tornillo M3 × 20 que atraviesa la guarda y, al apretarlo, su cola aprieta el pulsador con enclavamiento: enciende y apaga la espada',
    cost: 30, field: () => triggerField(D),
    build: () => { const t = D.trigger; const raw = dcMesh(triggerField(D), [t.bx0 - pad, t.by0 - pad, -D.trigZ - pad], [t.bx1 + pad, t.by1 + pad, D.trigZ + pad], h); return { mesh: simplify(raw, tol), raw } },
  })
  // ---- mango
  for (const side of ['A', 'B'] as Side[]) {
    const key = `mango-${side}`
    list.push({
      key, name: `Mango, mitad ${side}`, group: 'mango', side, rot: side === 'A' ? null : RX180, explode: [-0.8, 0, side === 'A' ? 0.8 : -0.8],
      print: { file: file(key), count: 1 }, note: `cara de corte sobre la cama; adentro: espiga, bahía de la 18650, módulo de carga, cápsula de luz, canal de cables; ${side === 'A' ? 'cabezas' : 'tuercas'} de 3 tornillos M3. Los rombos se pintan del color de la luz`,
      cost: 800, field: () => world(gripField(D, side === 'B'), side),
      build: () => fin(half(gripField(D, side === 'B'), D.xG1 - 2, -28, D.xG0 + 1, 22, 18), side),
    })
  }
  list.push({
    key: 'capsula', name: 'Cápsula de luz del pomo', group: 'capsula', side: null, rot: AXIS_UP_X, explode: [-1.4, 0, 0], print: { file: file('capsula'), count: 1 },
    note: 'de pie, en PETG translúcido; va entre las dos mitades del pomo con un LED de 5 mm adentro: se ve por las dos ventanas', cost: 20,
    field: () => capsuleField(D),
    build: () => { const raw = dcMesh(capsuleField(D), [D.xG1 + 18, -8, -8], [D.xG1 + 36, 8, 8], h); return { mesh: simplify(raw, tol), raw } },
  })
  // ---- piezas que no se imprimen
  list.push({
    key: 'varilla', name: 'Varilla de 4 mm (carbono)', group: 'varilla', side: null, rot: null, explode: [0, 0, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => ({ mesh: tube([[D.rodA[0], D.rodA[1], 0], [D.rodB[0], D.rodB[1], 0]], 2, 10), raw: null }),
  })
  list.push({
    key: 'fibra', name: 'Fibra óptica de brillo lateral de 3 mm', group: 'fibra', side: null, rot: null, explode: [0, 0, 0], print: null, note: '', cost: 4, field: () => null, onlyLit: true,
    build: () => ({ mesh: tube(Array.from({ length: D.fiber.n }, (_, i) => [D.fiber.x[i], D.fiber.y[i], 0] as [number, number, number]), 1.5, 10), raw: null }),
  })
  list.push({
    key: 'tornillos', name: 'Tornillos M3 y tuercas', group: 'tornillos', side: null, rot: null, explode: [-0.2, 0, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => {
      const ms: Mesh[] = []
      for (const [x, y] of D.guardScrews) { const top = Math.hypot(x - D.xg, y - D.yg) < D.Rg ? D.Gz : D.Cz; ms.push(tube([[x, y, top - 3.2], [x, y, top - 0.4]], 2.75, 16)); ms.push(tube([[x, y, -top + 2.6], [x, y, -top + 0.4]], 3.1, 6)) }
      ms.push(tube([[D.pivot[0], D.pivot[1], D.Cz - 0.3], [D.pivot[0], D.pivot[1], D.Cz + 1.4]], 2.75, 16))
      for (const [x, y] of D.gripScrews) { ms.push(tube([[x, y, D.bG - 4.2], [x, y, D.bG - 1.0]], 2.75, 16)); ms.push(tube([[x, y, -D.bG + 3.8], [x, y, -D.bG + 1.0]], 3.1, 6)) }
      return { mesh: merge(ms), raw: null }
    },
  })
  list.push({
    key: 'borla', name: 'Cordón trenzado (borla)', group: 'borla', side: null, rot: null, explode: [-1.4, -0.2, 0], print: null, note: '', cost: 4, field: () => null,
    build: () => {
      const x0 = D.xG1 + 12, y0 = -21.5
      const pts: [number, number, number][] = Array.from({ length: 20 }, (_, i) => { const t = i / 19; return [x0 - 4 * Math.sin(2.4 * t), y0 - 6 - 62 * t, 3 * Math.sin(5 * t)] })
      return { mesh: merge([tube(pts, 1.8, 8), tube([[x0 - 3, y0 - 34, -3.5], [x0 - 3, y0 - 34, 3.5]], 4.2, 12), tube([[x0 - 1, y0 - 1, -3], [x0 - 1, y0 - 1, 3]], 3.2, 10)]), raw: null }
    },
  })
  list.push({
    key: 'electronica', name: '18650, módulo de carga, pulsador, tira LED y LED del ojo', group: 'electronica', side: null, rot: null, explode: [0, -0.3, 0], print: null, note: '', cost: 4, onlyLit: true, field: () => null,
    build: () => {
      const ms: Mesh[] = [tube([[D.xB1 - 3, 0, 0], [D.xB1 - 68, 0, 0]], 9.25, 20), box(D.xG1 + 10, 0, 0, 17, 17, 4), box(D.sw.x, D.sw.y, 0, 8, 8, 8.6), tube([[D.xg, D.yg, -4], [D.xg, D.yg, 4]], 2.5, 12)]
      const strip: [number, number, number][] = []
      for (let x = -D.Lc + 10; x < D.chEnd - 3; x += 8) strip.push([x, D.yEdge(Math.max(0, x)) + D.wMax + D.tg + 4.5, 0])
      ms.push(tube(strip, 1.1, 6))
      return { mesh: merge(ms), raw: null }
    },
  })
  return { D, list }
}

const metaOf = (s: Spec): Meta => ({ key: s.key, name: s.name, group: s.group, side: s.side, rot: s.rot, explode: s.explode, print: s.print, note: s.note, onlyLit: s.onlyLit })
export const makePart = (s: Spec): Part => { dcLog.dropped = 0; const r = s.build(); return { ...metaOf(s), mesh: r.mesh, raw: r.raw, plate: r.plate ?? null, field: s.field(), dropped: dcLog.dropped } }
// medidas de impresión: la bandeja si la hay; si no, la pieza girada a su posición de impresión
export const printSize = (p: { mesh: Mesh; plate: Mesh | null; rot: Rot }) => size(p.plate ? orient(p.plate, null) : orient(p.mesh, p.rot))
export type Built = { opts: ArdidOpts; D: Dims; parts: Part[]; ms: number }
export function rebuild(optsIn: Partial<ArdidOpts>, meshes: Record<string, { mesh: Mesh; raw: Mesh | null; dropped?: number; printMm?: [number, number, number] }>): Built {
  const { D, list } = specs(optsIn)
  const parts = list.filter((s) => meshes[s.key]).map((s) => { const m = meshes[s.key]; return { ...metaOf(s), mesh: m.mesh, raw: m.raw, plate: null, field: s.field(), dropped: m.dropped ?? 0, printMm: m.printMm } })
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
  paredes: { key: string; minMm: number }[]
  balance: Balance
}
const r2 = (v: number) => Math.round(v * 100) / 100
const LOOSE_MM3 = 0.5
const DENS = { pla: 1.24, petgcf: 1.3 } as const
const FILL: Partial<Record<Role, number>> = { hoja: 0.62, filo: 1, lomo: 1, aleta: 0.8, guarda: 0.5, ceramica: 1, ojo: 1, triangulo: 1, gatillo: 0.9, mango: 0.45, capsula: 1 }
export const PARED_MIN = 0.9
// zonas que el chequeo de paredes no mira: lo que es fino a propósito (filo, punta, contrafilo, garras),
// los grabados (sus «paredes» son de medio milímetro de alto) y el plano de unión de las mitades
export function ignorarPared(D: Dims) {
  return {
    hoja: (x: number, y: number, z: number) => D.outline.d(x, y, 6) > -3.2 || Math.min(D.decoA.d(x, y, 3), D.decoB.d(x, y, 3), D.fuller.d(x, y, 4) - 1.6) < 1.4 || Math.abs(z) < 0.7,
    guarda: (x: number, y: number, z: number) => (D.claws.d(x, y, 4) < 0.5 && Math.hypot(x - D.xg, y - D.yg) > D.Rg - 0.5 && D.collar.d(x, y, 4) > -0.5) || Math.min(D.collarDeco.d(x, y, 3), D.eyeDeco.d(x, y, 3)) < 1.4 || Math.abs(z) < 0.3,
    mango: (x: number, y: number, z: number) => Math.abs(z) < 0.3 || (x > D.xP && x < D.xG0 && Math.abs(y) < 12 && Math.abs(z) > D.bG - 2.5),   // rombos y pantalla: grabado
  }
}

export function verify(b: Built): Verification {
  const { D, opts } = b, c = D.c, checks: Check[] = [], clearances: Verification['clearances'] = []
  const get = (k: string) => b.parts.find((p) => p.key === k)
  const printed = b.parts.filter((p) => p.print)
  const partsOut = printed.map((p) => {
    const st = meshStats(p.mesh), sz = p.printMm ?? printSize(p)
    return { key: p.key, triangles: st.triangles, closed: st.closed && st.volume > 0, volumeCm3: st.volume / 1000, printMm: sz.map((v) => Math.round(v * 10) / 10) as [number, number, number], fits: fitsBed(sz, opts.maxPieza) }
  })
  const open = partsOut.filter((p) => !p.closed)
  checks.push({ name: 'Mallas cerradas y con volumen', ok: open.length === 0, detail: open.length ? `abiertas: ${open.map((p) => p.key).join(', ')}` : `${partsOut.length} archivos, todas las mallas cerradas` })
  const big = partsOut.filter((p) => !p.fits)
  checks.push({ name: `Caben en una cama de ${opts.maxPieza} mm`, ok: big.length === 0, detail: big.length ? `no caben: ${big.map((p) => `${p.key} ${p.printMm[0]}×${p.printMm[1]}`).join(', ')}` : `la mayor mide ${Math.max(...partsOut.map((p) => Math.max(p.printMm[0], p.printMm[1])))} mm` })
  const loose = printed.filter((p) => p.dropped > LOOSE_MM3)
  checks.push({ name: 'Ninguna parte quedó suelta al mallar', ok: loose.length === 0, detail: loose.length ? `sueltas: ${loose.map((p) => `${p.key} ${p.dropped.toFixed(1)} mm³`).join(', ')}` : 'cada pieza es un solo cuerpo conexo (las aletas y los triángulos, cada uno el suyo)' })

  const tol = Math.round(0.18 * D.h * 100) / 100, mg = ` · margen de malla ±${tol.toFixed(2)}`
  const okGap = (v: number, want = c) => v >= want - tol
  const clear = (label: string, v: number, want: number) => { clearances.push({ name: label, minMm: r2(v), wantMm: want }); return v }
  const F = (k: string) => get(k)?.field as Fn3, R = (k: string) => get(k)?.raw as Mesh
  // cada punto consulta solo las láminas cuyo largo lo alcanza (a más de 12 mm, su campo no decide ningún encaje)
  const blades = b.parts.filter((p) => p.group === 'hoja').map((p) => { const P = (p.raw ?? p.mesh).positions; let x0 = Infinity, x1 = -Infinity; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]) } return { f: p.field as Fn3, x0: x0 - 12, x1: x1 + 12 } })
  const bladeMin = (x: number, y: number, z: number) => { let m = 1e9; for (const q of blades) if (x >= q.x0 && x <= q.x1) m = Math.min(m, q.f(x, y, z)); return m }
  const guardMin = (x: number, y: number, z: number) => Math.min(F('guarda-A')(x, y, z), F('guarda-B')(x, y, z))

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
  // y cada mortaja queda lejos de los canales (medido en el plano, sobre el contorno de la mortaja: no depende
  // de la resolución de la malla). La varilla sí la cruza a propósito: alinea los tramos.
  let dw = Infinity
  for (const j of [...D.bA.slice(1, -1), ...D.bB.slice(1, -1)]) {
    const P = D.tabsAt(j)[0]
    for (let i = 0; i < P.n; i++) {
      const ax = P.x[i], ay = P.y[i], bx = P.x[(i + 1) % P.n], by = P.y[(i + 1) % P.n], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25))
      for (let q = 0; q < m; q++) {
        const x = ax + ((bx - ax) * q) / m, y = ay + ((by - ay) * q) / m
        dw = Math.min(dw, D.chan.d(x, y, 8) - c, D.fiber.d(x, y, 8) - D.rf - c, D.lomoSlot.d(x, y, 8) - 2 * c, D.insert.d(x, y, 8) - 2 * c, D.slotWin.d(x, y, 8) - c, D.riser.d(x, y, 8) - c)
      }
    }
  }
  if (nj) checks.push({ name: 'Las mortajas quedan lejos de los canales', ok: dw >= PARED_MIN, detail: `pared mínima entre una mortaja y el canal del LED, la fibra o el lomo de luz: ${dw.toFixed(2)} mm (se pide ${PARED_MIN} mm)` })
  // filo de luz y lomo de luz en sus ranuras; aletas sobre el lomo
  let fi = Infinity, lo = Infinity
  for (const p of b.parts.filter((q) => q.group === 'filo')) fi = Math.min(fi, minField(p.raw as Mesh, () => true, bladeMin))
  for (const p of b.parts.filter((q) => q.group === 'lomo')) lo = Math.min(lo, minField(p.raw as Mesh, () => true, bladeMin))
  clear('filo de luz ↔ ranura', fi, c); clear('lomo de luz ↔ ranura', lo, c)
  checks.push({ name: 'El filo de luz (el hamon) entra en su ranura', ok: okGap(fi), detail: `holgura mínima ${fi.toFixed(2)} mm (se pide ${c} mm${mg}); ${D.nI} tramos; el borde ondulado va de ${D.wMin} a ${D.wMax} mm sobre el filo` })
  const al = get('aletas')
  let fb = Infinity, fl = Infinity, seat = Infinity
  if (al?.raw && al.field) {
    fb = minField(al.raw, () => true, bladeMin)
    const lomoF = b.parts.filter((q) => q.group === 'lomo').map((q) => q.field as Fn3)
    // las paredes de la muesca (desde 0,3 mm sobre la base: en la base la aleta apoya en la hoja, y la esquina
    // donde se juntan es un canto que el mallado deja una fracción de grilla adentro)
    fl = minField(al.raw, (x, y) => y - D.ySpine(x) > 0.3, (x, y, z) => Math.min(...lomoF.map((f) => f(x, y, z))))
    // cada aleta apoya en el lomo: el punto más bajo de su base toca la hoja
    seat = 0
    for (const F0 of D.fins) { let m = Infinity; for (let s = 0.15; s < 0.85; s += 0.1) { const x = F0.x0 + s * (F0.x1 - F0.x0); m = Math.min(m, Math.abs(bladeMin(x, D.ySpine(x) + 0.05, D.Th - 1.6))) } seat = Math.max(seat, m) }
  }
  clear('aletas ↔ lomo de luz', fl, c)
  checks.push({ name: 'El lomo de luz entra en su ranura y en la muesca de las aletas', ok: okGap(lo) && okGap(fl), detail: `ranura ${lo.toFixed(2)} mm, muesca de las aletas ${fl.toFixed(2)} mm (se pide ${c} mm${mg}); asoma ${D.eS} mm en los ${D.fins.length - 1} huecos` })
  checks.push({ name: 'Las aletas asientan en el lomo sin chocar con la hoja', ok: fb >= -tol && seat <= 0.3 + tol, detail: `${D.fins.length} aletas de ${Math.round(D.fins[0].x1 - D.fins[0].x0)} a ${Math.round(D.fins[D.fins.length - 1].x1 - D.fins[D.fins.length - 1].x0)} mm; interferencia mínima ${Math.max(0, -fb).toFixed(2)} mm, separación al apoyo ${seat.toFixed(2)} mm` })
  // raíz y espiga en la guarda; mango en el buje; espiga en el mango
  let rg = Infinity, tg = Infinity, gb = Infinity
  for (const s of ['A', 'B'] as Side[]) {
    rg = Math.min(rg, minField(R(`hoja-${s}1`), (x) => x < 1.5, guardMin))
    if (get(`hoja-${s}2`)) rg = Math.min(rg, minField(R(`hoja-${s}2`), (x) => x < 1.5, guardMin))
    tg = Math.min(tg, minField(R(`hoja-${s}1`), (x) => x < D.xG0 - 0.5, (x, y, z) => Math.min(F('mango-A')(x, y, z), F('mango-B')(x, y, z))))
    gb = Math.min(gb, minField(R(`mango-${s}`), (x) => x > D.xBs0 - 1, guardMin))
  }
  clear('raíz ↔ guarda', rg, c); clear('espiga ↔ mango', tg, c); clear('mango ↔ buje', gb, c)
  checks.push({ name: 'La raíz y la espiga calzan en la guarda y el mango', ok: okGap(rg) && okGap(tg) && okGap(gb), detail: `raíz ↔ guarda ${rg.toFixed(2)} mm, espiga ↔ mango ${tg.toFixed(2)} mm, mango ↔ buje ${gb.toFixed(2)} mm (se pide ${c} mm${mg})` })
  // ojo a presión
  const ol = minField(R('ojo-A'), (_x, _y, z) => z > D.Gz - D.eyeSeat + 0.3 && z < D.Gz - 0.2, F('guarda-A')), of = minField(R('ojo-A'), () => true, F('guarda-A'))
  clear('ojo ↔ asiento (presión)', ol, D.cP)
  checks.push({ name: 'El ojo entra a presión en su asiento', ok: ol >= D.cP - tol && of >= -tol, detail: `holgura lateral ${ol.toFixed(2)} mm (se pide ${D.cP} mm${mg}); apoya en el reborde sobre la cámara del LED` })
  // cerámica
  let ce = Infinity
  for (const p of b.parts.filter((q) => q.group === 'ceramica')) ce = Math.min(ce, minField(p.raw as Mesh, (_x, _y, z) => Math.abs(z) > D.Gz - D.PR + 0.3, F(`guarda-${p.side}`)))
  clear('cerámica ↔ asientos', ce, c)
  checks.push({ name: 'La cerámica entra en sus asientos', ok: okGap(ce), detail: `holgura lateral mínima ${ce.toFixed(2)} mm (se pide ${c} mm${mg})` })
  // gatillo
  const gt = minField(R('gatillo'), () => true, guardMin)
  clear('gatillo ↔ ranura', gt, c)
  checks.push({ name: 'El gatillo cabe en su ranura y gira sobre su tornillo', ok: okGap(gt), detail: `holgura mínima ${gt.toFixed(2)} mm (se pide ${c} mm${mg}); eje: tornillo M3 en un agujero de Ø${(2 * (1.5 + D.cF + 0.15)).toFixed(1)} mm` })
  // triángulos: no tocan la guarda (flotan) y sus pasadores coinciden con los agujeros del disco
  const tf = minField(R('triangulos'), () => true, guardMin)
  let pinErr = 0
  for (const a of D.tri.angles) {
    const r = (a * Math.PI) / 180
    for (const rad of [D.Rg - D.tri.depth + 1, D.Rg - 1]) pinErr = Math.max(pinErr, guardMin(D.xg + rad * Math.cos(r), D.yg + rad * Math.sin(r), 0) < 0 ? 1 : 0)
    pinErr = Math.max(pinErr, (F('triangulos') as Fn3)(D.xg + (D.tri.Rt - 3.6 + 2) * Math.cos(r), D.yg + (D.tri.Rt - 3.6 + 2) * Math.sin(r), 0) < 0 ? 1 : 0)
  }
  checks.push({ name: 'Los triángulos flotan sobre sus pasadores', ok: tf > 2 && pinErr === 0, detail: `quedan a ${tf.toFixed(1)} mm del disco; los agujeros del disco y de cada triángulo están en el mismo eje (filamento de 1,75 mm)` })
  // fibra: canal libre y a la vista en la ventana
  let fbm = Infinity
  for (let i = 1; i < D.fiber.n; i++) {
    const ax = D.fiber.x[i - 1], ay = D.fiber.y[i - 1], bx = D.fiber.x[i], by = D.fiber.y[i], L = Math.hypot(bx - ax, by - ay)
    for (let s = 0; s <= L; s += 2) { const x = ax + ((bx - ax) * s) / L, y = ay + ((by - ay) * s) / L; for (let a = 0; a < 8; a++) { const th = (2 * Math.PI * a) / 8; fbm = Math.min(fbm, bladeMin(x, y + 1.5 * Math.cos(th), 1.5 * Math.sin(th))) } }
  }
  checks.push({ name: 'El canal de la fibra pasa libre de punta a punta', ok: fbm >= D.rf - 1.5 - tol, detail: `fibra de Ø3 mm por ${Math.round(D.xL1 - 6 + D.Lc - 7)} mm; holgura mínima ${fbm.toFixed(2)} mm; se ve por una ventana de ${D.xS1 - D.xS0} mm junto al cuello` })
  // canal del LED
  let ch = Infinity, wall = Infinity
  for (let x = 6; x < D.chEnd - 2; x += 3) {
    const y = D.yEdge(x) + D.wMax + D.tg + 4.5
    for (const z of [0, 0.9, -0.9]) ch = Math.min(ch, bladeMin(x, y, z))
    wall = Math.min(wall, D.wallOver(x))
  }
  checks.push({ name: 'El canal de la luz está libre y cubierto', ok: ch > 0.3 - tol && wall >= 1.2 - tol, detail: `${Math.round(D.chEnd + D.Lc - 8)} mm para una tira LED lateral de 8 × 2,2 mm; holgura mínima ${ch.toFixed(2)} mm; pared encima de al menos ${wall.toFixed(1)} mm` })
  // varilla
  let rod = Infinity
  const len = Math.hypot(D.rodB[0] - D.rodA[0], D.rodB[1] - D.rodA[1])
  for (let s = 2; s < len - 2; s += 2.5) {
    const x = D.rodA[0] + ((D.rodB[0] - D.rodA[0]) * s) / len, y = D.rodA[1] + ((D.rodB[1] - D.rodA[1]) * s) / len
    for (let a = 0; a < 8; a++) { const th = (2 * Math.PI * a) / 8; rod = Math.min(rod, bladeMin(x, y + 2 * Math.cos(th), 2 * Math.sin(th))) }
  }
  // los cables no cruzan la varilla (van por la espiga y suben a la fibra, al ojo y al canal del LED antes de que ella empiece)
  let wr = Infinity
  for (const w of [D.wire, D.wire2, D.wireUp]) for (let i = 0; i < w.n; i++) wr = Math.min(wr, D.rod.d(w.x[i], w.y[i], 20))
  for (const w of [D.wire, D.wire2, D.wireUp]) for (let i = 1; i < w.n; i++) for (let s = 0; s <= 1; s += 0.05) wr = Math.min(wr, D.rod.d(w.x[i - 1] + (w.x[i] - w.x[i - 1]) * s, w.y[i - 1] + (w.y[i] - w.y[i - 1]) * s, 20))
  const wrOk = wr >= D.rr + 1.6 + c + 1.0
  checks.push({ name: 'El canal de la varilla pasa libre (y no se ve por la ventana)', ok: D.rodOk && rod >= D.rr - 2 - tol && wrOk, detail: `Ø4 mm × ${Math.round(len)} mm, del cuello hasta ${Math.round(D.rodB[0])} mm; holgura mínima ${rod.toFixed(2)} mm; los cables pasan a ${(wr - D.rr - 1.6 - c).toFixed(1)} mm de su canal${D.rodOk ? '' : '; NO ENCONTRÉ UN LUGAR PARA LA VARILLA'}` })
  // tornillos de la guarda
  let sc = Infinity
  for (const [sx, sy] of D.guardScrews) {
    const top = Math.hypot(sx - D.xg, sy - D.yg) < D.Rg ? D.Gz : D.Cz
    for (let z = -top + 0.5; z < top - 0.5; z += 0.7) for (let a = 0; a < 6; a++) {
      const th = (2 * Math.PI * a) / 6, x = sx + 1.5 * Math.cos(th), y = sy + 1.5 * Math.sin(th)
      sc = Math.min(sc, bladeMin(x, y, z), guardMin(x, y, z))
    }
  }
  checks.push({ name: 'Los 4 tornillos de la guarda pasan', ok: sc >= 0.1 - tol, detail: `M3 × 16–20; dos atraviesan la raíz de la hoja; holgura mínima ${sc.toFixed(2)} mm` })
  // paredes finas (nuevo): láminas sin el filo, la punta ni el contrafilo; guarda sin las garras; mango
  const paredes: Verification['paredes'] = []
  const ign = ignorarPared(D)
  const samp = opts.quality === 'exportar' ? 900 : 320
  for (const p of printed) {
    if (!p.raw || !p.field || !['hoja', 'guarda', 'mango'].includes(p.group)) continue
    const r = paredMinima(p.raw, p.field, { muestras: samp, limite: PARED_MIN, ignorar: ign[p.group as 'hoja' | 'guarda' | 'mango'] })
    paredes.push({ key: p.key, minMm: r2(r.minMm) })
  }
  const pmin = paredes.reduce((m, p) => Math.min(m, p.minMm), Infinity), pworst = paredes.find((p) => p.minMm === pmin)
  checks.push({ name: `Ninguna pared de menos de ${PARED_MIN} mm`, ok: pmin >= PARED_MIN - tol, detail: `pared más fina ${pmin.toFixed(2)} mm (${pworst?.key ?? '—'}); se miden por rayos desde la superficie, sin el filo, la punta ni las garras` })
  // filo romo
  const tipT = 2 * bladeTop(D, D.L - 3, D.yEdge(D.L - 3) + 0.3)
  checks.push({ name: 'Filo romo (pieza de exhibición)', ok: tipT >= 1.0, detail: `el filo de luz mide ${(2 * D.ti).toFixed(1)} mm de espesor; la aguja, ${tipT.toFixed(1)} mm` })

  // balance: desde la cara del cuello (x = 0); la mano, 45 mm dentro del mango
  const dens = DENS[opts.material], S = cero()
  for (const p of b.parts) { if (!p.print || !FILL[p.group]) continue; sumaMalla(S, momentosMalla(p.mesh), (dens / 1000) * (FILL[p.group] as number) * (p.key === 'ojo-A' ? 2 : 1)) }
  sumaBarra(S, (Math.PI * 4 * len * 1.6) / 1000, D.rodA[0], D.rodB[0])
  sumaPunto(S, 14, (D.xg - 10))                                           // tornillería de la guarda y del gatillo
  sumaPunto(S, 8, (D.xG0 + D.xG1) / 2)                                    // tornillería del mango
  sumaPunto(S, 5, D.xG1 + 10)                                             // cordón
  if (opts.estado === 1) { sumaPunto(S, 46, (D.xB0 + D.xB1) / 2); sumaPunto(S, 6, D.xG1 + 10); sumaBarra(S, 12, -D.Lc, D.chEnd); sumaBarra(S, 4, -D.Lc, D.xL1); sumaPunto(S, 4, D.sw.x) }
  const M = S.m, xbar = S.mx / M, target = 120, xcw = (D.xB0 + D.xB1) / 2
  const lastre = Math.max(0, (M * (xbar - target)) / (target - xcw)), capBay = (Math.PI * D.rb * D.rb * 70 / 1000) * 0.6 * 7.8
  const puesto = opts.estado === 0 ? Math.min(lastre, capBay) : 0
  sumaPunto(S, puesto, xcw)
  const din = dinamica(S, D.xG0 - 45, 0, D.L)
  const balance: Balance = {
    masaG: Math.round(M + puesto), puntoMm: Math.round((M * xbar + puesto * xcw) / (M + puesto)), objetivoMm: target, lastreG: Math.round(puesto), dinamica: din,
    nota: lastre < 1 ? `el balance queda a ${Math.round(xbar)} mm del cuello, sin lastre` : opts.estado === 1
      ? `queda a ${Math.round(xbar)} mm del cuello con la batería; para llevarlo a ${target} mm harían falta ${Math.round(lastre)} g más en el pomo`
      : lastre <= capBay ? `con ${Math.round(lastre)} g de perdigones en la bahía de la batería, queda a ${target} mm del cuello` : `harían falta ${Math.round(lastre)} g de lastre: más de lo que cabe en la bahía`,
  }
  checks.push({ name: 'Balance', ok: true, detail: `${balance.masaG} g en total (estimado); ${balance.nota}` })
  checks.push({ name: 'Inercia y centro de percusión', ok: true, detail: `alrededor de la mano (a 45 mm del buje): ${din.inerciaKgCm2} kg·cm²; el centro de percusión queda a ${din.percusionMm} mm del cuello (${din.percusionPct} % de la hoja)` })
  return { checks, ok: checks.every((x) => x.ok), resolutionMm: D.h, definitive: opts.quality === 'exportar', parts: partsOut, clearances, paredes, balance }
}

// ---------------------------------------------------------------------------------
// Colores, luces y parámetros de fabricación

export const LUCES: Record<string, { nombre: string; color: string }> = {
  violeta: { nombre: 'Violeta', color: '#b400ff' }, magenta: { nombre: 'Magenta', color: '#ff2bd6' }, cian: { nombre: 'Cian', color: '#16e2ff' },
}
export const PALETAS = {
  sombra: { nombre: 'Sombra', hoja: '#b4bbc4', aleta: '#15171b', guarda: '#4a4f58', ceramica: '#eceef2', triangulo: '#f4f5f7', gatillo: '#2a2d33', mango: '#121316', varilla: '#202226', tornillos: '#c3c8cf', borla: '#7a1fd0', electronica: '#7a1fd0' },
  acero: { nombre: 'Acero', hoja: '#c3c9d2', aleta: '#1d2026', guarda: '#5a606a', ceramica: '#f2f3f5', triangulo: '#ffffff', gatillo: '#383c44', mango: '#18191c', varilla: '#202226', tornillos: '#d3d8de', borla: '#7a1fd0', electronica: '#7a1fd0' },
  hueso: { nombre: 'Hueso', hoja: '#d9d3c6', aleta: '#202226', guarda: '#2b2e34', ceramica: '#f3eee4', triangulo: '#f3eee4', gatillo: '#202226', mango: '#16171a', varilla: '#202226', tornillos: '#9da3ab', borla: '#5d1aa0', electronica: '#7a1fd0' },
} as const

export function paramsJson(b: Built, v: Verification | null) {
  const { D, opts } = b, pal = PALETAS[opts.paleta], luz = LUCES[opts.luz]
  const printed = b.parts.filter((p) => p.print)
  return {
    proyecto: 'NeoProxy · Arsenal · NPX-05 ARDID — la espada de Trickster',
    version: '1.0',
    generador: { url: 'https://neoproxy.art/arsenal/espadas/ardid', version: '1.0', huella: huella(opts), fecha: new Date().toISOString().slice(0, 10) },
    aviso: 'Pieza de exhibición: filo y aguja romos (el filo es la tira de luz). No es un arma.',
    origenDeLosDatos: ORIGEN,
    medidas: { largoHojaMm: D.L, anchoMm: D.W, curvaMm: Math.round(D.S), largoTotalMm: Math.round(D.L - D.xG1), espesorHojaMm: 2 * D.Th, discoMm: Math.round(2 * D.Rg), mangoMm: D.Lg, resolucionMm: D.h },
    holguras: { deslizaMm: D.c, presionMm: D.cP, pasoMm: D.cF, fuente: D.hol.fuente, donde: { desliza: 'colas de milano, filo y lomo de luz, raíz, espiga, aletas, cerámica, varilla', presion: 'el ojo', paso: 'tornillos, fibra, eje del gatillo' } },
    laminas: { tramosPorLamina: D.bA.length - 1, uniones: { A: D.bA.slice(1, -1).map((x) => Math.round(x)), B: D.bB.slice(1, -1).map((x) => Math.round(x)) } },
    hamon: { forma: 'togari (puntas irregulares)', expuestoMm: [D.wMin, D.wMax], tramos: D.nI },
    lomo: { aletas: D.fins.map((f) => ({ largoMm: Math.round(f.x1 - f.x0), altoMm: +f.hgt.toFixed(1) })), lomoDeLuzTramos: D.nL, asomaMm: D.eS },
    piezas: printed.map((p) => ({ archivo: p.print?.file, copias: p.print?.count, nombre: p.name, color: (pal as Record<string, string>)[p.group] ?? luz.color, nota: p.note })),
    luz: { color: luz.nombre, encendida: opts.estado === 1 },
    herrajes: [
      `varilla de carbono de 4 mm × ${Math.round(Math.hypot(D.rodB[0] - D.rodA[0], D.rodB[1] - D.rodA[1]))} mm`,
      '5 tornillos M3 × 20 (4 de la guarda + el eje del gatillo) y 4 tuercas; 3 tornillos M3 × 25 y tuercas (mango)',
      `3 trozos de filamento de 1,75 mm × ${Math.round(D.tri.depth + (D.tri.Rt - 3.6 - D.Rg) + 4.5)} mm (pasadores de los triángulos)`,
      'cordón trenzado de 4 mm × 40 cm (borla del pomo)',
      'pegamento (láminas, aletas, cerámica, filo y lomo de luz)',
    ],
    electrico: opts.estado === 1 ? [
      '18650 con protección en la bahía del mango',
      'módulo de carga USB-C con protección y elevador a 5 V, en el pomo (el puerto en la cara de atrás)',
      'pulsador con enclavamiento de 8 × 8 mm en la guarda: lo aprieta la cola del gatillo',
      'tira LED lateral de 5 V (8 × 2,2 mm) en el canal, detrás del filo de luz',
      'LED de 5 mm al comienzo de la fibra de brillo lateral de 3 mm (enciende el lomo)',
      'LED de 5 mm en la cámara del ojo (enciende los dos ojos) y otro en la cápsula del pomo',
      'cada LED con su resistencia; GND común; si la tira supera ~1 A, un tramo más corto o un regulador adecuado',
    ] : ['apagada: el filo y el lomo de luz son tiras translúcidas; los canales, la cámara y la bahía quedan listos'],
    laminador: {
      capaMm: 0.2, boquillaMm: 0.4,
      supuesto: 'las masas suponen estas fracciones sólidas; con otro relleno cambian el balance y la inercia',
      fraccionSolida: FILL,
      receta: '3 perímetros y giroide del 20 % (hoja: 4 perímetros); filo de luz, lomo de luz, cerámica y triángulos macizos; sin soportes; la cápsula de pie',
    },
    filamento: v ? filamento(printed.map((p) => ({ group: p.group, print: p.print, volumeCm3: v.parts.find((q) => q.key === p.key)?.volumeCm3 ?? 0 })), DENS[opts.material], FILL as Record<string, number>) : null,
    balance: v?.balance ?? null,
    verificacion: v ? { ok: v.ok, resolucionMm: v.resolutionMm, comprobaciones: v.checks, holguras: v.clearances, paredes: v.paredes, piezas: v.parts } : null,
  }
}
