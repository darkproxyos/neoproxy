// NPX-03 EIDOS — la espada de Prototype. Forma antes que materia.
//
// Ontología (lo que la espada ES): Prototype es el séptimo proceso, ensamblado de residuos de los
// otros cinco. Su espada también: cada parte es el residuo de un agente.
//   · HOJA  — las manos de Genos: dos rieles biselados y costillas en progresión geométrica.
//   · CISURA — la curiosidad de Trickster: la ranura abierta entre los rieles, con un núcleo
//     translúcido grabado con una señal; ahí, en la ficción, se forma el filo de energía.
//   · GUARDA — la sintaxis de Metatron: un halo en el plano de la hoja, con un ojo central que
//     guarda la cámara del orquestador (ESP32) y cuatro radios que son, además, sus tornillos.
//   · MANGO — la insistencia de Snake: una doble hélice que no termina.
//   · POMO  — la paciencia de D: un Δ macizo que guarda el corazón (lastre hoy, batería mañana).
//
// Materia (lo que la espada PUEDE llegar a ser): el estado 0 es PLA y nada más, pero ya trae los
// puertos de todos los estados siguientes — túneles para fibra óptica a lo largo de la cisura,
// cámara en el ojo para la ESP32 y el sensor, bahía del tamaño de una 18650 en el mango, hueco y
// ranura USB-C en el pomo, canales para varillas de carbono. Pasar de estado no obliga a
// reimprimir la espada: se le agregan órganos.
//
// Marco global, en mm: X a lo largo de la hoja (el centro del ojo en x = xh < 0, la raíz de la hoja
// en el borde del ojo), Y en el plano de la hoja (simétrica), Z el espesor. Todo es simétrico en Z:
// las piezas se hacen como mitades z ≥ 0 (y su espejo) que se imprimen con la cara de corte abajo.

import { Poly, Line, Group, textLines, type Pt } from '../sdf2'
import type { Fn3 } from '../dc'
import { cleanCal, holgurasDe, type Holguras } from '../holguras'

export type Punta = 'ojival' | 'aguja'
export type Estado = 0 | 1 | 2 | 3
export type Material = 'pla' | 'petgcf' | 'resina'
export type Paleta = 'canon' | 'sombra' | 'hueso'
export type Quality = 'vista' | 'exportar'
export type EidosOpts = {
  largo: number; ancho: number; punta: Punta; costillas: number; estado: Estado
  material: Material; paleta: Paleta; maxPieza: number; quality: Quality
  cal?: Holguras | null          // holguras medidas con la probeta (si no, las de la tabla por material)
}
export const DEFAULTS: EidosOpts = { largo: 780, ancho: 54, punta: 'ojival', costillas: 13, estado: 0, material: 'pla', paleta: 'canon', maxPieza: 220, quality: 'vista' }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const SQ2 = Math.SQRT2

export function cleanOpts(o: Partial<EidosOpts>): EidosOpts {
  const d = { ...DEFAULTS, ...o }
  return {
    largo: clamp(Math.round(d.largo), 560, 1000), ancho: clamp(Math.round(d.ancho), 44, 70),
    punta: d.punta === 'aguja' ? 'aguja' : 'ojival', costillas: clamp(Math.round(d.costillas), 5, 21),
    estado: ([0, 1, 2, 3] as const).includes(d.estado) ? d.estado : 0,
    material: (['pla', 'petgcf', 'resina'] as const).includes(d.material) ? d.material : 'pla',
    paleta: (['canon', 'sombra', 'hueso'] as const).includes(d.paleta) ? d.paleta : 'canon',
    maxPieza: clamp(Math.round(d.maxPieza), 160, 320), quality: d.quality === 'exportar' ? 'exportar' : 'vista',
    cal: cleanCal(d.cal),
  }
}
export const capacity = (B: number, w: number) => Math.max(B - 6, (B - 6) * SQ2 - w)

// Cola de milano a lo largo de x (cuello en x0, cabeza en x0 + depth), centrada en y = yc.
function tab(x0: number, yc: number, depth: number, w0: number, w1: number): Poly {
  return new Poly([[x0 - 2, yc - w0 / 2], [x0, yc - w0 / 2], [x0 + depth, yc - w1 / 2], [x0 + depth, yc + w1 / 2], [x0, yc + w0 / 2], [x0 - 2, yc + w0 / 2]])
}

// Código Morse de un texto como trazos (puntos y rayas) a lo largo de una línea
const MORSE: Record<string, string> = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', I: '..', N: '-.', O: '---', P: '.--.', R: '.-.', S: '...', T: '-', U: '..-', Y: '-.--' }
function morse(text: string, x0: number, x1: number, y: number): Line[] {
  const out: Line[] = [], dot = 1.2, dash = 4.2, gap = 2.4, letter = 5, word = 10
  let x = x0
  while (x < x1) {
    for (const ch of text) {
      if (ch === ' ') { x += word; continue }
      for (const s of MORSE[ch] ?? '') {
        const L = s === '.' ? dot : dash
        if (x + L > x1) return out
        out.push(new Line([[x, y], [x + L + 0.01, y]]))
        x += L + gap
      }
      x += letter
    }
    x += word
  }
  return out
}

// ---------------------------------------------------------------------------------
// Medidas derivadas

export function derive(o: EidosOpts) {
  const W = o.ancho, L = o.largo, w0 = W / 2, w1 = 0.74 * w0
  // holguras por función: c desliza (uniones, núcleo, espiga, varillas), cP presión (ojo, tapa del cartucho), cF paso (fibra, tornillos)
  const hol = holgurasDe(o.material, o.cal), c = hol.desliza, cP = hol.presion, cF = hol.paso
  const h = o.quality === 'exportar' ? 0.4 : 0.7
  const Th = clamp(0.08 * W, 3.9, 5.0), e = 0.6, bev = 0.34 * w0

  // ojo (centro de la guarda) y halo
  // el ojo es más ancho que la hoja: la raíz de la hoja es un arco de su borde
  const Rh = Math.max(0.56 * W, w0 + 3), xh = -Rh
  const Ro = 1.0 * W, rw = 0.13 * W, Ri = Ro - rw
  const Gz = 11, Zring = 7, Zbar = 8, Zspk = 6.5
  const tY = 7

  // silueta de la hoja (mitad de arriba; la de abajo es su espejo)
  const tl = o.punta === 'aguja' ? 2.6 * W : 1.5 * W, xt = L - tl
  const top: Pt[] = [[xh, w0]]
  for (let i = 0; i <= 12; i++) { const x = (xt * i) / 12, u = x / xt; top.push([x, w0 - (w0 - w1) * Math.pow(u, 1.35)]) }
  if (o.punta === 'aguja') top.push([L, 0])
  else {
    const R = (tl * tl + w1 * w1) / (2 * w1), cy = w1 - R
    for (let i = 1; i <= 18; i++) { const x = xt + (tl * i) / 18, y = cy + Math.sqrt(Math.max(0, R * R - (x - xt) ** 2)); top.push([x, Math.max(0, i === 18 ? 0 : y)]) }
  }
  const halfW = (x: number) => { for (let i = 1; i < top.length; i++) if (x <= top[i][0]) { const a = top[i - 1], b = top[i]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1) } return 0 }
  const bottom: Pt[] = top.map(([x, y]) => [x, -y] as Pt).reverse()
  const silhouette = new Poly([...top, ...bottom.slice(1)])
  const edgeLine = new Line([...top, ...bottom.slice(1)])

  // cisura: ranura con puntas, entre el halo y la punta
  const xs0 = xh + Ro + 4, xs1 = xt - 0.35 * W
  const s0 = 0.15 * W, s1 = 0.09 * W
  const sAt = (x: number) => s0 + ((s1 - s0) * clamp((x - xs0) / (xs1 - xs0), 0, 1))
  const slot = new Poly([[xs0 - 1.3 * s0, 0], [xs0, -s0], [xs1, -s1], [xs1 + 2.4 * s1, 0], [xs1, s1], [xs0, s0]])
  const ti = 2.0, mouth = 1.2                 // núcleo de 2 mm; entra 1,2 mm en cada riel
  const rf = 1.5 + cF                         // túnel para fibra de 3 mm
  const tunOff = mouth + rf                   // eje del túnel, desde el borde de la cisura
  const tunnelPts = (sg: 1 | -1): Pt[] => [[xs1 - 14, sg * (s1 + tunOff)], [xs0, sg * (s0 + tunOff)], [xh + Rh - 7, sg * (s0 + tunOff)]]
  const tunnels = [new Line(tunnelPts(1)), new Line(tunnelPts(-1))]
  // varillas de 4 mm (bambú en el estado 0, carbono en el 3)
  const rr = 2 + c                            // la varilla va pegada en dos medias canaletas: encaje deslizante
  const rodOff = tunOff + rf + 1.4 + rr
  // la varilla corre bajo la parte plana: termina donde el bisel le dejaría menos de 1,2 mm encima
  const dMin = (bev * (rr + 1.2 - e)) / (Th - e)
  let rodX1 = xs0
  for (let x = xs0; x < xs1; x += 2) if (sAt(x) + rodOff + rr <= halfW(x) - dMin) rodX1 = x
  rodX1 -= 6
  const rodX0 = 4
  const rods = [1, -1].map((sg) => new Line([[rodX0, sg * (sAt(rodX0) + rodOff)], [rodX1, sg * (sAt(rodX1) + rodOff)]]))
  const rodLen = rodX1 - rodX0

  // costillas en V hacia la punta, con paso en progresión geométrica (la geometría de Genos)
  const nRib = o.costillas, ratio = 0.93
  const span = xs1 - 18 - (xs0 + 12)
  const firstGap = (span * (1 - ratio)) / (1 - Math.pow(ratio, nRib - 1) || 1)
  const ribX: number[] = []
  { let x = xs0 + 12, g = firstGap; for (let i = 0; i < nRib; i++) { ribX.push(x); x += g; g *= ratio } }
  const ribW = 3.2, ribZ0 = ti / 2 + c + 0.5
  const ribs = new Group(ribX.map((x) => { const s = sAt(x) + mouth + 0.6, a = 0.7 * s; return new Line([[x - a, s], [x, 0], [x - a, -s]]) }))

  // mango, pomo
  const Rg = 15.5, Lgw = Math.round(clamp(Math.min(230, capacity(o.maxPieza, 2 * Rg + 4) - 12), 150, 230))
  const xGf = xh - Ro - 3 - c, xEnd = xGf - Lgw, xT0 = xGf - 55
  const rb = 9.7 + c, bayLen = 70
  const xP = xEnd - c, Lp = 40, x0P = xP - Lp
  const pitch = 48, gd = 1.25
  const screwG: Pt[] = [[xGf - 22, 0], [xEnd + 82, 6.5]]

  // uniones de la hoja (láminas A y B desfasadas), siempre entre costillas
  const wB = 2 * w0 + 2, capB = capacity(o.maxPieza, wB), Dd = 0.16 * W
  const Ltot = L - xT0
  const avoid = (x: number) => {
    let best = x
    for (let it = 0; it < 6; it++) {
      const near = ribX.find((r) => Math.abs(r - best) < ribW / 2 + 6) ?? (Math.abs(best - xs0) < 14 ? xs0 : Math.abs(best - xs1) < 14 ? xs1 : undefined)
      if (near === undefined) break
      best = near + (best >= near ? 1 : -1) * (ribW / 2 + 6.5 + (near === xs0 || near === xs1 ? 8 : 0))
    }
    return best
  }
  let n = 1, s = 0, bA: number[] = [xT0, L]
  for (n = 1; n < 14; n++) {
    const ell = Ltot / n
    if (n === 1) { if (Ltot <= capB) break; continue }
    s = Math.min(38, 0.42 * ell)
    const cand = Array.from({ length: n - 1 }, (_, k) => avoid(xT0 + (k + 1) * ell))
    const bAc = [xT0, ...cand, L], bBc = [xT0, ...cand.map((x) => avoid(x - s)), L]
    const ok = (b: number[]) => b.every((x, k) => k === 0 || x - b[k - 1] + (k < b.length - 1 ? Dd : 0) <= capB - 2)
    if (ok(bAc) && ok(bBc) && cand.every((x) => x > xs0 + 14 || x < xh + Rh - 5)) { bA = bAc; break }
  }
  const bB = n === 1 ? bA : [bA[0], ...bA.slice(1, -1).map((x) => avoid(x - s)), L]
  const tabY = (x: number) => sAt(x) + rodOff // la cola va donde corre la varilla (la varilla cruza la unión)
  const tabsAt = (b: number, grow = 0) => [1, -1].map((sg) => tab(b, sg * tabY(b), Dd, 5.5 + 2 * grow, 8.5 + 2 * grow))

  // núcleo translúcido: tramos que caben en la cama, con la señal grabada (EIDOS en Morse)
  const capK = capacity(o.maxPieza, 2 * (s0 + mouth))
  const kx0 = xs0 - 1.3 * s0, kx1 = xs1 + 2.4 * s1, nK = Math.max(1, Math.ceil((kx1 - kx0) / (capK - 4)))
  const kCuts = Array.from({ length: nK - 1 }, (_, i) => kx0 + ((i + 1) * (kx1 - kx0)) / nK)
  const signal = new Group(morse('EIDOS PROTOTYPE', xs0 + 6, xs1 - 6, 0))

  return {
    o, W, L, w0, w1, c, cP, cF, hol, h, Th, e, bev, Rh, xh, Ro, rw, Ri, Gz, Zring, Zbar, Zspk, tY,
    tl, xt, top, halfW, silhouette, edgeLine, xs0, xs1, s0, s1, sAt, slot, ti, mouth, rf, tunOff, tunnels, tunnelPts,
    rr, rodOff, rods, rodX0, rodX1, rodLen, ribX, ribW, ribZ0, ribs,
    Rg, Lgw, xGf, xEnd, xT0, rb, bayLen, xP, Lp, x0P, pitch, gd, screwG,
    n, s, bA, bB, Dd, capB, tabsAt, kCuts, nK, kx0, kx1, signal,
  }
}
export type Dims = ReturnType<typeof derive>
export type Side = 'A' | 'B'

const memo = (prep: (x: number, y: number, t: Float64Array) => void, f: (t: Float64Array, x: number, y: number, z: number) => number, n = 16): Fn3 => {
  const t = new Float64Array(n)
  let lx = NaN, ly = NaN
  return (x, y, z) => { if (x !== lx || y !== ly) { lx = x; ly = y; prep(x, y, t) } return f(t, x, y, z) }
}
const LW = 0.6, LD = 0.55 // rótulos de armado: medio ancho y profundidad

// Región 2D del cuerpo de la hoja (sin la cisura): silueta fuera del ojo, más la espiga
export function bladeRegion(D: Dims, x: number, y: number): number {
  const sil = Math.max(D.silhouette.d(x, y, 8), D.Rh + D.c - Math.hypot(x - D.xh, y))
  const tang = Math.max(Math.abs(y) - D.tY, x - 1, D.xT0 - x)
  return Math.min(sil, tang)
}

// ---------------------------------------------------------------------------------
// Hoja: tramo k de la lámina (mitad de arriba; la B es su espejo con sus propias uniones)
export function bladeField(D: Dims, side: Side, k: number, labels: boolean): Fn3 {
  const b = side === 'A' ? D.bA : D.bB, n = b.length - 1, c = D.c
  const lo = k === 0 ? -1e9 : b[k] + c / 2, hi = k === n - 1 ? 1e9 : b[k + 1] - c / 2
  const tabF = k < n - 1 ? new Group(D.tabsAt(b[k + 1])) : null, sock = k > 0 ? new Group(D.tabsAt(b[k])) : null
  const xl = k === 0 ? D.xT0 + 30 : b[k] + D.Dd + 6
  const lab = labels ? textLines(`${side}${k + 1}`, xl, k === 0 ? -3 : -(D.halfW(xl) - 4.5), 3.2, side === 'A') : null
  const labG = lab ? new Group(lab.lines) : null
  const pin = D.screwG[0]
  return memo((x, y, t) => {
    let dS = Math.max(lo - x, x - hi)
    if (tabF) dS = Math.min(dS, tabF.d(x, y, 4))
    if (sock) dS = Math.max(dS, c - sock.d(x, y, 4))
    t[0] = Math.max(bladeRegion(D, x, y), dS)                    // cuerpo del tramo (sin la cisura)
    t[1] = D.slot.d(x, y, 6)                                     // cisura (negativa adentro)
    t[2] = Math.min(D.Th, D.e + ((D.Th - D.e) * D.edgeLine.d(x, y)) / D.bev)
    t[3] = Math.min(D.tunnels[0].d(x, y, 4), D.tunnels[1].d(x, y, 4))
    t[4] = Math.min(D.rods[0].d(x, y, 4), D.rods[1].d(x, y, 4))
    t[5] = Math.max(D.ribs.d(x, y, 4) - D.ribW / 2, t[1] - D.mouth - 0.6, dS)   // costillas (solo sobre la cisura)
    t[6] = labG ? labG.d(x, y, 3) : 1e9
    t[7] = Math.hypot(x - pin[0], y - pin[1])
  }, (t, _x, _y, z) => {
    const zt = t[2]
    let f = Math.max(t[0], z - zt, -z)
    f = Math.max(f, -t[1])                                                       // la cisura, abierta
    f = Math.max(f, Math.min(D.mouth - t[1], D.ti / 2 + D.c - z))                // boca del núcleo
    f = Math.max(f, D.rf - Math.hypot(t[3], z))                                  // túnel de la fibra
    f = Math.max(f, D.rr - Math.hypot(t[4], z))                                  // canal de la varilla
    f = Math.max(f, 1.5 + D.cF - t[7])                                           // perno del mango (pasa por la espiga)
    if (t[6] < 2) f = Math.max(f, Math.min(LW - t[6], LD - z))                  // rótulo en la cara de corte
    // costillas: puentes sobre la cisura, por encima del plano del núcleo
    const rib = Math.max(t[5], D.ribZ0 - z, z - D.Th + 0.4, (t[5] + z - D.Th + 0.4 + 0.8) / SQ2)
    return Math.min(f, rib)
  })
}

// Núcleo translúcido (pieza entera, impresa plana): la cisura agrandada lo que entra en las bocas
export function coreField(D: Dims, j: number): Fn3 {
  const c = D.c, cuts = D.kCuts
  const lo = j === 0 ? -1e9 : cuts[j - 1] + c / 2, hi = j === cuts.length ? 1e9 : cuts[j] - c / 2
  return memo((x, y, t) => {
    t[0] = Math.max(D.slot.d(x, y, 6) - (D.mouth - c), lo - x, x - hi)
    t[1] = D.signal.d(x, y, 3)
  }, (t, _x, _y, z) => {
    const hz = D.ti / 2
    let f = Math.max(t[0], Math.abs(z) - hz, (t[0] + Math.abs(z) - hz + 0.4) / SQ2)
    if (t[1] < 2) f = Math.max(f, Math.min(0.55 - t[1], Math.abs(z) - (hz - 0.4)))   // la señal, grabada en las dos caras
    return f
  })
}

// ---------------------------------------------------------------------------------
// Guarda (halo de Metatron): anillo, ojo, cuatro radios atornillados y la barra del eje

export function guardGeom(D: Dims) {
  const angles = [60, -60, 120, -120].map((a) => (a * Math.PI) / 180)
  const rS = (D.Rh + D.Ri) / 2
  const spokes = angles.map((a) => new Line([[D.xh + (D.Rh - 2) * Math.cos(a), (D.Rh - 2) * Math.sin(a)], [D.xh + (D.Ri + 2) * Math.cos(a), (D.Ri + 2) * Math.sin(a)]]))
  const screws: Pt[] = angles.map((a) => [D.xh + rS * Math.cos(a), rS * Math.sin(a)])
  const rCh = Math.min(D.Rh - 3.6, 20), Rrec = 16 + D.cP
  return { spokes: new Group(spokes), screws, rCh, Rrec, xBar0: D.xh - D.Ro - 3 }
}

export function guardField(D: Dims, nut: boolean): Fn3 {
  const G = guardGeom(D), c = D.c
  const yt = D.s0 + D.tunOff, xin = D.xh + Math.sqrt(Math.max(0, G.rCh * G.rCh - yt * yt)) - 1
  const tunnels = [1, -1].map((sg) => new Line([[D.xh + D.Rh + 3, sg * yt], [xin, sg * yt]]))
  const hex = (x: number, y: number) => { const ax = Math.abs(x), ay = Math.abs(y); return Math.max(ax * 0.866 + ay * 0.5, ay) - 2.95 - c / 2 } // tuerca M3 (5,5 entre caras)
  return memo((x, y, t) => {
    const r = Math.hypot(x - D.xh, y)
    t[0] = r
    t[1] = Math.max(r - D.Ro, D.Ri - r)                                            // halo
    t[2] = G.spokes.d(x, y, 8) - 5.5                                              // radios
    t[3] = Math.max(x - D.xh, G.xBar0 - x, Math.abs(y) - (D.tY + 4.5))           // barra del eje (atrás del ojo)
    t[4] = bladeRegion(D, x, y)                                                   // hoja y espiga (para su ranura)
    t[5] = Math.min(tunnels[0].d(x, y, 4), tunnels[1].d(x, y, 4))
    let m = 1e9, q: Pt = [0, 0]
    for (const s of G.screws) { const d = Math.hypot(x - s[0], y - s[1]); if (d < m) { m = d; q = s } }
    t[6] = m; t[7] = hex(x - q[0], y - q[1])
  }, (t, _x, _y, z) => {
    const ce = (d: number, H: number, ch: number) => Math.max(d, z - H, (d + z - H + ch) / SQ2)
    let f = Math.min(ce(t[1], D.Zring, 1.2), ce(t[0] - D.Rh, D.Gz, 1.6), ce(t[2], D.Zspk, 1.0), ce(t[3], D.Zbar, 1.2))
    f = Math.max(f, -z)
    f = Math.max(f, Math.min(c - t[4], D.Th + c - z))                             // ranura de la hoja y la espiga
    const rch = Math.min(G.rCh, 14.5 + (D.Gz - 2 - z))                           // cámara, con techo a 45°
    f = Math.max(f, Math.min(rch - t[0], D.Gz - 2 - z))
    f = Math.max(f, Math.min(G.Rrec - t[0], z - (D.Gz - 2)))                     // asiento del ojo
    f = Math.max(f, D.rf - Math.hypot(t[5], z))                                  // túneles de la fibra hasta la cámara
    f = Math.max(f, 1.5 + D.cF - t[6])                                           // tornillos M3
    if (nut) f = Math.max(f, Math.min(-t[7], z - (D.Zspk - 2.6)))                // tuerca (lámina B)
    else f = Math.max(f, Math.min(3.1 + c - t[6], z - (D.Zspk - 3.2)))           // cabeza (lámina A)
    return f
  })
}

// Ojo de Metatron (disco a presión, el mismo archivo dos veces): ∴ en relieve
export const OjoT = 3.4
export function ojoField(): Fn3 {
  const dots: Pt[] = [[0, 5.5], [-4.76, -2.75], [4.76, -2.75]]
  return (x, y, z) => {
    const r = Math.hypot(x, y)
    let f = Math.max(r - 16, z - (OjoT - 0.9), -z, (r - 16 + z - (OjoT - 0.9) + 0.5) / SQ2)
    let dm = 1e9; for (const d of dots) dm = Math.min(dm, Math.hypot(x - d[0], y - d[1]))
    f = Math.min(f, Math.max(dm - 2.1, z - OjoT, -z, (dm - 2.1 + z - OjoT + 0.5) / SQ2))      // ∴
    f = Math.max(f, Math.min(0.5 - Math.abs(r - 12.5), z - (OjoT - 0.9 - 0.5)))             // anillo grabado
    return f
  }
}

// ---------------------------------------------------------------------------------
// Mango (Snake): sección redonda con doble hélice, bahía de batería, espiga y canal de cables
export function gripField(D: Dims, nut: boolean): Fn3 {
  const c = D.c, x0h = D.xEnd + 10, x1h = D.xGf - 11
  const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI }
  const hex = (y: number, x: number) => { const ax = Math.abs(x), ay = Math.abs(y); return Math.max(ax * 0.866 + ay * 0.5, ay) - 2.95 - c / 2 }
  return (x, y, z) => {
    const r = Math.hypot(y, z), th = Math.atan2(z, y)
    let rEff = D.Rg
    if (x > x0h && x < x1h) {
      const ph = th - (2 * Math.PI * (x - D.xEnd)) / D.pitch
      const arc = Math.min(Math.abs(wrap(ph)), Math.abs(wrap(ph + Math.PI))) * D.Rg
      rEff -= Math.max(0, D.gd - arc)
    }
    const body = Math.max(r - rEff, x - D.xGf, D.xEnd - x)
    const collar = Math.max(r - (D.Rg + 2), x - D.xGf, D.xGf - 9 - x, (r - (D.Rg + 2) + x - D.xGf + 1.2) / SQ2, (r - (D.Rg + 2) + D.xGf - 9 - x + 1.2) / SQ2)
    const ring = Math.max(r - (D.Rg + 2), x - (D.xEnd + 8), D.xEnd - x, (r - (D.Rg + 2) + x - (D.xEnd + 8) + 1.2) / SQ2, (r - (D.Rg + 2) + D.xEnd - x + 1.2) / SQ2)
    let f = Math.max(Math.min(body, collar, ring), -z)
    f = Math.max(f, Math.min(D.tY + c - Math.abs(y), D.Th + c - z, x - (D.xT0 - c)))     // espiga
    f = Math.max(f, Math.min(D.rb - r, D.xEnd + D.bayLen - x))                           // bahía (18650 o lastre)
    f = Math.max(f, Math.min(2.6 - r, D.xT0 + 2 - x))                                    // canal de cables
    for (const [sx, sy] of D.screwG) {
      const d = Math.hypot(x - sx, y - sy)
      f = Math.max(f, 1.5 + D.cF - d)
      const ztop = Math.sqrt(Math.max(0, D.Rg * D.Rg - sy * sy))
      if (nut) f = Math.max(f, Math.min(-hex(y - sy, x - sx), z - (ztop - 3.4)))
      else f = Math.max(f, Math.min(3.1 + c - d, z - (ztop - 3.6)))
    }
    return f
  }
}

// Pomo (D): prisma Δ con espiga a la bahía (anillo tórico), hueco para el módulo de carga y ranura USB-C
export function pommelGeom() {
  const R = 21.5, cut = 4.2, v: Pt[] = [90, 210, 330].map((a) => [R * Math.cos((a * Math.PI) / 180), R * Math.sin((a * Math.PI) / 180)] as Pt)
  const pts: Pt[] = []
  for (let i = 0; i < 3; i++) {
    const a = v[i], p = v[(i + 2) % 3], q = v[(i + 1) % 3]
    const ua = [p[0] - a[0], p[1] - a[1]], ub = [q[0] - a[0], q[1] - a[1]], la = Math.hypot(ua[0], ua[1]), lb = Math.hypot(ub[0], ub[1])
    pts.push([a[0] + (ua[0] * cut) / la, a[1] + (ua[1] * cut) / la], [a[0] + (ub[0] * cut) / lb, a[1] + (ub[1] * cut) / lb])
  }
  return new Poly(pts) // coordenadas (z, y): la punta del Δ hacia +y (el lomo)
}
export function pommelField(D: Dims): Fn3 {
  const tri = pommelGeom(), c = D.c, x0 = D.x0P, xP = D.xP, rs = D.rb - c - c
  return (x, y, z) => {
    const d = tri.d(z, y)
    const body = Math.max(d, x - xP, x0 - x, (d + x - xP + 2) / SQ2, (d + x0 - x + 1.5) / SQ2)
    const r = Math.hypot(y, z)
    let sp = Math.max(r - rs, x - (xP + 9), xP - 1 - x, (r - rs + x - (xP + 9) + 0.8) / SQ2)
    sp = Math.max(sp, 1 - Math.abs(x - (xP + 5)) - (rs - r))                         // ranura del anillo tórico (en V)
    let f = Math.min(body, sp)
    f = Math.max(f, Math.min(9.5 - Math.abs(y - 1.5), 4 - Math.abs(z), x - (x0 + 3), xP - 1.5 - x)) // hueco del módulo de carga
    f = Math.max(f, Math.min(3 - r, x - (xP - 2)))                                    // paso de cables a la bahía
    f = Math.max(f, Math.min(4.7 - Math.abs(y - 1.5), 1.8 - Math.abs(z), x0 + 4 - x)) // ranura USB-C
    f = Math.max(f, Math.min(0.5 - Math.abs(d + 3), (x0 + 14) - x, x - (x0 + 10)))   // línea grabada alrededor
    return f
  }
}

// Cartucho de lastre (estado 0): el tamaño exacto de una 18650; se llena de perdigones de acero
export const CART = { r: 9.2, L: 65, ri: 7.6, floor: 1.6 }
export function cartCupField(): Fn3 {
  return (x, y, z) => {
    const r = Math.hypot(x, y)
    const outer = Math.max(r - CART.r, z - CART.L, -z, (r - CART.r - z + 0.6) / SQ2)
    return Math.max(outer, Math.min(CART.ri - r, z - CART.floor))
  }
}
export function cartLidField(c: number): Fn3 {
  return (x, y, z) => {
    const r = Math.hypot(x, y)
    const disc = Math.max(r - CART.r, z - 2, -z, (r - CART.r + z - 2 + 0.5) / SQ2)
    const plug = Math.max(r - (CART.ri - c), z - 6, 1.9 - z, (r - (CART.ri - c) + z - 6 + 0.6) / SQ2)
    return Math.min(disc, plug)
  }
}
