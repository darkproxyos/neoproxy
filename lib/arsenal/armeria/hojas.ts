// ARSENAL · ARMERÍA — hojas. Un generador y treinta diseños. Cada hoja nace del mismo ricasso y de
// la misma espiga (estándar NPX-A1); lo demás es suyo: perfil, curva, punta, sección, biseles,
// acanaladura, calados, sierra, placas, líneas de panel e incrustaciones de color.
//
// Se imprime en dos láminas (A arriba, B abajo, la cara de corte sobre la cama) y, si es más larga
// que la cama, en tramos unidos por colas de milano desfasadas entre A y B, con una junta en V en cada
// corte. Por adentro corre una cadena de varillas de carbono (4 o 3 mm) desde la espiga hasta cerca de
// la punta: cada varilla nace solapada con la anterior, así las hojas curvas también quedan armadas.

import type { Fn3 } from '../dc'
import { Poly, Line, Group, textLines, type Pt } from '../sdf2'
import { memo, slab, vgroove, hole, fuller, pocket, bolt, clamp, smooth, lerp, frac, bezier, SQ2 } from './forma'
import { STD, raizHoja, type Ctx } from './estandar'

export type Estilo = 'oriental' | 'occidental' | 'tecno' | 'organico'
export type Punta = 'kissaki' | 'sable' | 'aguja' | 'tanto' | 'invertida' | 'clip' | 'lanza' | 'cuadrada' | 'cincel'
export type Seccion = 'plana' | 'hueca' | 'convexa' | 'shinogi' | 'diamante' | 'hexagonal'
export type Calado = { u: number; v: number; forma: 'ranura' | 'rombo' | 'triangulo' | 'circulo' | 'chevron' | 'gota'; l: number; w: number; rot?: number }

export type HojaDef = {
  id: number; nombre: string; lema: string; estilo: Estilo[]
  L: number; W: number; T: number                // largo desde la guarda, ancho de referencia, media espesor
  doble?: boolean                                // dos filos
  sori?: number                                  // flecha de la curva (mm; + el lomo hacia arriba)
  ancho: [number, number][]                      // perfil: [u = x/L, fracción de W]
  suave?: boolean                                // perfil curvo (si no, por tramos rectos)
  punta: Punta; pL: number                       // tipo y largo de la punta (fracción de L)
  seccion: Seccion; bisel?: number               // ancho del bisel (fracción del ancho local)
  lomo?: 'plano' | 'tejado'
  acanaladura?: { u0: number; u1: number; w: number; dep: number; off: number; doble?: boolean }
  sierra?: { u0: number; u1: number; paso: number; dep: number; lado: 'filo' | 'lomo' }
  onda?: { u0: number; u1: number; paso: number; amp: number }
  muescas?: { u: number; w: number; dep: number; lado: 'lomo' | 'filo'; forma: 'v' | 'cuadrada' | 'gancho' }[]
  calados?: Calado[]
  placa?: { u0: number; u1: number; ancho: number; alto: number; pernos?: boolean }
  lineas?: 'circuito' | 'paralelas' | 'escalonadas'
  incrustacion?: { forma: 'franja' | 'rombos' | 'runa' | 'punta'; u0: number; u1: number; w: number }
  contrafilo?: number                            // bisel del lomo cerca de la punta (fracción de L)
  hamon?: boolean                                // línea de temple grabada a lo largo del bisel
  base?: BaseHoja                                // refuerzo mecánico pasado el ricasso
}
// bases: collar (banda maciza con pernos), blindaje (placa del lomo con pernos y línea de panel),
// nervio (costilla central que se desvanece) y escalón (dos peldaños desde el ricasso)
export type BaseHoja = 'collar' | 'blindaje' | 'nervio' | 'escalon'
export type Varilla = { A: Pt; B: Pt; r: number; line: Line }

const E0 = 0.5            // media espesor del filo (filo romo de 1 mm: pieza de exhibición)
const STEP = 3

function interp(keys: [number, number][], u: number, suave: boolean): number {
  if (u <= keys[0][0]) return keys[0][1]
  const n = keys.length
  if (u >= keys[n - 1][0]) return keys[n - 1][1]
  let i = 0
  while (i < n - 2 && u > keys[i + 1][0]) i++
  const a = keys[i], b = keys[i + 1], t = (u - a[0]) / (b[0] - a[0] || 1)
  if (!suave) return lerp(a[1], b[1], t)
  const p0 = keys[Math.max(0, i - 1)][1], p3 = keys[Math.min(n - 1, i + 2)][1], t2 = t * t, t3 = t2 * t
  return 0.5 * (2 * a[1] + (-p0 + b[1]) * t + (2 * p0 - 5 * a[1] + 4 * b[1] - p3) * t2 + (-p0 + 3 * a[1] - 3 * b[1] + p3) * t3)
}

export type GeomHoja = ReturnType<typeof geomHoja>

export function geomHoja(d: HojaDef) {
  const { L, W, T } = d, S = d.sori ?? 0, doble = !!d.doble, sec = d.seccion
  const yc = (x: number) => (x <= 0 ? 0 : S * (x / L) ** 2)
  const X0 = 10, XR = STD.R0.x1, TR = 34
  const wDef = (x: number) => interp(d.ancho, x / L, !!d.suave) * W
  const w = (x: number) => { const xr = XR + TR; if (x >= xr) return wDef(x); return lerp(38, wDef(xr), smooth((x - XR) / TR)) }
  const yE = (x: number) => yc(x) - w(x) / 2, yS = (x: number) => yc(x) + w(x) / 2
  const xt = L * (1 - d.pL), wt = w(xt)

  // ---- filo y lomo hasta la punta (con sierra, ondas y muescas)
  const xs: number[] = []
  for (let x = X0; x < xt - 0.5; x += STEP) xs.push(x)
  xs.push(xt)
  let edge: Pt[] = xs.map((x) => [x, yE(x)])
  let spine: Pt[] = xs.map((x) => [x, yS(x)])
  if (d.onda) {
    const o = d.onda, a = o.u0 * L, b = o.u1 * L
    const wv = (x: number) => (x < a || x > b ? 0 : o.amp * Math.sin((2 * Math.PI * (x - a)) / o.paso) * smooth((x - a) / 30) * smooth((b - x) / 30))
    const fine = (pts: Pt[]) => { const out: Pt[] = []; for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; for (let k = 0; k < 3; k++) { const t = k / 3; out.push([lerp(x0, x1, t), lerp(y0, y1, t)]) } } out.push(pts[pts.length - 1]); return out }
    edge = fine(edge).map(([x, y]) => [x, y + wv(x)] as Pt)
    if (doble) spine = fine(spine).map(([x, y]) => [x, y + wv(x)] as Pt)
  }
  if (d.sierra) {
    const s = d.sierra, a = s.u0 * L, b = s.u1 * L
    const tooth = (pts: Pt[], filo: boolean) => {
      const out: Pt[] = []
      for (const p of pts) if (p[0] < a || p[0] > b) out.push(p)
      const ins: Pt[] = [], ref = filo ? yE : yS
      for (let x = a; x <= b; x += s.paso / 6) {
        const ph = frac((x - a) / s.paso)
        // filo: festones (arcos hacia adentro); lomo: dientes inclinados hacia el mango
        const v = filo ? s.dep * Math.sin(Math.PI * ph) : s.dep * (ph < 0.72 ? ph / 0.72 : (1 - ph) / 0.28)
        ins.push([x, ref(x) + (filo ? v : v)])
      }
      const all = [...out, ...ins].sort((p, q) => p[0] - q[0])
      return all
    }
    if (s.lado === 'filo') edge = tooth(edge, true)
    else spine = tooth(spine, false)
  }
  for (const m of d.muescas ?? []) {
    const xm = m.u * L, ref = m.lado === 'filo' ? edge : spine, sgn = m.lado === 'filo' ? 1 : -1
    const yAtRef = (x: number) => (m.lado === 'filo' ? yE(x) : yS(x))
    const keep = ref.filter((p) => p[0] < xm - m.w / 2 - 0.5 || p[0] > xm + m.w / 2 + 0.5)
    const n: Pt[] = m.forma === 'v'
      ? [[xm - m.w / 2, yAtRef(xm - m.w / 2)], [xm + m.w * 0.15, yAtRef(xm) + sgn * m.dep], [xm + m.w / 2, yAtRef(xm + m.w / 2)]]
      : m.forma === 'cuadrada'
        ? [[xm - m.w / 2, yAtRef(xm - m.w / 2)], [xm - m.w / 2 + 1.2, yAtRef(xm) + sgn * m.dep], [xm + m.w / 2 - 1.2, yAtRef(xm) + sgn * m.dep], [xm + m.w / 2, yAtRef(xm + m.w / 2)]]
        : [[xm - m.w / 2, yAtRef(xm - m.w / 2)], [xm - m.w / 2 + 2, yAtRef(xm) + sgn * m.dep], [xm + m.w / 2 - 1, yAtRef(xm) + sgn * m.dep * 0.55], [xm + m.w / 2, yAtRef(xm + m.w / 2) - sgn * 1.2]]
    const all = [...keep, ...n].sort((p, q) => p[0] - q[0])
    if (m.lado === 'filo') edge = all; else spine = all
  }

  // ---- punta
  const E = edge[edge.length - 1], Sp = spine[spine.length - 1], Lt = L - xt
  let P: Pt, edgeTip: Pt[], spineTip: Pt[], falso: Pt[] = [], xFacet = xt
  const m = (2 * S * xt) / (L * L)
  switch (d.punta) {
    case 'kissaki': {
      P = [L, yc(L) + 0.3 * wt]
      edgeTip = bezier(E, [E[0] + 0.5 * Lt, E[1] + 0.5 * Lt * m], [P[0] - 0.1 * Lt, P[1] - 0.45 * wt], P, 16)
      spineTip = [Sp, P]
      break
    }
    case 'sable': {
      P = [L, yc(L) + 0.42 * wt]
      edgeTip = bezier(E, [E[0] + 0.55 * Lt, E[1] + 0.55 * Lt * m], [P[0] - 0.12 * Lt, P[1] - 0.5 * wt], P, 18)
      const xc = L - 0.55 * Lt, C: Pt = [xc, yc(xc) + w(xt) / 2]
      spineTip = [Sp, C, ...bezier(C, [xc + 0.3 * (L - xc), C[1] - 0.02 * wt], [L - 0.2 * (L - xc), P[1] + 0.06 * wt], P, 10).slice(1)]
      falso = spineTip.slice(1)
      break
    }
    case 'aguja': {
      P = [L, yc(L) + (doble ? 0 : 0.1 * wt)]
      edgeTip = bezier(E, [E[0] + 0.4 * Lt, E[1] + 0.06 * wt], [P[0] - 0.3 * Lt, P[1] - 0.05 * wt], P, 14)
      spineTip = bezier(Sp, [Sp[0] + 0.4 * Lt, Sp[1] - 0.06 * wt], [P[0] - 0.3 * Lt, P[1] + 0.05 * wt], P, 14)
      if (!doble) falso = spineTip
      break
    }
    case 'tanto': {
      P = [L, yc(L) + 0.42 * wt]
      const xe = L - 0.62 * wt, Q: Pt = [xe, yc(xe) - w(xt) / 2]
      edgeTip = [E, Q, P]; spineTip = [Sp, P]; xFacet = xe
      break
    }
    case 'invertida': {
      P = [L, yc(L) - 0.42 * wt]
      const xs0 = L - 0.75 * wt, Q: Pt = [xs0, yc(xs0) + w(xt) / 2]
      edgeTip = [E, P]; spineTip = [Sp, Q, P]; falso = [Q, P]; xFacet = xs0
      break
    }
    case 'clip': {
      P = [L, yc(L) + 0.05 * wt]
      edgeTip = bezier(E, [E[0] + 0.55 * Lt, E[1] + 0.02 * wt], [P[0] - 0.12 * Lt, P[1] - 0.5 * wt], P, 16)
      const xc = L - 0.6 * Lt, C: Pt = [xc, yc(xc) + w(xt) / 2]
      spineTip = [Sp, C, ...bezier(C, [xc + 0.35 * (L - xc), C[1] - 0.05 * wt], [L - 0.25 * (L - xc), P[1] + 0.15 * wt], P, 10).slice(1)]
      falso = spineTip.slice(1)
      break
    }
    case 'lanza': {
      P = [L, yc(L)]
      edgeTip = bezier(E, [E[0] + 0.5 * Lt, E[1] - 0.02 * wt], [P[0] - 0.35 * Lt, P[1] - 0.12 * wt], P, 16)
      spineTip = bezier(Sp, [Sp[0] + 0.5 * Lt, Sp[1] + 0.02 * wt], [P[0] - 0.35 * Lt, P[1] + 0.12 * wt], P, 16)
      if (!doble) falso = spineTip
      break
    }
    case 'cuadrada': {
      const top: Pt = [L, yc(L) + w(xt) / 2 - 5], low: Pt = [L - 0.32 * wt, yc(L) - w(xt) / 2]
      P = top
      edgeTip = [E, low, top]; spineTip = [Sp, [L - 5, yc(L) + w(xt) / 2], top]; xFacet = L + 1
      break
    }
    case 'cincel': {
      P = [L, yc(L) + (doble ? 0 : 0.16 * wt)]
      const xe = L - 0.95 * wt, xs0 = L - 0.42 * wt
      edgeTip = [E, [xe, yc(xe) - w(xt) / 2], P]; spineTip = [Sp, [xs0, yc(xs0) + w(xt) / 2], P]
      falso = doble ? [] : [spineTip[1], P]; xFacet = xs0
      break
    }
  }
  const edgeAll = [...edge, ...edgeTip.slice(1)], spineAll = [...spine, ...spineTip.slice(1)]
  const outline = new Poly([...spineAll, ...[...edgeAll].reverse()])
  const edgeLine = new Line(edgeAll)
  // en una de dos filos el «lomo» también es filo; en una de un filo, el contrafilo es la parte biselada del lomo
  const upperLine = new Line(spineAll)
  const falseLine = falso.length > 1 ? new Line(falso) : null
  if (d.contrafilo && !doble && !falseLine) {
    const x0 = L * (1 - d.contrafilo), pts = spineAll.filter((p) => p[0] >= x0)
    if (pts.length > 1) falso = pts
  }
  const falsoLine = falso.length > 1 ? new Line(falso) : falseLine
  const falsoX0 = falso.length > 1 ? falso[0][0] : L

  // ---- relieve: media espesor H(x, y)
  const bis = d.bisel ?? (sec === 'shinogi' ? 0.68 : sec === 'diamante' ? 0.5 : 0.32)
  const lomoT = d.lomo ?? 'plano'
  const Hs = (x: number, y: number): number => {
    const xx = Math.min(x, xt), wl = w(xx), dE = edgeLine.d(x, y, 200)
    let H = T
    const bev = Math.max(4, bis * wl), E1 = 1.15, MB = 1.6
    const prof = (u: number) => E1 + (T - E1) * (sec === 'hueca' ? u ** 1.7 : sec === 'convexa' ? 1 - (1 - u) ** 2 : u)
    const conMicro = (dd: number, bb: number) => (dd < MB ? E0 + ((prof(MB / bb) - E0) * dd) / MB : prof(dd / bb))
    if (doble) {
      const dU = upperLine.d(x, y, 200), dm = Math.min(dE, dU)
      const b2 = sec === 'diamante' ? wl / 2 : bev
      if (dm < b2) H = conMicro(dm, b2)
    } else {
      if (dE < bev) H = conMicro(dE, bev)
      else if (sec === 'shinogi') H = T - Math.min(1.7, ((dE - bev) / Math.max(2, wl - bev)) * 1.7)
      const dS = upperLine.d(x, y, 200)
      H = Math.min(H, lomoT === 'tejado' ? T - 2.2 + dS * 1.0 : T - 0.8 + dS)
    }
    if (falsoLine) {
      const dF = falsoLine.d(x, y, 200), x0f = falsoX0, bF = 0.34 * wt * smooth((x - x0f) / Math.max(12, 0.5 * (L - x0f)))
      if (bF > 0.4 && dF < bF) H = Math.min(H, E0 + (T - E0) * (dF / bF))
    }
    if (x > xFacet) H = Math.min(H, T - ((T - 1.0) * (x - xFacet)) / Math.max(8, L - xFacet))
    return Math.max(H, E0)
  }

  // dónde la superficie es bisel (filo, contrafilo, faceta de la punta): el visor la pule
  const bisel = (x: number, y: number): boolean => {
    const wl = w(Math.min(x, xt)), dE = edgeLine.d(x, y, 200), bev = Math.max(4, bis * wl)
    if (x > xFacet) return true
    if (doble) { if (Math.min(dE, upperLine.d(x, y, 200)) < (sec === 'diamante' ? wl / 2 : bev)) return true }
    else if (dE < bev) return true
    if (falsoLine) { const bF = 0.34 * wt * smooth((x - falsoX0) / Math.max(12, 0.5 * (L - falsoX0))); if (bF > 0.4 && falsoLine.d(x, y, 200) < bF) return true }
    return false
  }

  // ---- base: refuerzo mecánico entre el ricasso y la hoja (crece sobre la cara, sin voladizos)
  const bases: { poly: Poly; top: number; ch: number }[] = [], baseLines: { line: Line; top: number }[] = [], basePernos: { p: Pt; top: number }[] = []
  let nervio: { line: Line; x0: number; x1: number; hw: number; h: number } | null = null
  let xBase: number = XR
  const banda = (x0: number, x1: number, lo: (x: number) => number, hi: (x: number) => number, punta = 0): Poly => {
    const top: Pt[] = [], bot: Pt[] = []
    for (let x = x0; x <= x1 + 0.01; x += 2) { top.push([x, hi(x)]); bot.push([x, lo(x)]) }
    if (punta > 0) { const xp = x1 + punta; top.push([xp, (hi(xp) + lo(xp)) / 2 + (doble ? 0 : 0.35 * (hi(xp) - lo(xp)))]) }
    return new Poly([...top, ...bot.reverse()])
  }
  if (d.base === 'collar') {
    // banda maciza de borde a borde, con chaflanes, una ranura en V al medio y dos pernos
    const x1 = XR + 18, top = Math.min(STD.R0.hz - 0.5, T + 1.3)
    bases.push({ poly: banda(XR - 1, x1, (x) => yE(x) + 1.0, (x) => yS(x) - 1.0), top, ch: 0.9 })
    baseLines.push({ line: new Line([[XR + 7.5, yE(XR + 7.5) - 2], [XR + 7.5, yS(XR + 7.5) + 2]]), top })
    for (const v of doble ? [-0.2, 0.2] : [-0.1, 0.24]) basePernos.push({ p: [XR + 13, yc(XR + 13) + v * w(XR + 13)], top })
    xBase = x1
  } else if (d.base === 'blindaje') {
    // placa del lomo (o del centro, en las de dos filos) con punta en chaflán, línea de panel y pernos
    const x1 = XR + Math.max(44, Math.round(0.07 * L)), top = T + 1.2
    const hi = (x: number) => (doble ? yc(x) + 0.24 * w(x) : yS(x) - 1.6), lo = (x: number) => (doble ? yc(x) - 0.24 * w(x) : yS(x) - 0.56 * w(x))
    bases.push({ poly: banda(XR - 1, x1, lo, hi, 12), top, ch: 0.9 })
    const ym = (x: number) => (hi(x) + lo(x)) / 2
    baseLines.push({ line: new Line([[XR + 12, ym(XR + 12)], [x1 - 4, ym(x1 - 4)]]), top })
    for (const x of [XR + 6, x1 + 2]) basePernos.push({ p: [x, ym(x)], top })
    xBase = x1 + 12
  } else if (d.base === 'nervio') {
    // costilla central de sección triangular que nace del ricasso y se desvanece
    const x1 = Math.round(0.3 * L), yy = (x: number) => yc(x) + (doble ? 0 : 0.16 * w(x)), pts: Pt[] = []
    for (let x = XR - 1; x <= x1; x += 4) pts.push([x, yy(x)])
    nervio = { line: new Line(pts), x0: XR - 1, x1, hw: 3.6, h: 1.4 }
    xBase = XR + 20
  } else if (d.base === 'escalon') {
    // dos peldaños desde el ricasso, cada uno con su chaflán
    const t1 = Math.min(STD.R0.hz - 0.4, T + 1.6), t2 = T + 0.8
    bases.push({ poly: banda(XR - 1, XR + 7, (x) => yE(x) + 0.9, (x) => yS(x) - 0.9), top: t1, ch: 0.7 })
    bases.push({ poly: banda(XR - 1, XR + 15, (x) => yE(x) + 1.8, (x) => yS(x) - 1.8), top: t2, ch: 0.7 })
    xBase = XR + 15
  }

  // ---- acanaladura, calados, placa, líneas, incrustación
  const fullerLines: Line[] = []
  if (d.acanaladura) {
    const a = d.acanaladura, offs = a.doble ? [a.off - a.w / Math.max(20, W) * 0.9, a.off + a.w / Math.max(20, W) * 0.9] : [a.off]
    for (const o of offs) {
      const pts: Pt[] = []
      for (let x = Math.max(a.u0 * L, xBase + 6); x <= a.u1 * L; x += 4) pts.push([x, doble ? yc(x) + (o - 0.0) * w(x) * 0.5 : yS(x) - o * w(x)])
      fullerLines.push(new Line(pts))
    }
  }
  const fullers = fullerLines.length ? new Group(fullerLines) : null

  const calPolys: Poly[] = []
  for (const c of d.calados ?? []) {
    const cx = c.u * L, cy = yc(cx) + c.v * w(cx) / 2, rot = c.rot ?? Math.atan((2 * S * cx) / (L * L))
    const R = (p: Pt): Pt => [cx + p[0] * Math.cos(rot) - p[1] * Math.sin(rot), cy + p[0] * Math.sin(rot) + p[1] * Math.cos(rot)]
    const l = c.l / 2, ww = c.w / 2
    let pts: Pt[]
    switch (c.forma) {
      case 'rombo': pts = [[-l, 0], [0, -ww], [l, 0], [0, ww]]; break
      case 'triangulo': pts = [[-l, -ww], [l, 0], [-l, ww]]; break
      case 'circulo': pts = Array.from({ length: 20 }, (_, i) => [l * Math.cos((2 * Math.PI * i) / 20), ww * Math.sin((2 * Math.PI * i) / 20)] as Pt); break
      case 'chevron': pts = [[-l, -ww], [-l + ww * 0.9, -ww], [l, 0], [-l + ww * 0.9, ww], [-l, ww], [l - ww * 1.9, 0]]; break
      case 'gota': pts = [...Array.from({ length: 12 }, (_, i) => { const a = Math.PI / 2 + (Math.PI * i) / 11; return [-l + ww + ww * Math.cos(a), ww * Math.sin(a)] as Pt }), [l, 0]]; break
      default: pts = [...Array.from({ length: 9 }, (_, i) => { const a = Math.PI / 2 + (Math.PI * i) / 8; return [-l + ww + ww * Math.cos(a), ww * Math.sin(a)] as Pt }), ...Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / 8; return [l - ww + ww * Math.cos(a), ww * Math.sin(a)] as Pt })]
    }
    calPolys.push(new Poly(pts.map(R)))
  }
  const calados = calPolys.length ? new Group(calPolys) : null

  let placa: Poly | null = null, placaLine: Line | null = null
  const pernos: Pt[] = []
  if (d.placa) {
    const p = d.placa, a = p.u0 * L, b = p.u1 * L, top: Pt[] = [], bot: Pt[] = []
    for (let x = a; x <= b + 0.1; x += 4) { top.push([x, yS(x) - 1.6]); bot.push([x, yS(x) - p.ancho]) }
    bot[0] = [a + p.ancho * 0.8, bot[0][1]]
    const last = bot.length - 1; bot[last] = [b - p.ancho * 0.6, bot[last][1]]
    placa = new Poly([...top, ...bot.reverse()])
    placaLine = new Line(top.map(([x, y]) => [x, y - p.ancho * 0.45] as Pt).slice(2, -2))
    if (p.pernos) pernos.push([a + p.ancho * 1.2, yS(a + p.ancho * 1.2) - p.ancho * 0.45], [b - p.ancho * 1.1, yS(b - p.ancho * 1.1) - p.ancho * 0.45])
  }

  const lineas: Line[] = []
  const xl0 = Math.max(STD.R0.x1 + 26, xBase + 10)
  if (d.lineas === 'circuito') {
    const o1 = doble ? 0.1 : 0.2, o2 = doble ? -0.1 : 0.42
    const a = xl0, b = L * 0.34, j = a + (b - a) * 0.45
    const yy = (x: number, o: number) => (doble ? yc(x) + o * w(x) : yS(x) - o * w(x))
    lineas.push(new Line([[a, yy(a, o1)], [j, yy(j, o1)], [j + 8, yy(j + 8, o2)], [b, yy(b, o2)]]))
    lineas.push(new Line([[a + 10, yy(a + 10, o1 + 0.1)], [j - 6, yy(j - 6, o1 + 0.1)], [j + 2, yy(j + 2, o2 + 0.1)], [b - 40, yy(b - 40, o2 + 0.1)]]))
    for (const x of [b, b - 40]) { const o = x === b ? o2 : o2 + 0.1; lineas.push(new Line(Array.from({ length: 13 }, (_, i) => [x + 2.2 + 2.2 * Math.cos((2 * Math.PI * i) / 12), yy(x, o) + 2.2 * Math.sin((2 * Math.PI * i) / 12)] as Pt))) }
  } else if (d.lineas === 'paralelas') {
    for (const o of doble ? [-0.12, 0.12] : [0.16, 0.24]) { const pts: Pt[] = []; for (let x = xl0; x <= L * 0.62; x += 6) pts.push([x, doble ? yc(x) + o * w(x) : yS(x) - o * w(x)]); lineas.push(new Line(pts)) }
  } else if (d.lineas === 'escalonadas') {
    const yy = (x: number, o: number) => (doble ? yc(x) + o * w(x) : yS(x) - o * w(x))
    const pts: Pt[] = []; let o = doble ? -0.15 : 0.45
    for (let k = 0, x = xl0; k < 5; k++, x += 26) { pts.push([x, yy(x, o)]); o -= doble ? -0.07 : 0.07; pts.push([x + 6, yy(x + 6, o)]) }
    lineas.push(new Line(pts))
  }
  if (d.hamon && !doble) {
    const pts: Pt[] = [], bevH = (x: number) => (d.bisel ?? (sec === 'shinogi' ? 0.68 : 0.32)) * w(x)
    for (let x = STD.R0.x1 + 30; x <= xt - 6; x += 2.5) {
      const ph = x / 23, wv = 0.5 * Math.sin(ph * 2 * Math.PI) + 0.3 * Math.sin(ph * 4.7 + 1.3) + 0.2 * Math.abs(Math.sin(ph * 1.3))
      pts.push([x, yE(x) + bevH(x) * (0.42 + 0.16 * wv) * smooth((x - STD.R0.x1 - 30) / 40)])
    }
    lineas.push(new Line(pts))
  }
  const grooves = lineas.length ? new Group(lineas) : null

  let incr: Poly | null = null
  if (d.incrustacion) {
    const q = d.incrustacion, a = q.u0 * L, b = q.u1 * L, hw = q.w / 2
    const yy = (x: number) => (doble ? yc(x) : yS(x) - 0.26 * w(x))
    if (q.forma === 'franja') {
      const top: Pt[] = [], bot: Pt[] = []
      for (let x = a; x <= b + 0.1; x += 4) { top.push([x, yy(x) + hw]); bot.push([x, yy(x) - hw]) }
      top[0] = [a + hw, top[0][1]]; top[top.length - 1] = [b - hw * 1.6, top[top.length - 1][1]]
      incr = new Poly([...top, [b, yy(b)], ...bot.reverse()])
    } else if (q.forma === 'rombos') {
      const pts: Pt[] = [], n = Math.max(2, Math.floor((b - a) / (4 * hw))), st = (b - a) / n
      for (let k = 0; k < n; k++) { const cx = a + st * (k + 0.5), cy = yy(cx); pts.push([cx - st * 0.42, cy], [cx, cy + hw]) }
      const top = pts, bot = top.map(([x, y], i) => [x, i % 2 ? 2 * yy(x) - y : y] as Pt)
      incr = new Poly([[a, yy(a)], ...top.filter((_, i) => i % 2), [b, yy(b)], ...bot.filter((_, i) => i % 2).reverse()])
    } else if (q.forma === 'runa') {
      const cx = (a + b) / 2, cy = yy(cx), l = (b - a) / 2
      incr = new Poly([[cx - l, cy - hw * 0.4], [cx - l * 0.3, cy - hw], [cx + l * 0.2, cy - hw * 0.2], [cx + l, cy - hw * 0.6], [cx + l * 0.55, cy + hw * 0.2], [cx + l * 0.9, cy + hw], [cx - l * 0.1, cy + hw * 0.35], [cx - l * 0.55, cy + hw]])
    } else {
      incr = new Poly([[a, yy(a) - hw * 0.5], [b - hw * 2.5, yy(b) - hw], [b, yy(b)], [b - hw * 2.5, yy(b) + hw], [a, yy(a) + hw * 0.5]])
    }
  }

  // superficie libre de arriba: el relieve menos acanaladuras, líneas e incrustaciones (para la varilla)
  const fullerDep = d.acanaladura?.dep ?? 0
  const Htop = (x: number, y: number) => {
    let H = Hs(x, y)
    if (fullers && fullers.d(x, y, 10) < (d.acanaladura?.w ?? 0) / 2 + 0.5) H -= fullerDep
    if (incr && incr.d(x, y, 4) < 0.6) H -= 1.0
    if (grooves && grooves.d(x, y, 3) < 0.8) H -= 0.5
    return H
  }

  // ---- varillas de carbono: una cadena de tramos rectos desde la espiga hasta cerca de la punta. Cada
  // tramo llega lo más lejos que puede; el siguiente nace solapado 18–40 mm con el anterior, corrido en y
  // con 1,6 mm de pared entre los dos canales. Primero de 4 mm; si no cabe, de 3 mm.
  const xTope = L - 40
  const libreDe = (r: number) => {
    const cache = new Map<number, boolean>()
    return (x: number, y: number) => {
      const k = Math.round(x * 2) * 8192 + Math.round(y * 4) + 4096
      let v = cache.get(k)
      if (v === undefined) {
        const rr = r + 0.35
        if (x < STD.R0.x1) v = Math.abs(y) < STD.T0.hy - rr - 1.2
        else if (outline.d(x, y, 30) > -(rr + 1.6)) v = false
        else if (calados && calados.d(x, y, 20) < rr + 1.6) v = false
        else { v = true; for (const dy of [-0.7 * rr, 0, 0.7 * rr]) if (Htop(x, y + dy) < rr + 1.0) { v = false; break } }
        cache.set(k, v)
      }
      return v
    }
  }
  const libres: Record<string, (x: number, y: number) => boolean> = { '2': libreDe(2), '1.5': libreDe(1.5) }
  const cabe = (A: Pt, B: Pt, r: number) => {
    const lib = libres[String(r)], len = B[0] - A[0]
    if (!lib(B[0], B[1])) return false
    for (const st of [24, 12, 6, 3]) for (let x = A[0]; x < B[0]; x += st) if (!lib(x, A[1] + ((B[1] - A[1]) * (x - A[0])) / len)) return false
    return true
  }
  const candY = (x: number, pref: number) => { const y0 = yc(x), span = w(x) / 2, nn = Math.floor(span / 0.75); return Array.from({ length: 2 * nn + 1 }, (_, i) => y0 + (i - nn) * 0.75).sort((p, q) => Math.abs(p - pref) - Math.abs(q - pref)) }
  const lejos = (A: Pt, r: number, xMin: number): Pt | null => {
    for (let x = Math.round(xTope); x >= xMin; x -= 6) {
      const pref = yc(x) + (doble ? 0 : 0.12 * w(x))
      for (const y of candY(x, pref)) if (cabe(A, [x, y], r)) return [x, y]
    }
    return null
  }
  const segDist = (P: Varilla, A: Pt, B: Pt) => { let m = Infinity; for (let s = 0; s <= 1.0001; s += 0.05) m = Math.min(m, P.line.d(A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s, 40)); return m }
  const rods: Varilla[] = []
  {
    const A: Pt = [STD.carbono.x0, 0]
    let r = 2, B = lejos(A, 2, 0.14 * L)
    if (!B || B[0] < 0.25 * L) { const b3 = lejos(A, 1.5, 0.14 * L); if (b3 && (!B || b3[0] > B[0] + 40)) { B = b3; r = 1.5 } }
    if (B) rods.push({ A, B, r, line: new Line([A, B]) })
  }
  while (rods.length && rods.length < 5) {
    const P = rods[rods.length - 1]
    if (P.B[0] > xTope - 50) break
    const sep = (A: Pt, B: Pt, r: number) => rods.every((Q) => segDist(Q, A, B) >= Q.r + r + 2 * 0.2 + 1.6)
    let best: Varilla | null = null
    // 1) solapada al costado de la anterior
    for (const r of [2, 1.5]) {
      for (const back of [20, 30, 40]) {
        const sx = P.B[0] - back, need = P.r + r + 2 * 0.2 + 1.6
        const lib = libres[String(r)], yP = P.A[1] + ((P.B[1] - P.A[1]) * (sx - P.A[0])) / (P.B[0] - P.A[0])
        const ys = candY(sx, yc(sx)).filter((y) => Math.abs(y - yP) >= need && lib(sx, y)).slice(0, 4)
        for (const y of ys) {
          const A: Pt = [sx, y], B = lejos(A, r, Math.max(sx + 50, (best?.B[0] ?? -Infinity) + 6, P.B[0] + 30))
          if (B && sep(A, B, r)) best = { A, B, r, line: new Line([A, B]) }
        }
      }
      if (best) break
    }
    // 2) a continuación, punta con punta (1,6 mm de pared entre los canales); si hay un obstáculo
    //    (calados en el eje), la siguiente empieza pasado el obstáculo
    if (!best) for (let sx = P.B[0] + P.r + 2.4 + 2; sx < xTope - 60 && !best; sx += sx < P.B[0] + 24 ? 2 : 8) {
      for (const r of [2, 1.5]) {
        const lib = libres[String(r)], ys = candY(sx, P.B[1]).filter((y) => lib(sx, y)).slice(0, 4)
        for (const y of ys) {
          const A: Pt = [sx + r, y], B = lejos(A, r, A[0] + 60)
          if (B && sep(A, B, r) && (!best || B[0] > best.B[0])) best = { A, B, r, line: new Line([A, B]) }
        }
        if (best) break
      }
    }
    if (!best) break
    rods.push(best)
  }
  const rodOk = rods.length > 0
  if (!rodOk) { const A: Pt = [STD.carbono.x0, 0], B: Pt = [0.2 * L, yc(0.2 * L)]; rods.push({ A, B, r: 2, line: new Line([A, B]) }) }
  // la varilla que pasa por x (la que tiene más largo a los dos lados), para alinear las colas de milano
  const yRodAt = (x: number, margen = 6): number | null => {
    let bestY: number | null = null, bestM = margen
    for (const R of rods) { const m = Math.min(x - R.A[0], R.B[0] - x); if (m >= bestM) { bestM = m; bestY = R.A[1] + ((R.B[1] - R.A[1]) * (x - R.A[0])) / (R.B[0] - R.A[0]) } }
    return bestY
  }
  const rodFin = rods[rods.length - 1].B[0]

  const yMin = Math.min(...outline.y) - 1, yMax = Math.max(...outline.y) + 1
  const alto = Math.max(T, ...(d.placa ? [T + d.placa.alto] : []), ...bases.map((q) => q.top + 1.4)) + 0.6
  return {
    d, L, W, T, S, doble, yc, w, yE, yS, xt, wt, P, outline, edgeLine, upperLine, falsoLine, Hs, Htop, bisel, fullers, calados, placa, placaLine, pernos, grooves, incr,
    rods, rodOk, yRodAt, rodFin, bases, baseLines, basePernos, nervio, xBase, yMin, yMax, alto,
  }
}

// ---------------------------------------------------------------------------------
// Tramos: dónde se corta la hoja para que cada lámina entre en la cama, con colas de milano

export const capacity = (B: number, w: number) => Math.max(B - 6, (B - 6) * SQ2 - w)
export type Tramos = { bA: number[]; bB: number[]; Dd: number; tabs: (x: number) => Poly; zonas: [number, number][] }

export function tramosHoja(G: GeomHoja, bed: number): Tramos {
  const { L, d } = G, Dd = 8.6
  const capB = capacity(bed, G.yMax - G.yMin + 2)
  // dónde no cortar: espiga y ricasso, calados, muescas, la placa, la incrustación, la punta y el fin de la varilla
  const zonas: [number, number][] = [[STD.T0.x0 - 5, Math.max(STD.R0.x1 + 40, G.xBase + 14)], [L - Math.max(60, d.pL * L + 24), L + 10]]
  for (const R of G.rods) { zonas.push([R.B[0] - 9, R.B[0] + 9]); if (R.A[0] > 0) zonas.push([R.A[0] - 9, R.A[0] + 9]) }
  for (const c of d.calados ?? []) zonas.push([c.u * L - c.l / 2 - 9, c.u * L + c.l / 2 + 9])
  for (const m of d.muescas ?? []) zonas.push([m.u * L - m.w / 2 - 12, m.u * L + m.w / 2 + 12])
  if (d.placa) zonas.push([d.placa.u0 * L - 10, d.placa.u0 * L + 14], [d.placa.u1 * L - 14, d.placa.u1 * L + 10])
  if (d.incrustacion) zonas.push([d.incrustacion.u0 * L - 10, d.incrustacion.u1 * L + 10])
  if (d.sierra) zonas.push([d.sierra.u0 * L - 8, d.sierra.u1 * L + 8])
  // banda gruesa para la cola: entre el bisel del filo y el lomo (o entre los dos biseles)
  const band = (x: number): [number, number] => {
    let lo = Infinity, hi = -Infinity
    for (let y = G.yE(x); y <= G.yS(x); y += 0.5) if (G.Htop(x, y) >= 2.6 && G.outline.d(x, y, 20) < -3 && (!G.calados || G.calados.d(x, y, 20) > 4)) { lo = Math.min(lo, y); hi = Math.max(hi, y) }
    return [lo, hi]
  }
  const tabW = (x: number) => { let m = 99; for (const dx of [-2, 0, 4, Dd]) { const [a, b] = band(x + dx); m = Math.min(m, b - a) } return clamp(m - 2.8 - 2 * 0.3, 0, 10) }  // cabeza de la cola: de 5 a 10 mm
  const narrow: [number, number][] = []
  for (let x = STD.R0.x1 + 40; x < L - 60; x += 4) if (tabW(x) < 5) { const last = narrow[narrow.length - 1]; if (last && x - last[1] <= 4.5) last[1] = x + 4; else narrow.push([x - 9, x + 4]) }
  zonas.push(...narrow)
  const inZone = (x: number, extra: [number, number][] = []) => [...zonas, ...extra].some(([a, e]) => x > a && x < e)
  const x0: number = STD.T0.x0, Ltot = L - x0
  let bA = [x0, L], bB = [x0, L]
  if (Ltot + 4 > capB) {
    const greedy = (extra: [number, number][], shrink: number) => {
      const out: number[] = [x0]
      while (L - out[out.length - 1] + 4 > capB) {
        const p = out[out.length - 1]
        let x = p + capB - 2 - Dd - shrink
        while (x > p + 40 && inZone(x, extra)) x -= 1
        if (x <= p + 40) return null
        out.push(x)
      }
      out.push(L); return out
    }
    // primero lo más parejo posible; si no, la búsqueda voraz
    let ok = false
    for (let n = 2; n < 12 && !ok; n++) {
      const ell = Ltot / n
      const fix = (x: number, extra: [number, number][] = []) => { for (let k = 0; k < 40; k++) { if (!inZone(x + k, extra)) return x + k; if (!inZone(x - k, extra)) return x - k } return NaN }
      const a = [x0, ...Array.from({ length: n - 1 }, (_, k) => fix(x0 + (k + 1) * ell)), L]
      const b = [x0, ...a.slice(1, -1).map((x) => fix(x - Math.min(40, 0.4 * ell), a.slice(1, -1).map((y) => [y - 22, y + 22] as [number, number]))), L]
      const fits = (q: number[]) => q.every((x, k) => k === 0 || (!isNaN(x) && x - q[k - 1] + (k < q.length - 1 ? Dd : 0) + 3 <= capB && x > q[k - 1] + 40))
      if (fits(a) && fits(b)) { bA = a; bB = b; ok = true }
    }
    if (!ok) for (let sh = 0; sh <= 120 && !ok; sh += 6) {
      const a = greedy([], 0), b = a && greedy(a.slice(1, -1).map((x) => [x - 22, x + 22] as [number, number]), sh)
      if (a && b) { bA = a; bB = b; ok = true }
    }
  }
  const tabY = (x: number) => {
    const [lo, hi] = band(x), [lo2, hi2] = band(x + Dd), a = Math.max(lo, lo2), b = Math.min(hi, hi2), hw = tabW(x) / 2 + 0.3 + 1.2
    const want = G.yRodAt(x + Dd / 2, Dd / 2 + 6) ?? (a + b) / 2
    return clamp(want, a + hw, Math.max(a + hw, b - hw))
  }
  const tabs = (b: number) => { const w1 = Math.max(5, tabW(b)), yc = tabY(b); return new Poly([[b - 2, yc - 0.3 * w1], [b, yc - 0.3 * w1], [b + Dd, yc - w1 / 2], [b + Dd, yc + w1 / 2], [b, yc + 0.3 * w1], [b - 2, yc + 0.3 * w1]]) }
  return { bA, bB, Dd, tabs, zonas }
}

// ---------------------------------------------------------------------------------
// Campos: tramo k de la lámina A o B (mitad z ≥ 0), o la hoja entera (para la vista rápida)

export function campoHoja(G: GeomHoja, Tr: Tramos | null, K: Ctx, side: 'A' | 'B', k: number, rotulo: boolean): Fn3 {
  const { d, T } = G, c = K.c
  const b = Tr ? (side === 'A' ? Tr.bA : Tr.bB) : [STD.T0.x0, G.L], n = b.length - 1
  const lo = k === 0 ? -1e9 : b[k] + c / 2, hi = k === n - 1 ? 1e9 : b[k + 1] - c / 2
  const tab = Tr && k < n - 1 ? Tr.tabs(b[k + 1]) : null, sock = Tr && k > 0 ? Tr.tabs(b[k]) : null
  const raiz = raizHoja(K)
  let lab: Group<Line> | null = null
  if (rotulo) {
    const xl = k === 0 ? -56 : b[k] + Tr!.Dd + 6, yr = k === 0 ? null : G.yRodAt(xl + 8, 2)
    const yl = k === 0 ? 3.2 : yr !== null ? yr + (yr > G.yc(xl + 8) ? -7 : 4) : G.yc(xl + 8) - 2
    lab = new Group(textLines(`H${String(d.id).padStart(2, '0')}${side}${k + 1}`, xl, yl, 4, side === 'A').lines)
  }
  const fw = d.acanaladura?.w ?? 0, fdep = d.acanaladura?.dep ?? 0, plateTop = T + (d.placa?.alto ?? 0)
  const nR = Math.min(3, G.rods.length), xBz = G.xBase + 16, nv = G.nervio
  return memo((x, y, t) => {
    let dS = Math.max(lo - x, x - hi)
    if (tab) dS = Math.min(dS, tab.d(x, y, 6))
    if (sock) dS = Math.max(dS, c - sock.d(x, y, 6))
    t[0] = dS
    t[1] = x < 9 ? 1e9 : Math.max(G.outline.d(x, y, 8), 10 - x)
    t[2] = t[1] < 2 ? G.Hs(x, y) : T
    t[3] = G.calados ? G.calados.d(x, y, 6) : 1e9
    t[4] = G.fullers ? G.fullers.d(x, y, 6) : 1e9
    t[5] = G.grooves ? G.grooves.d(x, y, 3) : 1e9
    t[6] = G.placa ? G.placa.d(x, y, 4) : 1e9
    t[7] = G.placaLine ? G.placaLine.d(x, y, 3) : 1e9
    t[8] = G.incr ? G.incr.d(x, y, 4) : 1e9
    for (let i = 0; i < 3; i++) t[9 + i] = i < nR ? G.rods[i].line.d(x, y, 6) : 1e9
    t[12] = lab ? lab.d(x, y, 3) : 1e9
    const near = x < xBz
    for (let i = 0; i < 2; i++) t[13 + i] = near && G.bases[i] ? G.bases[i].poly.d(x, y, 4) : 1e9
    let bl = 1e9; if (near) for (const q of G.baseLines) bl = Math.min(bl, q.line.d(x, y, 3)); t[15] = bl
    t[16] = nv && x < nv.x1 + 2 ? nv.line.d(x, y, 6) : 1e9
  }, (t, x, y, z) => {
    let f = Math.max(t[1], z - t[2])
    if (t[6] < 2) f = Math.min(f, slab(t[6], z, plateTop, 0.7))
    // base: collar, blindaje, nervio o escalón, sobre la cara
    for (let i = 0; i < 2; i++) if (t[13 + i] < 2) { const q = G.bases[i]; f = Math.min(f, slab(Math.max(t[13 + i], t[1]), z, q.top, q.ch)) }
    if (t[15] < 1) for (const q of G.baseLines) f = vgroove(f, t[15], z, q.top, 0.45)
    if (x < xBz) for (const q of G.basePernos) f = bolt(f, x, y, z, q.p[0], q.p[1], 2.2, q.top, 1.0)
    if (nv && t[16] < nv.hw) { const hh = nv.h * smooth((nv.x1 - x) / (0.7 * (nv.x1 - nv.x0))); if (hh > 0.05) f = Math.min(f, Math.max(t[1] + 1.5, z - (t[2] + hh * (1 - t[16] / nv.hw)))) }
    f = Math.min(f, raiz(x, y, z))
    if (t[3] < 3) f = hole(f, t[3], z, t[2], 0.8)
    if (t[4] < fw) f = fuller(f, t[4], z, t[2], fw, fdep)
    if (t[5] < 1) f = vgroove(f, t[5], z, t[2], 0.45)
    if (t[7] < 1) f = vgroove(f, t[7], z, plateTop, 0.45)
    for (const [px, py] of G.pernos) f = bolt(f, x, y, z, px, py, 2.4, plateTop, 1.2)
    if (t[8] < 1) f = pocket(f, t[8], z, t[2], 1.0)
    for (let i = 0; i < nR; i++) f = Math.max(f, G.rods[i].r + c - Math.hypot(t[9 + i], z))
    if (t[12] < 1) f = Math.max(f, Math.min(0.32 - t[12], 0.45 - z))
    // corte del tramo con junta en V: un chaflán de 45° entre la superficie y la cara de corte. Pegadas las
    // dos piezas, la unión queda como una línea de panel en lugar de una rendija
    let g = Math.max(f, t[0])
    if (t[0] > -1.6 && t[0] < 1) g = Math.max(g, (t[0] + f + Math.min(0.5, 0.4 * t[2])) / SQ2)
    return Math.max(g, -z)
  })
}

// incrustación de color: la pieza que entra a presión en el bolsillo (asoma 0,6 mm, con chaflán)
export function campoIncrustacion(G: GeomHoja, K: Ctx): Fn3 | null {
  if (!G.incr) return null
  const P = G.incr, top = G.T + 0.6, base = G.T - 1.0 + K.cP
  return memo((x, y, t) => { t[0] = P.d(x, y, 4) + K.cP }, (t, _x, _y, z) => Math.max(t[0], z - top, base - z, (t[0] + z - top + 0.5) / SQ2))
}
