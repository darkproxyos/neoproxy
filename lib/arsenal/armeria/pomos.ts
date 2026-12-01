// ARSENAL · ARMERÍA — pomos y remates. Todo pomo empieza en el collar C2 con la llave macho que
// entra en el mango; por adentro corre la varilla M5 hasta la tuerca, que se ajusta desde atrás por
// un agujero de 13 mm. Ese agujero lo tapa el remate: un tapón a presión con su cabeza, que se imprime
// aparte y casi siempre en el color de acento. El remate es una familia propia: toda cabeza vive dentro
// de la envolvente del remate (radio 12,5 mm, abriéndose a 45° desde el avellanado) y todo pomo deja
// libre esa envolvente con 1 mm de aire, así que cualquier remate va con cualquier pomo.
//
// Coordenada local u = xE − x: la distancia hacia atrás desde la cara del pomo. La cola del eje es
// u = L, una cara plana donde asienta el remate.

import type { Fn3 } from '../dc'
import { Poly, type Pt } from '../sdf2'
import { memo, slab, vgroove, pins, ellipse, ngon2, hex, smooth, lerp, SQ2, stroke, spline } from './forma'
import { STD, recortePomo, type Ctx } from './estandar'
import type { Estilo } from './hojas'

export type RemateTipo = 'boton' | 'domo' | 'gema' | 'punta' | 'pico' | 'estrella' | 'disco' | 'cristal' | 'corona' | 'anilla' | 'tuerca' | 'turbina'
export type PomoTipo = 'kashira' | 'orbe' | 'disco' | 'pera' | 'facetado' | 'creciente' | 'garra' | 'capsula' | 'martillo' | 'cola' | 'escudo' | 'trebol' | 'anilla' | 'corona' | 'turbina' | 'jaula' | 'bloque'
export type PomoDef = {
  id: number; nombre: string; lema: string; estilo: Estilo[]
  tipo: PomoTipo; L: number                 // largo hasta la cara del remate
  r?: number                                // medida principal (radio)
  perfil?: [number, number][]               // pera/facetado: [u/L, radio]
  lados?: number                            // facetado: lados de la sección
  tz?: number                               // formas planas: media altura en z
  dientes?: number                          // disco: muescas en el canto
  anillos?: number[]                        // ranuras alrededor (u/L)
  gema?: boolean                            // gema de color en la cara (formas planas)
  aletas?: number                           // turbina: aletas radiales (4, 6 u 8)
  ranuras?: number                          // formas planas: ranuras de ventilación en las caras
  remate: RemateTipo                        // el remate que se sugiere con este pomo
}

// envolvente de todo remate: detrás de la cola del pomo (w > 0), radio ≤ 9 + w hasta 12,5 mm
export const REMATE_ENV = { r: 12.5, r0: STD.remate.r + STD.remate.cs, alto: 40, aire: 1.0 }
export const envolventeRemate = (xRemate: number) => (x: number, y: number, z: number) => {
  const w = xRemate - x
  return Math.max(Math.hypot(y, z) - Math.min(REMATE_ENV.r, REMATE_ENV.r0 + w), -w, w - REMATE_ENV.alto)
}

const NECK = 4.5
const CAP_DEPTH = 12.5         // del asiento del remate a la tuerca

export function geomPomo(d: PomoDef, xE: number) {
  const L = d.L, xRemate = xE - L, xTuerca = xRemate + CAP_DEPTH
  // contornos planos (en el plano u, y)
  let plano: Poly | null = null
  const tz = d.tz ?? 10
  const R = d.r ?? 18
  switch (d.tipo) {
    case 'disco': {
      const c = L - R + 2, n = d.dientes ?? 0, pts: Pt[] = []
      for (let i = 0; i < 96; i++) { const a = (2 * Math.PI * i) / 96, k = n ? (Math.cos(n * a) > 0.55 ? -2.4 : 0) : 0; pts.push([c + (R + k) * Math.cos(a), (R + k) * Math.sin(a)]) }
      plano = new Poly(pts); break
    }
    case 'creciente': {
      // media luna: arco de afuera y arco de adentro con el mismo centro; los cuernos terminan detrás de la cara
      const pts: Pt[] = [], cu = L - R
      for (let i = 0; i <= 40; i++) { const a = -2.0 + (4.0 * i) / 40; pts.push([cu + R * Math.cos(a), 1.25 * R * Math.sin(a)]) }
      for (let i = 40; i >= 0; i--) { const a = -1.75 + (3.5 * i) / 40; pts.push([cu + 0.62 * R * Math.cos(a), 0.95 * R * Math.sin(a)]) }
      plano = new Poly(pts); break
    }
    case 'martillo': plano = new Poly([[NECK - 1, -12], [L - 16, -R], [L, -R + 4], [L, R - 4], [L - 16, R], [NECK - 1, 12]]); break
    case 'bloque': plano = new Poly([[NECK - 1, -13], [8, -R], [L - 7, -R], [L, -R + 7], [L, R - 7], [L - 7, R], [8, R], [NECK - 1, 13]]); break
    case 'cola': plano = new Poly([[NECK - 1, -12], [L - 12, -R + 4], [L + 10, -R], [L + 4, -14], [L, -13.5], [L, 13.5], [L + 4, 14], [L + 10, R], [L - 12, R - 4], [NECK - 1, 12]]); break
    case 'escudo': plano = new Poly([[NECK - 1, -13], [8, -R], [L - 14, -R + 3], [L, -10], [L, 10], [L - 14, R - 3], [8, R], [NECK - 1, 13]]); break
    case 'corona': plano = new Poly([[NECK - 1, -13], [L - 10, -R], [L + 8, -R - 2], [L - 1, -R + 6], [L + 6, -14.5], [L, -13.5], [L, 13.5], [L + 6, 14.5], [L - 1, R - 6], [L + 8, R + 2], [L - 10, R], [NECK - 1, 13]]); break
  }
  // garra: dos garras en el plano que enmarcan el remate (por fuera de su envolvente)
  const garras: Poly[] = []
  if (d.tipo === 'garra') for (const sy of [1, -1]) garras.push(new Poly(stroke(spline([[L - 8, sy * 14.5], [L + 4, sy * 19.5], [L + 13, sy * 19], [L + 18, sy * 16.2]].map((p) => p as Pt), 8), (s) => lerp(5.5, 1.8, s))))
  // trébol: tres lóbulos
  const lobulos: [number, number, number][] = d.tipo === 'trebol' ? [[L - 11, 0, 11], [L - 22, 13, 10], [L - 22, -13, 10]] : []
  // pasadores (solo en los pomos planos: en los de revolución alinean la llave y la varilla): donde el contorno
  // queda a más de 2,8 mm, pasada la caja de la tuerca
  let pinPts: Pt[] = []
  if (plano) for (let u = 7; u <= L - 16 && !pinPts.length; u += 1) if (Math.max(plano.d(u, 10.5, 20), plano.d(u, -10.5, 20)) < -2.8) pinPts = [[xE - u, 10.5], [xE - u, -10.5]]
  return { d, L, xE, xRemate, xTuerca, plano, tz, R, garras, lobulos, pinPts }
}
export type GeomPomo = ReturnType<typeof geomPomo>

// sección de revolución (elipse o polígono) de radio r
function rev(y: number, z: number, r: number, n?: number): number {
  return n ? ngon2(y, z * 1.08, r, n, Math.PI / n) : Math.hypot(y, z * 1.12) - r
}
function perfil(keys: [number, number][], v: number, suave = true): number {
  if (v <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) if (v <= keys[i][0]) { const a = keys[i - 1], b = keys[i], t = (v - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], suave ? smooth(t) : t) }
  return keys[keys.length - 1][1]
}

export function campoPomo(G: GeomPomo, K: Ctx): Fn3 {
  const { d, L, xE, plano, tz, R } = G
  const env = envolventeRemate(G.xRemate)
  return memo((x, y, t) => {
    const u = xE - x
    t[0] = plano ? plano.d(u, y, 8) : 1e9
    let g = 1e9; for (const p of G.garras) g = Math.min(g, p.d(u, y, 6)); t[1] = g
    let lb = 1e9; for (const [cu, cy, r] of G.lobulos) lb = Math.min(lb, Math.hypot(u - cu, y - cy) - r); t[2] = lb
  }, (t, x, y, z) => {
    const u = xE - x, az = z
    // cuello: elipse C2 que entra al cuerpo
    // (se afina hacia atrás: el cuerpo toma la forma desde el medio del cuello)
    let f = Math.max(ellipse(y, z, STD.C2.a, STD.C2.b), u - NECK - 2, -u - 0.01, (ellipse(y, z, STD.C2.a, STD.C2.b) + (u - 2.6) * 0.7) / 1.22)
    f = Math.max(f, Math.min(0.45 - Math.abs(u - 2.2), ellipse(y, z, STD.C2.a, STD.C2.b) + 0.45))
    let body = 1e9
    switch (d.tipo) {
      case 'kashira': { const r = perfil([[0, STD.C2.a], [0.55, STD.C2.a + 1.2], [1, 10.5]], u / L); body = Math.max(rev(y, z, r), u - L, -u); break }
      case 'orbe': { const c = L - R; body = Math.max(Math.hypot(u - c, y, z * 1.05) - R, u - L); break }
      case 'pera': { const r = perfil(d.perfil ?? [[0, 14], [0.55, R], [1, 11]], u / L); body = Math.max(rev(y, z, r) * 0.92, u - L, NECK - 1 - u); break }
      case 'facetado': { const r = perfil(d.perfil ?? [[0, 14], [0.4, R], [0.72, R], [1, 11]], u / L, false); body = Math.max(rev(y, z, r, d.lados ?? 8) * 0.95, u - L, NECK - 1 - u); break }
      case 'capsula': { const r = R; body = Math.max(Math.hypot(y, z * 1.08) - r, u - L, NECK - 1 - u, (Math.hypot(y, z * 1.08) - r + u - L + 2) / SQ2); break }
      case 'anilla': {
        const r = perfil([[0, 14], [0.5, R], [1, 11]], u / L)
        body = Math.max(rev(y, z, r) * 0.92, u - L, NECK - 1 - u)
        const ring = Math.max(Math.abs(Math.hypot(u - L * 0.5, y + R + 7) - 7.5) - 3, az - 4.5)
        body = Math.min(body, ring, Math.max(Math.abs(u - L * 0.5) - 3.5, -(y + R + 1.5) - 0, y + R - 3, az - 4.5))
        break
      }
      case 'trebol': body = Math.max(slab(t[2], az, tz, 1.6), u - L); break
      case 'garra': {
        const r = perfil([[0, 14], [0.45, 17], [1, 14]], u / L)
        body = Math.max(rev(y, z, r) * 0.92, u - L, NECK - 1 - u)
        body = Math.min(body, Math.max(slab(t[1], az, 5, 1), -u))
        break
      }
      case 'turbina': {
        // núcleo de revolución y aletas radiales que crecen desde el cuello y se recogen en la cola
        const n = d.aletas ?? 6, r = Math.hypot(y, z), core = Math.max(rev(y, z, perfil([[0, 14], [0.3, 12.5], [1, 11.5]], u / L)) * 0.95, u - L, NECK - 1 - u)
        const a = Math.atan2(z, y), sa = (2 * Math.PI) / n, da = Math.abs(a - sa * Math.round(a / sa)), Rf = R * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - NECK + 1) / (L - NECK + 3)))) ** 0.6
        const fin = Math.max(r * Math.sin(Math.min(da, Math.PI / 2)) - 1.3, r - Math.max(10, Rf), u - L + 1.5, NECK - u, (r - Math.max(10, Rf) + Math.abs(u - L / 2) - L / 2 + 2) / SQ2)
        body = Math.min(core, fin)
        break
      }
      case 'jaula': {
        // cuatro barrotes de sección rómbica (45°: se imprimen sin soporte) entre un aro del cuello y un disco de cola
        const core = Math.max(rev(y, z, 9.5), u - L, NECK - 1 - u)
        const aro = Math.max(rev(y, z, 15.5), Math.abs(u - (NECK + 2)) - 2.5, (rev(y, z, 15.5) + Math.abs(u - (NECK + 2)) - 2.5 + 0.8) / SQ2)
        const cola = Math.max(rev(y, z, 14.5), Math.abs(u - (L - 2.5)) - 2.5, (rev(y, z, 14.5) + Math.abs(u - (L - 2.5)) - 2.5 + 0.8) / SQ2)
        const u0 = NECK + 2, u1 = L - 2.5, rb = 13 + 3.2 * Math.sin((Math.PI * Math.min(1, Math.max(0, (u - u0) / (u1 - u0)))))
        let bars = 1e9
        for (const a of [Math.PI / 4, (3 * Math.PI) / 4, -Math.PI / 4, (-3 * Math.PI) / 4]) bars = Math.min(bars, (Math.abs(y - rb * Math.cos(a)) + Math.abs(z - rb * Math.sin(a))) / SQ2 - 1.9)
        bars = Math.max(bars, u0 - u, u - u1)
        body = Math.min(core, aro, cola, bars)
        break
      }
      default: body = Math.max(slab(t[0], az, tz, 1.8), d.tipo === 'cola' || d.tipo === 'corona' ? -1e9 : u - L)
        // la media luna se apoya en un tallo que la une al cuello (por adentro pasan la varilla y la tuerca)
        if (d.tipo === 'creciente') body = Math.min(body, Math.max(rev(y, z, 10) * 0.95, u - (L - R + 0.62 * R + 2), NECK - 2 - u))
    }
    f = Math.min(f, Math.max(body, NECK - 1.5 - u))   // los cuerpos nacen dentro del cuello: la cara del pomo es el collar C2
    // decoración: anillos grabados alrededor, borde interior y gema en las caras planas
    for (const a of d.anillos ?? []) { const ua = a * L; if (Math.abs(u - ua) < 1.5) f = Math.max(f, Math.min(0.55 - Math.abs(u - ua), f + 0.7)) }
    if (plano && t[0] < 6) f = vgroove(f, Math.abs(t[0] + 3.2), az, tz, 0.45)
    if (plano && d.ranuras) for (let k = 0; k < d.ranuras; k++) {
      const uk = L * (0.36 + (0.38 * k) / Math.max(1, d.ranuras - 1)), du = Math.abs(u - uk)
      if (du < 1.2 && t[0] < -6) f = Math.max(f, Math.min(0.75 - du, -t[0] - 6.5, az - (tz - 1.1)))
    }
    if (d.gema && plano) { const gu = d.tipo === 'disco' ? L - R + 2 : L * 0.5, dg = Math.hypot(u - gu, y) - 5; if (dg < 1) f = Math.max(f, Math.min(-dg, az - (tz - 1.6))) }
    if (x < G.xRemate + 0.5) { const e = env(x, y, z); if (e < REMATE_ENV.aire + 0.5) f = Math.max(f, Math.min(REMATE_ENV.aire - e, G.xRemate - x)) }   // despeje de cualquier remate
    f = Math.max(f, (f - z + 0.5) / SQ2)                     // línea de partición en V (se ve como junta, no como rendija)
    f = pins(f, x, y, z, G.pinPts, 0.875 + K.cF / 2)
    // la llave macho se suma en el recorte: la mitad (z ≥ 0) se corta al final
    return Math.max(recortePomo(K, xE, G.xTuerca, G.xRemate, f, x, y, z), -z)
  })
}

// remate: tapón a presión (13 mm) con su cono de 45° y la cabeza; w = distancia hacia afuera de la cola
export function campoRemate(tipo: RemateTipo, xRemate: number, K: Ctx): Fn3 {
  const { r: rc, cs, plug } = STD.remate, cP = K.cP
  return (x, y, z) => {
    const w = xRemate - x, r = Math.hypot(y, z)
    // tapón y cono (dentro del pomo)
    let f = Math.max(r - (rc - cP), -w - cs - plug, w + 0.01)
    f = Math.min(f, Math.max(r - (rc + cs + w - cP), r - (rc + cs - cP + w), -w - cs, w - 0.3))   // el cono entra 0,3 mm en la cabeza: un solo cuerpo
    let head: number
    switch (tipo) {
      case 'boton': head = Math.max(r - 9.6, -w, w - 2.6, (r - 9.6 + w - 2.6 + 0.9) / SQ2); head = Math.max(head, Math.min(0.4 - Math.abs(r - 6), w - 2.2)); break
      case 'domo': { const R = (9.6 * 9.6 + 25) / 10; head = Math.max(Math.hypot(r, w - 5 + R) - R, -w); break }
      case 'gema': { const rr = ngon2(y, z, 1, 8, Math.PI / 8) + 1; head = Math.max(rr - 9.6, -w, (rr - 9.6) * 0.8 + (w - 1.6) * 0.6, w - 7.5); break }
      case 'punta': { const rr = ngon2(y, z, 1, 8, Math.PI / 8) + 1; head = Math.max(-w, (rr - 9.6 * (1 - w / 17)) * 0.86, w - 16.5); break }
      case 'pico': { const rr = ngon2(y, z, 1, 6, Math.PI / 6) + 1; head = Math.min(Math.max(-w, (rr - 9.2 * (1 - w / 38)) * 0.9, w - 37), Math.max(r - 10.5, -w, w - 2.2, (r - 10.5 + w - 2.2 + 0.7) / SQ2)); break }
      case 'estrella': { const a = Math.atan2(z, y), k = Math.cos(6 * a), rr = r - (10.8 + 1.5 * Math.sign(k) * Math.abs(k) ** 0.5); head = Math.max(rr, -w, w - 3.4, (rr + w - 3.4 + 0.8) / SQ2); break }
      case 'disco': head = Math.max(r - 10.8, -w, w - 3.6, (r - 10.8 + w - 3.6 + 0.8) / SQ2); head = Math.max(head, Math.min(0.4 - Math.abs(r - 7.5), w - 3.2)); break
      case 'corona': {
        // base, seis puntas alrededor y un domo al centro
        const a = Math.atan2(z, y), s = Math.PI / 3, k = Math.abs(a - s * Math.round(a / s)) / (s / 2), hT = 4.2 + 4.6 * (1 - k)
        const base = Math.max(r - 10.8, -w, w - 4.2, (r - 10.8 + w - 4.2 + 0.6) / SQ2)
        const ring = Math.max(r - 10.8, 7.2 - r, -w, w - hT, (r - 10.8 + w - hT + 0.5) / SQ2)
        head = Math.min(base, ring, Math.max(Math.hypot(r, (w - 4.2) * 1.25) - 4.8, -w))
        break
      }
      case 'anilla': {
        // ojal para el cordón: anillo en el plano (w, y) con hueco en rombo (45°: se imprime de pie)
        const cw = 11.5, ro = 7.2, az = Math.abs(z)
        const base = Math.max(r - 10.2, -w, w - 3.0, (r - 10.2 + w - 3.0 + 0.6) / SQ2)
        const dr = Math.hypot(w - cw, y) - ro
        const ring = Math.max(dr, az - 2.6, (dr + az - 2.6 + 0.6) / SQ2)
        const neck = Math.max(Math.abs(y) - 5.4, az - 2.6, w - cw, 1 - w, (Math.abs(y) - 5.4 + az - 2.6 + 0.6) / SQ2)
        head = Math.max(Math.min(base, ring, neck), -(Math.abs(w - cw) + Math.abs(y) - 4.0) / SQ2)
        break
      }
      case 'tuerca': {
        // cabeza hexagonal de 20 entre caras con el chaflán de 30° de una tuerca y un hueco Allen de 6
        const hx = hex(y, z, 10)
        head = Math.max(hx, -w, w - 6.2, (r - 10.2) * 0.5 - (6.2 - w) * 0.866)
        head = Math.max(head, -Math.max(hex(y, z, 3), 6.2 - 3 - w))
        break
      }
      case 'turbina': {
        // disco con nueve álabes curvos grabados y un cubo al centro
        head = Math.max(r - 11.6, -w, w - 4.6, (r - 11.6 + w - 4.6 + 0.8) / SQ2)
        const a = Math.atan2(z, y) - 0.11 * r, s = (2 * Math.PI) / 9, dl = Math.abs(a - s * Math.round(a / s)) * r
        if (dl < 1.2) head = Math.max(head, Math.min(0.65 - dl, w - (4.6 - 1.2), r - 4.4, 10.2 - r))
        head = Math.min(head, Math.max(Math.hypot(r, (w - 4.6) * 1.6) - 3.6, -w))
        break
      }
      default: { const rr = ngon2(y, z, 1, 8, Math.PI / 8) + 1; head = Math.max(-w, (rr - Math.min(9.6 + w, 11.5, 11.5 - (w - 2.9) * 0.7)) * 0.8, w - 17) }   // cristal (vértices dentro de 12,5 mm)
    }
    // la cabeza nace en la cola del pomo con el radio del avellanado (menos la holgura) y se abre a 45°: no apoya en
    // la cara del pomo ni queda en voladizo
    head = Math.max(head, -w, (r - (rc + cs - cP) - w) / SQ2)
    return Math.min(f, head)
  }
}
// cuánto sobresale cada remate (para la caja de mallado)
export const ALTO_REMATE: Record<RemateTipo, number> = { boton: 3, domo: 5.5, gema: 8, punta: 17, pico: 38, estrella: 4, disco: 4, cristal: 18.5, corona: 9, anilla: 18.7, tuerca: 6.2, turbina: 5.8 }
