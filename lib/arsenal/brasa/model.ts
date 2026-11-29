// NPX-04 BRASA — la espada de Genos, el fabricante. Una herramienta-arma industrial de un filo:
// lomo escalonado, filo de luz (una tira translúcida encastrada en el filo, iluminada desde atrás),
// cuerpo atornillado con un pistón a la vista, manguera de cables, mango ergonómico y pomo de garra.
//
// Lenguaje tomado de una referencia (no es copia): cada detalle de «greeble» es funcional.
//   · la tira de luz es el filo romo, y la luz entra por un canal donde va una tira LED lateral;
//   · los tornillos que se ven cierran de verdad el cuerpo sobre la raíz de la hoja;
//   · la manguera lleva los cables de la luz desde la hoja hasta el mango;
//   · el pistón traba la raíz de la hoja entre las dos mitades del cuerpo;
//   · la garra del pomo protege el puerto USB-C de carga, al fondo de la mandíbula.
//
// Marco global en mm: X a lo largo (x = 0 en la cara de atrás de la raíz, la punta en x = L), Y en el
// plano (lomo hacia +y, filo hacia −y), Z el espesor. Todas las piezas grandes son mitades z ≥ 0 (y
// su espejo), impresas sin soportes.

import { Poly, Line, Group, textLines, offsetLine, type Pt } from '../sdf2'
import type { Fn3 } from '../dc'
import { cleanCal, holgurasDe, type Holguras } from '../holguras'

export type Punta = 'tanto' | 'cuchillo'
export type Estado = 0 | 1
export type Luz = 'roja' | 'cian' | 'ambar'
export type Material = 'pla' | 'petgcf'
export type Paleta = 'grafito' | 'acero' | 'hueso'
export type Quality = 'vista' | 'exportar'
export type BrasaOpts = {
  largo: number; ancho: number; punta: Punta; estado: Estado; luz: Luz
  material: Material; paleta: Paleta; maxPieza: number; quality: Quality
  cal?: Holguras | null          // holguras medidas con la probeta (si no, las de la tabla por material)
}
export const DEFAULTS: BrasaOpts = { largo: 680, ancho: 72, punta: 'tanto', estado: 1, luz: 'roja', material: 'pla', paleta: 'grafito', maxPieza: 220, quality: 'vista' }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const SQ2 = Math.SQRT2

export function cleanOpts(o: Partial<BrasaOpts>): BrasaOpts {
  const d = { ...DEFAULTS, ...o }
  return {
    largo: clamp(Math.round(d.largo), 560, 900), ancho: clamp(Math.round(d.ancho), 62, 84),
    punta: d.punta === 'cuchillo' ? 'cuchillo' : 'tanto', estado: d.estado === 0 ? 0 : 1,
    luz: (['roja', 'cian', 'ambar'] as const).includes(d.luz) ? d.luz : 'roja',
    material: d.material === 'petgcf' ? 'petgcf' : 'pla',
    paleta: (['grafito', 'acero', 'hueso'] as const).includes(d.paleta) ? d.paleta : 'grafito',
    maxPieza: clamp(Math.round(d.maxPieza), 220, 320), quality: d.quality === 'exportar' ? 'exportar' : 'vista',
    cal: cleanCal(d.cal),
  }
}
export const capacity = (B: number, w: number) => Math.max(B - 6, (B - 6) * SQ2 - w)

// cola de milano a lo largo de x (cuello en x0, cabeza en x0 + depth), centrada en y = yc
function tab(x0: number, yc: number, depth: number, w0: number, w1: number): Poly {
  return new Poly([[x0 - 2, yc - w0 / 2], [x0, yc - w0 / 2], [x0 + depth, yc - w1 / 2], [x0 + depth, yc + w1 / 2], [x0, yc + w0 / 2], [x0 - 2, yc + w0 / 2]])
}
// y de una polilínea (x creciente) en x
function yOn(pts: Pt[], x: number): number {
  if (x <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1) }
  return pts[pts.length - 1][1]
}
// tramo de una polilínea entre x0 y x1 (con los extremos interpolados)
function subLine(pts: Pt[], x0: number, x1: number): Pt[] {
  const out: Pt[] = [[x0, yOn(pts, x0)]]
  for (const p of pts) if (p[0] > x0 && p[0] < x1) out.push(p)
  out.push([x1, yOn(pts, x1)])
  return out
}
const shift = (pts: Pt[], dy: number): Pt[] => pts.map(([x, y]) => [x, y + dy] as Pt)

// ---------------------------------------------------------------------------------
// Medidas derivadas

export function derive(o: BrasaOpts) {
  const W = o.ancho, L = o.largo, yT = W / 2
  // holguras por función: c desliza (uniones, filo de luz, raíz, espiga, pistón, varilla), cF paso (tornillos)
  const hol = holgurasDe(o.material, o.cal), c = hol.desliza, cP = hol.presion, cF = hol.paso
  const h = o.quality === 'exportar' ? 0.32 : 0.6
  const Th = 5.5, tE = 3.0, Tf = 10, bevW = 0.28 * W          // media hoja, media hoja junto al filo de luz, medio cuerpo
  const ti = 1.2, wI = 5, tg = 4, chW = 9, chD = 1.6 + c       // filo de luz: medio espesor, expuesto, lengüeta; canal del LED

  // cuerpo (la raíz de la hoja va adentro) y lomo escalonado
  const xF = Math.round(clamp(0.235 * L, 140, 190))           // frente del cuerpo, arriba
  const xM = Math.round(0.56 * L)                              // diente del lomo
  const clipLen = o.punta === 'tanto' ? 0.19 * L : 0.3 * L, xC = L - clipLen
  const yP = -0.2 * W                                          // altura de la punta
  const st = 0.12 * W
  const spineA: Pt[] = [[-12, yT], [xF - 6, yT], [xF - 6 + st, yT - st], [xM, 0.35 * W]]
  const spineB: Pt[] = [[xM + 6.5, 0.27 * W], [xC, 0.25 * W]]
  const clip: Pt[] = o.punta === 'tanto'
    ? [[xC, 0.25 * W], [xC + 0.62 * clipLen, 0.02 * W], [L, yP]]
    : Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [xC + t * clipLen, 0.25 * W + (yP - 0.25 * W) * Math.pow(t, 1.7)] as Pt })
  const spine: Pt[] = [...spineA, [xM + 3, 0.35 * W + 3.2], ...spineB, ...clip.slice(1)]
  const ySpine = (x: number) => (x <= xM ? yOn(spineA, x) : x <= xC ? yOn(spineB, x) : yOn(clip, x))

  // filo: panza suave y punta que sube; el filo de luz va de xI0 a xI1
  const xI0 = xF - 34, tipL = 0.12 * L, xtE = L - tipL
  const yEdge = (x: number) => {
    if (x <= xtE) { const u = clamp((x - xI0) / (xtE - xI0), 0, 1); return -(0.47 - 0.035 * u + 0.03 * Math.sin(Math.PI * u)) * W }
    const s = (x - xtE) / tipL, y0 = -(0.435) * W
    return y0 + (yP - y0) * Math.pow(s, 1.8)
  }
  const edge: Pt[] = []
  for (let x = xI0; x < L; x += 6) edge.push([x, yEdge(x)])
  edge.push([L, yP])
  const edgeLine = new Line(edge)
  const clipLine = new Line(clip)
  // el filo de luz termina donde la faceta de la punta todavía deja pared encima de la ranura de su lengüeta;
  // más adelante la ranura cortaría la lámina de lado a lado y la punta quedaría suelta (el mallado lo detectó)
  const slotOk = (x: number) => {
    const y = yEdge(x) + wI + tg
    return ySpine(x) - y >= 3 && (x <= xC - 4 || 0.9 + ((Th - 0.9) * clipLine.d(x, y, 30)) / (0.5 * bevW) >= ti + c + 0.8)
  }
  let xI1 = L - 8
  while (xI1 > xtE - 40 && !slotOk(xI1)) xI1 -= 2
  // borde del cuerpo de la hoja: el filo corrido hacia arriba lo que mide la tira expuesta
  const bodyEdgeI = shift(subLine(edge, xI0, xI1), wI)
  const bodyEdge: Pt[] = [...bodyEdgeI, ...subLine(edge, xI1, L)]
  const bodyEdgeLine = new Line(bodyEdgeI)
  const tipEdgeLine = new Line(subLine(edge, xI1 - 6, L))
  const rootBottom: Pt[] = [[xI0 - 8, -yT], [-12, -yT]]
  const outline = new Poly([...spine, ...[...edge].reverse(), ...rootBottom])
  const body = new Poly([...spine, ...[...bodyEdge].reverse(), ...rootBottom])
  const spineLine = new Line(subLine(spine, xF - 6, xC))

  // medio espesor de la hoja en (x, y): bisel hacia el filo de luz, chaflán del lomo y facetas de la punta
  const zTop = (x: number, y: number) => {
    let zt = Th
    if (x <= xI1) zt = Math.min(zt, tE + ((Th - tE) * bodyEdgeLine.d(x, y, 30)) / bevW)
    if (x >= xI1 - 2) zt = Math.min(zt, 0.7 + ((Th - 0.7) * tipEdgeLine.d(x, y, 30)) / bevW)
    zt = Math.min(zt, Th - 1.6 + spineLine.d(x, y, 4))
    if (x > xC - 4) zt = Math.min(zt, 0.9 + ((Th - 0.9) * clipLine.d(x, y, 30)) / (0.5 * bevW))
    return Math.max(zt, 0.6)
  }

  // filo de luz (tira translúcida): parte expuesta + lengüeta dentro de la ranura
  const edgeI = subLine(edge, xI0, xI1)
  const insert = new Poly([...edgeI, ...shift(edgeI, wI + tg).reverse()])
  // el canal del LED termina donde la faceta de la punta le dejaría menos de 1,2 mm de pared encima
  const wallOver = (x: number) => { let m = 1e9; for (let k = 0; k <= 6; k++) m = Math.min(m, zTop(x, yEdge(x) + wI + tg + (chW * k) / 6) - chD); return m }
  let chEnd = xI1 - 6
  while (chEnd > xI0 + 60 && wallOver(chEnd) < 1.2) chEnd -= 2
  const chan = new Poly([...shift(subLine(edge, xI0 + 4, chEnd), wI + tg), ...shift(subLine(edge, xI0 + 4, chEnd), wI + tg + chW).reverse()])
  const capI = capacity(o.maxPieza, wI + tg + 8)
  const nI = Math.max(1, Math.ceil((xI1 - xI0) / (capI - 6)))
  const iCuts = Array.from({ length: nI - 1 }, (_, i) => xI0 + ((i + 1) * (xI1 - xI0)) / nI)

  // ventana pasante bajo el lomo (sigue el escalón)
  const dW = 0.19 * W
  const wpts: Pt[] = [[xF + 22, ySpine(xF + 22) - dW], [xM - 8, ySpine(xM - 8) - dW], [xM + 6, ySpine(xM + 6) - dW], [xC - 26, ySpine(xC - 26) - dW]]
  const up = offsetLine(wpts, 3), dn = offsetLine(wpts, -3)
  const window = new Poly([[wpts[0][0] - 6, wpts[0][1]], ...up, [wpts[3][0] + 6, wpts[3][1]], ...dn.reverse()])
  const yWinBot = (x: number) => ySpine(x) - dW - 3
  // puentes rebajados dentro de la ventana: desde afuera se ve una ranura larga, pero cada tramo
  // de lámina queda de una pieza (sin ellos, la tira del lomo quedaría suelta)
  const bridges: number[] = []
  for (let x = wpts[0][0] + 42; x < wpts[3][0] - 24; x += 78) bridges.push(x)
  const bridgeW = 6, bridgeTop = 2.4

  // varilla de 4 mm (carbono o acero): recta, entre la ventana y el canal del LED
  const rr = 2 + c                            // la varilla va pegada en dos medias canaletas: encaje deslizante
  const xR0 = xF - 20, xR1 = Math.round(0.66 * L)
  const yRodAt = (x: number) => (yWinBot(Math.max(x, xF + 22)) + yEdge(x) + wI + tg + chW) / 2
  const rod = new Line([[xR0, yRodAt(xR0)], [xR1, yRodAt(xR1)]])
  const yRod = (x: number) => yOn([[xR0, yRodAt(xR0)], [xR1, yRodAt(xR1)]], x)

  // raíz: ventana del pistón, cunas de sus muñones, tornillos del cuerpo y canal de cables
  const yPc = 0.17 * W, xW0 = 16, xW1 = 84
  const winP = new Poly([[xW0 + 3, yPc - 11], [xW1 - 3, yPc - 11], [xW1, yPc - 8], [xW1, yPc + 8], [xW1 - 3, yPc + 11], [xW0 + 3, yPc + 11], [xW0, yPc + 8], [xW0, yPc - 8]])
  const studR = 4
  const screws: Pt[] = [[10, 0.36 * W], [10, -0.36 * W], [100, 0.36 * W], [100, -0.36 * W]]
  const xPort = 108
  const wire = new Line([[xI0 + 6, yEdge(xI0 + 6) + wI + tg + chW / 2], [xPort, -0.22 * W], [xPort, yT + 1]])

  // cuerpo (las dos mitades encierran la raíz): ala de arriba, frente inclinado, pico de abajo
  const cuerpo = new Poly([
    [-12, yT + 9], [-3, yT + 9], [4, yT + 3], [xF + 8, yT + 3], [xF - 24, -yT - 3], [16, -yT - 3],
    [8, -yT - 13], [-1, -yT - 19], [-12, -yT - 15],
  ])
  const xFront = (y: number) => (xF - 24) + ((y + yT + 3) / (2 * yT + 6)) * 32
  const plates = [
    new Poly([[22, -yT + 4], [86, -yT + 4], [92, -yT + 10], [92, -8], [28, -8], [22, -14]]),
    new Poly([[110, 7], [xFront(7) - 6, 7], [xFront(yT - 5) - 6, yT - 5], [116, yT - 5], [110, yT - 11]]),
  ]
  const PT = 2.0, PR = 1.0                                     // placa de 2 mm, hundida 1 mm

  // mango (ergonómico) y garra
  const xG0 = -12 - c, Lg = 196, xG1 = xG0 - Lg
  const xT0 = -100, tY = 9                                     // espiga
  const uG = (x: number) => clamp((xG0 - x) / Lg, 0, 1)
  const ycG = (x: number) => -8 * uG(x)
  const xB0 = -188, xB1 = -118, rb = 9.7 + c                   // bahía de la 18650
  const gripScrews: Pt[] = [[-40, -2], [-84, -2]]
  const xBtn = -26, xHose = -54
  const claw = new Poly([
    [xG1 + 2, 15], [-226, 18], [-246, 13], [-251, 8], [-245, 6.5], [-239, 9], [-227, 6], [-225, 3],
    [-225, -3], [-227, -6], [-239, -9], [-245, -6.5], [-251, -8], [-246, -15], [-226, -20], [xG1 + 2, -18],
  ])
  const clawScrew: Pt = [-218, 12]

  // marcas grabadas en la cara de afuera de la hoja
  // (la cara B lleva los textos invertidos: así se leen al derecho desde su lado)
  const deco: Line[] = []
  deco.push(new Line(shift(subLine(spine, xF + 8, xM - 4), -6)))
  deco.push(new Line(shift(subLine(spine, xM + 12, xC - 6), -6)))
  for (const x of [xF + 70, xM + 40, (xM + xC) / 2 + 30]) deco.push(new Line([[x, yWinBot(x) - 4], [x - 9, yEdge(x - 9) + wI + bevW + 2]]))
  deco.push(new Line([[xC - 40, -0.06 * W], [xC - 34, -0.06 * W + 6], [xC - 28, -0.06 * W], [xC - 40, -0.06 * W]]))
  const decoA = new Group([...deco, ...textLines('NPX-04 BRASA', xF + 22, yWinBot(xF + 22) - 11, 3.6).lines])
  const decoB = new Group([...deco, ...textLines('NPX-04 BRASA', xF + 22, yWinBot(xF + 22) - 11, 3.6, true).lines])
  const cLine = new Line([[2, yT - 1], [xF + 2, yT - 1]])
  const cuerpoDecoA = new Group([cLine, ...textLines('GENOS', 112, -yT + 6, 3.2).lines])
  const cuerpoDecoB = new Group([cLine, ...textLines('GENOS', 112, -yT + 6, 3.2, true).lines])

  // uniones de la hoja: láminas A y B desfasadas, lejos de tornillos, cunas, escalones y ventanas
  const Dd = 8.6, capB = capacity(o.maxPieza, W + 2)
  const zones: [number, number][] = [[xT0 - 10, 4], [xW0 - 12, xW0 + 4], [xW1 - 4, xW1 + 12], [1, 19], [91, 109], [xPort - 6, xPort + 5], [xF - 16, xF + 14],
    [xM - 14, xM + 16], [xF + 12, xF + 32], [xC - 36, xC + 14], [xI0 - 10, xI0 + 8], [L - 70, L + 10]]
  const avoid = (x: number) => {
    let b = x
    for (let it = 0; it < 10; it++) {
      const z = zones.find(([a, e]) => b > a && b < e)
      if (!z) break
      b = b - z[0] < z[1] - b ? z[0] - 0.5 : z[1] + 0.5
    }
    return b
  }
  const Ltot = L - xT0
  let n = 1, bA: number[] = [xT0, L], bB: number[] = [xT0, L]
  for (n = 1; n < 14; n++) {
    if (n === 1) { if (Ltot + 4 <= capB) break; continue }
    const ell = Ltot / n, s = Math.min(38, 0.42 * ell)
    const cand = Array.from({ length: n - 1 }, (_, k) => avoid(xT0 + (k + 1) * ell))
    const a = [xT0, ...cand, L], b = [xT0, ...cand.map((x) => avoid(x - s)), L]
    const ok = (q: number[]) => q.every((x, k) => k === 0 || (x - q[k - 1] + (k < q.length - 1 ? Dd : 0) + (k === 1 ? 4 : 0) <= capB - 2 && x > q[k - 1] + 30))
    if (ok(a) && ok(b)) { bA = a; bB = b; break }
  }
  const tabY = (x: number) => (x < xR0 ? -0.22 * W : yRod(Math.min(x, xR1)))
  const tabsAt = (b: number, grow = 0) => [tab(b, tabY(b), Dd, 6 + 2 * grow, 10 + 2 * grow)]

  return {
    o, W, L, yT, c, cP, cF, hol, h, Th, tE, Tf, bevW, ti, wI, tg, chW, chD,
    xF, xM, xC, clipLen, yP, spine, ySpine, spineLine, clipLine, xI0, xI1, xtE, yEdge, edge, edgeLine, bodyEdgeLine, tipEdgeLine,
    outline, body, insert, chan, chEnd, wallOver, zTop, nI, iCuts, dW, window, yWinBot, bridges, bridgeW, bridgeTop, rr, xR0, xR1, rod, yRod,
    yPc, xW0, xW1, winP, studR, screws, xPort, wire, cuerpo, xFront, plates, PT, PR,
    xG0, Lg, xG1, xT0, tY, uG, ycG, xB0, xB1, rb, gripScrews, xBtn, xHose, claw, clawScrew,
    decoA, decoB, cuerpoDecoA, cuerpoDecoB, Dd, capB, n, bA, bB, tabsAt,
  }
}
export type Dims = ReturnType<typeof derive>
export type Side = 'A' | 'B'

const memo = (prep: (x: number, y: number, t: Float64Array) => void, f: (t: Float64Array, x: number, y: number, z: number) => number, n = 20): Fn3 => {
  const t = new Float64Array(n)
  let lx = NaN, ly = NaN
  return (x, y, z) => { if (x !== lx || y !== ly) { lx = x; ly = y; prep(x, y, t) } return f(t, x, y, z) }
}
const hex = (dx: number, dy: number, r: number) => { const ax = Math.abs(dx), ay = Math.abs(dy); return Math.max(ax * 0.866 + ay * 0.5, ay) - r }
const LW = 0.6, LD = 0.55, GW = 0.45, GD = 0.5                // rótulo de armado; línea grabada

// región 2D de la hoja sin el filo de luz (con la espiga)
export function bodyRegion(D: Dims, x: number, y: number): number {
  return Math.min(D.body.d(x, y, 8), Math.max(Math.abs(y) - D.tY, x - (-10), D.xT0 - x))
}
// medio espesor de la hoja en (x, y): bisel hacia el filo de luz, chaflán del lomo y facetas de la punta
export function bladeTop(D: Dims, x: number, y: number): number { return D.zTop(x, y) }

// ---------------------------------------------------------------------------------
// Hoja: tramo k de la lámina (mitad z ≥ 0)
export function bladeField(D: Dims, side: Side, k: number, labels: boolean): Fn3 {
  const b = side === 'A' ? D.bA : D.bB, n = b.length - 1, c = D.c
  const lo = k === 0 ? -1e9 : b[k] + c / 2, hi = k === n - 1 ? 1e9 : b[k + 1] - c / 2
  const tabF = k < n - 1 ? new Group(D.tabsAt(b[k + 1])) : null, sock = k > 0 ? new Group(D.tabsAt(b[k])) : null
  const xl = k === 0 ? D.xT0 + 20 : b[k] + D.Dd + 8
  const lab = labels ? textLines(`${side}${k + 1}`, xl, k === 0 ? -2 : D.yRod(xl) + 5, 3.2, side === 'A') : null
  const labG = lab ? new Group(lab.lines) : null
  const scr = [...D.screws, ...D.gripScrews], deco = side === 'A' ? D.decoA : D.decoB
  return memo((x, y, t) => {
    let dS = Math.max(lo - x, x - hi)
    if (tabF) dS = Math.min(dS, tabF.d(x, y, 4))
    if (sock) dS = Math.max(dS, c - sock.d(x, y, 4))
    t[0] = Math.max(bodyRegion(D, x, y), dS)
    t[1] = bladeTop(D, x, y)
    t[2] = D.window.d(x, y, 8)
    let br = 1e9; for (const bx of D.bridges) br = Math.min(br, Math.abs(x - bx) - D.bridgeW / 2); t[13] = br
    t[3] = D.insert.d(x, y, 4)
    t[4] = D.chan.d(x, y, 4)
    t[5] = D.rod.d(x, y, 6)
    t[6] = x < D.xW1 + 10 ? D.winP.d(x, y, 6) : 1e9
    t[7] = y - D.yPc
    t[8] = Math.min(Math.max(D.xW0 - 4 - x, x - (D.xW0 + 2)), Math.max(D.xW1 - 2 - x, x - (D.xW1 + 4)))
    let m = 1e9; for (const s of scr) m = Math.min(m, Math.hypot(x - s[0], y - s[1])); t[9] = m
    t[10] = D.wire.d(x, y, 6)
    t[11] = deco.d(x, y, 3)
    t[12] = labG ? labG.d(x, y, 3) : 1e9
  }, (t, _x, _y, z) => {
    const zt = t[1]
    let f = Math.max(t[0], z - zt, -z)
    const win = t[13] < 0 ? Math.min(-t[2], z - D.bridgeTop) : -t[2]          // ventana pasante (o rebajada sobre un puente)
    f = Math.max(f, win, (z - zt + 0.8 - t[2]) / SQ2)                            // con chaflán
    f = Math.max(f, Math.min(c - t[3], D.ti + c - z))                            // ranura de la lengüeta del filo de luz
    f = Math.max(f, Math.min(-t[4], D.chD - z))                                  // canal del LED
    f = Math.max(f, D.rr - Math.hypot(t[5], z))                                  // varilla
    f = Math.max(f, -t[6])                                                       // ventana del pistón
    f = Math.max(f, Math.min(D.studR + c - Math.hypot(t[7], z), -t[8]))         // cunas de los muñones
    f = Math.max(f, 1.5 + D.cF - t[9])                                           // tornillos
    f = Math.max(f, 1.6 + c - Math.hypot(t[10], z))                              // cables
    if (t[11] < 2) f = Math.max(f, Math.min(GW - t[11], z - (zt - GD)))         // líneas y marcas grabadas
    if (t[12] < 2) f = Math.max(f, Math.min(LW - t[12], LD - z))                // rótulo en la cara de corte
    return f
  })
}

// Filo de luz: tramo j de la tira translúcida (pieza entera, impresa plana)
export function insertField(D: Dims, j: number): Fn3 {
  const c = D.c, lo = j === 0 ? -1e9 : D.iCuts[j - 1] + c / 2, hi = j === D.nI - 1 ? 1e9 : D.iCuts[j] - c / 2
  return memo((x, y, t) => { t[0] = Math.max(D.insert.d(x, y, 6), lo - x, x - hi) }, (t, _x, _y, z) => {
    const az = Math.abs(z)
    return Math.max(t[0], az - D.ti, (t[0] + az - D.ti + 0.5) / SQ2)
  })
}

// Cuerpo: mitad con la cavidad de la raíz, ventana del pistón, placas, tornillos y salida de la manguera
export function cuerpoField(D: Dims, nut: boolean): Fn3 {
  const c = D.c, deco = nut ? D.cuerpoDecoB : D.cuerpoDecoA
  return memo((x, y, t) => {
    t[0] = D.cuerpo.d(x, y, 8)
    t[1] = Math.min(D.outline.d(x, y, 6), Math.max(Math.abs(y) - D.tY, x - 0, D.xT0 - x)) - c
    t[2] = D.winP.d(x, y, 6)
    let m = 1e9, mh = 1e9
    for (const s of D.screws) { m = Math.min(m, Math.hypot(x - s[0], y - s[1])); mh = Math.min(mh, hex(x - s[0], y - s[1], 2.95 + c / 2)) }
    t[3] = m; t[4] = mh
    t[5] = Math.min(D.plates[0].d(x, y, 4), D.plates[1].d(x, y, 4)) - c
    t[6] = deco.d(x, y, 3)
    t[7] = Math.hypot(x - 2, y - (D.yT - 6))
  }, (t, x, y, z) => {
    let f = Math.max(t[0], z - D.Tf, -z, (t[0] + z - D.Tf + 1.6) / SQ2)
    f = Math.max(f, Math.min(-t[1], D.Th + c - z))                               // cavidad de la raíz (y del filo de luz)
    f = Math.max(f, -t[2], (z - D.Tf + 1.0 - t[2]) / SQ2)                        // ventana del pistón
    f = Math.max(f, Math.min(3.2 + c - Math.hypot(x - D.xPort, z), y - (D.yT - 2))) // salida de la manguera
    f = Math.max(f, 1.5 + D.cF - t[3])
    if (nut) f = Math.max(f, Math.min(-t[4], z - (D.Tf - 2.8)))                  // tuercas
    else f = Math.max(f, Math.min(3.1 + c - t[3], z - (D.Tf - 3.4)))            // cabezas
    f = Math.max(f, Math.min(-t[5], z - (D.Tf - D.PR)))                          // asiento de las placas
    if (t[6] < 2) f = Math.max(f, Math.min(GW - t[6], z - (D.Tf - GD)))
    f = Math.max(f, Math.min(1.6 - t[7], z - (D.Tf - 2)))                        // testigo (LED o punto de color)
    return f
  })
}

// Placa de color (la misma para las dos caras): plana sobre la cama
export function plateField(D: Dims, i: number, flip = false): Fn3 {
  const P = D.plates[i]
  const marks = new Group(i === 0 ? [new Line([[30, -14], [70, -14]]), new Line([[30, -18], [56, -18]]), ...textLines('NPX', 74, -20, 4, flip).lines]
    : [new Line([[118, 12], [118, 24], [126, 24]]), new Line([[122, 12], [134, 12]])])
  return memo((x, y, t) => { t[0] = P.d(x, y, 4); t[1] = marks.d(x, y, 3) }, (t, _x, _y, z) => {
    let f = Math.max(t[0], z - D.PT, -z, (t[0] + z - D.PT + 0.6) / SQ2)
    if (t[1] < 2) f = Math.max(f, Math.min(0.5 - t[1], z - (D.PT - 0.45)))
    return f
  })
}

// Pistón (pieza de revolución, se imprime de pie): muñones en las cunas de la raíz
export function pistonField(D: Dims): Fn3 {
  const c = D.c, x0 = D.xW0, x1 = D.xW1
  const seg = (r: number, a: number, b: number, X: number, R: number, ch = 0.6) => Math.max(R - r, a - X, X - b, (R - r + a - X + ch) / SQ2, (R - r + X - b + ch) / SQ2)
  return (x, y, z) => {
    const R = Math.hypot(y - D.yPc, z)
    let f = seg(D.studR, x0 - 4 + c, x0 + 3, x, R, 0.4)                         // muñón de atrás
    f = Math.min(f, seg(9.4, x0 + 2.5, x0 + 8, x, R, 1))                         // tapa
    let bodyF = seg(8.4, x0 + 7.5, x0 + 46, x, R, 0.4)                           // camisa, con tres anillos
    for (const xr of [x0 + 15, x0 + 25, x0 + 35]) bodyF = Math.max(bodyF, Math.min(0.6 - Math.abs(x - xr), R - 7.6))
    f = Math.min(f, bodyF)
    f = Math.min(f, seg(7, x0 + 45.5, x0 + 50, x, R, 0.5))                       // prensaestopas
    f = Math.min(f, seg(3.5, x0 + 49.5, x1 - 5.5, x, R, 0.3))                    // vástago
    f = Math.min(f, seg(6, x1 - 6, x1 - 0.5, x, R, 0.8))                         // horquilla
    f = Math.min(f, seg(D.studR, x1 - 1, x1 + 4 - c, x, R, 0.4))                 // muñón de adelante
    return f
  }
}

// Mango ergonómico con garra (mitad z ≥ 0): bahía de la 18650, módulo de carga, USB-C, botón, cables
export function gripField(D: Dims, nut: boolean): Fn3 {
  const c = D.c, xG0 = D.xG0, xG1 = D.xG1, rr = 8
  const sect = (x: number) => {
    const u = D.uG(x)
    const fing = u > 0.06 && u < 0.62 ? 0.5 + 0.5 * Math.cos((2 * Math.PI * (u - 0.06)) / 0.14) : 1
    return { u, yc: D.ycG(x), aTop: 14 + 2.5 * Math.sin(Math.PI * u), aBot: 14.3 + 2.2 * fing, b: 12.5 + 1.5 * Math.sin(Math.PI * u) }
  }
  const g = (v: number, p: number) => { const m = ((v % p) + p) % p; return Math.abs(m - p / 2) }
  // bahía: cilindro de ejes rectos entre dos puntos del eje del mango
  const ax0: Pt = [D.xB0, D.ycG(D.xB0)], ax1: Pt = [D.xB1, D.ycG(D.xB1)]
  const axL = Math.hypot(ax1[0] - ax0[0], ax1[1] - ax0[1]), ux = (ax1[0] - ax0[0]) / axL, uy = (ax1[1] - ax0[1]) / axL
  const yW = 11
  return memo((x, y, t) => {
    const s = sect(x), Y = y - s.yc, a = Y >= 0 ? s.aTop : s.aBot
    t[0] = Y; t[1] = a; t[2] = s.b; t[3] = s.u
    t[4] = D.claw.d(x, Y, 6)
    const px = x - ax0[0], py = y - ax0[1], along = px * ux + py * uy
    t[5] = Math.abs(-px * uy + py * ux); t[6] = Math.max(-along, along - axL)
    t[7] = Math.min(g(x + Y, 6), g(x - Y, 6)) / SQ2
    let m = 1e9, mh = 1e9
    for (const sc of [...D.gripScrews, [D.clawScrew[0], D.clawScrew[1] + D.ycG(D.clawScrew[0])] as Pt]) { m = Math.min(m, Math.hypot(x - sc[0], y - sc[1])); mh = Math.min(mh, hex(x - sc[0], y - sc[1], 2.95 + c / 2)) }
    t[8] = m; t[9] = mh
  }, (t, x, y, z) => {
    const Y = t[0], a = t[1], b = t[2], u = t[3], az = Math.abs(z)
    const qx = Math.abs(Y) - (a - rr), qz = az - (b - rr)
    const sec = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - rr
    let body = Math.max(sec, x - xG0, xG1 - x)
    const qx2 = Math.abs(Y) - (a + 1.5 - rr), qz2 = az - (b + 1.5 - rr)
    const secBig = Math.hypot(Math.max(qx2, 0), Math.max(qz2, 0)) + Math.min(Math.max(qx2, qz2), 0) - rr
    const collar = Math.max(secBig, x - xG0, xG0 - 7 - x, (secBig + x - xG0 + 1.2) / SQ2)
    body = Math.min(body, collar)
    const clawF = Math.max(t[4], az - 10, (t[4] + az - 10 + 2) / SQ2)
    const outer = Math.min(body, clawF)
    let f = Math.max(outer, -z)
    // cuadriculado en las caras, y una ranura de acento a lo largo (medidos desde la superficie de afuera:
    // antes se medían desde el campo entero y también rayaban la cara de corte)
    if (u > 0.1 && u < 0.86 && Math.abs(Y) < a - 6 && Y < 3) f = Math.max(f, Math.min(outer + 0.6, 0.55 - t[7]))
    if (u > 0.04 && u < 0.95) f = Math.max(f, Math.min(outer + 0.9, 0.8 - Math.abs(Y - 7)))
    f = Math.max(f, Math.min(D.tY + c - Math.abs(y), D.Th + c - z, x - (D.xT0 - c)))   // espiga
    f = Math.max(f, Math.min(D.rb - Math.hypot(t[5], z), -t[6]))                // bahía de la 18650
    f = Math.max(f, Math.min(9.4 + c - Math.abs(Y), 3.2 + c - z, x - (-215), -190 - x))      // módulo de carga
    f = Math.max(f, Math.min(4.7 - Math.abs(Y), 1.8 - z, x - (-226), -213 - x))              // USB-C, al fondo de la garra
    f = Math.max(f, Math.min(2.4 + c - Math.hypot(Y - yW, z), x - (D.xB1 - 4), D.xBtn + 2 - x))   // canal de cables
    f = Math.max(f, Math.min(3.2 + c - Math.hypot(x - D.xHose, z), Y - yW))                     // salida de la manguera
    f = Math.max(f, Math.min(3.5 + c / 2 - Math.hypot(x - D.xBtn, z), Y - yW))                  // botón
    f = Math.max(f, 1.5 + D.cF - t[8])
    const ztop = b - 0.6
    if (nut) f = Math.max(f, Math.min(-t[9], z - (ztop - 3.0)))
    else f = Math.max(f, Math.min(3.1 + c - t[8], z - (ztop - 3.4)))
    return f
  })
}
