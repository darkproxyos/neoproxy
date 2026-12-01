// NPX-L1 LARVA — la máscara de D, el daemon. En latín, «larva» es la máscara y también el espectro:
// lo que corre sin rostro. Máscara de cara completa, de exhibición, diseño original de NeoProxy.
//
// Se arma por capas, como una pieza de diseño industrial, y cada capa es un campo de distancia:
//   1. VOLUMEN. Un casco facetado: la envolvente convexa de puntos tomados de la cara paramétrica (frente,
//      ceja, pómulo, mandíbula, mentón), más un hocico que avanza sobre la boca. Caras planas y cantos
//      vivos (dual contouring), como una armadura de pocas caras.
//   2. CÁSCARA. El volumen se ahueca con espesor constante: la máscara pesa poco y la cara queda adentro.
//   3. RELIEVES. Ceño en V sobre los ojos, quilla sobre la nariz, placas de frente, pómulos y mentón con
//      biseles a 45°, cabezas de tornillo.
//   4. RECORTES. Cuencas de los ojos con piso plano (la mica es una placa plana), ranuras de los ojos,
//      rejilla de dientes en el hocico, ventilaciones, ranuras para las correas, líneas de partición en V.
//   5. ACENTOS. Insertos aparte (un Δ en la frente, chevrones en los pómulos, triángulos en el hocico, el
//      mentón) que se imprimen planos en otro color y entran en bolsillos con holgura.
//
// Se imprime DE PIE, apoyada en el corte de abajo del mentón: el eje y es la vertical de impresión. Todas
// las caras del casco están a menos de 45° de la vertical, el ceño y el hocico tienen el lado de abajo a
// 45° o más, y los recortes son puentes cortos: no lleva soportes. La verificación lo comprueba.
//
// Marco: el de la cara (mm). x a la derecha, y arriba, z hacia adelante; origen en el subnasal.

import type { Fn3 } from '../dc'
import { Line } from '../sdf2'
import { cleanCal, holgurasDe, type Holguras } from '../holguras'
import { cara, hullPlanes, hexD, sym, TALLAS, RANGO, type P2, type V3, type Plane, type Talla } from './model'

export type Paleta = 'daemon' | 'hueso' | 'acero'
export type Material = 'pla' | 'petgcf'
export type LarvaOpts = {
  talla: Talla; largo: number; ancho: number; nariz: number
  material: Material; paleta: Paleta; maxPieza: number; quality: 'vista' | 'exportar'
  cal?: Holguras | null
}
export const DEFAULTS: LarvaOpts = { talla: 'M', ...TALLAS.M, material: 'pla', paleta: 'daemon', maxPieza: 220, quality: 'vista', cal: null }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export function cleanOpts(o: Partial<LarvaOpts>): LarvaOpts {
  const d = { ...DEFAULTS, ...o }
  const talla: Talla = (['S', 'M', 'L', 'medida'] as const).includes(d.talla) ? d.talla : 'M'
  const t = talla === 'medida' ? null : TALLAS[talla]
  return {
    talla,
    largo: t ? t.largo : clamp(Math.round(d.largo), RANGO.largo[0], RANGO.largo[1]),
    ancho: t ? t.ancho : clamp(Math.round(d.ancho), RANGO.ancho[0], RANGO.ancho[1]),
    nariz: t ? t.nariz : clamp(Math.round(d.nariz), RANGO.nariz[0], RANGO.nariz[1]),
    material: d.material === 'petgcf' ? 'petgcf' : 'pla',
    paleta: (['daemon', 'hueso', 'acero'] as const).includes(d.paleta) ? d.paleta : 'daemon',
    maxPieza: clamp(Math.round(d.maxPieza), 200, 320), quality: d.quality === 'exportar' ? 'exportar' : 'vista',
    cal: cleanCal(d.cal),
  }
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L] }
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const polyMax = (P: Plane[], x: number, y: number, z: number) => { let m = -Infinity; for (const p of P) { const v = p.n[0] * x + p.n[1] * y + p.n[2] * z - p.d; if (v > m) m = v } return m }
// polígono simple (no hace falta convexo): distancia con signo, negativa adentro
function polyD(P: P2[], x: number, y: number): number {
  let best = Infinity, inside = false
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ax = P[j][0], ay = P[j][1], bx = P[i][0], by = P[i][1]
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, t = L2 > 0 ? clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1) : 0
    const ex = x - ax - t * dx, ey = y - ay - t * dy
    best = Math.min(best, ex * ex + ey * ey)
  }
  return (inside ? -1 : 1) * Math.sqrt(best)
}
const mirrorX = (P: P2[]): P2[] => P.map(([x, y]) => [-x, y] as P2).reverse()
// polígono con caja: lejos de la caja devuelve la distancia a la caja (cota inferior, signo correcto)
export class PB {
  x0: number; x1: number; y0: number; y1: number
  constructor(public P: P2[]) { this.x0 = Math.min(...P.map((p) => p[0])); this.x1 = Math.max(...P.map((p) => p[0])); this.y0 = Math.min(...P.map((p) => p[1])); this.y1 = Math.max(...P.map((p) => p[1])) }
  d(x: number, y: number, band = 4): number {
    const ox = Math.max(this.x0 - x, x - this.x1, 0), oy = Math.max(this.y0 - y, y - this.y1, 0)
    if (ox > band || oy > band) return Math.hypot(ox, oy)
    return polyD(this.P, x, y)
  }
}

// elemento anclado a una cara del casco: marco (u a lo ancho, v hacia arriba, w afuera) sobre el plano
export type Faceta = { o: V3; n: V3; u: V3; v: V3 }
const toF = (F: Faceta, x: number, y: number, z: number) => { const p: V3 = [x - F.o[0], y - F.o[1], z - F.o[2]]; return { u: dot(p, F.u), v: dot(p, F.v), w: dot(p, F.n) } }

export type Inserto = { key: string; nombre: string; F: Faceta; forma: P2[]; prof: number; color: 'acento' | 'claro' }

export function derive(o: LarvaOpts) {
  const hol = holgurasDe(o.material, o.cal ?? null), c = hol.desliza
  const h = o.quality === 'exportar' ? 0.4 : 0.85
  const F = cara(o.largo, o.ancho, o.nariz), sL = F.sL, sW = o.ancho / 142, Z = F.Zf
  // punto sobre la piel, empujado `off` mm hacia afuera desde el eje de la cabeza (detrás de la cara)
  const P = (x: number, y: number, off: number): V3 => {
    const X = x * sW, Y = y * sL, z = Z(X, Y), d = norm([X, 0, z + 80])
    return [X + d[0] * off, Y, z + d[2] * off]
  }
  const half = (pts: V3[]) => { const out: V3[] = []; for (const p of pts) { out.push(p); if (Math.abs(p[0]) > 1e-6) out.push([-p[0], p[1], p[2]]) } return out }

  // ---- 1. volumen: casco y hocico
  const base = [
    P(0, 114, 8), P(24, 112, 8), P(44, 104, 8), P(58, 92, 9),          // frente, con las esquinas achaflanadas
    P(66, 76, 9), P(70, 58, 9),                                          // sien
    P(72, 36, 10), P(66, 16, 12),                                        // pómulo: lo más ancho
    P(40, 30, 15), P(26, 36, 13),                                        // debajo del ojo, hacia adelante
    P(62, -4, 12), P(56, -26, 13), P(46, -46, 13), P(34, -60, 13), P(22, -69, 13), P(0, -71, 13),   // mandíbula en V, mentón cuadrado
    P(0, 72, 13), P(0, 42, 10), P(0, 14, 10), P(0, -22, 14), P(0, -58, 13),
  ]
  // arriba y abajo el casco sigue recto (vertical): los cortes de la frente y del mentón quedan sin techo
  // ni piso colgando, y la impresión de pie no los tiene que puentear
  const yT = 110 * sL, yB = -70 * sL - 9
  // la piel de abajo del mentón (debajo de la línea de la mandíbula) queda fuera de la máscara
  const debajo = (x: number, y: number) => { const e = 0.05; return (Z(x, y + e) - Z(x, y - e)) / (2 * e) > 1.2 }
  const ext = [...base.filter((p) => p[1] > 98 * sL).map((p) => [p[0], p[1] + 30, p[2]] as V3), ...base.filter((p) => p[1] < -54 * sL).map((p) => [p[0], p[1] - 30, p[2]] as V3)]
  // la cara tiene que quedar adentro con aire: donde la envolvente pasa a menos de pared + 5 mm de la piel,
  // se agrega un punto de control afuera (la envolvente crece sólo donde hace falta)
  const t = 2.6                                                           // pared
  const pts = [...base, ...ext]
  for (let it = 0; it < 16; it++) {
    const Pq = hullPlanes(half(pts))
    let worst = 0, wp: [number, number] | null = null
    for (let x = 0; x <= 66 * sW; x += 3) for (let y = yB + 4; y <= yT - 2; y += 3) {
      const z = Z(x, y)
      if (z < -52 * Math.sqrt(sW) || debajo(x, y)) continue
      const v = polyMax(Pq, x, y, z) + t + 6
      if (v > worst) { worst = v; wp = [x / sW, y / sL] }
    }
    if (!wp) break
    const np = P(wp[0], wp[1], t + 9)
    pts.push(np)
    if (np[1] > 98 * sL) pts.push([np[0], np[1] + 30, np[2]])
    if (np[1] < -54 * sL) pts.push([np[0], np[1] - 30, np[2]])
    if (np[2] < -26) pts.push([np[0], np[1], np[2] - 40])
  }
  // atrás, los costados siguen paralelos al eje z: el corte de atrás no deja caras mirando hacia abajo
  for (const p of pts.slice()) if (p[2] < -26) pts.push([p[0], p[1], p[2] - 40])
  const casco = half(pts)
  const zMouth = Z(0, -22 * sL)
  const hoc = (x: number, y: number, z: number): V3 => [x * sW, y * sL, z]
  const hocico = half([
    hoc(0, 0, zMouth + 40), hoc(15, -3, zMouth + 37), hoc(21, -20, zMouth + 35), hoc(13, -37, zMouth + 36), hoc(0, -40, zMouth + 38),
    // los puntos de atrás quedan bien adentro del casco: el hocico lo atraviesa con un ángulo franco (si las
    // dos superficies se cruzaran casi paralelas, la cáscara de la unión dejaría una aleta fina adentro)
    hoc(0, 34, zMouth + 10), hoc(31, 14, zMouth - 4), hoc(40, -26, zMouth - 8), hoc(27, -58, zMouth - 4), hoc(0, -71, zMouth + 10),
  ])
  const Pc = hullPlanes(casco), Ph = hullPlanes(hocico)
  const yBed = yB, yTop = yT, zBack = -58 * Math.sqrt(sW)

  // ---- 3. relieves (en proyección frontal, a lo largo de z). Las placas dejan juntas entre sí: la
  // cáscara de abajo asoma por ellas (en el visor, otro tono: la guía para pintar)
  const S2 = (pts: number[][]): P2[] => pts.map(([x, y]) => [x * sW, y * sL] as P2)
  const both = (half2: P2[]) => [half2, mirrorX(half2)]
  const placas: { P: PB; alto: number; nombre: string; F?: Faceta }[] = []
  const add = (nombre: string, P0: P2[], alto: number, simetrica = true) => { if (simetrica) placas.push({ P: new PB(sym(P0)), alto, nombre }); else for (const q of both(P0)) placas.push({ P: new PB(q), alto, nombre }) }
  add('cresta', S2([[0, 112], [20, 110], [13, 86], [0, 82]]), 3)
  add('frente', S2([[26, 109], [44, 102], [58, 88], [44, 84], [20, 86]]), 2.2, false)
  add('ceño', S2([[3, 84], [22, 83], [48, 78], [69, 65], [62, 61], [40, 69], [17, 73], [3, 67]]), 4.5, false)
  add('pómulo', S2([[36, 24], [56, 22], [58, 4], [50, -16], [40, 2]]), 2.6, false)
  add('mentón', S2([[0, -61], [15, -63], [21, -70], [0, -79]]), 2.6)
  add('labio', S2([[0, -1], [13, -4], [17, -14], [0, -12]]).map(([x, y]) => [x, y] as P2), 1.6)
  // quilla: de la ceja a la punta del hocico, por la línea media
  const quilla = { y0: 64 * sL, y1: 2 * sL, w: 1.6, alto: 2.4 }
  // cabezas de tornillo (hexágonos de 5 mm) en las placas
  const tornillos: P2[] = S2([[17, 104], [-17, 104], [46, 20], [-46, 20], [52, -10], [-52, -10], [12, -66], [-12, -66], [48, 94], [-48, 94]])
  // ---- 4. recortes
  // cuencas de los ojos: piso plano (normal hacia adelante, apenas afuera y arriba) y paredes a 45°
  const ojoR = (() => {
    const cuenca: P2[] = [[5, 37], [6, 60], [32, 66], [64, 62], [70, 44], [46, 30], [20, 31]].map(([x, y]) => [x * sW, y * sL] as P2)
    const ranura: P2[] = [[14, 44], [15, 48], [27, 53], [46, 54], [51, 50], [40, 45], [26, 42]].map(([x, y]) => [x * sW, y * sL] as P2)
    const n = norm([0.62, 0.1, 1]), c0: V3 = [34 * sW, 47 * sL, 0]
    // el piso pasa 4,5 mm detrás del casco en el centro de la cuenca, y por lo menos 2 mm detrás en todo el
    // borde de la mica (si no, donde la cara dobla hacia la sien la mica chocaría con la cáscara)
    const zHull = (x: number, y: number) => { let z = 80; while (z > -80 && Math.min(polyMax(Pc, x, y, z), polyMax(Ph, x, y, z)) > 0) z -= 0.25; return z }
    const o: V3 = [c0[0], c0[1], zHull(c0[0], c0[1]) - 4.5]
    let d = dot(n, o)
    const cx = ranura.reduce((a, p) => a + p[0], 0) / ranura.length, cy = ranura.reduce((a, p) => a + p[1], 0) / ranura.length
    for (const [x, y] of ranura) {
      const L = Math.hypot(x - cx, y - cy) || 1, X = x + ((x - cx) / L) * 4, Y = y + ((y - cy) / L) * 4
      d = Math.min(d, n[0] * X + n[1] * Y + n[2] * (zHull(X, Y) - 2 - 3.2))
    }
    o[2] = (d - n[0] * o[0] - n[1] * o[1]) / n[2]
    return { cuenca, ranura, n, d, o }
  })()
  const ojos = [ojoR, { cuenca: mirrorX(ojoR.cuenca), ranura: mirrorX(ojoR.ranura), n: [-ojoR.n[0], ojoR.n[1], ojoR.n[2]] as V3, d: ojoR.d, o: [-ojoR.o[0], ojoR.o[1], ojoR.o[2]] as V3 }]
  // rejilla de dientes en la cara de adelante del hocico (proyección frontal)
  const dientes: P2[][] = []
  for (const x of [-12, -7.2, -2.4, 2.4, 7.2, 12]) {
    const X = x * sW, h0 = -34 * sL + Math.abs(x) * 0.3, h1 = -10 * sL - Math.abs(x) * 0.4
    dientes.push([[X - 1.3, h0], [X + 1.3, h0], [X + 1.3, h1 - 1.3], [X, h1], [X - 1.3, h1 - 1.3]])
  }
  const dientesB = dientes.map((q) => new PB(q))
  const vents: PB[] = []
  // líneas de partición (ranuras en V de 1,3 mm): pocas, donde no hay junta entre placas
  const lineas: Line[] = []
  // ranuras de las correas (25 mm), en las paredes de los costados, cerca del borde de atrás
  const correas = [{ y: 58 * sL, z: zBack + 15 }, { y: -22 * sL, z: zBack + 15 }]

  // ---- 5. insertos de acento: bolsillos de piso plano sobre una cara del casco
  const Fo0 = (x: number, y: number, z: number) => Math.min(polyMax(Pc, x, y, z), polyMax(Ph, x, y, z))
  const faceta = (x: number, y: number, rotar = 0): Faceta => {
    let z = 90; while (z > -90 && Fo0(x, y, z) > 0) z -= 0.25
    let lo = z, hi = z + 0.25
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (Fo0(x, y, m) > 0) hi = m; else lo = m }
    const p: V3 = [x, y, lo], e = 0.02
    const n = norm([Fo0(x + e, y, lo) - Fo0(x - e, y, lo), Fo0(x, y + e, lo) - Fo0(x, y - e, lo), Fo0(x, y, lo + e) - Fo0(x, y, lo - e)])
    let u = norm(cross([0, 1, 0], n)); let v = cross(n, u)
    if (rotar) { const cr = Math.cos(rotar), sr = Math.sin(rotar), u2: V3 = [u[0] * cr + v[0] * sr, u[1] * cr + v[1] * sr, u[2] * cr + v[2] * sr]; v = cross(n, u2); u = u2 }
    return { o: p, n, u, v }
  }
  const tri = (s: number, arriba = true): P2[] => { const h2 = (s * Math.sqrt(3)) / 2; return arriba ? [[-s / 2, -h2 / 3], [s / 2, -h2 / 3], [0, (2 * h2) / 3]] : [[s / 2, h2 / 3], [-s / 2, h2 / 3], [0, (-2 * h2) / 3]] }
  // orejeras: una cápsula circular en relieve en cada costado, con un anillo y tornillos alrededor
  const circ = (r: number, n = 24): P2[] => Array.from({ length: n }, (_, k) => [r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n)] as P2)
  const orejeras: Faceta[] = []
  for (const sx of [1, -1]) {
    const F0 = faceta(sx * 69 * sW, 30 * sL)
    orejeras.push(F0)
    placas.push({ P: new PB(circ(17)), alto: 2.4, nombre: 'orejera', F: F0 })
    placas.push({ P: new PB(circ(10.5)), alto: 4.6, nombre: 'orejera', F: F0 })
  }
  const alzar = (F0: Faceta, d: number): Faceta => ({ ...F0, o: [F0.o[0] + F0.n[0] * d, F0.o[1] + F0.n[1] * d, F0.o[2] + F0.n[2] * d] })
  const trap = (a: number, b: number, hh: number): P2[] => [[-a / 2, hh / 2], [a / 2, hh / 2], [b / 2, -hh / 2], [-b / 2, -hh / 2]]
  const insertos: Inserto[] = [
    { key: 'delta', nombre: 'Δ de la frente', F: alzar(faceta(0, 97 * sL), 3), forma: tri(18), prof: 1.6, color: 'acento' },
    { key: 'pomulo-D', nombre: 'Placa del pómulo derecho', F: alzar(faceta(48 * sW, 4 * sL), 2.6), forma: trap(11, 6, 8), prof: 1.4, color: 'acento' },
    { key: 'pomulo-I', nombre: 'Placa del pómulo izquierdo', F: alzar(faceta(-48 * sW, 4 * sL), 2.6), forma: trap(11, 6, 8), prof: 1.4, color: 'acento' },
    { key: 'hocico-D', nombre: 'Triángulo del hocico, derecho', F: faceta(31 * sW, -38 * sL), forma: tri(9, false), prof: 1.4, color: 'acento' },
    { key: 'hocico-I', nombre: 'Triángulo del hocico, izquierdo', F: faceta(-31 * sW, -38 * sL), forma: tri(9, false), prof: 1.4, color: 'acento' },
    { key: 'menton', nombre: 'Placa del mentón', F: alzar(faceta(0, -67 * sL), 2.6), forma: trap(12, 8, 6), prof: 1.4, color: 'claro' },
  ]
  // ventilaciones: ranuras que atraviesan la pared a lo largo de su normal (cortes limpios, sin cuñas):
  // tres en cada sien, tres inclinadas en cada flanco del hocico y cuatro en cada mandíbula
  const ranuras: { F: Faceta; formas: P2[][] }[] = []
  for (const sx of [1, -1]) {
    const m = (P0: P2[]): P2[] => (sx === 1 ? P0 : P0.map(([u, v]) => [-u, v] as P2))
    ranuras.push({ F: faceta(sx * 62 * sW, 76 * sL), formas: [-4.5, 0, 4.5].map((u) => m([[u - 1, -6], [u + 1, -6], [u + 1, 5], [u, 6.5], [u - 1, 5]])) })
    ranuras.push({ F: faceta(sx * 25 * sW, -19 * sL), formas: [6, -1, -8].map((v) => m([[-4, v - 3], [4, v + 5], [4, v + 7.4], [-4, v - 0.6]])) })
    ranuras.push({ F: faceta(sx * 50 * sW, -50 * sL), formas: [-6, -2, 2, 6].map((u) => m([[u - 0.9, -5], [u + 0.9, -5], [u + 0.9, 4], [u, 5], [u - 0.9, 4]])) })
  }
  return {
    o, hol, c, h, F, sL, sW, P, casco, hocico, Pc, Ph, yBed, yTop, zBack, t, placas, quilla, tornillos,
    ojos, dientes: dientesB, vents, lineas, correas, insertos, faceta, ranuras, debajo, orejeras,
  }
}
export type Dims = ReturnType<typeof derive>

// ---------------------------------------------------------------------------------
// Campos (mundo). Negativos adentro.

// la superficie de afuera antes de ahuecar: casco ∪ hocico, con las cuencas de los ojos talladas
export function exteriorField(D: Dims): Fn3 {
  const { Pc, Ph, ojos } = D
  return (x, y, z) => {
    let f = Math.min(polyMax(Pc, x, y, z), polyMax(Ph, x, y, z))
    for (const e of ojos) {
      const hgt = e.n[0] * x + e.n[1] * y + e.n[2] * z - e.d          // altura sobre el piso de la cuenca
      if (hgt > -4 && hgt < 30) {
        const d2 = polyD(e.cuenca, x, y)
        const rec = Math.max(-hgt, (d2 - (hgt - 4.5) / 0.7) * 0.573)
        f = Math.max(f, -rec)
      }
    }
    return f
  }
}

export function larvaField(D: Dims): Fn3 {
  const ext = exteriorField(D), { t, placas, quilla, tornillos, ojos, dientes, vents, lineas, correas, insertos, ranuras, yBed, yTop, zBack } = D
  return (x, y, z) => {
    const fo = ext(x, y, z)
    // cáscara
    let f = Math.max(fo, -(fo + t))
    // placas con biseles a 45°, sólo por fuera de la cáscara
    if (fo > -t - 1 && fo < 8) {
      for (const r of placas) {
        let d2: number
        if (r.F) { const q = toF(r.F, x, y, z); if (Math.abs(q.w) > 10) continue; d2 = r.P.d(q.u, q.v, 8) } else d2 = r.P.d(x, y, 8)
        if (d2 > 8) continue
        f = Math.min(f, Math.max(fo - r.alto, (d2 + 1.6 * fo) / 1.887, -(fo + t)))
      }
      if (y < quilla.y0 && y > quilla.y1 && Math.abs(x) < 4) {
        f = Math.min(f, Math.max(fo - quilla.alto, (Math.abs(x) - quilla.w + fo) / Math.SQRT2, -(fo + t), y - quilla.y0, quilla.y1 - y))
      }
      for (const F0 of D.orejeras) {
        const q = toF(F0, x, y, z)
        if (Math.abs(q.w) < 10 && Math.abs(q.u) < 16 && Math.abs(q.v) < 16) for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (Math.PI / 2) * k, hd = hexD(q.u - 13.8 * Math.cos(a), q.v - 13.8 * Math.sin(a), 3.6)
          f = Math.min(f, Math.max(hd, fo - 3.6, (hd + fo - 2.6) / Math.SQRT2, -(fo + t)))
        }
      }
      for (const [sx, sy] of tornillos) {
        if (Math.abs(x - sx) > 6 || Math.abs(y - sy) > 6) continue
        const hd = hexD(x - sx, y - sy, 5)
        f = Math.min(f, Math.max(hd, fo - 4.4, (hd + fo - 3.2) / Math.SQRT2, -(fo + t)))
      }
    }
    // líneas de partición en V
    if (fo > -2 && fo < 4) for (const L of lineas) { const dl = L.d(x, y, 3); if (dl < 2.5) f = Math.max(f, -(dl - fo - 1.3) / Math.SQRT2) }
    // ranuras de los ojos (atraviesan el piso de la cuenca)
    for (const e of ojos) {
      const hgt = e.n[0] * x + e.n[1] * y + e.n[2] * z - e.d
      if (hgt > -12 && hgt < 6) f = Math.max(f, -polyD(e.ranura, x, y))
    }
    // dientes y ventilaciones: atraviesan la cáscara (sólo cerca de su superficie)
    if (fo > -t - 2 && fo < 1.5) {
      for (const P of dientes) f = Math.max(f, -P.d(x, y))
      for (const P of vents) f = Math.max(f, -P.d(x, y))
    }
    for (const R of ranuras) {
      const q = toF(R.F, x, y, z)
      // sólo el espesor de su pared: el corte no alcanza las paredes vecinas (sin cuñas)
      if (q.w < 1 && q.w > -t - 1.2 && Math.abs(q.u) < 14 && Math.abs(q.v) < 16) for (const P of R.formas) f = Math.max(f, -polyD(P, q.u, q.v))
    }
    // insertos: bolsillos de piso plano con paredes a 45°
    for (const I of insertos) {
      const q = { ...{ u: 0, v: 0, w: 0 }, ...((): { u: number; v: number; w: number } => { const p: V3 = [x - I.F.o[0], y - I.F.o[1], z - I.F.o[2]]; return { u: dot(p, I.F.u), v: dot(p, I.F.v), w: dot(p, I.F.n) } })() }
      if (Math.abs(q.w) > 6 || Math.abs(q.u) > 30 || Math.abs(q.v) > 30) continue
      const hgt = q.w + I.prof, d2 = polyD(I.forma, q.u, q.v)
      f = Math.max(f, -Math.max(-hgt, (d2 - hgt + I.prof) / Math.SQRT2))
    }
    // ranuras de las correas: verticales, atraviesan las paredes de los costados
    if (Math.abs(x) > 40) for (const s of correas) {
      // techo en punta a 45° (sin techo plano que puentear)
      const slot = Math.max(Math.abs(z - s.z) - 2.2, Math.abs(y - s.y) - 13.25, (y - (s.y + 11.05) + Math.abs(z - s.z)) / Math.SQRT2)
      f = Math.max(f, -slot)
    }
    // cortes: la cama (abajo, con bisel), arriba y atrás
    f = Math.max(f, yBed - y, y - yTop, zBack - z, (yBed + 0.8 - y + fo) / Math.SQRT2)
    return f
  }
}

// inserto: marco propio (u, v en el plano, w = 0 en la cara de atrás, sobre la cama)
export function insertoField(D: Dims, I: Inserto): Fn3 {
  const H = I.prof + 0.8
  return (u, v, w) => {
    const d2 = polyD(I.forma, u, v) + D.c                     // holgura de deslizar en todo el borde
    // paredes a 45° (las del bolsillo) y el borde de arriba con un bisel de 0,5
    return Math.max(-w, w - H, (d2 - D.c - w + I.prof + D.c * 1.414) / Math.SQRT2, (d2 - D.c + 0.5 - (H - w)) / Math.SQRT2)
  }
}
// inserto: de su marco (sobre la cama) al mundo, apoyado en el piso de su bolsillo
export function insertoToW(I: Inserto) {
  const F = I.F
  return (u: number, v: number, w: number): V3 => {
    const k = w - I.prof
    return [F.o[0] + u * F.u[0] + v * F.v[0] + k * F.n[0], F.o[1] + u * F.u[1] + v * F.v[1] + k * F.n[1], F.o[2] + u * F.u[2] + v * F.v[2] + k * F.n[2]]
  }
}

// mica: placa plana de 1,6 mm apoyada por dentro en el piso de la cuenca; su contorno es la ranura del ojo
// agrandada 2,5 mm. Marco propio (u, v en el plano del piso, w = 0 sobre la cama)
export const MICA = { esp: 1.6, borde: 2.2 }
export function micaFrame(D: Dims, k: number) {
  const e = D.ojos[k], n = e.n
  const u = norm(cross([0, 1, 0], n)), v = cross(n, u)
  const ranura = e.ranura.map(([x, y]) => {
    const z = (e.d - n[0] * x - n[1] * y) / n[2], p: V3 = [x - e.o[0], y - e.o[1], z - e.o[2]]
    return [dot(p, u), dot(p, v)] as P2
  })
  const toW = (a: number, b: number, w: number): V3 => {
    const k2 = -D.t - MICA.esp + w
    return [e.o[0] + a * u[0] + b * v[0] + k2 * n[0], e.o[1] + a * u[1] + b * v[1] + k2 * n[1], e.o[2] + a * u[2] + b * v[2] + k2 * n[2]]
  }
  return { ranura, toW, u, v, n, o: e.o }
}
export function micaField(D: Dims, k: number): Fn3 {
  const { ranura } = micaFrame(D, k)
  return (a, b, w) => Math.max(polyD(ranura, a, b) - MICA.borde, -w, w - MICA.esp)
}
export { polyD, polyMax }
