// ARSENAL · ARMERÍA — mangos. Todos empiezan en el collar C1 (contra la guarda) y terminan en el
// collar C2 (contra el pomo), con el alojamiento de la espiga, el paso de la varilla M5 y la hembra
// de la llave del pomo; lo que va entre los collares es de cada uno: largo, perfil, sección y textura
// (envoltura en rombos, cuero en espiral, anillos, segmentos, dedos, estrías, rejilla...).
// Se imprimen en dos mitades a lo largo, la cara de corte sobre la cama, con dos pasadores de filamento;
// la unión queda como una junta en V. Por adentro, detrás de la espiga, todos tienen la cámara de lastre.

import type { Fn3 } from '../dc'
import type { Pt } from '../sdf2'
import { memo, ellipse, pins, clamp, smooth, lerp, frac, SQ2 } from './forma'
import { STD, recorteMango, type Ctx } from './estandar'
import type { Estilo } from './hojas'

export type Textura = 'tsukaito' | 'espiral' | 'anillos' | 'segmentos' | 'dedos' | 'estrias' | 'rejilla' | 'cuero' | 'placas' | 'liso' | 'escamas' | 'panal' | 'cable' | 'nervado'
export type MangoDef = {
  id: number; nombre: string; lema: string; estilo: Estilo[]
  Lg: number                                     // largo (mm)
  a: number; b: number                           // semiejes de la sección en el medio (y, z)
  perfil?: 'recto' | 'cintura' | 'barril' | 'cuna' | 'bulbo'
  seccion?: 'elipse' | 'octogono'
  textura: Textura; paso?: number; prof?: number; n?: number
  virola?: 'simple' | 'doble' | 'escalon'       // los collares de las puntas
  menuki?: boolean                               // ornamento de color a cada lado
}

export const RING = 7   // largo de cada collar

export function geomMango(d: MangoDef) {
  const xF = STD.xG, xE = STD.xG - d.Lg, Lg = d.Lg
  const pf = d.perfil ?? 'recto'
  // semiejes del cuerpo a lo largo (v = 0 adelante, 1 atrás)
  const ab = (x: number): [number, number] => {
    const v = clamp((xF - x) / Lg, 0, 1)
    let k = 0, kb = 0
    if (pf === 'cintura') k = -1.3 * Math.sin(Math.PI * v)
    else if (pf === 'barril') k = 1.3 * Math.sin(Math.PI * v)
    else if (pf === 'cuna') k = lerp(0.8, -1.4, v)
    else if (pf === 'bulbo') { k = 1.8 * Math.exp(-(((v - 0.72) / 0.16) ** 2)) - 0.5 * Math.sin(Math.PI * v); kb = 0.6 * k }
    return [d.a + k, d.b + (kb || k * 0.6)]
  }
  // pasadores en la cara de corte, pasada la espiga
  const pinPts: Pt[] = [[-94, 9.5], [Math.min(-104, xE + 16), -9.5]]   // por fuera de la cámara de lastre
  const menukiX = xF - Lg * 0.5
  return { d, xF, xE, Lg, ab, pinPts, menukiX, zMax: Math.min(STD.mangoEnv.z, d.b + 3), yMax: Math.min(STD.mangoEnv.y, d.a + 3) }
}
export type GeomMango = ReturnType<typeof geomMango>

// sección: elipse u octógono estirado
function secc(y: number, z: number, a: number, b: number, oct: boolean): number {
  if (!oct) return ellipse(y, z, a, b)
  let m = -Infinity
  for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4 + Math.PI / 8; m = Math.max(m, (y * Math.cos(t)) / a + (z * Math.sin(t)) / b) }
  return (m / Math.cos(Math.PI / 8) - 1) * Math.min(a, b)
}

export function campoMango(G: GeomMango, K: Ctx): Fn3 {
  const { d, xF, xE } = G
  const oct = d.seccion === 'octogono', p = d.paso ?? 22, h = d.prof ?? 1.1, n = d.n ?? 10
  const vir = d.virola ?? 'simple'
  return memo((x, y, t) => { const [a, b] = G.ab(x); t[0] = a; t[1] = b }, (t, x, y, z) => {
    const a = t[0], b = t[1], R = (a + b) / 2
    const ua = xF - x, ub = x - xE                                    // distancia a cada punta
    let f: number
    if (ua < RING || ub < RING) {
      // collares: C1 adelante, C2 atrás, con una ranura y el escalón hacia el cuerpo
      const C = ua < RING ? STD.C1 : STD.C2, u = ua < RING ? ua : ub
      f = ellipse(y, z, C.a, C.b)
      if (vir !== 'escalon') f = Math.max(f, Math.min(0.5 - Math.abs(u - 3.5), f + 0.5))
      if (vir === 'doble') f = Math.max(f, Math.min(0.4 - Math.abs(u - 1.6), f + 0.4), Math.min(0.4 - Math.abs(u - 5.4), f + 0.4))
      f = Math.max(f, (f + 0.6 - u) / SQ2)                            // chaflán chico en la cara de la punta
      if (vir === 'escalon') f = Math.max(f, (f + 0.9 - (RING - u)) / SQ2)
    } else {
      const th = Math.atan2(z, y), s = th * R, v = (xF - x) / G.Lg
      let dlt = 0
      switch (d.textura) {
        case 'tsukaito': {
          // dos familias de cintas cruzadas; en cada cruce queda arriba una, alternadas (tejido)
          const u1 = (x + s) / p, u2 = (x - s) / p, w = 0.3
          const e1 = Math.abs(frac(u1) - 0.5), e2 = Math.abs(frac(u2) - 0.5)
          const c1 = smooth((e1 - (0.5 - w)) / 0.06), c2 = smooth((e2 - (0.5 - w)) / 0.06)
          const top = (Math.floor(u1 + 0.5) + Math.floor(u2 + 0.5)) % 2 === 0
          const r1 = c1 * (top ? h : 0.75 * h) - 0.22 * h * smooth(1 - Math.abs(e1 - 0.5 + w / 2) / 0.03)
          const r2 = c2 * (top ? 0.75 * h : h) - 0.22 * h * smooth(1 - Math.abs(e2 - 0.5 + w / 2) / 0.03)
          dlt = Math.max(r1, r2) - 0.35 * h
          break
        }
        case 'espiral': { const ph = frac((x + (s * p) / (2 * Math.PI * R)) / p); dlt = h * (ph < 0.92 ? ph / 0.92 : (1 - ph) / 0.08) - h; break }
        case 'anillos': { const e = Math.abs(frac(x / p) - 0.5) * p; dlt = e < 2.2 ? h * Math.sqrt(1 - (e / 2.2) ** 2) - 0.2 : -0.2; break }
        case 'segmentos': { const e = Math.abs(frac(x / p) - 0.5) * p; dlt = e > p / 2 - 1.1 ? -(1.1 - (p / 2 - e)) : 0; const ang = Math.abs(Math.abs(th) - Math.PI / 2); if (ang < 0.05) dlt = Math.min(dlt, -0.5); break }
        case 'dedos': { const lado = Math.max(0, -Math.cos(th)), k = clamp((xF - 12 - x) / (4 * p), 0, 1); dlt = k < 1 ? -h * 1.8 * lado ** 1.5 * Math.sin(Math.PI * frac(k * 4)) ** 2 : 0; dlt += 0.6 * Math.max(0, Math.cos(th)) * Math.sin(Math.PI * v); break }
        case 'estrias': { dlt = -h * (0.5 + 0.5 * Math.cos(n * th)) ** 2; break }
        case 'rejilla': { const u1 = (x + s) / 3.2, u2 = (x - s) / 3.2; dlt = -h * Math.max(smooth(1 - Math.abs(frac(u1) - 0.5) / 0.12), smooth(1 - Math.abs(frac(u2) - 0.5) / 0.12)); break }
        case 'cuero': { const u1 = (x + s) / p, u2 = (x - s) / p; dlt = h * Math.sqrt(Math.abs(Math.sin(Math.PI * u1) * Math.sin(Math.PI * u2))) - h; break }
        case 'placas': { const e = Math.abs(frac(x / p) - 0.5) * p; dlt = e > p / 2 - 0.9 ? -0.8 : 0; const ang = Math.min(Math.abs(th - Math.PI / 4), Math.abs(th - (3 * Math.PI) / 4)); if (ang * R < 0.6) dlt = Math.min(dlt, -0.6); break }
        case 'escamas': {
          // escamas superpuestas, en filas desfasadas, con el borde hacia el pomo
          const u = (xF - x) / p, row = Math.floor(u), fu = u - row, v = s / (0.85 * p) + (row % 2 ? 0.5 : 0), fv = frac(v) - 0.5
          const edge = Math.sqrt(Math.max(0, 1 - (2 * fv) ** 2))
          dlt = h * Math.min(1, fu / Math.max(0.15, edge)) ** 0.7 * (0.55 + 0.45 * edge) - h
          break
        }
        case 'panal': {
          // celdas hexagonales hundidas con paredes de 1 mm
          const a = p / 2, w = 2 * a, hh = (3 * a) / Math.sqrt(3), m1x = ((x % w) + w) % w - a, m1y = ((s % (2 * hh)) + 2 * hh) % (2 * hh) - hh
          const x2 = x - a, s2 = s - hh, m2x = ((x2 % w) + w) % w - a, m2y = ((s2 % (2 * hh)) + 2 * hh) % (2 * hh) - hh
          const [lx, ly] = m1x * m1x + m1y * m1y < m2x * m2x + m2y * m2y ? [m1x, m1y] : [m2x, m2y]
          const hx = Math.max(Math.abs(lx), Math.abs(lx) / 2 + Math.abs(ly) * 0.866), e = a - hx
          dlt = -h * smooth((e - 0.5) / 0.45)
          break
        }
        case 'cable': {
          // cordón torcido: hebras redondas en hélice, cada una con su torsión fina
          const ph = frac((x + (s * p) / (2 * Math.PI * R) * n) / p), q = 2 * ph - 1
          dlt = h * Math.sqrt(Math.max(0, 1 - q * q)) - h + 0.12 * h * Math.sin(2 * Math.PI * ((x - s) / 3.2))
          break
        }
        case 'nervado': {
          // nervios planos a lo largo y bandas lisas cada «paso»
          const sa = (2 * Math.PI) / n, e = Math.abs(th - sa * Math.round(th / sa)) * R, eb = Math.abs(frac(x / p) - 0.5) * p
          dlt = eb > p / 2 - 2.2 ? 0 : -h * smooth((e - 1.6) / 0.5)
          break
        }
        default: dlt = 0
      }
      f = secc(y, z, a, b, oct) - dlt
      // escalón entre el collar y el cuerpo
      const ue = Math.min(ua, ub) - RING
      if (ue < 2.5) { const C = ua < ub ? STD.C1 : STD.C2; f = Math.min(f, Math.max(ellipse(y, z, C.a - 0.6 * (ue / 2.5), C.b - 0.6 * (ue / 2.5)), ue - 2.5)) }
    }
    // menuki: bolsillo en la cara de arriba, en el medio del mango
    if (d.menuki) { const dm = menukiD(G, x, y); if (dm < 1) f = Math.max(f, Math.min(-dm, z - (b - 1.6))) }
    f = Math.max(f, (f - z + 0.5) / SQ2)                          // línea de partición en V
    f = Math.max(f, -z)
    f = pins(f, x, y, z, G.pinPts, 0.875 + K.cF / 2)
    return recorteMango(K, xE, f, x, y, z)
  })
}

// contorno del menuki: un rombo alargado con cintura
export function menukiD(G: GeomMango, x: number, y: number): number {
  const dx = Math.abs(x - G.menukiX), dy = Math.abs(y)
  return Math.max((dx / 13 + dy / 6.5 - 1) * 5.5, dy - 5.2)
}
export function campoMenuki(G: GeomMango, K: Ctx): Fn3 {
  const b = G.d.b
  return (x, y, z) => {
    const dm = menukiD(G, x, y) + K.cP
    const top = Math.sqrt(Math.max(0, 1 - (y / (G.d.a + 0.5)) ** 2)) * b + 1.1
    return Math.max(dm, z - top, b - 1.6 + K.cP - z, (dm + z - top + 0.5) / SQ2)
  }
}
