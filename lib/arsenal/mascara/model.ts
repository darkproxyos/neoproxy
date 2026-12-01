// NPX-H1 HÁLITO — máscara táctica de media cara (de la nariz al mentón), de exhibición. Se imprime
// sin soportes y se arma con tornillos; el aire pasa libre por la rejilla y los dos filtros: no es
// un respirador ni protege de nada.
//
// El método es el de las espadas: cada pieza es un campo de distancia, se malla con dual contouring
// (caras planas y cantos vivos) y se verifica antes de descargar. Lo nuevo es la cara:
//
//   · CARA. Un modelo paramétrico del rostro (altura z = Zf(x, y)) a partir de tres medidas: largo
//     de la cara (mentón–raíz de la nariz), ancho entre pómulos y cuánto sobresale la nariz. Tres
//     tallas (S, M, L, en el rango de los paneles de ajuste de respiradores) o a medida.
//   · ESTÁNDAR NPX-M1. Un plano de unión con un contorno fijo y cinco orejetas M3 en lugares fijos.
//     El faldón (lo que toca la cara) se genera para cada cara; el frente y sus módulos son siempre
//     los mismos y entran en cualquier faldón, como las piezas de la ARMERÍA en su estándar NPX-A1.
//   · FALDÓN. Va del contorno del estándar al contorno de sellado sobre la cara (puente de la nariz,
//     mejillas, mentón). Cada uno de sus 48 radios es una recta, inclinada a lo sumo 42° respecto del
//     eje de impresión; termina en un reborde de 10 mm que copia la cara (separado por el espesor de
//     la espuma comprimida) y que se apoya en una cartela a 40°: se imprime con el plano de unión
//     sobre la cama y la cara arriba, sin soportes.
//   · FRENTE. Un poliedro facetado (la envolvente convexa del contorno del estándar y de la boca de
//     la rejilla, con dos planos de montaje para los filtros). Todas sus caras están a menos de 45° del
//     eje: se imprime con el plano de unión sobre la cama.
//   · MÓDULOS. Rejilla de lamas a 40° (se imprime plana; tapa la vista de la boca y deja pasar el aire),
//     dos filtros hexagonales a presión (se imprimen con la tapa perforada sobre la cama) y correas de
//     25 mm en cuatro orejas del faldón.
//
// Marcos (mm): MUNDO x a la derecha, y arriba, z hacia adelante; origen en el subnasal (la base de la
// nariz). LOCAL (a, b, c): el eje de la máscara n apunta adelante y BETA grados hacia abajo; a = x.
// INTERFAZ (A, B, C): el local corrido al plano de unión (C = 0) y al centro del estándar (B = 0).

import type { Fn3 } from '../dc'
import { Poly } from '../sdf2'
import { cleanCal, holgurasDe, type Holguras } from '../holguras'

export type V3 = [number, number, number]
export type P2 = [number, number]
export type Talla = 'S' | 'M' | 'L' | 'medida'
export type Paleta = 'grafito' | 'coyote' | 'nieve'
export type Material = 'pla' | 'petgcf'
export type Quality = 'vista' | 'exportar'
export type MascaraOpts = {
  talla: Talla; largo: number; ancho: number; nariz: number
  espuma: number                         // espesor de la espuma de EVA sin comprimir
  material: Material; paleta: Paleta; maxPieza: number; quality: Quality
  cal?: Holguras | null
}

// Tallas: largo mentón–raíz de la nariz y ancho entre pómulos, dentro del panel bivariado de los
// ensayos de ajuste de respiradores (aprox. 98–138 × 120–158 mm); la nariz, de la base a la punta.
export const TALLAS: Record<Exclude<Talla, 'medida'>, { largo: number; ancho: number; nariz: number }> = {
  S: { largo: 108, ancho: 132, nariz: 17 },
  M: { largo: 120, ancho: 142, nariz: 19 },
  L: { largo: 132, ancho: 152, nariz: 21 },
}
export const RANGO = { largo: [100, 140], ancho: [124, 160], nariz: [14, 25], espuma: [4, 10] } as const
export const DEFAULTS: MascaraOpts = { talla: 'M', ...TALLAS.M, espuma: 6, material: 'pla', paleta: 'grafito', maxPieza: 220, quality: 'vista', cal: null }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export function cleanOpts(o: Partial<MascaraOpts>): MascaraOpts {
  const d = { ...DEFAULTS, ...o }
  const talla: Talla = (['S', 'M', 'L', 'medida'] as const).includes(d.talla) ? d.talla : 'M'
  const t = talla === 'medida' ? null : TALLAS[talla]
  return {
    talla,
    largo: t ? t.largo : clamp(Math.round(d.largo), RANGO.largo[0], RANGO.largo[1]),
    ancho: t ? t.ancho : clamp(Math.round(d.ancho), RANGO.ancho[0], RANGO.ancho[1]),
    nariz: t ? t.nariz : clamp(Math.round(d.nariz), RANGO.nariz[0], RANGO.nariz[1]),
    espuma: clamp(Math.round(d.espuma), RANGO.espuma[0], RANGO.espuma[1]),
    material: d.material === 'petgcf' ? 'petgcf' : 'pla',
    paleta: (['grafito', 'coyote', 'nieve'] as const).includes(d.paleta) ? d.paleta : 'grafito',
    maxPieza: clamp(Math.round(d.maxPieza), 200, 320), quality: d.quality === 'exportar' ? 'exportar' : 'vista',
    cal: cleanCal(d.cal),
  }
}

// ---------------------------------------------------------------------------------
// Utilidades

// interpolación cúbica monótona (Fritsch–Carlson): perfiles de la cara sin ondas falsas
function pchip(xs: number[], ys: number[]) {
  const n = xs.length, d = new Float64Array(n), m = new Float64Array(n - 1)
  for (let i = 0; i < n - 1; i++) m[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i])
  d[0] = m[0]; d[n - 1] = m[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) d[i] = 0
    else { const w1 = 2 * (xs[i + 1] - xs[i]) + (xs[i] - xs[i - 1]), w2 = (xs[i + 1] - xs[i]) + 2 * (xs[i] - xs[i - 1]); d[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]) }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0] + d[0] * (x - xs[0])
    if (x >= xs[n - 1]) return ys[n - 1] + d[n - 1] * (x - xs[n - 1])
    let lo = 0, hi = n - 1
    while (hi - lo > 1) { const k = (lo + hi) >> 1; if (xs[k] <= x) lo = k; else hi = k }
    const h = xs[hi] - xs[lo], t = (x - xs[lo]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h * d[lo] + (-2 * t3 + 3 * t2) * ys[hi] + (t3 - t2) * h * d[hi]
  }
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L] }

// hexágono con un vértice arriba (+v), entre caras S: el campo es el máximo de sus tres pares de caras
export const hexD = (u: number, v: number, S: number) => { const ax = Math.abs(u), ay = Math.abs(v); return Math.max(ax, 0.5 * ax + 0.8660254 * ay) - S / 2 }

// polígono convexo (en sentido antihorario) achicado una distancia d hacia adentro
export function inset(P: P2[], d: number): P2[] {
  const n = P.length, L: { nx: number; ny: number; c: number }[] = []
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
    const nx = dy / l, ny = -dx / l                                        // normal hacia afuera (antihorario)
    L.push({ nx, ny, c: nx * a[0] + ny * a[1] - d })
  }
  const out: P2[] = []
  for (let i = 0; i < n; i++) {
    const p = L[(i + n - 1) % n], q = L[i], det = p.nx * q.ny - p.ny * q.nx
    if (Math.abs(det) < 1e-9) { out.push([P[i][0] - q.nx * d, P[i][1] - q.ny * d]); continue }
    out.push([(p.c * q.ny - q.c * p.ny) / det, (p.nx * q.c - q.nx * p.c) / det])
  }
  return out
}
// distancia con signo a un polígono convexo antihorario (negativa adentro; exacta)
export function convexD(P: P2[], x: number, y: number): number {
  const n = P.length
  let inside = true, best = Infinity, mx = -Infinity
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy
    const s = ((x - a[0]) * dy - (y - a[1]) * dx) / Math.sqrt(L2)          // > 0 afuera de esta arista
    if (s > 0) inside = false
    mx = Math.max(mx, s)
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1), ex = x - a[0] - t * dx, ey = y - a[1] - t * dy
    best = Math.min(best, ex * ex + ey * ey)
  }
  return inside ? mx : Math.sqrt(best)
}
// recorta un polígono convexo con el semiplano nx·x + ny·y ≤ c (Sutherland–Hodgman)
function clipHalf(P: P2[], nx: number, ny: number, c: number): P2[] {
  const out: P2[] = []
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], fa = nx * a[0] + ny * a[1] - c, fb = nx * b[0] + ny * b[1] - c
    if (fa <= 0) out.push(a)
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]) }
  }
  return out
}
// media silueta de arriba (x = 0) hacia abajo por la derecha → polígono completo
const mirror = (half: P2[]): P2[] => [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P2)]
function ccw(P: P2[]): P2[] { let A = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1] } return A < 0 ? P.slice().reverse() : P }
export const sym = (half: P2[]): P2[] => ccw(mirror(half))

// envolvente convexa de puntos 3D (fuerza bruta: son pocos) → planos {n, d} con n·p ≤ d adentro
export type Plane = { n: V3; d: number }
export function hullPlanes(pts: V3[]): Plane[] {
  const out: Plane[] = [], n = pts.length
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const u: V3 = [pts[j][0] - pts[i][0], pts[j][1] - pts[i][1], pts[j][2] - pts[i][2]], v: V3 = [pts[k][0] - pts[i][0], pts[k][1] - pts[i][1], pts[k][2] - pts[i][2]]
    let nn = cross(u, v); const L = Math.hypot(nn[0], nn[1], nn[2]); if (L < 1e-6) continue
    nn = [nn[0] / L, nn[1] / L, nn[2] / L]
    let d = dot(nn, pts[i]), pos = 0, neg = 0
    for (const p of pts) { const s = dot(nn, p) - d; if (s > 1e-6) pos++; else if (s < -1e-6) neg++ }
    if (pos && neg) continue
    if (pos) { nn = [-nn[0], -nn[1], -nn[2]]; d = -d }
    if (!out.some((q) => dot(q.n, nn) > 1 - 1e-7 && Math.abs(q.d - d) < 1e-4)) out.push({ n: nn, d })
  }
  return out
}

// ---------------------------------------------------------------------------------
// La cara

export type Cara = {
  L: number; W: number; P: number; sL: number
  ys: number; ym: number; yTop: number        // raíz de la nariz, mentón, punto alto del sellado
  Zf: (x: number, y: number) => number         // piel
  A: (y: number) => number                      // media anchura de la cabeza a la altura y
  sello: P2[]                                   // contorno de sellado (x, y), antihorario
  narizW: (y: number) => number
}
export function cara(L: number, W: number, P: number): Cara {
  const sL = L / 120, sW = W / 142
  const S = (v: number[]) => v.map((y) => y * sL)
  // perfil medio sin nariz (z del plano medio a cada altura)
  const zmid = pchip(S([-112, -92, -80, -72, -66, -57, -45, -34, -24, -12, 0, 15, 30, 45, 60, 92]), [-62, -52, -36, -19, -9, -1.5, -5, 1.5, -0.5, 3, 0, -6, -11, -13, -9, -7])
  const Ar = pchip(S([-112, -80, -60, -40, -20, 0, 20, 40, 70]), [0.3, 0.36, 0.42, 0.45, 0.47, 0.49, 0.51, 0.52, 0.52].map((k) => k * W))
  const ys = 50 * sL, ym = -71 * sL, yg = -47 * sL, Xg = 0.37 * W
  const yJaw = (x: number) => { const r = Math.abs(x) / Xg; return r >= 1 ? -1e9 : yg + (ym - yg) * Math.sqrt(1 - r * r) }
  // cuencas de los ojos y arco de las cejas (el sellado tiene que pasar por debajo)
  const eyeX = 32 * sW, eyeY = ys - 4 * sL, browY = ys + 13 * sL
  const base = (x: number, y: number) => {
    const A = Ar(y), D = 1.05 * A, ax = Math.abs(x)
    let z = ax < A ? zmid(y) - D * (1 - Math.sqrt(1 - (ax / A) ** 2)) : zmid(y) - D - 3 * (ax - A)
    const j = yJaw(x)
    if (y < j) z -= 2.2 * Math.pow(j - y, 1.3)                             // debajo de la mandíbula: el cuello
    const e = ((ax - eyeX) / (17 * sW)) ** 2 + ((y - eyeY) / (12 * sL)) ** 2
    if (e < 1) z -= 9 * (1 - e) ** 2
    const bq = ((ax - eyeX) / (24 * sW)) ** 2 + ((y - browY) / (6 * sL)) ** 2
    if (bq < 1) z += 3.5 * (1 - bq) ** 2
    return z
  }
  // nariz: un relieve sobre la cara, con el dorso recto de la raíz a la punta (punta redondeada) y una
  // sección que se abre hacia las aletas; se suma a la cara (no hay escalones donde termina)
  const yt = 12 * sL, zs = zmid(ys) + 3
  const narizW = pchip(S([0, 4, 12, 25, 50, 60]), [11, 17, 16, 12, 8, 7].map((k) => k * Math.sqrt(sW)))
  const dorso = (y: number) => {
    if (y <= 0 || y >= ys + 8 * sL) return -1e9
    if (y < yt) { const t = 1 - y / yt; return P * Math.sqrt(Math.max(0, 1 - t * t)) }
    const t = (y - yt) / (ys - yt)
    return P + (zs - P) * t - 2.2 * Math.sin(Math.PI * Math.min(1, t))      // dorso apenas cóncavo
  }
  const Zf = (x: number, y: number) => {
    const zb = base(x, y), zd = dorso(y)
    if (zd < -1e8) return zb
    const w = narizW(y), r = x / w
    if (r * r >= 1) return zb
    const hh = Math.max(0, zd - base(0, y))
    // la punta de la sección es el dorso; hacia la raíz (y > ys) el relieve se apaga
    const fade = y > ys ? Math.max(0, 1 - (y - ys) / (8 * sL)) : 1
    return zb + hh * fade * Math.pow(1 - r * r, 1.5)
  }
  // contorno de sellado: sobre el puente de la nariz, por debajo de los ojos, mejillas, mandíbula y mentón
  const yTop = ys - 15 * sL, wn = narizW(yTop)
  const jaw = (x: number) => yJaw(x) + 6 * sL
  const half: P2[] = [
    [0, yTop], [wn + 4, yTop - 2.5 * sL], [0.16 * W, yTop - 9 * sL], [0.25 * W, 12 * sL], [0.345 * W, -2 * sL], [0.36 * W, -21 * sL], [0.35 * W, -38 * sL],
    [40 * sW, jaw(40 * sW)], [26 * sW, jaw(26 * sW)], [12 * sW, jaw(12 * sW)], [0, ym + 6 * sL],
  ]
  const ring = sym(half)
  const sello = catmull(ring, 10)
  return { L, W, P, sL, ys, ym, yTop, Zf, A: Ar, sello, narizW }
}
// Catmull-Rom centrípeta cerrada: k puntos por tramo
function catmull(P: P2[], k: number): P2[] {
  const n = P.length, out: P2[] = []
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n]
    const tj = (a: P2, b: P2) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-6
    const t0 = 0, t1 = t0 + tj(p0, p1), t2 = t1 + tj(p1, p2), t3 = t2 + tj(p2, p3)
    for (let s = 0; s < k; s++) {
      const t = t1 + ((t2 - t1) * s) / k
      const L = (a: P2, b: P2, ta: number, tb: number): P2 => [((tb - t) * a[0] + (t - ta) * b[0]) / (tb - ta), ((tb - t) * a[1] + (t - ta) * b[1]) / (tb - ta)]
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3)
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3)
      out.push(L(B1, B2, t1, t2))
    }
  }
  return out
}

// ---------------------------------------------------------------------------------
// Estándar NPX-M1: contorno del plano de unión y orejetas (en coordenadas de interfaz A, B)

export const BETA = 6                                        // el eje de la máscara mira 6° hacia abajo
// frente QUILLA: boca (contorno de la cara de adelante) y montaje de los filtros
export const BOCA: P2[] = [[0, 24], [21, 17], [34, 0], [33, -21], [21, -37], [0, -41]]
// filtros: eje a TAU del plano de unión (mira afuera, PHI hacia abajo); T es el centro de la cara del zócalo
export const MONTAJE = { tau: 44, phi: -22, T: [46, -25, 19] as V3 }
export const NPX_M1 = {
  // media silueta, de arriba (A = 0) hacia abajo por la derecha
  contorno: [[0, 54], [14, 51], [40, 33], [54, 8], [53, -18], [41, -41], [19, -55], [0, -57]] as P2[],
  pared: 3,                                                  // espesor de pared de las dos piezas en el plano de unión
  chaflan: 0.8,                                              // bisel de 45° en el borde de la cama (pata de elefante y línea de partición)
  // orejetas: tornillo M3 a 7 mm del contorno; la quinta, bajo el mentón
  orejetas: [[48, 30], [-48, 30], [48, -38], [-48, -38], [0, -64]] as P2[],
  rOrejeta: 6, frenteAlto: 5.5, faldonAlto: 8,
  tornillo: { d: 3, cabeza: 5.5, tuerca: 5.5, tuercaAlto: 2.4, largo: 14 },
  version: '1.0',
}

// ---------------------------------------------------------------------------------
// Medidas derivadas

export type Frame = { sb: number; cb: number; ex: V3; ev: V3; en: V3 }
export type Dims = ReturnType<typeof derive>

const N_RAD = 48

// casco del frente QUILLA (estándar: no depende de la cara)
let hullCache: { HF: number; Boca: P2[]; side: Plane[]; Hout: (A: number, B: number, C: number) => number } | null = null
export function frenteHull() {
  if (hullCache) return hullCache
  const HF = 46, I0 = sym(NPX_M1.contorno), Boca = sym(BOCA)
  const pts: V3[] = [...I0.map(([x, y]) => [x, y, 0] as V3), ...Boca.map(([x, y]) => [x, y, HF] as V3)]
  const side = hullPlanes(pts).filter((p) => Math.abs(p.n[2]) < 0.999)
  const Hout = (A: number, B: number, C: number) => { let m = -Infinity; for (const p of side) { const v = p.n[0] * A + p.n[1] * B + p.n[2] * C - p.d; if (v > m) m = v } return m }
  hullCache = { HF, Boca, side, Hout }
  return hullCache
}

export function derive(o: MascaraOpts) {
  const hol = holgurasDe(o.material, o.cal ?? null), c = hol.desliza, cP = hol.presion, cF = hol.paso
  const h = o.quality === 'exportar' ? 0.36 : 0.8, hFino = o.quality === 'exportar' ? 0.26 : 0.42
  const F = cara(o.largo, o.ancho, o.nariz)
  const sb = Math.sin((BETA * Math.PI) / 180), cb = Math.cos((BETA * Math.PI) / 180)
  const fr: Frame = { sb, cb, ex: [1, 0, 0], ev: [0, cb, sb], en: [0, -sb, cb] }
  const toLocal = (x: number, y: number, z: number): V3 => [x, y * cb + z * sb, -y * sb + z * cb]
  const toWorldL = (a: number, b: number, c2: number): V3 => [a, b * cb - c2 * sb, b * sb + c2 * cb]
  const g = 0.55 * o.espuma                                // la espuma queda a ~55 % de su espesor apretada

  // cara vista a lo largo del eje: c de la piel (y de la piel + espuma) para cada (a, b), en una grilla
  const ga = { a0: -96, b0: -118, s: 0.6, na: 321, nb: 351 }
  const cSkin = new Float32Array(ga.na * ga.nb), cOff = new Float32Array(ga.na * ga.nb)
  const solveC = (a: number, b: number, gap: number, c0: number) => {
    let cc = c0
    for (let it = 0; it < 12; it++) {
      const y = b * cb - cc * sb, z = b * sb + cc * cb, Fz = z - F.Zf(a, y) - gap
      const dzy = (F.Zf(a, y + 0.05) - F.Zf(a, y - 0.05)) / 0.1
      const der = cb + sb * dzy
      const step = Fz / Math.max(0.2, der)
      cc -= step
      if (Math.abs(step) < 1e-4) break
    }
    return cc
  }
  for (let j = 0; j < ga.nb; j++) {
    let cs = 0, co = 0
    for (let i = 0; i < ga.na; i++) {
      const a = ga.a0 + i * ga.s, b = ga.b0 + j * ga.s
      cs = solveC(a, b, 0, i === 0 ? 0 : cs); co = solveC(a, b, g, i === 0 ? 0 : co)
      cSkin[i + ga.na * j] = cs; cOff[i + ga.na * j] = co
    }
  }
  const look = (G: Float32Array, a: number, b: number) => {
    const fx = clamp((a - ga.a0) / ga.s, 0, ga.na - 1.001), fy = clamp((b - ga.b0) / ga.s, 0, ga.nb - 1.001)
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, k = i + ga.na * j
    const v00 = G[k], v10 = G[k + 1], v01 = G[k + ga.na], v11 = G[k + ga.na + 1]
    const v = v00 + (v10 - v00) * tx + (v01 - v00) * ty + (v11 - v10 - v01 + v00) * tx * ty
    const gx = ((v10 - v00) * (1 - ty) + (v11 - v01) * ty) / ga.s, gy = ((v01 - v00) * (1 - tx) + (v11 - v10) * tx) / ga.s
    return { v, gx, gy }
  }

  // sellado en coordenadas locales (sobre la piel + espuma)
  const selloL = F.sello.map(([x, y]) => { const z = F.Zf(x, y) + g; return toLocal(x, y, z) })
  const bTop = Math.max(...selloL.map((p) => p[1])), bBot = Math.min(...selloL.map((p) => p[1]))
  const I0 = sym(NPX_M1.contorno)
  const iB0 = Math.min(...I0.map((p) => p[1])), iB1 = Math.max(...I0.map((p) => p[1]))
  const bOff = (bTop + bBot) / 2 - (iB0 + iB1) / 2          // el estándar se centra en el sellado

  // 48 radios: punto del estándar y punto del sellado sobre la misma semirrecta desde el centro
  const ray = (P: P2[], th: number) => {
    const dx = Math.cos(th), dy = Math.sin(th)
    let best = Infinity, k = 0, u = 0
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], det = ex * dy - ey * dx
      if (Math.abs(det) < 1e-12) continue
      const t = (ex * a[1] - ey * a[0]) / det, s = (dx * a[1] - dy * a[0]) / det
      if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9 && t < best) { best = t; k = i; u = s }
    }
    return { r: best, k, u }
  }
  const sel2: P2[] = selloL.map((p) => [p[0], p[1] - bOff])
  const rI = new Float64Array(N_RAD), rB = new Float64Array(N_RAD), cB = new Float64Array(N_RAD), th = new Float64Array(N_RAD)
  for (let k = 0; k < N_RAD; k++) {
    const t = Math.PI / 2 - (2 * Math.PI * k) / N_RAD
    th[k] = t
    rI[k] = ray(I0, t).r
    const q = ray(sel2, t), a = selloL[q.k], b = selloL[(q.k + 1) % selloL.length]
    rB[k] = q.r; cB[k] = a[2] + (b[2] - a[2]) * q.u
  }
  // plano de unión: lo justo para que el faldón tenga al menos 9 mm y ningún radio pase de 42°
  const TAN = Math.tan((42 * Math.PI) / 180)
  let cI = -Infinity
  for (let k = 0; k < N_RAD; k++) cI = Math.max(cI, cB[k] + Math.max(9, Math.abs(rB[k] - rI[k]) / TAN))
  cI = Math.ceil(cI * 2) / 2
  // el frente es siempre el mismo: si la nariz (o la boca) quedaría a menos de 9 mm de su cara de adentro
  // o de la rejilla, el plano de unión se corre hacia adelante y el faldón crece
  const frenteIn = frenteHull()
  const skinPts: P2[] = []
  for (let a = -56; a <= 56; a += 2) for (let b = -80; b <= 60; b += 2) if (convexD(sel2, a, b) < -6) skinPts.push([a, b])
  const holgNariz = (ci: number) => {
    let m = Infinity
    for (const [a, b] of skinPts) {
      const C = look(cSkin, a, b + bOff).v - ci
      if (C < -4) continue                                  // detrás del plano de unión manda el faldón
      m = Math.min(m, -(frenteIn.Hout(a, b, Math.max(0, C)) + 3), frenteIn.HF - 3 - 6 - C)
    }
    return m
  }
  let empuje = 0
  while (holgNariz(cI) < 9.5 && empuje < 30) { cI += 0.5; empuje += 0.5 }
  // contorno de sellado proyectado sobre el plano de unión (el reborde se mide desde acá)
  const selloPoly = new Poly(Array.from({ length: N_RAD }, (_, k) => [rB[k] * Math.cos(th[k]), rB[k] * Math.sin(th[k])] as P2))
  const Vr = new Float64Array(N_RAD)
  let tiltMax = 0
  for (let k = 0; k < N_RAD; k++) { Vr[k] = (rB[k] - rI[k]) / (cI - cB[k]); tiltMax = Math.max(tiltMax, (Math.atan(Math.abs(Vr[k])) * 180) / Math.PI) }

  const toI = (x: number, y: number, z: number): V3 => { const l = toLocal(x, y, z); return [l[0], l[1] - bOff, l[2] - cI] }
  const toW = (A: number, B: number, C: number): V3 => toWorldL(A, B + bOff, C + cI)
  // cara en coordenadas de interfaz: C de la piel y de la superficie de apoyo de la espuma
  const skinC = (A: number, B: number) => look(cSkin, A, B + bOff).v - cI
  const offC = (A: number, B: number) => { const r = look(cOff, A, B + bOff); return { v: r.v - cI, gx: r.gx, gy: r.gy } }

  // ---- frente QUILLA: envolvente del estándar (C = 0) y de la boca (C = HF), con dos planos de montaje
  const { HF, Boca, side } = frenteIn
  // montaje de los filtros: plano a 40° del eje, mirando afuera y 22° abajo; T es el centro del puerto
  const tau = (MONTAJE.tau * Math.PI) / 180, phi = (MONTAJE.phi * Math.PI) / 180
  const mR: V3 = [Math.cos(tau) * Math.cos(phi), Math.cos(tau) * Math.sin(phi), Math.sin(tau)]
  const T: V3 = MONTAJE.T
  const planes: Plane[] = side
  const Hout0 = (A: number, B: number, C: number) => { let m = -Infinity; for (const p of planes) { const v = p.n[0] * A + p.n[1] * B + p.n[2] * C - p.d; if (v > m) m = v } return m }
  // la cara del zócalo se corre hacia afuera hasta que el cuerpo del filtro (y un margen) queda fuera del casco
  const vUp0 = norm([-mR[0] * mR[2], -mR[1] * mR[2], 1 - mR[2] * mR[2]]), uT0 = norm(cross(vUp0, mR))
  const rBody = 32 / Math.sqrt(3) + 1.5
  let push = -10
  for (let a = 0; a < 360; a += 10) for (const r of [0, rBody / 2, rBody]) {
    const ca = Math.cos((a * Math.PI) / 180) * r, sa = Math.sin((a * Math.PI) / 180) * r
    const p: V3 = [T[0] + ca * uT0[0] + sa * vUp0[0], T[1] + ca * uT0[1] + sa * vUp0[1], T[2] + ca * uT0[2] + sa * vUp0[2]]
    // cuánto hay que correr el plano a lo largo de m para que este punto quede 2 mm afuera del casco
    let lo = -20, hi = 30
    for (let it = 0; it < 40; it++) { const md = (lo + hi) / 2; if (Hout0(p[0] + mR[0] * md, p[1] + mR[1] * md, p[2] + mR[2] * md) >= 2) hi = md; else lo = md }
    push = Math.max(push, hi)
  }
  const Tm: V3 = [T[0] + mR[0] * push, T[1] + mR[1] * push, T[2] + mR[2] * push]
  const mount = { m: mR, T: Tm, d: dot(mR, Tm), push }
  const Hout = (A: number, B: number, C: number) => { let m = -Infinity; for (const p of planes) { const v = p.n[0] * A + p.n[1] * B + p.n[2] * C - p.d; if (v > m) m = v } return m }
  // sección del frente a una altura C (para la boca, el asiento de la rejilla y la vista)
  const section = (C: number): P2[] => {
    let P: P2[] = [[-200, -200], [200, -200], [200, 200], [-200, 200]]
    for (const p of planes) { const l = Math.hypot(p.n[0], p.n[1]); if (l < 1e-9) continue; P = clipHalf(P, p.n[0], p.n[1], p.d - p.n[2] * C) }
    // sin vértices repetidos (los planos casi paralelos dejan aristas de largo cero)
    const Q: P2[] = []
    for (const p of P) if (!Q.length || Math.hypot(p[0] - Q[Q.length - 1][0], p[1] - Q[Q.length - 1][1]) > 0.05) Q.push(p)
    while (Q.length > 2 && Math.hypot(Q[0][0] - Q[Q.length - 1][0], Q[0][1] - Q[Q.length - 1][1]) <= 0.05) Q.pop()
    return ccw(Q)
  }
  const tF = 3.0                                            // pared del frente
  const front = section(HF)
  const seat = inset(front, 3.2)                            // asiento de la rejilla (3,2 mm de borde)
  const seatDepth = 3, ledge = 6.5
  const open0 = inset(seat, ledge)                          // boca libre del reborde
  // tornillos de la rejilla: cuatro, en las esquinas del asiento
  const seatScrews: P2[] = (() => {
    const out: P2[] = []
    const want: P2[] = [[22, 10], [-22, 10], [22, -26], [-22, -26]]
    for (const w of want) {
      // el punto del asiento más cercano a la esquina pedida, 5 mm adentro
      const S5 = inset(seat, 5)
      let best = Infinity, bp: P2 = w
      for (let i = 0; i < S5.length; i++) {
        const a = S5[i], b = S5[(i + 1) % S5.length]
        for (let t = 0; t <= 1; t += 0.02) { const p: P2 = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], d = Math.hypot(p[0] - w[0], p[1] - w[1]); if (d < best) { best = d; bp = p } }
      }
      out.push(bp)
    }
    return out
  })()
  const inserto = { d: 4.0, prof: 6.0, boss: 7 }            // inserto M3 × 5,7 de calor (Ø exterior ~4,6)

  // ---- filtros: marco del puerto (u horizontal, v hacia arriba en la impresión, eje = m)
  const vUp = norm([-mR[0] * mR[2], -mR[1] * mR[2], 1 - mR[2] * mR[2]])   // e_C proyectado sobre el plano
  const uT = norm(cross(vUp, mR))
  const filtro = {
    Sb: 32, Lb: 21, pared: 2.4, tapa: 2.4,                // cuerpo
    Ss: 21, Ls: 6.5, Sbore: 14,                           // espiga y paso de aire
    agujero: 4.2, paso: 5.5,                              // perforaciones de la tapa
    port: 21 + 2 * cP,
  }
  const portRing = filtro.Sb + 2                           // el zócalo es 1 mm más ancho que el filtro por lado

  // ---- faldón
  const fal = { land: 12.5, tland: 2.6, k: 1.6, pared: NPX_M1.pared, bisel: 1.6 }
  // orejas para correas de 25 mm: arriba y abajo de cada lado, prolongan las orejetas laterales
  const orejas = NPX_M1.orejetas.slice(0, 4).map(([x, y]) => {
    const up = y > 0, s = Math.sign(x)
    const ang = up ? (25 * Math.PI) / 180 : (-20 * Math.PI) / 180
    const dir: P2 = [s * Math.cos(ang), Math.sin(ang)]
    const E: P2 = [x + dir[0] * 15, y + dir[1] * 15]
    return { s, up, dir, E, largo: 34, ancho: 12, ranura: { l: 26.5, w: 4.4 } }
  })

  return {
    o, hol, c, cP, cF, h, hFino, F, fr, g, toLocal, toWorldL, toI, toW, skinC, offC, bOff, cI, ga, look, cSkin,
    I0, N: N_RAD, th, rI, rB, cB, Vr, tiltMax, selloL, empuje, selloPoly,
    HF, Boca, planes, side, Hout, section, tF, front, seat, seatDepth, ledge, open0, seatScrews, inserto,
    mount, uT, vUp, filtro, portRing, fal, orejas,
  }
}

// ---------------------------------------------------------------------------------
// Campos (en coordenadas de INTERFAZ). Cada uno es negativo adentro de la pieza.

// contorno del faldón a la altura C: polígono estrellado de 48 radios (cada radio, una recta)
export function faldonOutline(D: Dims) {
  const { N, th, rI, Vr } = D
  const cs = Float64Array.from(th, (t) => Math.cos(t)), sn = Float64Array.from(th, (t) => Math.sin(t))
  const dth = (2 * Math.PI) / N
  // distancia 3D aproximada al contorno (con el signo), normal hacia afuera y velocidad del contorno
  return (A: number, B: number, C: number): { d: number; nx: number; ny: number } => {
    let t = Math.PI / 2 - Math.atan2(B, A); if (t < 0) t += 2 * Math.PI
    const k0 = Math.floor(t / dth)
    let best = Infinity, bnx = 0, bny = 0, bv = 0, inside = false
    for (let q = -3; q <= 3; q++) {
      const i = (((k0 + q) % N) + N) % N, j = (i + 1) % N
      const ri = Math.max(4, rI[i] - Vr[i] * C), rj = Math.max(4, rI[j] - Vr[j] * C)
      const ax = ri * cs[i], ay = ri * sn[i], bx = rj * cs[j], by = rj * sn[j]
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2)
      const u = clamp(((A - ax) * dx + (B - ay) * dy) / L2, 0, 1), ex = A - ax - u * dx, ey = B - ay - u * dy, d2 = ex * ex + ey * ey
      if (d2 < best) { best = d2; bnx = -dy / L; bny = dx / L; bv = (1 - u) * Vr[i] + u * Vr[j] }
    }
    // adentro: el punto está del mismo lado que el centro respecto del segmento de su sector
    {
      const i = ((k0 % N) + N) % N, j = (i + 1) % N
      const ri = Math.max(4, rI[i] - Vr[i] * C), rj = Math.max(4, rI[j] - Vr[j] * C)
      const ax = ri * cs[i], ay = ri * sn[i], bx = rj * cs[j], by = rj * sn[j]
      const sp = (bx - ax) * (B - ay) - (by - ay) * (A - ax), s0 = (bx - ax) * (0 - ay) - (by - ay) * (0 - ax)
      inside = sp * s0 > 0
    }
    // la normal (antihorario → afuera es (dy, −dx)); se orienta hacia afuera del centro
    if (bnx * A + bny * B < 0) { bnx = -bnx; bny = -bny }
    const radial = Math.hypot(A, B) > 1e-9 ? (bnx * A + bny * B) / Math.hypot(A, B) : 1
    const vn = bv * radial                                   // el contorno crece hacia atrás (C < 0) a razón vn
    const d = (inside ? -1 : 1) * Math.sqrt(best)
    return { d: d / Math.sqrt(1 + vn * vn), nx: bnx, ny: bny }
  }
}

export function faldonField(D: Dims): Fn3 {
  const out = faldonOutline(D), { fal, offC } = D, t = fal.pared, ch = NPX_M1.chaflan
  const lugs = lugField(D, 'faldon', (A, B, C) => out(A, B, C).d)
  return (A, B, C) => {
    if (C > 1 || C < -80) return Math.max(C, -80 - C)
    const o = out(A, B, C), dO = o.d
    const fc = offC(A, B), q = (C - fc.v) / Math.sqrt(1 + fc.gx * fc.gx + fc.gy * fc.gy)   // > 0 delante de la espuma
    // pared
    const wall = Math.max(dO, -(dO + t))
    // reborde de apoyo + cartela: todo se mide desde el contorno de sellado (el del faldón a la altura de la
    // cara en este punto), así la cartela queda con su pendiente respecto del eje de impresión aunque la
    // pared se incline; el borde interior del reborde se ancla a la cara a lo largo del radio
    let land = 1e9
    if (-dO > -2 && -dO < fal.land + 8) {
      const sr = -D.selloPoly.d(A, B)
      if (sr > -2 && sr < fal.land + 3) {
        const r = Math.hypot(A, B) || 1, kk = Math.max(0, 1 - Math.max(0, fal.land - sr) / r)
        const cIn = offC(A * kk, B * kk).v
        const cg = cIn + fal.tland + fal.k * Math.max(0, fal.land - sr)
        land = Math.max(dO, sr - fal.land, (C - cg) / Math.sqrt(1 + fal.k * fal.k))
      }
    }
    let f = Math.min(wall, land)
    f = Math.max(f, -q, C, (convexD(D.I0, A, B) + ch + C) / Math.SQRT2)   // delante de la espuma, detrás del plano, bisel a 45° en la cama
    f = Math.max(f, (dO + fal.bisel - q) / Math.SQRT2)          // bisel del borde que toca la cara (sin filo)
    return Math.min(f, lugs(A, B, C))
  }
}

// orejetas del plano de unión (y orejas de las correas, en el faldón)
export function lugField(D: Dims, part: 'frente' | 'faldon', inner?: Fn3): Fn3 {
  const S = NPX_M1, rl = S.rOrejeta, hole = S.tornillo.d / 2 + D.cF / 2 + 0.05, ch = S.chaflan
  const hullD: Fn3 = inner ?? ((A, B) => convexD(D.I0, A, B))
  const caps = S.orejetas.map(([x, y]) => {
    // de un punto 4 mm adentro del contorno hasta el tornillo
    const L = Math.hypot(x, y), ix = x - (x / L) * 11, iy = y - (y / L) * 11
    return { x, y, ix, iy }
  })
  const capD = (A: number, B: number, k: { x: number; y: number; ix: number; iy: number }) => {
    const dx = k.x - k.ix, dy = k.y - k.iy, L2 = dx * dx + dy * dy, u = clamp(((A - k.ix) * dx + (B - k.iy) * dy) / L2, 0, 1)
    return Math.hypot(A - k.ix - u * dx, B - k.iy - u * dy) - rl
  }
  const ears = part === 'faldon' ? D.orejas : []
  const stadium = (A: number, B: number, cx: number, cy: number, ux: number, uy: number, l: number, w: number) => {
    // estadio de largo l (a lo largo de u) y ancho w
    const px = A - cx, py = B - cy, along = px * ux + py * uy, across = -px * uy + py * ux
    const a = Math.max(0, Math.abs(along) - (l - w) / 2)
    return Math.hypot(a, across) - w / 2
  }
  const nut = S.tornillo.tuerca + 2 * 0.15, nutH = S.tornillo.tuercaAlto + 0.6
  return (A, B, C) => {
    const H = part === 'frente' ? S.frenteAlto : S.faldonAlto
    const z0 = part === 'frente' ? 0 : -H, z1 = part === 'frente' ? H : 0
    if (C < z0 - 2 || C > z1 + 2) return Math.max(z0 - C, C - z1)
    let d2 = 1e9
    for (const k of caps) d2 = Math.min(d2, capD(A, B, k))
    let f = Math.max(d2, z0 - C, C - z1)
    // bisel de la cama (la cara C = 0 de las dos piezas)
    f = Math.max(f, (d2 + ch - Math.abs(C)) / Math.SQRT2)
    // orejas de las correas: placa de 5 mm con la ranura
    for (const e of ears) {
      const ux = -e.dir[1], uy = e.dir[0]
      const plate = Math.min(stadium(A, B, e.E[0], e.E[1], ux, uy, e.largo, e.ancho), capD(A, B, { x: e.E[0], y: e.E[1], ix: e.E[0] - e.dir[0] * 15, iy: e.E[1] - e.dir[1] * 15 }) + rl - 5)
      let pf = Math.max(plate, -5 - C, C)
      pf = Math.max(pf, (plate + ch - Math.abs(C)) / Math.SQRT2)
      const slot = stadium(A, B, e.E[0] + e.dir[0] * 1, e.E[1] + e.dir[1] * 1, ux, uy, e.ranura.l, e.ranura.w)
      pf = Math.max(pf, -slot)
      f = Math.min(f, pf)
    }
    // agujeros (paso M3) y, en el faldón, el alojamiento de la tuerca abierto hacia la cara
    for (const k of caps) {
      const r = Math.hypot(A - k.x, B - k.y)
      f = Math.max(f, hole - r)
      if (part === 'faldon') {
        const pocket = Math.max(hexD(A - k.x, B - k.y, nut), C - (-H + nutH))
        f = Math.max(f, -pocket)
      }
    }
    // no invadir el interior de la máscara (las orejetas quedan afuera de la pared)
    f = Math.max(f, -(hullD(A, B, C) + 0.5 * NPX_M1.pared))
    return f
  }
}

export function frenteField(D: Dims): Fn3 {
  const { Hout, HF, tF, seat, seatDepth, open0, seatScrews, inserto, mount, uT, vUp, filtro, portRing } = D
  const lugs = lugField(D, 'frente'), ch = NPX_M1.chaflan
  const m = mount.m, T = mount.T
  const ledgeTop = HF - seatDepth, ledgeBot = ledgeTop - 4, Bt = Math.max(...D.Boca.map((p) => p[1]))
  return (A, B, C) => {
    if (C < -1 || C > HF + 1) return Math.max(-C, C - HF)
    const ho = Hout(A, B, C)
    let f = Math.max(ho, -C, C - HF)
    f = Math.max(f, (ho + ch - C) / Math.SQRT2, (ho + 1.2 - (HF - C)) / Math.SQRT2)
    // boca: el reborde de la rejilla, con 45° por debajo; refuerzos alrededor de los insertos
    let dOpen = convexD(open0, A, B)
    for (const [sx, sy] of seatScrews) dOpen = Math.max(dOpen, inserto.boss - Math.hypot(A - sx, B - sy))
    const cav = Math.max(ho + tF, dOpen - Math.max(0, ledgeBot - C))
    f = Math.max(f, -cav)
    // asiento de la rejilla
    f = Math.max(f, -Math.max(convexD(seat, A, B), ledgeTop - C))
    // insertos M3 de la rejilla (con punta cónica)
    for (const [sx, sy] of seatScrews) {
      const r = Math.hypot(A - sx, B - sy), z = ledgeTop - C
      const hole = Math.max(r - inserto.d / 2, -z - 0.1, z - inserto.prof - Math.max(0, inserto.d / 2 - r))
      f = Math.max(f, -hole)
    }
    // filtros: zócalo hexagonal que sale del casco a lo largo del eje del filtro (cara en w = 0) y puerto
    // a presión que atraviesa zócalo y pared (simétricos en A)
    const pA = Math.abs(A) - T[0], pB = B - T[1], pC = C - T[2]
    const w = m[0] * pA + m[1] * pB + m[2] * pC
    if (w > -34 && w < 2) {
      const u = uT[0] * pA + uT[1] * pB + uT[2] * pC, v = vUp[0] * pA + vUp[1] * pB + vUp[2] * pC
      const hb = hexD(u, v, portRing)
      let bossF = Math.max(hb, w, -w - 32, -(ho + tF + 0.6))
      bossF = Math.max(bossF, (hb + 1 + w) / Math.SQRT2)                 // bisel del borde de la cara
      f = Math.min(f, Math.max(bossF, -C))
      const port = Math.max(hexD(u, v, filtro.port), w - 1, -w - 32)
      f = Math.max(f, -port)
    }
    // aleta de la quilla: sigue la arista de arriba desde el plano de unión
    if (Math.abs(A) < 3 && B > 0) {
      const t = C / HF, bR = 54 + (Bt - 54) * t
      const fin = Math.max(Math.abs(A) - 1.4, ho - 3.2, -ho - tF, bR - 16 - B, C - (HF - 7), -C)
      f = Math.min(f, Math.max(fin, (Math.abs(A) - 1.4 + ho - 3.2 + 1.2) / Math.SQRT2))
    }
    return Math.min(f, lugs(A, B, C))
  }
}

// rejilla: placa del asiento con lamas a 40° del eje (marco propio: C' = 0 en la cara de atrás)
export function rejillaField(D: Dims): Fn3 {
  const { seat, open0, seatScrews, inserto, c } = D
  const plate = inset(seat, c), vent = inset(open0, 1.2), T = 6, phi = (40 * Math.PI) / 180
  const pB = 5, pn = pB * Math.cos(phi), ts = 1.6, cs = Math.cos(phi), sn = Math.sin(phi)
  const ribs = [-14, 0, 14]
  return (A, B, Cp) => {
    const dp = convexD(plate, A, B)
    let f = Math.max(dp, -Cp, Cp - T)
    f = Math.max(f, (dp + 0.8 - (T - Cp)) / Math.SQRT2)      // bisel del borde de adelante
    let dv = convexD(vent, A, B)
    for (const [sx, sy] of seatScrews) dv = Math.max(dv, inserto.boss + 0.8 - Math.hypot(A - sx, B - sy))
    if (dv < 0) {
      // lamas: planos con normal (0, cos φ, sin φ); van hacia abajo al avanzar
      const s = B * cs + Cp * sn, r = ((s % pn) + pn) % pn
      const slat = Math.abs(r - pn / 2) - ts / 2
      let rib = 1e9
      for (const x of ribs) rib = Math.min(rib, Math.abs(A - x) - 0.8)
      f = Math.max(f, -Math.max(dv, -slat, -rib))             // el hueco: dentro de la ventilación y fuera de lamas y nervios
    }
    // tornillos de cabeza cónica (90°)
    for (const [sx, sy] of seatScrews) {
      const r = Math.hypot(A - sx, B - sy)
      f = Math.max(f, -(r - (1.7 + D.cF / 2) - Math.max(0, Cp - (T - 1.8))))
    }
    return f
  }
}

// filtro: marco propio (u, v, w), w = 0 en la tapa perforada (sobre la cama), la espiga hacia +w
export function filtroField(D: Dims): Fn3 {
  const F = D.filtro, Sb = F.Sb, Lb = F.Lb, inner = Sb - 2 * F.pared, Sbo = F.Sbore
  const holes: P2[] = [[0, 0]]
  for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k; holes.push([F.paso * Math.cos(a), F.paso * Math.sin(a)]) }
  for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k; holes.push([2 * F.paso * Math.cos(a), 2 * F.paso * Math.sin(a)]); holes.push([F.paso * (Math.cos(a) + Math.cos(a + Math.PI / 3)), F.paso * (Math.sin(a) + Math.sin(a + Math.PI / 3))]) }
  const cone = (inner - Sbo) / 2
  return (u, v, w) => {
    const hb = hexD(u, v, Sb)
    let f = Math.max(hb, -w, w - Lb)
    f = Math.max(f, (hb + 1.2 - w) / Math.SQRT2, (hb + 1.2 - (Lb - w)) / Math.SQRT2)
    // dos ranuras en V alrededor del cuerpo
    for (const z of [8, 13]) f = Math.max(f, -(-hb + Math.abs(w - z) - 0.9) / Math.SQRT2)
    const hs = hexD(u, v, F.Ss)
    let sp = Math.max(hs, Lb - 0.5 - w, w - (Lb + F.Ls))
    sp = Math.max(sp, (hs + 0.6 - (Lb + F.Ls - w)) / Math.SQRT2)
    f = Math.min(f, sp)
    // hueco: cámara del cuerpo con techo a 45° hasta el paso de la espiga
    const top = Lb - cone - 1
    const cav = Math.max(hexD(u, v, inner) + Math.max(0, w - top), F.tapa - w)
    const bore = Math.max(hexD(u, v, Sbo), top - 0.5 - w)
    f = Math.max(f, -Math.min(cav, bore))
    // perforaciones de la tapa
    if (w < F.tapa + 1) {
      let dh = 1e9
      for (const [x, y] of holes) dh = Math.min(dh, hexD(u - x, v - y, F.agujero))
      f = Math.max(f, -Math.max(dh, w - F.tapa - 0.5))
    }
    return f
  }
}

// la cara como sólido (piel hacia atrás), para mirarla y medir holguras: en coordenadas de MUNDO
export function caraField(D: Dims): Fn3 {
  const Z = D.F.Zf
  return (x, y, z) => {
    const e = 0.05, zf = Z(x, y), gx = (Z(x + e, y) - Z(x - e, y)) / (2 * e), gy = (Z(x, y + e) - Z(x, y - e)) / (2 * e)
    return (z - zf) / Math.sqrt(1 + gx * gx + gy * gy)
  }
}

// ---------------------------------------------------------------------------------
// Aceleración: el campo se evalúa primero en una grilla gruesa (paso H); donde la interpolación queda
// a más de H·√3 de cero, el signo es seguro (los campos cambian a lo sumo 1 mm por mm) y se devuelve
// ese valor. Cerca de la superficie, donde el mallado busca los cruces y las normales, el campo exacto.
export function acelera(fn: Fn3, lo: V3, hi: V3, H: number): Fn3 {
  const nx = Math.ceil((hi[0] - lo[0]) / H) + 1, ny = Math.ceil((hi[1] - lo[1]) / H) + 1, nz = Math.ceil((hi[2] - lo[2]) / H) + 1
  const G = new Float32Array(nx * ny * nz), M = H * 1.75
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[i + nx * (j + ny * k)] = fn(lo[0] + i * H, lo[1] + j * H, lo[2] + k * H)
  return (x, y, z) => {
    const fx = (x - lo[0]) / H, fy = (y - lo[1]) / H, fz = (z - lo[2]) / H
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return fn(x, y, z)
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), tx = fx - i, ty = fy - j, tz = fz - k, o = i + nx * (j + ny * k)
    const a = G[o] + (G[o + 1] - G[o]) * tx, b = G[o + nx] + (G[o + nx + 1] - G[o + nx]) * tx
    const c = G[o + nx * ny] + (G[o + nx * ny + 1] - G[o + nx * ny]) * tx, d = G[o + nx * ny + nx] + (G[o + nx * ny + nx + 1] - G[o + nx * ny + nx]) * tx
    const e = a + (b - a) * ty, f = c + (d - c) * ty, v = e + (f - e) * tz
    return v > M || v < -M ? v : fn(x, y, z)
  }
}
