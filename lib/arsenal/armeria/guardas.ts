// ARSENAL · ARMERÍA — guardas. Dos maneras de construirlas, las dos con el mismo buje estándar
// (la cara de adelante recibe el ricasso de cualquier hoja, la de atrás el collar de cualquier mango,
// y la espiga pasa por el centro):
//
//   barra  brazos, remates, placas, pernos y gemas dibujados en el plano de la hoja (x, y), con un
//          relieve en z. Se imprime en dos mitades con la cara de corte sobre la cama.
//   plato  una tsuba: contorno en el plano (y, z), espesor hacia atrás, relieve y calados. Se imprime
//          de una pieza, con la cara de adelante sobre la cama (el cuello crece hacia arriba).

import type { Fn3 } from '../dc'
import { Poly, Line, Group, type Pt } from '../sdf2'
import { memo, slab, vgroove, hole, bolt, pins, rrect, ellipse, ngon2, stroke, spline, clamp, lerp, smooth, SQ2 } from './forma'
import { STD, recorteGuarda, ranuraEspiga, type Ctx } from './estandar'
import type { Estilo } from './hojas'

const angMod = (a: number, s: number) => a - s * Math.round(a / s)

export type Remate = { tipo: 'bola' | 'disco' | 'rombo' | 'bloque' | 'gancho'; r: number }
export type Brazo = {
  path: Pt[]                     // camino desde el buje hacia afuera (se suaviza)
  w: [number, number]            // ancho al principio y al final
  hz: [number, number]           // media altura (z) al principio y al final
  perfil?: 'plano' | 'cresta' | 'redondo' | 'nervio' | 'escalonado'
  remate?: Remate
  linea?: boolean                // línea de panel a lo largo
  recto?: boolean                // camino de tramos rectos (sin suavizar)
  espejo?: boolean               // también del otro lado (y → −y)
}
// buje: liso (con un anillo grabado), escalón (bloque de atrás más grande), blindado (placa con cuatro
// pernos), ranurado (tres ranuras a lo largo) o anillado (dos anillos en relieve alrededor)
export type Buje = { hyF: number; hzF: number; hyB: number; hzB: number; tipo?: 'liso' | 'escalon' | 'blindado' | 'ranurado' | 'anillado' }
export type Placa = { pts: Pt[]; hz: number; espejo?: boolean; borde?: boolean }
export type GuardaBarra = {
  tipo: 'barra'
  buje: Buje
  brazos: Brazo[]
  placas?: Placa[]
  gemas?: { x: number; y: number; r: number; espejo?: boolean }[]
  pernos?: { x: number; y: number; espejo?: boolean }[]
  ventilas?: { x0: number; x1: number; y: number; n: number; espejo?: boolean }
}
export type GuardaPlato = {
  tipo: 'plato'
  forma: 'circulo' | 'mokko' | 'cuadrado' | 'poligono' | 'estrella' | 'flor' | 'engranaje'
  R: number; Rz?: number; n?: number; t: number
  borde?: { w: number; h: number }
  calados?: 'radial' | 'media-luna' | 'ventanas' | 'petalos' | 'triangulos' | 'turbina' | 'rejilla'
  anillos?: number[]             // radios de anillos grabados en la cara de atrás
  rayos?: number                 // nervios radiales en relieve
  cuello?: { a: number; b: number }
  gemas?: { n: number; r: number; rg: number; a0?: number }
  pernos?: { n: number; r: number }
}
export type GuardaDef = { id: number; nombre: string; lema: string; estilo: Estilo[] } & (GuardaBarra | GuardaPlato)

// ---------------------------------------------------------------------------------
// barra

type BrazoG = { poly: Poly; line: Line; cum: number[]; pts: Pt[]; b: Brazo; rem: { c: Pt; dir: Pt } | null }
function brazoG(b: Brazo, sy: 1 | -1): BrazoG {
  const raw = b.path.map(([x, y]) => [x, sy * y] as Pt)
  const pts = raw.length > 2 && !b.recto ? spline(raw, 8) : raw
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const poly = new Poly(stroke(pts, (s) => lerp(b.w[0], b.w[1], s)))
  const n = pts.length, e = pts[n - 1], p = pts[n - 2], dl = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1
  return { poly, line: new Line(pts), cum, pts, b, rem: b.remate ? { c: e, dir: [(e[0] - p[0]) / dl, (e[1] - p[1]) / dl] } : null }
}
// posición a lo largo del brazo (0 en el buje, 1 en la punta) del vértice más cercano
function sDe(B: BrazoG, x: number, y: number): number {
  let bd = Infinity, bs = 0
  const P = B.pts
  for (let i = 1; i < P.length; i++) {
    const ax = P[i - 1][0], ay = P[i - 1][1], dx = P[i][0] - ax, dy = P[i][1] - ay, L2 = dx * dx + dy * dy || 1
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1), ex = x - ax - t * dx, ey = y - ay - t * dy, d = ex * ex + ey * ey
    if (d < bd) { bd = d; bs = B.cum[i - 1] + t * Math.sqrt(L2) }
  }
  return bs / (B.cum[B.cum.length - 1] || 1)
}

export function geomBarra(g: GuardaBarra) {
  const arms: BrazoG[] = []
  for (const b of g.brazos) { arms.push(brazoG(b, 1)); if (b.espejo) arms.push(brazoG(b, -1)) }
  const placas: { poly: Poly; inner: Line | null; hz: number }[] = []
  for (const p of g.placas ?? []) for (const sy of p.espejo ? [1, -1] : [1]) {
    const pts = p.pts.map(([x, y]) => [x, sy * y] as Pt), poly = new Poly(sy > 0 ? pts : [...pts].reverse())
    placas.push({ poly, inner: p.borde ? new Line([...pts, pts[0]].map(([x, y]) => { const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length; return [cx + (x - cx) * 0.8, cy + (y - cy) * 0.8] as Pt })) : null, hz: p.hz })
  }
  const gemas: { x: number; y: number; r: number }[] = []
  for (const q of g.gemas ?? []) { gemas.push(q); if (q.espejo) gemas.push({ ...q, y: -q.y }) }
  const pernos: Pt[] = []
  for (const q of g.pernos ?? []) { pernos.push([q.x, q.y]); if (q.espejo) pernos.push([q.x, -q.y]) }
  const vents: Line[] = []
  if (g.ventilas) { const v = g.ventilas; for (const sy of v.espejo ? [1, -1] : [1]) for (let k = 0; k < v.n; k++) { const x = v.x0 + ((v.x1 - v.x0) * k) / Math.max(1, v.n - 1); vents.push(new Line([[x, sy * v.y - 3.5], [x, sy * v.y + 3.5]])) } }
  // caja
  let x0 = STD.xG - 2, x1 = 2, y0 = -g.buje.hyB - 4, y1 = g.buje.hyB + 4, zt = Math.max(g.buje.hzB, g.buje.hzF) + 2
  for (const a of arms) { x0 = Math.min(x0, a.poly.bx0 - (a.b.remate?.r ?? 0) - 2); x1 = Math.max(x1, a.poly.bx1 + (a.b.remate?.r ?? 0) + 2); y0 = Math.min(y0, a.poly.by0 - (a.b.remate?.r ?? 0) - 2); y1 = Math.max(y1, a.poly.by1 + (a.b.remate?.r ?? 0) + 2); zt = Math.max(zt, a.b.hz[0], a.b.hz[1], a.b.remate?.r ?? 0) }
  for (const p of placas) { x0 = Math.min(x0, p.poly.bx0 - 2); x1 = Math.max(x1, p.poly.bx1 + 2); y0 = Math.min(y0, p.poly.by0 - 2); y1 = Math.max(y1, p.poly.by1 + 2); zt = Math.max(zt, p.hz) }
  const apoyo = (px: number, py: number, m: number) => {
    let top = 0
    for (const A of arms) if (A.poly.d(px, py, 2) < -m) top = Math.max(top, hzBrazo(A, px, py, A.line.d(px, py, 40)))
    for (const p of placas) if (p.poly.d(px, py, 2) < -m) top = Math.max(top, p.hz)
    if (px > STD.xG + 2 && px < -2 && Math.abs(py) < Math.min(g.buje.hyF, g.buje.hyB) - m - 4) top = Math.max(top, lerp(g.buje.hzF, g.buje.hzB, smooth(clamp(-px / -STD.xG, 0, 1))) - 0.3)
    return top
  }
  const pernosTop = pernos.map(([px, py]) => apoyo(px, py, 3))
  const gemasTop = gemas.map((q) => apoyo(q.x, q.y, q.r + 1))
  // pasadores en la cara de corte: a los costados de la espiga, dentro del buje
  const pinPts: Pt[] = [[STD.xG / 2, STD.T0.hy + 3.6], [STD.xG / 2, -(STD.T0.hy + 3.6)]]
  return { g, arms, placas, gemas, pernos, pernosTop, gemasTop, vents: vents.length ? new Group(vents) : null, box: { x0: Math.max(x0, STD.guardaAtras.xMin - 1), x1, y0, y1, zt: zt + 2 }, pinPts }
}
export type GeomBarra = ReturnType<typeof geomBarra>

// relieve de un brazo en (x, y)
function hzBrazo(A: BrazoG, x: number, y: number, dc: number): number {
  const s = sDe(A, x, y), w = lerp(A.b.w[0], A.b.w[1], s), hz = lerp(A.b.hz[0], A.b.hz[1], s), u = clamp(dc / Math.max(0.5, w / 2), 0, 1)
  switch (A.b.perfil ?? 'cresta') {
    case 'plano': return hz
    case 'redondo': return Math.max(0.6 * hz, hz * Math.sqrt(Math.max(0, 1 - u * u * 0.85)))
    case 'nervio': return hz * (0.8 + 0.2 * clamp(1 - u / 0.4, 0, 1))                        // costilla al centro
    case 'escalonado': return hz - clamp(dc - 0.5 * Math.max(0.5, w / 2), 0, 0.26 * hz)      // banda central en relieve, escalón a 45°
    default: return hz * (1 - 0.38 * u)
  }
}

export function campoBarra(G: GeomBarra, K: Ctx): Fn3 {
  const { g } = G, bj = g.buje
  const nA = G.arms.length
  return memo((x, y, t) => {
    // t[0..nA): distancia al trazo de cada brazo; t[nA..2nA): su relieve
    for (let i = 0; i < nA; i++) {
      const A = G.arms[i], d = A.poly.d(x, y, 6)
      t[i] = d
      t[nA + i] = d < 2 ? hzBrazo(A, x, y, A.line.d(x, y, 40)) : 0
    }
    let o = 2 * nA
    for (const p of G.placas) { t[o++] = p.poly.d(x, y, 6); t[o++] = p.inner ? p.inner.d(x, y, 3) : 1e9 }
    t[o++] = G.vents ? G.vents.d(x, y, 3) : 1e9
    let gm = 1e9, gi = -1
    for (let i = 0; i < G.gemas.length; i++) { const q = G.gemas[i], d = Math.hypot(x - q.x, y - q.y) - q.r; if (d < gm) { gm = d; gi = i } }
    t[o++] = gm; t[o++] = gi
  }, (t, x, y, z) => {
    const az = z
    // buje: prisma de sección redondeada que se ensancha hacia atrás (cuello de la guarda)
    const u = clamp(-x / -STD.xG, 0, 1), hy = lerp(bj.hyF, bj.hyB, smooth(u)), hzz = lerp(bj.hzF, bj.hzB, smooth(u))
    const rb = rrect(y, az, hy, hzz, 4)
    let f = Math.max(rb, x, STD.xG - x, (rb + x + 1.0) / SQ2, (rb + STD.xG - x + 1.2) / SQ2)
    switch (bj.tipo ?? 'liso') {
      case 'liso': f = Math.max(f, Math.min(0.5 - Math.abs(x - STD.xG / 2), rb + 0.5)); break    // anillo grabado
      case 'escalon': {
        const rb2 = rrect(y, az, bj.hyB + 1.4, bj.hzB + 0.9, 4.5), xs = STD.xG + 9
        f = Math.min(f, Math.max(rb2, x - xs, STD.xG - x, (rb2 + x - xs + 1.0) / SQ2, (rb2 + STD.xG - x + 1.2) / SQ2))
        f = Math.max(f, Math.min(0.45 - Math.abs(x - (STD.xG + 4.5)), rb2 + 0.45))
        break
      }
      case 'blindado': {
        const xc = STD.xG / 2, top = hzz + 1.1, d2 = rrect(x - xc, y, 6.6, hy - 4.5, 2)
        f = Math.min(f, Math.max(d2, az - top, (d2 + az - top + 0.7) / SQ2))
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          const px = xc + sx * 3.8, py = sy * (hy - 8), H = lerp(bj.hzF, bj.hzB, smooth(clamp(-px / -STD.xG, 0, 1))) + 1.1
          f = bolt(f, x, y, az, px, py, 1.8, H, 0.9)
        }
        break
      }
      case 'ranurado': if (x > STD.xG + 2.5 && x < -2.5) for (const yy of [0, 0.42 * hy, -0.42 * hy]) { const dl = Math.abs(y - yy); if (dl < 1) f = vgroove(f, dl, az, hzz, 0.6) } break
      case 'anillado': for (const xr of [-4.5, -15.5]) { const ra = rrect(y, az, hy + 0.9, hzz + 0.9, 4.5), dx = Math.abs(x - xr); f = Math.min(f, Math.max(ra, dx - 1.6, (ra + dx - 1.6 + 0.6) / SQ2)) } break
    }
    // brazos y remates
    for (let i = 0; i < nA; i++) {
      const A = G.arms[i]
      if (t[i] < 3) {
        const top = t[nA + i]
        let a = Math.max(t[i], az - top, (t[i] + az - top + 0.9) / SQ2)
        if (A.b.linea) { const dl = A.line.d(x, y, 4); a = vgroove(a, dl, az, top, 0.5) }
        f = Math.min(f, a)
      }
      if (A.rem) {
        const { c, dir } = A.rem, r = A.b.remate!.r, dx = x - c[0], dy = y - c[1]
        if (Math.abs(dx) < r + 3 && Math.abs(dy) < r + 3) {
          const ux = dx * dir[0] + dy * dir[1], uy = -dx * dir[1] + dy * dir[0]
          let rm: number
          switch (A.b.remate!.tipo) {
            case 'bola': rm = Math.hypot(dx, dy, az) - r; break
            case 'disco': { const d2 = Math.hypot(dx, dy) - r; rm = slab(d2, az, r * 0.62, 1.2); rm = vgroove(rm, Math.abs(Math.hypot(dx, dy) - r * 0.55), az, r * 0.62, 0.5); break }
            case 'rombo': { const d2 = (Math.abs(ux) / 1.25 + Math.abs(uy)) / Math.hypot(1, 1 / 1.25) - r * 0.72; rm = Math.max(d2, az - r * 0.7 * (1 - 0.45 * clamp((Math.abs(ux) / 1.25 + Math.abs(uy)) / r, 0, 1))); break }
            case 'gancho': {
              const ang = Math.atan2(uy - r, ux), ring = Math.abs(Math.hypot(ux, uy - r) - r) - 0.3 * r
              const tip: Pt = [r * Math.cos(2.5), r + r * Math.sin(2.5)]
              const d2 = ang > -Math.PI / 2 - 0.15 && ang < 2.5 ? ring : Math.hypot(ux - tip[0], uy - tip[1]) - 0.3 * r * 0.6
              rm = slab(d2, az, r * 0.5, 0.9); break
            }
            default: { const d2 = rrect(ux, uy, r, r * 0.7, 1.5); rm = slab(d2, az, r * 0.65, 1.2) }
          }
          f = Math.min(f, rm)
        }
      }
    }
    // placas superpuestas
    let o = 2 * nA
    for (const p of G.placas) {
      const dp = t[o++], di = t[o++]
      if (dp < 3) { let pl = slab(dp, az, p.hz, 1.0); if (di < 1) pl = vgroove(pl, di, az, p.hz, 0.45); f = Math.min(f, pl) }
    }
    const dv = t[o++], gm = t[o++], gi = t[o++]
    G.pernos.forEach(([px, py], i) => { const top = G.pernosTop[i]; if (top > 0) f = bolt(f, x, y, az, px, py, 2.6, top, 1.3) })
    if (dv < 1.6 && az > 2) f = Math.max(f, Math.min(1.1 - dv, az - (bj.hzB - 1.4)))   // ventilas en la cara del buje
    if (gi >= 0 && gm < 1) {
      // bolsillo de la gema (una por cara): fondo plano 1,6 mm bajo la superficie local
      const top = G.gemasTop[gi]
      if (top > 0) f = Math.max(f, Math.min(-gm, az - (top - 1.6)))
    }
    f = Math.max(f, (f - z + 0.5) / SQ2)                    // línea de partición en V
    f = Math.max(f, -z)
    f = ranuraEspiga(K, f, y, z)
    f = pins(f, x, y, z, G.pinPts, 0.875 + K.cF / 2)
    return recorteGuarda(K, f, x, y)
  })
}

// ---------------------------------------------------------------------------------
// plato

export function geomPlato(g: GuardaPlato) {
  const R = g.R, Rz = g.Rz ?? g.R, n = g.n ?? 6
  const outline = (y: number, z: number): number => {
    switch (g.forma) {
      case 'mokko': { const k = 0.4, rr = 0.64; let m = Infinity; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m = Math.min(m, Math.hypot(y - a * R * k, z - b * Rz * k) - R * rr); return Math.max(m, ellipse(y, z, R, Rz)) }
      case 'cuadrado': { const r = rrect(y, z, R, Rz, 3); return Math.max(r, (Math.abs(y) + Math.abs(z) - (R + Rz) * 0.82) / SQ2) }
      case 'poligono': return ngon2(y, z, R, n, Math.PI / n)
      case 'estrella': { const a = Math.atan2(z, y), k = Math.cos(n * a), rr = Math.hypot(y, z); return rr - R * (0.78 + 0.22 * Math.sign(k) * Math.abs(k) ** 0.6) }
      case 'flor': { const a = Math.atan2(z, y), rr = Math.hypot(y, z); return rr - R * (0.86 + 0.14 * Math.abs(Math.cos((n * a) / 2))) }
      case 'engranaje': { const a = Math.atan2(z, y), rr = Math.hypot(y, z), tooth = clamp(Math.cos(n * a) * 3, -1, 1); return Math.max(rr - R * (0.92 + 0.08 * tooth), ellipse(y, z, R, Rz)) }
      default: return ellipse(y, z, R, Rz)
    }
  }
  // calados: ventanas pasantes (en el plano y, z)
  const cal = (y: number, z: number): number => {
    const rr = Math.hypot(y / R, z / Rz), a = Math.atan2(z, y)
    switch (g.calados) {
      case 'radial': { const k = g.n ?? 8, s = (2 * Math.PI) / k, ai = angMod(a - s / 2, s), rad = rr * R; return Math.max(3.2 - rad * Math.sin(Math.max(0, s / 2 - Math.abs(ai))), (0.46 - rr) * R, (rr - 0.8) * R) }
      case 'media-luna': { const c1 = Math.hypot(y - R * 0.66, z) - R * 0.25, c2 = Math.hypot(y - R * 0.76, z - R * 0.07) - R * 0.22; const m1 = Math.max(c1, -c2); const c3 = Math.hypot(y + R * 0.66, z) - R * 0.25, c4 = Math.hypot(y + R * 0.76, z + R * 0.07) - R * 0.22; return Math.min(m1, Math.max(c3, -c4)) }
      case 'ventanas': { let m = Infinity; for (const [a2, b2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m = Math.min(m, rrect(y - a2 * R * 0.56, z - b2 * Rz * 0.5, R * 0.16, Rz * 0.2, 2)); return m }
      case 'petalos': { const k = g.n ?? 6, s = (2 * Math.PI) / k, ai = angMod(a - s / 2, s), py = Math.cos(ai) * rr, pz = Math.sin(ai) * rr; return (Math.hypot((py - 0.66) / 0.17, pz / 0.075) - 1) * 0.075 * R }
      case 'triangulos': { const k = g.n ?? 6, s = (2 * Math.PI) / k, ai = angMod(a - s / 2, s), py = Math.cos(ai) * rr * R, pz = Math.sin(ai) * rr * R; return Math.max(0.52 * R - py, py - 0.82 * R, Math.abs(pz) - (0.82 * R - py) * 0.42) }
      case 'turbina': {
        // álabes curvos: ranuras en espiral entre el cubo y el borde
        const k = g.n ?? 9, s = (2 * Math.PI) / k, rad = rr * R, ai = angMod(a - 0.02 * rad, s)
        return Math.max(Math.abs(ai) * rad - 2.3, 0.5 * R - rad, rad - 0.83 * R)
      }
      case 'rejilla': {
        // ventanas cuadradas en una grilla, dentro de un anillo
        const st = 8, dy = Math.abs(angMod(y, st)), dz = Math.abs(angMod(z, st)), rad = rr * R
        return Math.max(Math.max(dy, dz) - 2.6, 0.5 * R - rad, rad - 0.82 * R)
      }
      default: return 1e9
    }
  }
  const ca = g.cuello?.a ?? STD.C1.a + 2.2, cb = g.cuello?.b ?? STD.C1.b + 2.2
  const ext = g.forma === 'poligono' ? R / Math.cos(Math.PI / n) : g.forma === 'cuadrado' ? Math.hypot(R, Rz) : Math.max(R, Rz)
  return { g, R, Rz, outline, cal, ca, cb, box: { y: ext + 3 } }
}
export type GeomPlato = ReturnType<typeof geomPlato>

export function campoPlato(G: GeomPlato, K: Ctx): Fn3 {
  const { g, R, Rz } = G, t = g.t, xb = -t, bw = g.borde?.w ?? 0, bh = g.borde?.h ?? 0
  const gemPts: Pt[] = g.gemas ? Array.from({ length: g.gemas.n }, (_, i) => { const a = (g.gemas!.a0 ?? Math.PI / 2) + (2 * Math.PI * i) / g.gemas!.n; return [g.gemas!.r * Math.cos(a), g.gemas!.r * Math.sin(a)] as Pt }) : []
  const boltPts: Pt[] = g.pernos ? Array.from({ length: g.pernos.n }, (_, i) => { const a = Math.PI / 4 + (2 * Math.PI * i) / g.pernos!.n; return [g.pernos!.r * Math.cos(a), g.pernos!.r * Math.sin(a)] as Pt }) : []
  // el campo trabaja en (y, z) como plano y x como altura: la columna que se memoriza es (y, z), así que
  // se evalúa reordenado (ver más abajo)
  return (x, y, z) => {
    const d2 = G.outline(y, z)
    // plato: de x = −t a 0, chaflán atrás y uno chico adelante, más empinado que 45° (es el canto sobre la cama)
    let f = Math.max(d2, x, xb - x, (d2 + xb - x + 1.0) / SQ2, (d2 + 0.55 * x + 0.5) / 1.1413)
    // borde en relieve hacia atrás
    if (bw > 0) { const rim = Math.max(d2, -(d2 + bw), x - xb - 1.4, xb - bh - x, (d2 + xb - bh - x + 0.8) / SQ2, (-(d2 + bw) + xb - bh - x + 0.8) / SQ2); f = Math.min(f, rim) }
    // nervios radiales
    if (g.rayos) {
      const a = Math.atan2(z, y), s = (2 * Math.PI) / g.rayos, ai = angMod(a, s), rr = Math.hypot(y, z)
      const rib = Math.max(Math.abs(ai) * rr - 2.2, G.ca + 1 - rr, d2 + (bw || 2), x - xb - 1.4, xb - 1.6 - x, (Math.abs(ai) * rr - 2.2 + xb - 1.6 - x + 0.7) / SQ2)
      f = Math.min(f, rib)
    }
    // cuello: de la cara de atrás del plato hasta x = −20, sección elíptica con chaflán
    const ce = ellipse(y, z, G.ca, G.cb), cuello = Math.max(ce, x - xb - 0.5, STD.xG - x, (ce + STD.xG - x + 1.2) / SQ2)
    f = Math.min(f, cuello)
    const dxr = Math.abs(x - (STD.xG + xb) / 2)
    if (dxr < 0.6) f = Math.max(f, (ce + 0.4 * (1 - dxr / 0.6)) * 0.8)     // anillo en V alrededor del cuello (sin voladizo)
    // calados (sin tocar el cuello ni el asiento del ricasso)
    // calados, sin tocar el asiento del ricasso, el cuello ni la ranura de la espiga
    const prot = Math.min(rrect(y, z, STD.R0.hy + 2.5, STD.R0.hz + 2.5, 3), ellipse(y, z, G.ca + 1.5, G.cb + 1.5))
    const dc = Math.max(G.cal(y, z), -prot)
    if (dc < 1.5) f = hole(f, dc, xb - x, 0, 0.7)
    // anillos grabados en la cara de atrás
    for (const ra of g.anillos ?? []) { const dl = Math.abs(ellipse(y, z, ra, ra * Rz / R)); if (dl < 1) f = vgroove(f, dl, xb - x, 0, 0.45) }
    // gemas: bolsillos en la cara de atrás
    for (const [gy, gz] of gemPts) { const d = Math.hypot(y - gy, z - gz) - g.gemas!.rg; if (d < 1) f = Math.max(f, Math.min(-d, xb + 1.6 - x)) }
    for (const [py, pz] of boltPts) f = bolt(f, -y, z, xb - x, -py, pz, 2.4, 0, 1.2)
    f = ranuraEspiga(K, f, y, z)
    return recorteGuarda(K, f, x, y)
  }
}

// gema: cabujón (base a presión + domo); se imprime de base
export function campoGema(r: number, K: Ctx, faceta = false): Fn3 {
  const rb = r - K.cP, hb = 1.5, hd = r * 0.55
  return (x, y, z) => {
    const rr = Math.hypot(x, y)
    const base = Math.max(rr - rb, -z, z - hb)
    const R = (rb * rb + hd * hd) / (2 * hd), zc = hb + hd - R
    let dome = Math.max(Math.hypot(rr, z - zc) - R, hb - z - 0.01)
    if (faceta) { const a = Math.atan2(y, x), s = Math.PI / 4, ai = ((a % s) + s) % s - s / 2, px = Math.cos(ai) * rr; dome = Math.max(Math.max(px - rb, hb - z), (px * 0.6 + (z - hb) - hd * 0.95) / Math.hypot(0.6, 1)) }
    return Math.min(base, dome)
  }
}
