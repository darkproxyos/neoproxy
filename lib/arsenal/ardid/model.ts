// NPX-05 ARDID — la espada de Trickster, el agente de la exploración y del engaño. Una katana de alta
// tecnología, curva, con un filo de luz cuyo borde es un hamon en zigzag (temple «togari»), un lomo
// blindado por aletas graduadas que dejan escapar luz entre ellas, una punta de aguja con contrafilo,
// y una guarda mecánica: ojo a presión, dos garras, un gatillo que enciende la espada y tres
// triángulos que «flotan» sobre pasadores de filamento.
//
// Nació de una imagen generada; cada rasgo se tradujo a algo que se imprime y se arma:
//   · el hamon es el borde de la tira translúcida (no una línea pintada);
//   · las aletas son piezas aparte, negras, encastradas sobre el lomo de luz;
//   · el gatillo gira sobre un tornillo M3 y aprieta un pulsador con enclavamiento;
//   · los triángulos van sobre trozos de filamento de 1,75 mm: parecen flotar.
//
// Marco global en mm: X a lo largo (x = 0 en la cara de adelante del cuello, la punta en x = L), Y en el
// plano (lomo hacia +y, filo hacia −y), Z el espesor. Las piezas grandes son mitades z ≥ 0 (y su espejo).

import { Poly, Line, Group, textLines, type Pt } from '../sdf2'
import type { Fn3 } from '../dc'
import { cleanCal, holgurasDe, type Holguras } from '../holguras'

export type Curva = 'suave' | 'honda'
export type Estado = 0 | 1
export type Luz = 'violeta' | 'magenta' | 'cian'
export type Material = 'pla' | 'petgcf'
export type Paleta = 'sombra' | 'acero' | 'hueso'
export type Quality = 'vista' | 'exportar'
export type ArdidOpts = {
  largo: number; ancho: number; curva: Curva; estado: Estado; luz: Luz
  material: Material; paleta: Paleta; maxPieza: number; quality: Quality
  cal?: Holguras | null
}
export const DEFAULTS: ArdidOpts = { largo: 720, ancho: 52, curva: 'honda', estado: 1, luz: 'violeta', material: 'pla', paleta: 'sombra', maxPieza: 220, quality: 'vista' }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const SQ2 = Math.SQRT2

export function cleanOpts(o: Partial<ArdidOpts>): ArdidOpts {
  const d = { ...DEFAULTS, ...o }
  return {
    largo: clamp(Math.round(d.largo), 640, 860), ancho: clamp(Math.round(d.ancho), anchoMin(clamp(Math.round(d.largo), 640, 860)), 60),
    curva: d.curva === 'suave' ? 'suave' : 'honda', estado: d.estado === 0 ? 0 : 1,
    luz: (['violeta', 'magenta', 'cian'] as const).includes(d.luz) ? d.luz : 'violeta',
    material: d.material === 'petgcf' ? 'petgcf' : 'pla',
    paleta: (['sombra', 'acero', 'hueso'] as const).includes(d.paleta) ? d.paleta : 'sombra',
    maxPieza: clamp(Math.round(d.maxPieza), 220, 320), quality: d.quality === 'exportar' ? 'exportar' : 'vista',
    cal: cleanCal(d.cal),
  }
}
// una hoja larga necesita más ancho: sin él, la varilla, el canal del LED y la fibra no entran juntos
export const anchoMin = (largo: number) => Math.ceil(46 + Math.max(0, largo - 720) * 0.05)
export const capacity = (B: number, w: number) => Math.max(B - 6, (B - 6) * SQ2 - w)

function tab(x0: number, yc: number, depth: number, w0: number, w1: number): Poly {
  return new Poly([[x0 - 2, yc - w0 / 2], [x0, yc - w0 / 2], [x0 + depth, yc - w1 / 2], [x0 + depth, yc + w1 / 2], [x0, yc + w0 / 2], [x0 - 2, yc + w0 / 2]])
}
const smooth = (u: number) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t) }
// cuerno curvo: eje en arco desde p0 (ángulo a0) girando da, ancho w0 que se afila a la punta
function horn(p0: Pt, a0: number, da: number, len: number, w0: number): Poly {
  const n = 28, L: Pt[] = [], R: Pt[] = []
  let x = p0[0], y = p0[1], a = a0
  const ds = len / n
  for (let i = 0; i <= n; i++) {
    const s = i / n, w = (w0 / 2) * Math.pow(1 - s, 0.85) + 0.15
    const nx = -Math.sin(a), ny = Math.cos(a)
    L.push([x + nx * w, y + ny * w]); R.push([x - nx * w, y - ny * w])
    x += Math.cos(a) * ds; y += Math.sin(a) * ds; a += da / n
  }
  return new Poly([...L, ...R.reverse()])
}
// sector de corona (en grados), como polígono
function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): Poly {
  const n = 24, out: Pt[] = [], inn: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180
    out.push([cx + r1 * Math.cos(a), cy + r1 * Math.sin(a)]); inn.push([cx + r0 * Math.cos(a), cy + r0 * Math.sin(a)])
  }
  return new Poly([...out, ...inn.reverse()])
}

// ---------------------------------------------------------------------------------
// Medidas derivadas

export function derive(o: ArdidOpts) {
  const W = o.ancho, L = o.largo
  // holguras por función: c desliza (uniones, filo y lomo de luz, raíz, espiga, aletas), cP presión (ojo), cF paso (tornillos, fibra, gatillo)
  const hol = holgurasDe(o.material, o.cal), c = hol.desliza, cP = hol.presion, cF = hol.paso
  const h = o.quality === 'exportar' ? 0.32 : 0.6
  const Th = 4.6, tE = 2.8, bevW = 0.3 * W                      // media hoja; junto al filo de luz; ancho del bisel
  const ti = 1.2, tg = 4, wMin = 4.0, wMax = 7.2                // filo de luz: medio espesor, lengüeta, expuesto (min y max del hamon)
  const chW = 9, chD = 1.6 + c                                  // canal de la tira LED lateral
  const eS = 2.2, tgS = 5                                       // lomo de luz: lo que asoma y lo que entra

  // ---- silueta: curva (sori), ancho que se afina, punta de aguja con contrafilo
  const S = (o.curva === 'honda' ? 0.05 : 0.03) * L
  const yc = (x: number) => (x <= 0 ? 0 : S * (x / L) ** 2)
  const wAt = (x: number) => W * (1 - 0.24 * clamp(x / L, 0, 1))
  const ysR = (x: number) => yc(x) + wAt(x) / 2, yeR = (x: number) => yc(x) - wAt(x) / 2
  const xN = Math.round(0.67 * L), kL = 0.15 * L, xK = L - kL           // fin del blindaje (diente) y comienzo de la punta
  const P: Pt = [L, yc(L) + 0.06 * W]                                      // la aguja (cerca del eje, como un clip)
  const dN = 0.14 * W, yN = ysR(xN)
  const yF = yN - dN, d1 = ysR(L) - P[1]
  // lomo: de 0 al diente, el diente (un gancho que mira hacia atrás) y el contrafilo hasta la aguja
  const spineMain: Pt[] = []
  for (let x = 0; x < xN; x += 4) spineMain.push([x, ysR(x)])
  spineMain.push([xN, yN])
  // diente: un gancho que mira hacia atrás; después, el contrafilo cóncavo baja (respecto de la curva) hasta la aguja
  const notch: Pt[] = [[xN - 2.2, yN - 0.5 * dN], [xN + 1.2, yN - 0.92 * dN], [xN + 5, ysR(xN + 5) - dN]]
  const falseE: Pt[] = []
  for (let i = 1; i <= 30; i++) { const t = i / 30, x = xN + 5 + (P[0] - xN - 5) * t; falseE.push([x, ysR(x) - (dN + (d1 - dN) * Math.pow(t, 1.45))]) }
  const spine: Pt[] = [...spineMain, ...notch, ...falseE]
  const ySpine = (x: number) => ysR(Math.min(x, xN))
  // lomo completo: hasta el diente, y el contrafilo después
  const yTop = (x: number) => (x <= xN ? ysR(x) : ysR(x) - (dN + (d1 - dN) * Math.pow(clamp((x - xN - 5) / (P[0] - xN - 5), 0, 1), 1.45)))
  const falseLine = new Line([[xN + 5, ysR(xN + 5) - dN], ...falseE])
  // filo: sigue la curva y sube hacia la aguja en la punta (fukura)
  const yEdge = (x: number) => {
    if (x <= xK) return yeR(x)
    const s = (x - xK) / kL, y0 = yeR(xK)
    return y0 + (P[1] - y0) * Math.pow(s, 1.75)
  }
  const edge: Pt[] = []
  for (let x = 0; x < L; x += 3) edge.push([x, yEdge(x)])
  edge.push(P)
  const edgeLine = new Line(edge)

  // ---- hamon: ondas en punta (togari), de alto y paso irregulares pero fijos (siempre la misma espada)
  let seed = 20250505
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296 }
  const peaks: { x: number; a: number; hw: number }[] = []
  for (let x = -10; x < L + 20;) { const p = 15 + 12 * rnd(); peaks.push({ x: x + p / 2, a: 0.45 + 0.55 * rnd(), hw: 0.62 * p }); x += p }
  const wave = (x: number) => {
    let m = 0
    for (const k of peaks) { const d = Math.abs(x - k.x); if (d < k.hw) m = Math.max(m, k.a * Math.pow(1 - d / k.hw, 1.25)) }
    const fade = 1 - smooth((x - (L - kL - 40)) / 60) * 0.6                                     // más bajo hacia la punta
    return wMin + (wMax - wMin) * m * fade
  }

  // el filo de luz termina donde la faceta de la punta deja pared encima de la ranura de su lengüeta
  // (y que la faceta de la punta y el contrafilo dejen al menos 1 mm de pared en z encima de la ranura)
  const zAprox = (x: number, y: number) => Math.min(Th, 0.9 + ((Th - 0.9) * falseLine.d(x, y, 30)) / (0.5 * bevW), 0.7 + ((Th - 0.7) * edgeLine.d(x, y, 30)) / bevW)
  const slotOk = (x: number) => wAt(x) - (wMax + tg) >= 3 && (yEdge(x) + wMax + tg + 3 < yTop(x) - 6) && zAprox(x, yEdge(x) + wMax + tg) >= ti + c + 1.0
  const xI0 = 2
  let xI1 = L - 10
  while (xI1 > xK - 60 && !slotOk(xI1)) xI1 -= 2
  const edgeI = edge.filter((p) => p[0] >= xI0 && p[0] <= xI1)
  const bodyEdgeI: Pt[] = []
  for (let x = xI0; x <= xI1; x += 0.8) bodyEdgeI.push([x, yEdge(x) + wave(x)])
  const bodyEdge: Pt[] = [...bodyEdgeI, ...edge.filter((p) => p[0] > xI1)]
  const smoothEdgeLine = new Line(edgeI.map(([x, y]) => [x, y + wMin] as Pt))   // referencia del bisel (sin ondas)
  const tipEdgeLine = new Line(edge.filter((p) => p[0] > xI1 - 8))
  const insert = new Poly([...edgeI, ...edgeI.map(([x, y]) => [x, y + wMax + tg] as Pt).reverse()])

  // ---- cuello (envuelve la raíz), disco de la guarda, garras, buje del mango
  const Lc = Math.round(0.82 * W), Cz = Th + 3.4, yCb = -W / 2 - 14       // cuello: largo, medio espesor, fondo (aloja gatillo y pulsador)
  const Rg = 0.74 * W, xg = -Lc - 2, yg = 0.34 * W, Gz = 9                // disco
  const Re = 10, eyeSeat = 2.4, rCh = clamp(yg - 9 - c - 1.4, 4, 7.5)      // ojo; la cámara del LED no toca la espiga
  const collar = new Poly([[-Lc, W / 2 + 4], [-3, W / 2 + 4], [0, W / 2 + 1], [0, -W / 2 - 1.5], [-5, yCb + 3], [-12, yCb], [-Lc, yCb]])
  const clawTop = horn([xg + Rg * Math.cos(0.72), yg + Rg * Math.sin(0.72) - 3], 0.95, -1.55, 0.95 * Rg, 12)
  const clawBot = horn([xg + Rg * Math.cos(-1.98), yg + Rg * Math.sin(-1.98) + 3], -1.45, 1.35, 0.92 * Rg, 12)
  const claws = new Group([clawTop, clawBot])
  const ceramics = [sector(xg, yg, Re + 7, Rg - 3.5, 95, 160), sector(xg, yg, Re + 7, Rg - 3.5, 200, 262)]
  const PT = 2.0, PR = 1.0
  const tri = { angles: [84, 103, 122], Rt: Rg + 13, side: 10, half: 2, rp: 0.875 + 0.6 * c, depth: 7 }
  // gatillo: palanca que gira sobre un tornillo M3 y aprieta un pulsador con enclavamiento de 8 × 8 mm
  const pivot: Pt = [-Lc + 22, -W / 2 - 7]
  const trigPts: Pt[] = []
  { const n = 16; const L1: Pt[] = [], R1: Pt[] = []
    for (let i = 0; i <= n; i++) { const s = i / n, a = -1.45 + 0.9 * s, r = 4 + 22 * s, w = 4.2 - 1.6 * s
      const x = pivot[0] + r * Math.cos(a) + 3 * s * s, y = pivot[1] + r * Math.sin(a)
      const nx = -Math.sin(a), ny = Math.cos(a); L1.push([x + nx * w, y + ny * w]); R1.push([x - nx * w, y - ny * w]) }
    trigPts.push(...L1, ...R1.reverse()) }
  const trigger = new Group([new Poly(trigPts), new Poly(Array.from({ length: 20 }, (_, i) => { const a = (2 * Math.PI * i) / 20; return [pivot[0] + 5.2 * Math.cos(a), pivot[1] + 5.2 * Math.sin(a)] as Pt })),
    new Poly([[pivot[0] - 11, pivot[1] + 1.5], [pivot[0], pivot[1] + 4], [pivot[0], pivot[1] - 2], [pivot[0] - 11, pivot[1] - 1.5]])])
  const trigZ = 3
  const sw = { x: pivot[0] - 15.4, y: pivot[1] - 0.5, hx: 4.3, hy: 4.3, hz: 4.6 }   // su botón mira a la cola del gatillo: los dos huecos se unen
  // tornillos: dos en el cuello (lejos del ojo y del chaflán del disco), dos en el disco entre las piezas de cerámica (lejos del buje)
  const guardScrews: Pt[] = [[-0.35 * Lc, 0.32 * W], [-0.64 * Lc, 0.32 * W], [xg - 0.52 * Rg, yg], [xg + 0.66 * Rg * Math.cos(1.26), yg + 0.66 * Rg * Math.sin(1.26)]]

  // ---- mango (dos manos), buje, pomo octogonal con cápsula de luz y anilla para el cordón
  const aG = 16.5, bG = 12.5
  const Lg = Math.round(Math.min(clamp(0.34 * L, 230, 290), capacity(o.maxPieza, 2 * aG + 12) - 10))   // el mango entra en la cama (en diagonal)
  const xBs1 = xg - Rg + 12, xBs0 = xBs1 - 20                             // buje detrás del disco
  const xG0 = xBs0 + 10, xG1 = xG0 - Lg
  const xT0 = Math.round(xG0 - 0.42 * Lg), tY = 9                         // espiga
  const xB1 = xT0 - 6, xB0 = xB1 - 70, rb = 9.7 + c                       // bahía de la 18650
  const xP = xG1 + 38                                                     // comienzo del pomo
  const gripScrews: Pt[] = [[xG0 - 34, 0], [xT0 + 16, 0], [xP + 8, 0]]    // el de atrás, entre la bahía y el pomo

  // ---- aletas del lomo: de mayor a menor, inclinadas hacia atrás, con 2,4 mm de luz entre ellas
  const xA0 = 10, gap = 2.4, nF = 17
  const r0 = 0.94, l0 = ((xN - 4 - xA0) - gap * (nF - 1)) * (1 - r0) / (1 - Math.pow(r0, nF))
  const fins: { poly: Poly; x0: number; x1: number; hgt: number }[] = []
  {
    let x = xA0
    for (let k = 0; k < nF; k++) {
      const l = l0 * Math.pow(r0, k), hgt = (0.25 - 0.15 * (k / (nF - 1))) * W
      const ang = Math.atan2(ySpine(x + l) - ySpine(x), l), ca = Math.cos(ang), sa = Math.sin(ang)
      const at = (s: number, nrm: number): Pt => [x + s * ca - nrm * sa, ySpine(x) + s * sa + nrm * ca]
      // base sobre el lomo (de adelante hacia atrás), borde de atrás en gancho, cresta inclinada hacia atrás
      const base: Pt[] = []
      for (let i = 0; i <= 6; i++) { const xs = x + l - ((0.9 * l) * i) / 6; base.push([xs, ySpine(xs)]) }
      const prof: Pt[] = [at(0.04 * l, 0.45 * hgt), at(-0.2 * l, hgt), at(0.18 * l, 0.92 * hgt), at(0.82 * l, 0.36 * hgt)]
      fins.push({ poly: new Poly([...base, ...prof]), x0: x, x1: x + l, hgt })
      x += l + gap
    }
  }
  const Tp = Th + 1.0
  const xL0 = xA0 - 3, xL1 = fins[nF - 1].x1 + 1
  const lomoTop: Pt[] = [], lomoBot: Pt[] = []
  for (let x = xL0; x <= xL1 + 0.01; x += 3) { lomoTop.push([x, ySpine(x) + eS]); lomoBot.push([x, ySpine(x) - tgS]) }
  const lomo = new Poly([...lomoBot, ...lomoTop.reverse()])
  // la ranura del lomo baja 2,8 mm más que la tira y se une con la canaleta de la fibra (sin astillas entre las dos)
  const lomoSlot = new Poly([...lomoBot.map(([x, y]) => [x, y - 2.8] as Pt), ...lomoTop.map(([x, y]) => [x, y] as Pt)])

  // ---- fibra de brillo lateral (enciende el lomo) y su ventana junto al cuello
  const xS0 = 7, xS1 = Math.round(7 + 0.12 * L), yF0 = 0.2 * W
  const yFS = (x: number) => ySpine(x) - tgS - 1.6
  const fiberPts: Pt[] = [[-Lc + 7, yF0], [xS1 + 4, yF0]]
  for (let x = xS1 + 10; x <= xS1 + 64; x += 6) fiberPts.push([x, yF0 + (yFS(x) - yF0) * smooth((x - xS1 - 4) / 60)])
  for (let x = xS1 + 70; x < xL1 - 6; x += 8) fiberPts.push([x, yFS(x)])
  fiberPts.push([xL1 - 6, yFS(xL1 - 6)])
  const fiber = new Line(fiberPts), rf = 1.5 + cF
  const fiberY = (x: number) => (x < xS1 + 4 ? yF0 : x < xS1 + 64 ? yF0 + (yFS(x) - yF0) * smooth((x - xS1 - 4) / 60) : yFS(x))
  // donde la fibra sube a buscar el lomo, el espacio entre su canaleta y la ranura del lomo se talla entero
  // (si no, queda una cuña finísima entre las dos); es también el camino de la luz
  const riserTop: Pt[] = [], riserBot: Pt[] = []
  for (let x = xS1 + 4; x <= xS1 + 66; x += 3) { riserBot.push([x, fiberY(x)]); riserTop.push([x, ySpine(x) - tgS - 2.8 + 0.4]) }
  const riser = new Poly([...riserBot, ...riserTop.reverse()])
  const slotWin = new Poly(Array.from({ length: 30 }, (_, i) => {
    const a = (2 * Math.PI * i) / 30, ex = (xS1 - xS0) / 2, cx = (xS0 + xS1) / 2
    const ca = Math.cos(a), sa = Math.sin(a)
    return [cx + Math.sign(ca) * Math.pow(Math.abs(ca), 0.25) * ex, yF0 + Math.sign(sa) * Math.pow(Math.abs(sa), 0.25) * 3.2] as Pt
  }))

  // ---- canal del LED (detrás de la lengüeta del filo de luz) y varilla de 4 mm
  const zTop = (x: number, y: number) => {
    let zt = Th
    if (x <= xI1) zt = Math.min(zt, tE + ((Th - tE) * Math.max(0, smoothEdgeLine.d(x, y, 30))) / bevW)
    // la faceta de la punta empieza donde termina el filo de luz y entra de a poco (sin escalón en la cara)
    if (x >= xI1 + 0.5) { const tb = 0.7 + ((Th - 0.7) * tipEdgeLine.d(x, y, 30)) / bevW, r = smooth((x - xI1 - 0.5) / 14); zt = Math.min(zt, Th + (tb - Th) * r) }
    if (x < xN + 2) zt = Math.min(zt, Th - 1.3 + Math.max(0, ySpine(x) - y))   // chaflán del lomo (bajo las aletas)
    if (x > xN - 2) zt = Math.min(zt, 0.9 + ((Th - 0.9) * falseLine.d(x, y, 30)) / (0.5 * bevW))
    return Math.max(zt, 0.6)
  }
  const wallOver = (x: number) => { let m = 1e9; for (let k = 0; k <= 6; k++) m = Math.min(m, zTop(x, yEdge(x) + wMax + tg + (chW * k) / 6) - chD); return m }
  let chEnd = xI1 - 6
  while (chEnd > 60 && (wallOver(chEnd) < 1.2 || yEdge(chEnd) + wMax + tg + chW + 2 > yFS(chEnd) - rf - 1.5)) chEnd -= 2
  const chanPts = (dy: number) => { const p: Pt[] = []; for (let x = -Lc + 8; x < chEnd; x += 4) p.push([x, (x < 0 ? yEdge(0) : yEdge(x)) + dy]); p.push([chEnd, yEdge(chEnd) + dy]); return p }
  const chan = new Poly([...chanPts(wMax + tg), ...chanPts(wMax + tg + chW).reverse()])
  const rr = 2 + c
  const upperAt = (x: number) => (x < xS1 + 8 ? yF0 - 3.2 : fiberY(x) - rf)
  const lowerAt = (x: number) => (x < 0 ? yEdge(0) : yEdge(x)) + wMax + tg + chW
  // varilla recta: el largo y la altura se eligen para que pase bajo la ventana de la fibra y sobre el canal del LED
  // la varilla nace dentro del cuello (la espiga queda libre para los cables, que suben a la fibra y al ojo)
  const xR0 = -Lc + 12
  let rodA: Pt = [xR0, 0.7]
  const lineY = (B: Pt, x: number) => rodA[1] + ((B[1] - rodA[1]) * (x - rodA[0])) / (B[0] - rodA[0])
  const rodFits = (B: Pt) => {
    for (let x = xR0; x <= B[0]; x += 4) { const y = lineY(B, x); if (y - rr - 1.2 < lowerAt(Math.max(0, x)) || y + rr + 1.2 > upperAt(Math.max(0, x))) return false }
    return true
  }
  let rodB: Pt | null = null
  for (let x = Math.round(0.6 * L); x >= 0.16 * L && !rodB; x -= 10) {
    for (let ay = 3; ay >= -1.5 && !rodB; ay -= 0.5) {
      rodA = [xR0, ay]
      for (let y = lowerAt(x) + rr + 1.2; y <= upperAt(x) - rr - 1.2; y += 0.5) if (rodFits([x, y])) { rodB = [x, y]; break }
    }
  }
  const rodOk = !!rodB
  if (!rodB) { rodA = [xR0, 0.7]; rodB = [Math.round(0.16 * L), (upperAt(0.16 * L) + lowerAt(0.16 * L)) / 2] }
  const RB: Pt = rodB, xR1 = RB[0]
  const rod = new Line([rodA, RB])
  const yRod = (x: number) => lineY(RB, x)
  // cables: de la espiga al cuello (LED, fibra), y una salida arriba de la espiga hacia el ojo
  const wire = new Line([[xT0 + 4, -5.2], [-Lc + 6, -5.2], [-Lc + 11, yEdge(0) + wMax + tg + chW / 2]])   // entra en el canal del LED
  const wire2 = new Line([[-Lc + 6, -5.2], [-Lc + 4, yF0]])
  const wireUp = new Line([[xg, -5.2], [xg, tY + 1]])

  // ---- canal del filo de luz en tramos; lomo de luz en tramos
  const capI = capacity(o.maxPieza, wMax + tg + 8)
  const nI = Math.max(1, Math.ceil((xI1 - xI0) / (capI - 6)))
  const iCuts = Array.from({ length: nI - 1 }, (_, i) => xI0 + ((i + 1) * (xI1 - xI0)) / nI)
  const nL = Math.max(1, Math.ceil((xL1 - xL0) / (capI - 6)))
  const lCuts = Array.from({ length: nL - 1 }, (_, i) => xL0 + ((i + 1) * (xL1 - xL0)) / nL)

  // ---- marcas grabadas (la cara B lleva los textos invertidos)
  const fuller = new Line(Array.from({ length: 40 }, (_, i) => { const x = xS1 + 18 + ((0.6 * L - xS1 - 18) * i) / 39; return [x, yc(x) + 0.06 * W] as Pt }))
  const deco: Line[] = [
    new Line([[xS1 + 8, yc(xS1) + 0.06 * W + 4.5], [xS1 + 14, yc(xS1) + 0.06 * W]]),
    new Line([[0.6 * L + 6, yc(0.6 * L) + 0.06 * W], [0.6 * L + 20, yc(0.6 * L) + 0.06 * W - 5]]),
    new Line([[xN + 12, yTop(xN + 12) - 5], [xN + 30, yTop(xN + 30) - 6]]),
  ]
  const label = (flip: boolean) => textLines('NPX-05 ARDID', 18, yEdge(18) + wMax + tg + chW + 3.2, 3.4, flip).lines
  const decoA = new Group([...deco, ...label(false)]), decoB = new Group([...deco, ...label(true)])
  const collarDeco = new Group([
    ...Array.from({ length: 7 }, (_, i) => new Line([[-Lc + 6 + i * 2.8, W / 2 - 5], [-Lc + 6 + i * 2.8, W / 2 + 1.5]])),   // aletas de disipación
    new Line([[-Lc + 4, -W / 2 - 3.2], [-6, -W / 2 - 3.2]]),                                                               // franja roja (pintar)
    new Line([[-14, W / 2 - 3], [-6, W / 2 - 3]]), new Line([[-14, W / 2 - 6.5], [-6, W / 2 - 6.5]]),                       // respiraderos
  ])
  const eyeDeco = new Group([
    ...Array.from({ length: 12 }, (_, i) => { const a = (2 * Math.PI * i) / 12 + 0.13; return new Line([[xg + (Re + 1.8) * Math.cos(a), yg + (Re + 1.8) * Math.sin(a)], [xg + (Re + 4.6) * Math.cos(a), yg + (Re + 4.6) * Math.sin(a)]]) }),
  ])

  // ---- uniones de la hoja: láminas A y B desfasadas, lejos de la ventana, del diente y de la punta
  const Dd = 8.6, capB = capacity(o.maxPieza, W + 2)
  const upperTab = (x: number) => (x > xL1 - 6 ? yTop(x) - 3 : upperAt(x)), lowerTab = (x: number) => (x > chEnd ? yEdge(x) + wMax + tg + 1 : lowerAt(x))
  // la cola de milano se adapta al espacio entre el canal del LED y el lomo: cabeza de 10 mm donde entra, hasta 6 mm
  // donde la hoja se angosta; donde ni así entra (cerca de la punta), no se pone una unión
  // la hoja se curva: a lo largo de la cola (del cuello a la cabeza) el canal del LED sube y la fibra baja,
  // así que el espacio libre se mide en todo su largo, no solo en la línea del corte
  const span = [-2, 0, 2, 4, 6, Dd]
  const loT = (x: number) => Math.max(...span.map((dx) => lowerTab(x + dx))), hiT = (x: number) => Math.min(...span.map((dx) => upperTab(x + dx)))
  const band = (x: number) => hiT(x) - loT(x)
  const tabW = (x: number) => clamp(band(x) - 2.4 - 2 * c, 6, 10)
  const narrow: [number, number][] = []
  for (let x = xR0 + 8; x < L - 60; x += 4) {
    if (band(x) < 6 + 2.4 + 2 * c + 0.2) { const last = narrow[narrow.length - 1]; if (last && x - last[1] <= 4.5) last[1] = x + 4; else narrow.push([x - 9, x + 4]) }
  }
  const zones: [number, number][] = [[xT0 - 10, xT0 + 24], ...gripScrews.filter((p) => p[1] === 0).map((p) => [p[0] - 9, p[0] + 9] as [number, number]), [-Lc - 12, xS1 + 12], [xN - 12, xN + 16], [L - 64, L + 10], [xR1 - 8, xR1 + 8], ...narrow]
  const avoid = (x: number) => {
    let b = x
    for (let it = 0; it < 10; it++) { const z = zones.find(([a, e]) => b > a && b < e); if (!z) break; b = b - z[0] < z[1] - b ? z[0] - 0.5 : z[1] + 0.5 }
    return b
  }
  const Ltot = L - xT0
  let n = 1, bA: number[] = [xT0, L], bB: number[] = [xT0, L]
  for (n = 1; n < 16; n++) {
    if (n === 1) { if (Ltot + 4 <= capB) break; continue }
    const ell = Ltot / n, s = Math.min(36, 0.42 * ell)
    const cand = Array.from({ length: n - 1 }, (_, k) => avoid(xT0 + (k + 1) * ell))
    const a = [xT0, ...cand, L], b = [xT0, ...cand.map((x) => avoid(x - s)), L]
    const ok = (q: number[]) => q.every((x, k) => k === 0 || (x - q[k - 1] + (k < q.length - 1 ? Dd : 0) + (k === 1 ? 6 : 0) <= capB - 2 && x > q[k - 1] + 30))
    const apart = a.slice(1, -1).every((x) => b.slice(1, -1).every((y) => Math.abs(x - y) >= 20))   // las uniones de A y B nunca coinciden
    if (ok(a) && ok(b) && apart) { bA = a; bB = b; break }
  }
  // las colas de milano quedan a más de 6 mm de los canales (LED abajo, fibra y lomo arriba)
  // si el reparto parejo no encontró uniones válidas: búsqueda voraz (cada unión lo más lejos que permite la cama)
  if (bA.length === 2 && Ltot + 4 > capB) {
    const inZone = (x: number, extra: [number, number][]) => [...zones, ...extra].some(([a, e]) => x > a && x < e)
    const greedy = (extra: [number, number][], shrink: number) => {
      const out = [xT0]
      while (L - out[out.length - 1] + 4 > capB) {
        const p = out[out.length - 1]
        let x = p + capB - 2 - Dd - (out.length === 1 ? 6 : 0) - shrink
        while (x > p + 30 && inZone(x, extra)) x -= 1
        if (x <= p + 30) return null
        out.push(x)
      }
      out.push(L); return out
    }
    for (let sh = 0; sh <= 120; sh += 6) {
      const a = greedy([], 0), b = a && greedy(a.slice(1, -1).map((x) => [x - 20, x + 20] as [number, number]), sh)
      if (a && b) { bA = a; bB = b; break }
    }
  }
  const tabY = (x: number) => { if (x < xR0 + 6) return 0; const m = tabW(x) / 2 + c + 1.2; return clamp(x > xR1 ? (loT(x) + hiT(x)) / 2 : yRod(x), loT(x) + m, hiT(x) - m) }
  const tabsAt = (b: number, grow = 0) => { const w1 = b < xR0 + 6 ? 10 : tabW(b); return [tab(b, tabY(b), Dd, 0.6 * w1 + 2 * grow, w1 + 2 * grow)] }

  // silueta completa de la hoja (con el filo de luz) y del cuerpo (sin él)
  const rootBack: Pt[] = [[-Lc, -W / 2], [-Lc, W / 2]]
  const outline = new Poly([...rootBack, ...spine, ...[...edge].reverse()])
  const body = new Poly([...rootBack, ...spine, ...[...bodyEdge].reverse(), [0, yEdge(0)]])

  return {
    o, W, L, c, cP, cF, hol, h, Th, tE, bevW, ti, tg, wMin, wMax, chW, chD, eS, tgS, S, yc, wAt, xN, xK, kL, P, yF, dN, yTop,
    spine, ySpine, falseLine, yEdge, edge, edgeLine, wave, xI0, xI1, insert, smoothEdgeLine, tipEdgeLine, outline, body,
    Lc, Cz, yCb, Rg, xg, yg, Gz, Re, eyeSeat, rCh, collar, claws, ceramics, PT, PR, tri, pivot, trigger, trigZ, sw, guardScrews,
    Lg, aG, bG, xBs0, xBs1, xG0, xG1, xT0, tY, xB0, xB1, rb, xP, gripScrews,
    fins, Tp, xL0, xL1, lomo, lomoSlot, nL, lCuts, xS0, xS1, yF0, fiber, riser, rf, slotWin, zTop, wallOver, chEnd, chan, rr, rod, rodOk, xR0, xR1, yRod, rodA, rodB: RB,
    wire, wire2, wireUp, nI, iCuts, fuller, decoA, decoB, collarDeco, eyeDeco, Dd, capB, n, bA, bB, tabsAt,
  }
}
export type Dims = ReturnType<typeof derive>
export type Side = 'A' | 'B'

const memo = (prep: (x: number, y: number, t: Float64Array) => void, f: (t: Float64Array, x: number, y: number, z: number) => number, n = 24): Fn3 => {
  const t = new Float64Array(n)
  let lx = NaN, ly = NaN
  return (x, y, z) => { if (x !== lx || y !== ly) { lx = x; ly = y; prep(x, y, t) } return f(t, x, y, z) }
}
const hex = (dx: number, dy: number, r: number) => { const ax = Math.abs(dx), ay = Math.abs(dy); return Math.max(ax * 0.866 + ay * 0.5, ay) - r }
const LW = 0.6, LD = 0.55, GW = 0.45, GD = 0.5

export function bodyRegion(D: Dims, x: number, y: number): number {
  return Math.min(D.body.d(x, y, 8), Math.max(Math.abs(y) - D.tY, x - (-D.Lc + 1), D.xT0 - x))
}
export function bladeTop(D: Dims, x: number, y: number): number { return D.zTop(x, y) }

// ---------------------------------------------------------------------------------
// Hoja: tramo k de la lámina (mitad z ≥ 0)
export function bladeField(D: Dims, side: Side, k: number, labels: boolean): Fn3 {
  const b = side === 'A' ? D.bA : D.bB, n = b.length - 1, c = D.c
  const lo = k === 0 ? -1e9 : b[k] + c / 2, hi = k === n - 1 ? 1e9 : b[k + 1] - c / 2
  const tabF = k < n - 1 ? new Group(D.tabsAt(b[k + 1])) : null, sock = k > 0 ? new Group(D.tabsAt(b[k])) : null
  const xl = k === 0 ? D.xT0 + 30 : b[k] + D.Dd + 8
  const lab = labels ? textLines(`${side}${k + 1}`, xl, k === 0 ? 2.5 : D.yRod(Math.min(xl, D.xR1)) + 4.5, 3.2, side === 'A') : null
  const labG = lab ? new Group(lab.lines) : null
  const scr = [...D.guardScrews, ...D.gripScrews], deco = side === 'A' ? D.decoA : D.decoB
  return memo((x, y, t) => {
    let dS = Math.max(lo - x, x - hi)
    if (tabF) dS = Math.min(dS, tabF.d(x, y, 4))
    if (sock) dS = Math.max(dS, c - sock.d(x, y, 4))
    t[0] = Math.max(bodyRegion(D, x, y), dS)
    t[1] = bladeTop(D, x, y)
    t[2] = D.slotWin.d(x, y, 6)
    t[3] = D.insert.d(x, y, 4)
    t[4] = D.chan.d(x, y, 4)
    t[5] = D.rod.d(x, y, 6)
    t[6] = D.lomoSlot.d(x, y, 4)
    t[7] = D.fiber.d(x, y, 6)
    let m = 1e9; for (const s of scr) m = Math.min(m, Math.hypot(x - s[0], y - s[1])); t[8] = m
    t[9] = Math.min(D.wire.d(x, y, 6), D.wire2.d(x, y, 6), D.wireUp.d(x, y, 6))
    t[10] = D.fuller.d(x, y, 4)
    t[11] = deco.d(x, y, 3)
    t[12] = labG ? labG.d(x, y, 3) : 1e9
    t[13] = Math.hypot(x - (-D.Lc + 4.5), y - D.yF0)                            // LED de la fibra
    t[14] = D.riser.d(x, y, 4)
  }, (t, _x, _y, z) => {
    const zt = t[1]
    let f = Math.max(t[0], z - zt, -z)
    f = Math.max(f, -t[2], (z - zt + 0.7 - t[2]) / SQ2)                          // ventana de la fibra, con chaflán
    f = Math.max(f, Math.min(c - t[3], D.ti + c - z))                            // ranura del filo de luz
    f = Math.max(f, Math.min(c - t[6], D.ti + c - z))                            // ranura del lomo de luz
    f = Math.max(f, Math.min(-t[4], D.chD - z))                                  // canal del LED
    f = Math.max(f, D.rr - Math.hypot(t[5], z))                                  // varilla
    f = Math.max(f, D.rf - Math.hypot(t[7], z))                                  // fibra
    f = Math.max(f, Math.min(-t[14], D.ti + D.c - z))                             // subida de la fibra hasta el lomo
    f = Math.max(f, 2.6 + c - Math.hypot(t[13], z))                              // LED de 5 mm que enciende la fibra
    f = Math.max(f, 1.5 + D.cF - t[8])                                           // tornillos
    f = Math.max(f, 1.6 + c - Math.hypot(t[9], z))                               // cables
    if (t[10] < 3) f = Math.max(f, Math.min(2.1 - t[10], z - (zt - 0.75)))      // acanaladura (bo-hi)
    if (t[11] < 2) f = Math.max(f, Math.min(GW - t[11], z - (zt - GD)))         // líneas grabadas
    if (t[12] < 2) f = Math.max(f, Math.min(LW - t[12], LD - z))                // rótulo en la cara de corte
    return f
  })
}

// Filo de luz: tramo j de la tira translúcida (su borde de arriba, el que se ve, es el hamon)
export function insertField(D: Dims, j: number): Fn3 {
  const c = D.c, lo = j === 0 ? -1e9 : D.iCuts[j - 1] + c / 2, hi = j === D.nI - 1 ? 1e9 : D.iCuts[j] - c / 2
  return memo((x, y, t) => { t[0] = Math.max(D.insert.d(x, y, 6), lo - x, x - hi) }, (t, _x, _y, z) => {
    const az = Math.abs(z)
    return Math.max(t[0], az - D.ti, (t[0] + az - D.ti + 0.5) / SQ2)
  })
}
// Lomo de luz: tramo j de la tira translúcida que asoma entre las aletas
export function lomoField(D: Dims, j: number): Fn3 {
  const c = D.c, lo = j === 0 ? -1e9 : D.lCuts[j - 1] + c / 2, hi = j === D.nL - 1 ? 1e9 : D.lCuts[j] - c / 2
  return memo((x, y, t) => { t[0] = Math.max(D.lomo.d(x, y, 6), lo - x, x - hi) }, (t, _x, _y, z) => {
    const az = Math.abs(z)
    return Math.max(t[0], az - D.ti, (t[0] + az - D.ti + 0.6) / SQ2)
  })
}
// Aleta k: pieza entera (los dos lados), con la muesca que monta sobre el lomo de luz
export function finField(D: Dims, k: number): Fn3 {
  const F = D.fins[k], c = D.c
  return memo((x, y, t) => { t[0] = F.poly.d(x, y, 6); t[1] = y - D.ySpine(x) }, (t, _x, _y, z) => {
    const az = Math.abs(z)
    let f = Math.max(t[0], az - D.Tp, (t[0] + az - D.Tp + 1.0) / SQ2)
    f = Math.max(f, Math.min(D.ti + c + 0.05 - az, D.eS + c + 0.05 - t[1]))      // muesca sobre el lomo de luz (la aleta baja de arriba: 0,05 mm extra)
    f = Math.max(f, Math.min(0.5 - Math.abs(t[0] + 1.6), az - (D.Tp - 0.45)))    // filete grabado a 1,6 mm del borde
    return f
  })
}

// ---------------------------------------------------------------------------------
// Forma del mango (sin cavidades): sección ovalada que se ensancha apenas, y pomo octogonal
export function gripShape(D: Dims, x: number, y: number, z: number): number {
  const u = clamp((D.xG0 - x) / D.Lg, 0, 1)
  const a = D.aG + 0.8 * Math.sin(Math.PI * u), b = D.bG + 0.6 * Math.sin(Math.PI * u), rr = 8
  const qx = Math.abs(y) - (a - rr), qz = Math.abs(z) - (b - rr)
  const sec = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - rr
  const shaft = Math.max(sec, x - D.xG0, D.xP - x)
  const R = 17.6, ay = Math.abs(y), az = Math.abs(z)
  const oct = Math.max(ay, az, (ay + az) / SQ2 * 1.02) - R
  const pommel = Math.max(oct, x - (D.xP + 1), D.xG1 - x, (oct + D.xG1 - x + 2.5) / SQ2, (oct + x - D.xP - 1 + 2.5) / SQ2)
  return Math.min(shaft, pommel)
}

// Mango (mitad z ≥ 0): rombos de la envoltura, pantalla, bahía de la 18650, módulo, cápsula, USB-C, anilla
export function gripField(D: Dims, nut: boolean): Fn3 {
  const c = D.c, P = 21
  const ring = new Poly([[D.xG1 + 5, -16], [D.xG1 + 19, -16], [D.xG1 + 19, -22], [D.xG1 + 15, -26.5], [D.xG1 + 9, -26.5], [D.xG1 + 5, -22]])
  return memo((x, y, t) => {
    const k = Math.round((x - D.xG0 + 16) / P), xc = D.xG0 - 16 + k * P
    t[0] = xc < D.xP + 10 || xc > D.xG0 - 12 ? 1e9 : (Math.abs(x - xc) / 9.2 + Math.abs(y) / 9.5 - 1) * 6
    let m = 1e9, mh = 1e9
    for (const s of D.gripScrews) { m = Math.min(m, Math.hypot(x - s[0], y - s[1])); mh = Math.min(mh, hex(x - s[0], y - s[1], 2.95 + c / 2)) }
    t[1] = m; t[2] = mh
    t[3] = ring.d(x, y, 4)
    t[4] = Math.hypot(x - (D.xG1 + 12), y + 21.5)
  }, (t, x, y, z) => {
    const outer = Math.min(gripShape(D, x, y, z), Math.max(t[3], z - 4, (t[3] + z - 4 + 1) / SQ2))
    let f = Math.max(outer, -z)
    f = Math.max(f, 2.2 + c - t[4])                                                       // agujero del cordón
    // bolsillos poco profundos, medidos desde la superficie de afuera (no desde la cara de corte ni las cavidades)
    if (x < D.xG0 - 4 && x > D.xP + 2) f = Math.max(f, Math.min(outer + 0.9, -t[0]))      // rombos (se pintan del color de la luz)
    if (nut === false) f = Math.max(f, Math.min(outer + 0.8, -Math.max(Math.abs(x - (D.xG0 - 22)) - 7, Math.abs(y - 6) - 2)))  // pantalla, en la parte plana
    f = Math.max(f, Math.min(D.tY + c - Math.abs(y), D.Th + c - z, x - (D.xT0 - c)))     // espiga
    f = Math.max(f, Math.min(D.rb - Math.hypot(y, z), x - D.xB0, D.xB1 - x))              // bahía de la 18650
    f = Math.max(f, Math.min(1.6 + c - Math.hypot(y + 13.0, z), x - (D.xG1 + 18), D.xT0 + 8 - x))   // cables junto a la batería
    f = Math.max(f, Math.min(1.6 + c - Math.hypot(y + 5.2, z), x - (D.xT0 - 2), D.xG0 + 2 - x))     // cables por la espiga
    f = Math.max(f, Math.min(1.6 + c - Math.hypot(x - (D.xT0 + 3), z), y + 13.2, -5 - y))            // y el tramo que une los dos canales
    f = Math.max(f, Math.min(9.4 + c - Math.abs(y), 3.2 + c - z, x - (D.xG1 + 1.5), D.xG1 + 18 - x))  // módulo de carga
    f = Math.max(f, Math.min(4.7 - Math.abs(y), 1.8 - z, x - (D.xG1 - 1), D.xG1 + 3 - x))             // USB-C en la cara del pomo
    f = Math.max(f, Math.min(6.5 + c - Math.hypot(y, z), x - (D.xG1 + 19), D.xG1 + 35 - x))           // cápsula de luz
    f = Math.max(f, Math.min(4 - Math.abs(y), x - (D.xG1 + 22), D.xG1 + 32 - x))                      // ventanas de la cápsula
    f = Math.max(f, 1.5 + D.cF - t[1])
    const ztop = D.bG - 1.0
    if (nut) f = Math.max(f, Math.min(-t[2], z - (ztop - 2.8)))
    else f = Math.max(f, Math.min(3.1 + c - t[1], z - (ztop - 3.2)))
    return f
  })
}

// ---------------------------------------------------------------------------------
// Guarda (mitad z ≥ 0): cuello, disco, garras y buje; ojo, cerámica, gatillo, pulsador y pasadores
export function guardField(D: Dims, nut: boolean): Fn3 {
  const c = D.c, cer = new Group(D.ceramics), T = D.tri
  const pins = T.angles.map((a) => { const r = (a * Math.PI) / 180; return new Line([[D.xg + (D.Rg - T.depth) * Math.cos(r), D.yg + (D.Rg - T.depth) * Math.sin(r)], [D.xg + (D.Rg + 1) * Math.cos(r), D.yg + (D.Rg + 1) * Math.sin(r)]]) })
  const pinG = new Group(pins)
  const wEye = new Line([[D.xg, D.tY - 1], [D.xg, D.yg - D.rCh + 0.5]])
  const wSw = new Line([[D.sw.x + 2, -5.2], [D.sw.x + 2, D.sw.y + D.sw.hy - 1]])
  const boss = (x: number, y: number) => {
    const a = 19.5, b = 15.5, rr = 7, qx = Math.abs(y) - (a - rr)
    return { qx, a, b, rr, ok: Math.max(D.xBs0 - x, x - D.xBs1) }
  }
  return memo((x, y, t) => {
    t[0] = Math.hypot(x - D.xg, y - D.yg)
    t[1] = D.collar.d(x, y, 6)
    t[2] = D.claws.d(x, y, 6)
    t[3] = Math.min(Math.max(Math.abs(y) - D.W / 2, x - 1, -D.Lc - 1 - x), Math.max(Math.abs(y) - D.tY, x - (-D.Lc + 1), D.xT0 - x)) - c   // raíz y espiga
    t[4] = cer.d(x, y, 4) - c
    // ranura del gatillo: holgura para que gire, y una boca recta por donde sale (sin astillas en el fondo del cuello)
    t[5] = Math.min(D.trigger.d(x, y, 4) - c - 0.3,
      Math.max(D.pivot[0] - 6 - x, x - 3, y - D.pivot[1]),                                       // boca: todo el frente de abajo, abierto
      Math.max(D.sw.x + D.sw.hx - 1 - x, x - D.pivot[0], Math.abs(y - D.pivot[1]) - 5))           // entre la cola y el pulsador
    let m = 1e9, q: Pt = [0, 0]
    for (const s of D.guardScrews) { const d = Math.hypot(x - s[0], y - s[1]); if (d < m) { m = d; q = s } }
    t[6] = m; t[7] = hex(x - q[0], y - q[1], 2.95 + c / 2)
    t[8] = Math.min(D.collarDeco.d(x, y, 3), D.eyeDeco.d(x, y, 3))
    t[9] = pinG.d(x, y, 4)
    t[10] = Math.max(Math.abs(x - D.sw.x) - D.sw.hx - c, Math.abs(y - D.sw.y) - D.sw.hy - c)
    t[11] = Math.min(wEye.d(x, y, 4), wSw.d(x, y, 4))
    t[12] = Math.hypot(x - D.pivot[0], y - D.pivot[1])
    const B = boss(x, y); t[13] = B.qx; t[14] = B.ok
    t[15] = Math.max(D.xG0 - 1e9, x - D.xG0)                                     // dentro del buje, el mango
  }, (t, x, y, z) => {
    const ce = (d: number, H: number, ch: number) => Math.max(d, z - H, (d + z - H + ch) / SQ2)
    const qz = z - (15.5 - 7), qx = t[13]
    const bossF = Math.max(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 7, t[14], (Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - 7 + t[14] + 1.2) / SQ2)
    let f = Math.min(ce(t[0] - D.Rg, D.Gz, 1.8), ce(t[1], D.Cz, 1.3), ce(t[2], 5.5, 1.4), bossF)
    f = Math.max(f, -z)
    f = Math.max(f, Math.min(-t[3], D.Th + c - z))                                // raíz y espiga
    if (x < D.xG0 + 0.01) f = Math.max(f, c - gripShape(D, x, y, z))              // el mango entra en el buje
    f = Math.max(f, Math.min(D.Re + D.cP - t[0], z - (D.Gz - D.eyeSeat)))         // asiento del ojo (a presión)
    f = Math.max(f, D.rCh - t[0])                                                 // cámara del LED del ojo
    f = Math.max(f, Math.min(-t[4], z - (D.Gz - D.PR)))                           // asientos de la cerámica
    f = Math.max(f, Math.min(-t[5], D.trigZ + c - z))                             // ranura del gatillo
    f = Math.max(f, Math.min(-t[10], D.sw.hz + c - z))                            // pulsador
    f = Math.max(f, T.rp - Math.hypot(t[9], z))                                   // pasadores de los triángulos
    f = Math.max(f, 1.6 + c - Math.hypot(t[11], z))                               // cables al ojo y al pulsador
    f = Math.max(f, 1.5 + D.cF - t[12])                                           // eje del gatillo (tornillo M3)
    f = Math.max(f, 1.5 + D.cF - t[6])                                            // tornillos
    const top = t[0] < D.Rg ? D.Gz : D.Cz
    if (nut) f = Math.max(f, Math.min(-t[7], z - (top - 2.8)))
    else f = Math.max(f, Math.min(3.1 + c - t[6], z - (top - 3.2)))
    if (t[8] < 2) f = Math.max(f, Math.min(0.55 - t[8], z - (top - 0.7)))         // aletas de disipación, franja, respiraderos, iris
    return f
  })
}

// Ojo (el mismo archivo dos veces): lente translúcida con cúpula, a presión en su asiento
export const OjoH = 2.4, OjoDome = 1.6
export function ojoField(D: Dims): Fn3 {
  const Rs = (9 * 9 + OjoDome * OjoDome) / (2 * OjoDome), z0 = OjoH + OjoDome - Rs
  return (x, y, z) => {
    const r = Math.hypot(x, y)
    const base = Math.max(r - D.Re, z - OjoH, -z, (r - D.Re - z + 0.4) / SQ2)
    const dome = Math.max(Math.hypot(r, z - z0) - Rs, r - 9, OjoH - 0.2 - z)
    let f = Math.min(base, dome)
    f = Math.max(f, Math.min(0.45 - Math.abs(r - 4.2), z - (OjoH + OjoDome - 0.35)))   // pupila grabada
    return f
  }
}
// Triángulo (el mismo archivo tres veces): apunta hacia afuera; el pasador entra por la base
export function triField(D: Dims): Fn3 {
  const s = D.tri.side, hgt = (s * Math.sqrt(3)) / 2
  const tp = new Poly([[-s / 2, 0], [s / 2, 0], [0, hgt]])
  return (x, y, z) => {
    const az = Math.abs(z)
    let f = Math.max(tp.d(x, y, 4), az - D.tri.half, (tp.d(x, y, 4) + az - D.tri.half + 0.5) / SQ2)
    f = Math.max(f, Math.min(D.tri.rp - Math.hypot(x, z), 5 - y))                      // agujero del pasador
    return f
  }
}
// Gatillo: pieza plana (z de −3 a 3) que gira sobre su tornillo
export function triggerField(D: Dims): Fn3 {
  return memo((x, y, t) => { t[0] = D.trigger.d(x, y, 4); t[1] = Math.hypot(x - D.pivot[0], y - D.pivot[1]) }, (t, _x, _y, z) => {
    const az = Math.abs(z)
    let f = Math.max(t[0], az - D.trigZ, (t[0] + az - D.trigZ + 0.8) / SQ2)
    f = Math.max(f, 1.5 + D.cF + 0.15 - t[1])                                          // gira suelto sobre el M3
    return f
  })
}
// Cerámica: sector i de la cara (la B es la imagen espejo: otro archivo)
export function ceramicField(D: Dims, i: number): Fn3 {
  const P = D.ceramics[i]
  return memo((x, y, t) => { t[0] = P.d(x, y, 4) }, (t, _x, _y, z) => Math.max(t[0], z - D.PT, -z, (t[0] + z - D.PT + 0.6) / SQ2))
}
// Cápsula de luz del pomo (cilindro translúcido, se imprime de pie)
export function capsuleField(D: Dims): Fn3 {
  const x0 = D.xG1 + 19.5, x1 = D.xG1 + 34.5
  return (x, y, z) => {
    const r = Math.hypot(y, z)
    let f = Math.max(r - 6.5, x0 - x, x - x1, (r - 6.5 + x0 - x + 0.8) / SQ2, (r - 6.5 + x - x1 + 0.8) / SQ2)
    f = Math.max(f, Math.min(2.6 - r, x - (x0 + 3)))                                    // hueco del LED de 5 mm
    for (const xr of [x0 + 5, x0 + 9, x0 + 13]) f = Math.max(f, Math.min(0.5 - Math.abs(x - xr), r - 6.0))  // anillos
    return f
  }
}
