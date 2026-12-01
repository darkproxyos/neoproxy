// ARSENAL · ARMERÍA — una espada armada con cinco piezas del catálogo (hoja, guarda, mango, pomo y
// remate): sus archivos de impresión, los herrajes, el lastre, la verificación y el balance.
//
// La verificación tiene dos capas. Conformidad: cada pieza contra el estándar NPX-A1 (sus calibres),
// que es lo que garantiza que entre con cualquier otra. Ensamble: las cuatro piezas elegidas, medidas
// entre sí sobre sus mallas (espiga en la guarda y en el mango, llave en el mango, remate en el pomo,
// incrustaciones y gemas en sus bolsillos, varillas en sus canales, lastre en su cámara). Además: mallas
// cerradas, cama, piezas sueltas, paredes finas, voladizos (todo se imprime sin soportes) y balance.

import { dcMesh, dcLog, type Fn3 } from '../dc'
import { simplify } from '../qem'
import { meshStats } from '../../antesis/check'
import { cero, momentosMalla, sumaMalla, sumaBarra, dinamica, type Dinamica, type Momentos } from '../dinamica'
import { huella, ORIGEN, filamento } from '../traza'
import { paredMinima } from '../pared'
import { mirrorZ, orient, size, fitsBed, minField, tube, RX180, type Mesh, type Rot } from '../mesh'
import type { Holguras } from '../holguras'
import { rrect, ellipse, SQ2 } from './forma'
import { STD, ctxDe, espiga, type Ctx } from './estandar'
import { HOJAS } from './catalogo-hojas'
import { GUARDAS } from './catalogo-guardas'
import { MANGOS } from './catalogo-mangos'
import { POMOS } from './catalogo-pomos'
import { REMATES, remateDeTipo } from './catalogo-remates'
import { geomHoja, tramosHoja, campoHoja, campoIncrustacion, type GeomHoja, type Tramos } from './hojas'
import { geomBarra, campoBarra, geomPlato, campoPlato, campoGema, type GeomBarra, type GeomPlato } from './guardas'
import { geomMango, campoMango, campoMenuki, RING, type GeomMango } from './mangos'
import { geomPomo, campoPomo, campoRemate, envolventeRemate, ALTO_REMATE, REMATE_ENV, type GeomPomo } from './pomos'
import { TABLA, sumaTabla, sumaHerrajes, resolverLastre, separadorG, LASTRE, type Lastre } from './balance'

export type Fam = 'hoja' | 'guarda' | 'mango' | 'pomo' | 'remate'
export type Role = 'hoja' | 'incrustacion' | 'guarda' | 'gema' | 'mango' | 'menuki' | 'separador' | 'pomo' | 'remate' | 'varilla' | 'tuercas' | 'carbono' | 'lastre'
export type Sel = { h: number; g: number; m: number; p: number; r: number }
export type ArmeriaOpts = { sel: Sel; material: 'pla' | 'petgcf'; maxPieza: number; cal?: Holguras | null; quality: 'vista' | 'exportar' }
export const DEFAULTS: ArmeriaOpts = { sel: { h: 1, g: 19, m: 1, p: 1, r: 1 }, material: 'pla', maxPieza: 220, cal: null, quality: 'vista' }
export const CATALOGO = { hoja: HOJAS, guarda: GUARDAS, mango: MANGOS, pomo: POMOS, remate: REMATES }
export const FAMILIAS: Fam[] = ['hoja', 'guarda', 'mango', 'pomo', 'remate']
export const LETRA: Record<Fam, string> = { hoja: 'H', guarda: 'G', mango: 'M', pomo: 'P', remate: 'R' }
export const CLAVE: Record<Fam, keyof Sel> = { hoja: 'h', guarda: 'g', mango: 'm', pomo: 'p', remate: 'r' }
const pad2 = (n: number) => String(n).padStart(2, '0')
export const codigo = (s: Sel) => `H${pad2(s.h)}-G${pad2(s.g)}-M${pad2(s.m)}-P${pad2(s.p)}-R${pad2(s.r)}`
// el remate que trae cada pomo de fábrica (los códigos de cuatro piezas de la versión 1 lo usan)
export const remateSugerido = (p: number) => remateDeTipo(POMOS[Math.min(POMOS.length, Math.max(1, p)) - 1].remate)

// impresión: la cara de x mayor sobre la cama (la pieza crece hacia −x): platos y remates
export const ROT_FRENTE: number[][] = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]]

export function cleanOpts(o: Partial<ArmeriaOpts>): ArmeriaOpts {
  const s = { ...DEFAULTS.sel, ...(o.sel ?? {}) }
  const id = (v: number, n: number) => Math.min(n, Math.max(1, Math.round(Number(v) || 1)))
  const p = id(s.p, POMOS.length)
  return {
    sel: { h: id(s.h, HOJAS.length), g: id(s.g, GUARDAS.length), m: id(s.m, MANGOS.length), p, r: o.sel?.r ? id(s.r, REMATES.length) : remateSugerido(p) },
    material: o.material === 'petgcf' ? 'petgcf' : 'pla',
    maxPieza: [220, 256, 300].includes(Number(o.maxPieza)) ? Number(o.maxPieza) : 220,
    cal: o.cal ?? null, quality: o.quality === 'exportar' ? 'exportar' : 'vista',
  }
}

// la geometría de cada pieza no depende de las holguras ni de la resolución: se calcula una vez
const MEMO = new Map<string, unknown>()
function una<T>(k: string, f: () => T): T { let v = MEMO.get(k) as T | undefined; if (v === undefined) { v = f(); MEMO.set(k, v); if (MEMO.size > 400) MEMO.delete(MEMO.keys().next().value as string) } return v }
export const geoHoja = (id: number) => una(`h${id}`, () => geomHoja(HOJAS[id - 1]))
export const geoTramos = (id: number, bed: number) => una(`t${id}:${bed}`, () => tramosHoja(geoHoja(id), bed))
export const geoBarra = (id: number) => una(`gb${id}`, () => geomBarra(GUARDAS[id - 1] as Parameters<typeof geomBarra>[0]))
export const geoPlato = (id: number) => una(`gp${id}`, () => geomPlato(GUARDAS[id - 1] as Parameters<typeof geomPlato>[0]))
export const geoMango = (id: number) => una(`m${id}`, () => geomMango(MANGOS[id - 1]))
export const geoPomo = (id: number, xE: number) => una(`p${id}:${xE}`, () => geomPomo(POMOS[id - 1], xE))

// balance sin mallar: tabla de masas + herrajes + lastre
export function balanceRapido(sel: Sel, material: 'pla' | 'petgcf' = 'pla'): { masaG: number; puntoMm: number; lastre: Lastre; total: number } | null {
  const T = TABLA
  if (!T.h || !T.hc || !T.g || !T.m || !T.p || !T.r || T.h.length < HOJAS.length || T.g.length < GUARDAS.length || T.m.length < MANGOS.length || T.p.length < POMOS.length || T.r.length < REMATES.length) return null
  const dens = DENS[material], md = MANGOS[sel.m - 1], xE = STD.xG - md.Lg, pd = POMOS[sel.p - 1]
  const xRemate = xE - pd.L, xTuerca = xRemate + 12.5, S: Momentos = cero()
  sumaTabla(S, T.h[sel.h - 1], dens); sumaTabla(S, T.g[sel.g - 1], dens); sumaTabla(S, T.m[sel.m - 1], dens)
  sumaTabla(S, T.p[sel.p - 1], dens, xE); sumaTabla(S, T.r[sel.r - 1], dens, xRemate)
  sumaHerrajes(S, [xTuerca - 5.5, STD.nutT[1] + 1], xTuerca, [])
  const c = T.hc[sel.h - 1]; S.m += c[0]; S.mx += c[1]; S.mx2 += c[2]          // varillas de carbono
  const lastre = resolverLastre(S, xE, dens)
  const g = lastre.n * STD.lastre.arandela.g, sg = lastre.n ? separadorG(lastre.sepMm, dens) : 0
  return { masaG: Math.round(S.m + g + sg), puntoMm: lastre.puntoCon, lastre, total: Math.round(HOJAS[sel.h - 1].L - (xRemate - ALTO_REMATE[REMATES[sel.r - 1].tipo])) }
}

// proporción hoja–mango: un mango muy corto para la hoja (o muy largo) se ve y se siente mal
export function proporcion(sel: Sel): { ok: boolean; min: number; max: number; nota: string } {
  const L = HOJAS[sel.h - 1].L, Lg = MANGOS[sel.m - 1].Lg, min = Math.round(0.15 * L + 15), max = Math.round(0.42 * L)
  return { ok: Lg >= min && Lg <= max, min, max, nota: Lg < min ? `mango corto para esta hoja (se recomienda desde ${min} mm)` : Lg > max ? `mango largo para esta hoja (se recomienda hasta ${max} mm)` : 'proporción hoja–mango equilibrada' }
}

export function derive(o: ArmeriaOpts) {
  const K = ctxDe(o.material, o.cal, o.quality === 'exportar')
  const hd = HOJAS[o.sel.h - 1], gd = GUARDAS[o.sel.g - 1], md = MANGOS[o.sel.m - 1], pd = POMOS[o.sel.p - 1], rd = REMATES[o.sel.r - 1]
  const GH = geoHoja(hd.id), TR = geoTramos(hd.id, o.maxPieza)
  const GB = gd.tipo === 'barra' ? geoBarra(gd.id) : null, GPl = gd.tipo === 'plato' ? geoPlato(gd.id) : null
  const GM = geoMango(md.id), xE = GM.xE, GP = geoPomo(pd.id, xE)
  // varilla M5: de 1 mm pasada la tuerca de la espiga hasta el ras de la tuerca del pomo
  const varillaX: [number, number] = [GP.xTuerca - 5.5, STD.nutT[1] + 1]
  const rapido = balanceRapido(o.sel, o.material)
  return { o, K, hd, gd, md, pd, rd, GH, TR, GB, GPl, GM, GP, xE, varillaX, codigo: codigo(o.sel), L: hd.L, total: Math.round(hd.L - (GP.xRemate - ALTO_REMATE[rd.tipo])), rapido, lastre: rapido?.lastre ?? null }
}
export type Dims = ReturnType<typeof derive>

export type Meta = { key: string; name: string; group: Role; fam: Fam | null; side: 'A' | 'B' | null; rot: Rot; explode: [number, number, number]; print: { file: string; count: number } | null; note: string }
export type Built1 = { mesh: Mesh; raw: Mesh | null }
// brillo: qué superficies van pulidas en el visor (bisel del filo, chaflanes, collares); el resto, satinado
export type Brillo = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => boolean
export type Spec = Meta & { field: () => Fn3 | null; build: () => Built1; cost: number; brillo?: Brillo }
export type Part = Meta & { mesh: Mesh; raw: Mesh | null; field: Fn3 | null; dropped: number; printMm?: [number, number, number] }

const flipZ = (f: Fn3): Fn3 => (x, y, z) => f(x, y, -z)
function merge(ms: Mesh[]): Mesh {
  let nv = 0, ni = 0
  for (const m of ms) { nv += m.positions.length; ni += m.indices.length }
  const P = new Float32Array(nv), I = new Uint32Array(ni)
  let ov = 0, oi = 0
  for (const m of ms) { P.set(m.positions, ov); for (let i = 0; i < m.indices.length; i++) I[oi + i] = m.indices[i] + ov / 3; ov += m.positions.length; oi += m.indices.length }
  return { positions: P, indices: I }
}

export function specs(optsIn: Partial<ArmeriaOpts>): { D: Dims; list: Spec[] } {
  const o = cleanOpts(optsIn), D = derive(o), { K, GH, TR, GM, GP, hd, gd, md, pd, rd } = D
  const h = K.h, pad = 3 * h, tol = K.exp ? 0.02 : 0.05
  const list: Spec[] = []
  const fin = (raw: Mesh, side: 'A' | 'B' | null) => { const s = simplify(raw, tol); return side === 'B' ? { mesh: mirrorZ(s), raw: mirrorZ(raw) } : { mesh: s, raw } }
  const whole = (raw: Mesh) => ({ mesh: simplify(raw, tol), raw })
  const world = (f: Fn3, side: 'A' | 'B' | null) => (side === 'B' ? flipZ(f) : f)
  const H = `H${pad2(hd.id)}`, G = `G${pad2(gd.id)}`, M = `M${pad2(md.id)}`, P = `P${pad2(pd.id)}`, R = `R${pad2(rd.id)}`

  const brHoja: Brillo = (x, y, _z, _nx, _ny, nz) => x < STD.R0.x1 + 0.5 || Math.abs(nz) < 0.55 || GH.bisel(x, y) || (GH.fullers ? GH.fullers.d(x, y, 6) < (hd.acanaladura?.w ?? 0) / 2 : false)
  const brCara: Brillo = (_x, _y, _z, _nx, _ny, nz) => Math.abs(nz) < 0.9
  // ---- hoja: láminas A y B en tramos
  for (const side of ['A', 'B'] as const) {
    const b = side === 'A' ? TR.bA : TR.bB, n = b.length - 1
    for (let k = 0; k < n; k++) {
      const key = `hoja-${side}${k + 1}`, x0 = k === 0 ? STD.T0.x0 - 2 : b[k] - 4, x1 = k === n - 1 ? GH.L + 2 : b[k + 1] + TR.Dd + 2
      list.push({
        key, name: `Hoja ${side}${k + 1}${k === 0 ? ' (ricasso y espiga)' : k === n - 1 ? ' (punta)' : ''}`, group: 'hoja', fam: 'hoja', side,
        rot: side === 'A' ? null : RX180, explode: [1.1 + 0.12 * k, 0, side === 'A' ? 0.22 : -0.22], print: { file: `${H}-hoja-${side}${k + 1}.stl`, count: 1 },
        note: `lámina ${side}, cara de corte sobre la cama${k < n - 1 ? '; cola de milano adelante' : ''}${k > 0 ? '; mortaja atrás' : ''}${k === 0 ? '; la tuerca M5 va en su alojamiento de la espiga' : ''}`,
        cost: (x1 - x0) * 3, field: () => world(campoHoja(GH, TR, K, side, k, true), side), brillo: brHoja,
        build: () => fin(dcMesh(campoHoja(GH, TR, K, side, k, true), [x0 - pad, GH.yMin - 2, -2.5 * h], [x1 + pad, GH.yMax + 2, GH.alto + 1], h), side),
      })
    }
  }
  if (GH.incr) {
    const fi = campoIncrustacion(GH, K)!, P2 = GH.incr
    for (const side of ['A', 'B'] as const) list.push({
      key: `incr-${side}`, name: `Incrustación ${side}`, group: 'incrustacion', fam: 'hoja', side, rot: side === 'A' ? null : RX180, explode: [1.1, 0, side === 'A' ? 0.45 : -0.45],
      print: { file: `${H}-incrustacion-${side}.stl`, count: 1 }, note: 'de color, plana sobre la cama; entra a presión en su bolsillo de la lámina', cost: 6,
      field: () => world(fi, side), build: () => fin(dcMesh(fi, [P2.bx0 - 2, P2.by0 - 2, GH.T - 2], [P2.bx1 + 2, P2.by1 + 2, GH.T + 1.5], h * 0.7), side),
    })
  }

  // ---- guarda
  if (D.GB) {
    const GB = D.GB, fb = campoBarra(GB, K), b = GB.box
    for (const side of ['A', 'B'] as const) list.push({
      key: `guarda-${side}`, name: `Guarda ${side}`, group: 'guarda', fam: 'guarda', side, rot: side === 'A' ? null : RX180, explode: [0, 0, side === 'A' ? 0.25 : -0.25],
      print: { file: `${G}-guarda-${side}.stl`, count: 1 }, note: 'mitad, cara de corte sobre la cama; dos pasadores de filamento de 1,75 mm la alinean con la otra', cost: 60, brillo: brCara,
      field: () => world(fb, side), build: () => fin(dcMesh(fb, [b.x0 - pad, b.y0 - pad, -2.5 * h], [b.x1 + pad, b.y1 + pad, b.zt], h), side),
    })
    const radios = [...new Set(GB.gemas.map((q) => q.r))]
    GB.gemas.forEach((q, i) => {
      const zb = GB.gemasTop[i] - 1.6 + K.cP, gl = campoGema(q.r, K, gd.estilo.includes('tecno'))
      for (const side of ['A', 'B'] as const) {
        const fw: Fn3 = (x, y, z) => gl(x - q.x, y - q.y, (side === 'A' ? z : -z) - zb)
        const first = side === 'A' && GB.gemas.findIndex((g2) => g2.r === q.r) === i
        list.push({
          key: `gema-${i}-${side}`, name: `Gema ${i + 1}${side}`, group: 'gema', fam: 'guarda', side, rot: side === 'A' ? null : RX180, explode: [0, 0, side === 'A' ? 0.5 : -0.5],
          print: first ? { file: `${G}-gema-r${q.r}.stl`, count: 2 * GB.gemas.filter((g2) => g2.r === q.r).length } : null, note: 'de color, de base sobre la cama; a presión en su bolsillo', cost: 4,
          field: () => fw, build: () => whole(dcMesh(fw, [q.x - q.r - 1, q.y - q.r - 1, side === 'A' ? zb - 1 : -zb - q.r - 2], [q.x + q.r + 1, q.y + q.r + 1, side === 'A' ? zb + q.r + 2 : -zb + 1], h * 0.6)),
        })
      }
      void radios
    })
  } else if (D.GPl) {
    const GPl = D.GPl, fp = campoPlato(GPl, K), r = GPl.box.y
    list.push({
      key: 'guarda', name: 'Guarda (tsuba)', group: 'guarda', fam: 'guarda', side: null, rot: ROT_FRENTE, explode: [0, 0, 0],
      print: { file: `${G}-guarda.stl`, count: 1 }, note: 'de una pieza, con la cara de adelante sobre la cama (el cuello crece hacia arriba)', cost: 70, brillo: (_x, _y, _z, nx) => Math.abs(nx) < 0.9,
      field: () => fp, build: () => whole(dcMesh(fp, [STD.xG - 1.5, -r - pad, -r - pad], [1.5, r + pad, r + pad], h)),
    })
    const g = GPl.g
    if (g.gemas) {
      const xb = -g.t + 1.6 - K.cP, gl = campoGema(g.gemas.rg, K, gd.estilo.includes('tecno'))
      for (let i = 0; i < g.gemas.n; i++) {
        const a = (g.gemas.a0 ?? Math.PI / 2) + (2 * Math.PI * i) / g.gemas.n, gy = g.gemas.r * Math.cos(a), gz = g.gemas.r * Math.sin(a), rg = g.gemas.rg
        const fw: Fn3 = (x, y, z) => gl(y - gy, z - gz, xb - x)
        list.push({
          key: `gema-${i}`, name: `Gema ${i + 1}`, group: 'gema', fam: 'guarda', side: null, rot: ROT_FRENTE, explode: [-0.3, 0, 0],
          print: i === 0 ? { file: `${G}-gema-r${rg}.stl`, count: g.gemas.n } : null, note: 'de color, de base sobre la cama; a presión en la cara de atrás de la tsuba', cost: 4,
          field: () => fw, build: () => whole(dcMesh(fw, [xb - rg - 2, gy - rg - 1, gz - rg - 1], [xb + 1, gy + rg + 1, gz + rg + 1], h * 0.6)),
        })
      }
    }
  }

  // ---- mango
  const fm = campoMango(GM, K)
  for (const side of ['A', 'B'] as const) list.push({
    key: `mango-${side}`, name: `Mango ${side}`, group: 'mango', fam: 'mango', side, rot: side === 'A' ? null : RX180, explode: [-0.9, 0, side === 'A' ? 0.3 : -0.3],
    print: { file: `${M}-mango-${side}.stl`, count: 1 }, note: 'mitad a lo largo, cara de corte sobre la cama; se pega a la otra con dos pasadores y se calza sobre la espiga', cost: GM.Lg * 0.9, brillo: (x) => x > GM.xF - RING - 0.6 || x < GM.xE + RING + 0.6,
    field: () => world(fm, side), build: () => fin(dcMesh(fm, [GM.xE - 1 - pad, -GM.yMax - 1, -2.5 * h], [GM.xF + 1 + pad, GM.yMax + 1, GM.zMax + 1], h), side),
  })
  if (md.menuki) {
    const fk = campoMenuki(GM, K)
    for (const side of ['A', 'B'] as const) list.push({
      key: `menuki-${side}`, name: `Ornamento ${side}`, group: 'menuki', fam: 'mango', side, rot: side === 'A' ? null : RX180, explode: [-0.9, 0, side === 'A' ? 0.6 : -0.6],
      print: side === 'A' ? { file: `${M}-ornamento.stl`, count: 2 } : null, note: 'de color, de base sobre la cama; a presión en su bolsillo, uno por cara', cost: 4, brillo: () => true,
      field: () => world(fk, side), build: () => fin(dcMesh(fk, [GM.menukiX - 15, -8, md.b - 3], [GM.menukiX + 15, 8, md.b + 3], h * 0.6), side),
    })
  }

  // ---- lastre: arandelas al fondo de la cámara del mango y un separador impreso que llena el resto
  const LS = D.lastre
  if (LS && LS.n > 0) {
    const SP = STD.lastre.separador, len = LS.sepMm / LS.piezas - (LS.piezas > 1 ? 0.2 : 0), x0 = LS.xa + LS.n * STD.lastre.arandela.e + 0.15, x1 = x0 + len
    const fs: Fn3 = (x, y, z) => { const r = Math.hypot(y, z), a = r - SP.r; return Math.max(a, SP.ri - r, x0 - x, x - x1, (a + x0 - x + 0.5) / SQ2, (a + x - x1 + 0.5) / SQ2) }
    list.push({
      key: 'separador', name: `Separador de lastre${LS.piezas > 1 ? ` (×${LS.piezas})` : ''}`, group: 'separador', fam: 'mango', side: null, rot: ROT_FRENTE, explode: [-0.9, 0, 0.75],
      print: { file: `${M}-separador-${Math.round(len)}mm.stl`, count: LS.piezas }, note: `tubo de ${len.toFixed(1)} mm, de pie sobre la cama; va en la cámara del mango, delante de las arandelas`, cost: 3,
      field: () => fs, build: () => whole(dcMesh(fs, [x0 - 1, -SP.r - 1, -SP.r - 1], [x1 + 1, SP.r + 1, SP.r + 1], Math.min(h, 0.4))),
    })
    list.push({
      key: 'lastre', name: `Lastre: ${LS.n} arandelas M5`, group: 'lastre', fam: null, side: null, rot: null, explode: [-0.9, 0, 0.75], print: null, note: '', cost: 1, field: () => null,
      build: () => ({ mesh: merge([tube([[LS.xa, 0, 0], [LS.xa + LS.n * STD.lastre.arandela.e, 0, 0]], STD.lastre.arandela.r, 20)]), raw: null }),
    })
  }

  // ---- pomo y remate
  const fp = campoPomo(GP, K)
  for (const side of ['A', 'B'] as const) list.push({
    key: `pomo-${side}`, name: `Pomo ${side}`, group: 'pomo', fam: 'pomo', side, rot: side === 'A' ? null : RX180, explode: [-1.7, 0, side === 'A' ? 0.3 : -0.3],
    print: { file: `${P}-pomo-${side}.stl`, count: 1 }, note: 'mitad, cara de corte sobre la cama; la llave entra en el mango', cost: 40, brillo: GP.plano ? brCara : () => true,
    field: () => world(fp, side), build: () => fin(dcMesh(fp, [GP.xRemate - 24, -48, -2.5 * h], [D.xE + STD.pomoAdelante.x + 1, 48, 27], h), side),
  })
  const fr = campoRemate(rd.tipo, GP.xRemate, K)
  list.push({
    key: 'remate', name: `Remate ${rd.nombre.toLowerCase()}`, group: 'remate', fam: 'remate', side: null, rot: ROT_FRENTE, explode: [-2.4, 0, 0],
    print: { file: `${R}-remate.stl`, count: 1 }, note: 'de color, de pie sobre el tapón; tapa la tuerca del pomo a presión', cost: 8,
    field: () => fr, build: () => whole(dcMesh(fr, [GP.xRemate - ALTO_REMATE[rd.tipo] - 1, -14, -14], [GP.xRemate + STD.remate.cs + STD.remate.plug + 1, 14, 14], h * 0.6)),
  })

  // ---- herrajes (no se imprimen)
  list.push({
    key: 'varilla', name: 'Varilla roscada M5', group: 'varilla', fam: null, side: null, rot: null, explode: [-0.4, 0, 0], print: null, note: '', cost: 2, field: () => null,
    build: () => ({ mesh: tube([[D.varillaX[0], 0, 0], [D.varillaX[1], 0, 0]], STD.M5.r, 12), raw: null }),
  })
  list.push({
    key: 'tuercas', name: 'Tuercas M5 y arandela', group: 'tuercas', fam: null, side: null, rot: null, explode: [-0.4, 0, 0], print: null, note: '', cost: 2, field: () => null,
    build: () => ({ mesh: merge([tube([[STD.nutT[0], 0, 0], [STD.nutT[1], 0, 0]], 4.6, 6), tube([[GP.xTuerca - 5, 0, 0], [GP.xTuerca - 1, 0, 0]], 4.6, 6), tube([[GP.xTuerca - 1, 0, 0], [GP.xTuerca, 0, 0]], 4.9, 16)]), raw: null }),
  })
  list.push({
    key: 'carbono', name: GH.rods.length > 1 ? `Varillas de carbono (${GH.rods.length})` : `Varilla de carbono Ø${2 * GH.rods[0].r}`, group: 'carbono', fam: null, side: null, rot: null, explode: [1.1, 0, 0], print: null, note: '', cost: 2, field: () => null,
    build: () => ({ mesh: merge(GH.rods.map((q) => tube([[q.A[0], q.A[1], 0], [q.B[0], q.B[1], 0]], q.r, 10))), raw: null }),
  })
  return { D, list }
}

const metaOf = (s: Spec): Meta => ({ key: s.key, name: s.name, group: s.group, fam: s.fam, side: s.side, rot: s.rot, explode: s.explode, print: s.print, note: s.note })
export const makePart = (s: Spec): Part => { dcLog.dropped = 0; const r = s.build(); return { ...metaOf(s), mesh: r.mesh, raw: r.raw, field: s.field(), dropped: dcLog.dropped } }
export const printSize = (p: { mesh: Mesh; rot: Rot }) => size(orient(p.mesh, p.rot))
export type Built = { opts: ArmeriaOpts; D: Dims; parts: Part[] }
export function rebuild(optsIn: Partial<ArmeriaOpts>, meshes: Record<string, { mesh: Mesh; raw: Mesh | null; dropped?: number; printMm?: [number, number, number] }>): Built {
  const { D, list } = specs(optsIn)
  const parts = list.filter((s) => meshes[s.key]).map((s) => { const m = meshes[s.key]; return { ...metaOf(s), mesh: m.mesh, raw: m.raw, field: s.field(), dropped: m.dropped ?? 0, printMm: m.printMm } })
  return { opts: D.o, D, parts }
}

// ---------------------------------------------------------------------------------
// Voladizos: área de las caras que miran hacia abajo más de 45°, en la posición de impresión. Un techo
// con pared a los dos lados a menos de 25 mm es un puente (se imprime sin soporte) y no cuenta.
export function voladizo(m: Mesh, rot: Rot, f: Fn3 | null): number {
  const R = rot ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]], W = m.positions, I = m.indices, n = W.length / 3
  const P = new Float32Array(W.length), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = R[a][0] * W[3 * i] + R[a][1] * W[3 * i + 1] + R[a][2] * W[3 * i + 2]; P[3 * i + a] = v; mn[a] = Math.min(mn[a], v); mx[a] = Math.max(mx[a], v) }
  const t = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2]]
  const inside = (px: number, py: number, pz: number) => {
    if (!f) return false
    const qx = px + t[0], qy = py + t[1], qz = pz + t[2]
    return f(R[0][0] * qx + R[1][0] * qy + R[2][0] * qz, R[0][1] * qx + R[1][1] * qy + R[2][1] * qz, R[0][2] * qx + R[1][2] * qy + R[2][2] * qz) < 0
  }
  const axes = [[1, 0], [0, 1], [0.7071, 0.7071], [0.7071, -0.7071]]
  let A = 0
  for (let k = 0; k < I.length; k += 3) {
    const a = 3 * I[k], b = 3 * I[k + 1], c = 3 * I[k + 2]
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz)
    if (L < 1e-12) continue
    const cx = (P[a] + P[b] + P[c]) / 3 - t[0], cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - t[1], cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - t[2]
    if (nz / L >= -0.74 || cz <= 0.45) continue
    let puente = false
    for (const [ax, ay] of axes) {
      let hp = false, hn = false
      for (let d = 0.8; d <= 25 && !(hp && hn); d += 0.8) {
        if (!hp && inside(cx + ax * d, cy + ay * d, cz - 0.6)) hp = true
        if (!hn && inside(cx - ax * d, cy - ay * d, cz - 0.6)) hn = true
      }
      if (hp && hn) { puente = true; break }
    }
    if (!puente) A += L / 2
  }
  return A
}

// ---------------------------------------------------------------------------------
// Verificación y balance

export type Check = { name: string; ok: boolean; detail: string }
export type Balance = { masaG: number; puntoMm: number; nota: string; dinamica: Dinamica; lastre: Lastre | null; sinLastreMm: number }
export type Verification = {
  checks: Check[]; ok: boolean; resolutionMm: number; definitive: boolean
  parts: { key: string; triangles: number; closed: boolean; volumeCm3: number; printMm: [number, number, number]; fits: boolean }[]
  clearances: { name: string; minMm: number; wantMm: number }[]
  paredes: { key: string; minMm: number }[]
  voladizos: { key: string; mm2: number }[]
  balance: Balance
}
const r2 = (v: number) => Math.round(v * 100) / 100
const LOOSE_MM3 = 0.5
export const DENS = { pla: 1.24, petgcf: 1.3 } as const
export const FILL: Partial<Record<Role, number>> = { hoja: 0.62, incrustacion: 1, guarda: 0.55, gema: 1, mango: 0.45, menuki: 1, separador: 1, pomo: 0.6, remate: 1 }
export const PARED_MIN = 0.9
export const VOLADIZO_MAX = 60   // mm² de puentes chicos (techos de bolsillos y de alojamientos) que una impresora salva sin soporte

export function ignorarPared(D: Dims) {
  const GH = D.GH, nearGroove = (x: number, y: number) => (GH.grooves ? GH.grooves.d(x, y, 3) < 1.4 : false) || (GH.fullers ? GH.fullers.d(x, y, 6) < (D.hd.acanaladura?.w ?? 0) / 2 + 1.2 : false)
  return {
    hoja: (x: number, y: number, z: number) => x > 9 && (GH.outline.d(x, y, 6) > -3.2 || x > D.L - 40 || nearGroove(x, y)) || Math.abs(z) < 0.7,
    guarda: (x: number, y: number, z: number) => {
      if (D.GPl) return Math.abs(D.GPl.outline(y, z)) < 2.6 || D.GPl.cal(y, z) < 1.6
      const G = D.GB!
      if (Math.abs(z) < 0.5) return true
      let m = 1e9
      for (const a of G.arms) m = Math.min(m, a.poly.d(x, y, 4))
      for (const p of G.placas) m = Math.min(m, p.poly.d(x, y, 4))
      return m > -2.6 && !(x > STD.xG + 1 && x < -1)
    },
    mango: (_x: number, _y: number, z: number) => Math.abs(z) < 0.5,
    pomo: (x: number, y: number, z: number) => Math.abs(z) < 0.5 || (D.GP.plano ? D.GP.plano.d(D.xE - x, y, 4) > -2.6 : false),
  }
}

export function verify(b: Built): Verification {
  const { D, opts } = b, { K } = D, c = K.c, checks: Check[] = [], clearances: Verification['clearances'] = []
  const printed = b.parts.filter((p) => p.print)
  const partsOut = printed.map((p) => {
    const st = meshStats(p.mesh), sz = p.printMm ?? printSize(p)
    return { key: p.key, triangles: st.triangles, closed: st.closed && st.volume > 0, volumeCm3: st.volume / 1000, printMm: sz.map((v) => Math.round(v * 10) / 10) as [number, number, number], fits: fitsBed(sz, opts.maxPieza) }
  })
  const open = partsOut.filter((p) => !p.closed)
  checks.push({ name: 'Mallas cerradas y con volumen', ok: open.length === 0, detail: open.length ? `abiertas: ${open.map((p) => p.key).join(', ')}` : `${partsOut.length} archivos, todas las mallas cerradas` })
  const big = partsOut.filter((p) => !p.fits)
  checks.push({ name: `Caben en una cama de ${opts.maxPieza} mm`, ok: big.length === 0, detail: big.length ? `no caben: ${big.map((p) => `${p.key} ${p.printMm[0]}×${p.printMm[1]}`).join(', ')}` : `la mayor mide ${Math.max(...partsOut.map((p) => Math.max(p.printMm[0], p.printMm[1])))} mm` })
  const loose = b.parts.filter((p) => p.raw && p.dropped > LOOSE_MM3)
  checks.push({ name: 'Ninguna parte quedó suelta al mallar', ok: loose.length === 0, detail: loose.length ? `sueltas: ${loose.map((p) => `${p.key} ${p.dropped.toFixed(1)} mm³`).join(', ')}` : 'cada pieza es un solo cuerpo' })

  const tol = Math.round(0.18 * K.h * 100) / 100, mg = ` · margen de malla ±${tol.toFixed(2)}`
  const clear = (label: string, v: number, want: number) => { clearances.push({ name: label, minMm: r2(v), wantMm: want }); return v }
  const byFam = (f: Fam, roles: Role[]) => b.parts.filter((p) => p.fam === f && roles.includes(p.group) && p.field)
  // campo de cada familia en el mundo (las mitades ya vienen giradas); cada punto mira solo las piezas que lo alcanzan
  const fieldOf = (ps: Part[]) => {
    const items = ps.map((p) => { const Pp = (p.raw ?? p.mesh).positions; let x0 = Infinity, x1 = -Infinity; for (let i = 0; i < Pp.length; i += 3) { x0 = Math.min(x0, Pp[i]); x1 = Math.max(x1, Pp[i]) } return { f: p.field as Fn3, x0: x0 - 12, x1: x1 + 12 } })
    return (x: number, y: number, z: number) => { let m = 1e9; for (const q of items) if (x >= q.x0 && x <= q.x1) m = Math.min(m, q.f(x, y, z)); return m }
  }
  const verts = (ps: Part[], pick: (x: number, y: number, z: number) => boolean, fn: Fn3) => { let m = Infinity; for (const p of ps) m = Math.min(m, minField(p.raw ?? p.mesh, pick, fn)); return m }
  const hoja = byFam('hoja', ['hoja']), guarda = byFam('guarda', ['guarda']), mango = byFam('mango', ['mango']), pomo = byFam('pomo', ['pomo'])
  const fH = fieldOf(hoja), fG = fieldOf(guarda), fM = fieldOf(mango), fP = fieldOf(pomo)
  const { T0, R0, C1, C2, K: KK } = STD

  // ---- conformidad con el estándar (calibres)
  const cH = Math.max(
    verts(hoja, (x) => x < -0.3, (_x, y, z) => -rrect(y, z, T0.hy, T0.hz, T0.r)) * -1,
    verts(hoja, (x) => x >= -0.3 && x < R0.x1 - 0.5, (_x, y, z) => -rrect(y, z, R0.hy, R0.hz, R0.r)) * -1,
    verts(hoja, (x) => x > 0 && x < STD.hojaPasillo.x1, (_x, y) => -(Math.abs(y) - STD.hojaPasillo.y)) * -1,
  )
  checks.push({ name: 'La hoja cumple el estándar NPX-A1', ok: cH <= tol, detail: cH <= tol ? `ricasso de ${2 * R0.hy} × ${2 * R0.hz} mm y espiga de ${2 * T0.hy} × ${2 * T0.hz} × ${-T0.x0} mm exactos; hasta ${STD.hojaPasillo.x1} mm de la guarda, dentro de ±${STD.hojaPasillo.y} mm` : `se sale ${cH.toFixed(2)} mm del calibre` })
  const gFront = verts(guarda, (x) => x > 0.3, (_x, y) => Math.abs(y) - STD.guardaAdelante)
  const gBack = verts(guarda, (x) => x < STD.xG - 0.3, (_x, y) => Math.abs(y) - STD.guardaAtras.y)
  const gSlot = verts(guarda, (x, y, z) => x > STD.xG - 0.5 && x < 0.5 && Math.abs(y) < T0.hy + 3 && Math.abs(z) < T0.hz + 3, espiga)
  // asientos: la cara de adelante tiene que estar llena donde apoya el ricasso, y la de atrás donde apoya el mango
  let seatF = 0, seatB = 0, nF = 0, nB = 0
  for (let y = -R0.hy; y <= R0.hy; y += 1.5) for (let z = -R0.hz; z <= R0.hz; z += 1.2) { if (rrect(y, z, T0.hy + c + 0.6, T0.hz + c + 0.6, 2) < 0) continue; nF++; if (fG(-0.4, y, z) < 0) seatF++ }
  for (let y = -C1.a; y <= C1.a; y += 1.5) for (let z = -C1.b; z <= C1.b; z += 1.2) { if (ellipse(y, z, C1.a, C1.b) > -0.3 || rrect(y, z, T0.hy + c + 0.6, T0.hz + c + 0.6, 2) < 0) continue; nB++; if (fG(STD.xG + 0.4, y, z) < 0) seatB++ }
  const gOk = gFront >= -tol && gBack >= -tol && gSlot >= c - tol && seatF === nF && seatB === nB
  checks.push({ name: 'La guarda cumple el estándar NPX-A1', ok: gOk, detail: `asiento del ricasso ${seatF}/${nF}, del mango ${seatB}/${nB}; espiga con ${gSlot.toFixed(2)} mm (se pide ${c}${mg}); nada en el pasillo de la hoja ni donde va la mano${gFront < -tol || gBack < -tol ? ` — invade ${Math.min(gFront, gBack).toFixed(2)} mm` : ''}` })
  const mFront = verts(mango, (x) => x > STD.xG - 0.6, (_x, y, z) => -ellipse(y, z, C1.a, C1.b))
  const mBack = verts(mango, (x) => x < D.xE + 0.6, (_x, y, z) => -ellipse(y, z, C2.a, C2.b))
  const mEnv = verts(mango, () => true, (_x, y, z) => Math.min(STD.mangoEnv.y - Math.abs(y), STD.mangoEnv.z - Math.abs(z)))
  const mOk = mFront >= -tol && mBack >= -tol && mEnv >= -tol
  checks.push({ name: 'El mango cumple el estándar NPX-A1', ok: mOk, detail: `collares C1 (${2 * C1.a} × ${2 * C1.b}) y C2 (${2 * C2.a} × ${2 * C2.b}) al ras; dentro de ±${STD.mangoEnv.y} × ±${STD.mangoEnv.z} mm${mOk ? '' : ` — se sale ${Math.min(mFront, mBack, mEnv).toFixed(2)} mm`}` })
  const pFront = verts(pomo, (x, y, z) => x > D.xE + 0.3 && !(Math.abs(y) < KK.hy + 0.3 && Math.abs(z) < KK.hz + 0.3), (_x, y) => Math.abs(y) - STD.pomoAdelante.y)
  const pFace = verts(pomo, (x, y, z) => x > D.xE - 0.6 && x <= D.xE + 0.3 && rrect(y, z, KK.hy + 0.5, KK.hz + 0.5, KK.r) > 0 && Math.abs(y) < STD.pomoAdelante.y - 1, (_x, y, z) => -ellipse(y, z, C2.a, C2.b))
  const pOk = pFront >= -tol && pFace >= -tol
  checks.push({ name: 'El pomo cumple el estándar NPX-A1', ok: pOk, detail: `cara C2 al ras y llave de ${2 * KK.hy} × ${2 * KK.hz} mm${pOk ? '' : ` — se sale ${Math.min(pFront, pFace).toFixed(2)} mm`}` })

  // ---- ensamble: estas cuatro piezas, medidas entre sí
  const eG = clear('espiga ↔ guarda', verts(hoja, (x) => x > STD.xG + 0.3 && x < -0.3, fG), c)
  const eM = clear('espiga ↔ mango', verts(hoja, (x) => x < STD.xG - 0.3, fM), c)
  const sep1 = Math.min(verts(hoja, (x) => x > 1.2, fG), verts(guarda, (x) => x > 0.3, fH))
  checks.push({ name: 'La espiga pasa por la guarda y entra en el mango', ok: eG >= c - tol && eM >= c - tol && sep1 >= 0.8, detail: `holgura ${Math.min(eG, eM).toFixed(2)} mm (se pide ${c}${mg}); el ricasso asienta en la cara de la guarda y la hoja no la toca (${sep1 > 50 ? 'lejos' : `${sep1.toFixed(1)} mm`})` })
  const sep2 = Math.min(verts(mango, (x) => x < STD.xG - 1.2, fG), verts(guarda, (x) => x < STD.xG - 0.3, fM))
  checks.push({ name: 'El mango asienta en la guarda', ok: sep2 >= 0.8, detail: `cara contra cara en x = ${STD.xG}; fuera de ella, ${sep2 > 50 ? 'nada se toca' : `${sep2.toFixed(1)} mm entre las dos`}` })
  const kP = clear('llave del pomo ↔ mango', verts(pomo, (x) => x > D.xE + 0.3, fM), c)
  const sep3 = verts(pomo, (x) => x < D.xE - 1.2, fM)
  checks.push({ name: 'La llave del pomo entra en el mango', ok: kP >= c - tol && sep3 >= 0.8, detail: `holgura ${kP.toFixed(2)} mm (se pide ${c}${mg}); fija el giro del pomo` })
  // varillas: la M5 por su paso (espiga, mango, pomo) y la de carbono por su canal
  let rodM5 = Infinity
  for (let x = D.varillaX[0] + 0.5; x <= D.varillaX[1] - 0.5; x += 1.5) for (let a = 0; a < 8; a++) {
    const y = STD.M5.r * Math.cos((a * Math.PI) / 4), z = STD.M5.r * Math.sin((a * Math.PI) / 4)
    if (x > STD.nutT[0] - 0.5 && x < STD.nutT[1] + 0.5) continue                  // dentro de la tuerca
    if (x < D.GP.xTuerca + 0.5 && x > D.GP.xTuerca - 6) continue                   // dentro de la tuerca del pomo
    rodM5 = Math.min(rodM5, fH(x, y, z), fM(x, y, z), fP(x, y, z))
  }
  clear('varilla M5', rodM5, K.cF)
  let rodC = Infinity
  const GH = D.GH
  for (const q of GH.rods) {
    const [ax, ay] = q.A, [bx, by] = q.B, Lr = Math.hypot(bx - ax, by - ay)
    for (let s = 0.5; s < Lr - 0.5; s += 1.5) for (let a = 0; a < 8; a++) {
      const x = ax + ((bx - ax) * s) / Lr, y = ay + ((by - ay) * s) / Lr - q.r * Math.cos((a * Math.PI) / 4) * ((bx - ax) / Lr), z = q.r * Math.sin((a * Math.PI) / 4)
      rodC = Math.min(rodC, fH(x, y, z))
    }
  }
  clear('varillas de carbono', rodC, c)
  const cob = Math.round((100 * GH.rodFin) / D.L), largoC = GH.rods.map((q) => `Ø${2 * q.r} × ${Math.round(Math.hypot(q.B[0] - q.A[0], q.B[1] - q.A[1]))}`).join(' + ')
  checks.push({ name: 'Las varillas pasan libres', ok: rodM5 >= K.cF - tol && rodC >= c - tol && GH.rodOk, detail: `M5 × ${Math.round(D.varillaX[1] - D.varillaX[0])} mm con ${rodM5.toFixed(2)} mm de luz; carbono ${largoC} mm${GH.rodOk ? '' : ' (no encontró lugar)'}, hasta el ${cob} % de la hoja, con ${rodC.toFixed(2)} mm` })
  // remate: dentro de su envolvente, y el pomo deja libre la envolvente (así cualquier remate va con cualquier pomo)
  const env = envolventeRemate(D.GP.xRemate), remate = b.parts.filter((p) => p.group === 'remate')
  const rIn = verts(remate, (x) => x < D.GP.xRemate - 0.3, (x, y, z) => -env(x, y, z))
  const pOut = verts(pomo, (x) => x < D.GP.xRemate - 0.3, env)
  checks.push({ name: 'Remate y pomo respetan la envolvente del remate', ok: rIn >= -tol && pOut >= REMATE_ENV.aire - tol, detail: `el remate ${D.rd.nombre.toLowerCase()} queda dentro (${rIn >= -tol ? 'ok' : `se sale ${(-rIn).toFixed(2)} mm`}); el pomo deja ${pOut > 50 ? 'todo' : `${pOut.toFixed(2)} mm de`} aire alrededor (se pide ${REMATE_ENV.aire}${mg})` })
  // lastre: las arandelas y el separador entran en la cámara del mango
  const LS = D.lastre
  if (LS && LS.n > 0) {
    let lw = Infinity
    const A = STD.lastre.arandela
    for (let x = LS.xa + 0.2; x <= LS.xa + LS.n * A.e - 0.2; x += 1) for (let a = 0; a < 12; a++) lw = Math.min(lw, fM(x, A.r * Math.cos((a * Math.PI) / 6), A.r * Math.sin((a * Math.PI) / 6)))
    const sep = b.parts.filter((p) => p.group === 'separador'), ls = verts(sep, () => true, fM)
    clear('lastre ↔ cámara del mango', Math.min(lw, ls), c)
    checks.push({ name: 'El lastre entra en su cámara', ok: Math.min(lw, ls) >= c - tol && LS.n <= LS.cap, detail: `${LS.n} arandelas M5 (${LS.gramos} g) al fondo y un separador de ${LS.sepMm.toFixed(0)} mm${LS.piezas > 1 ? ` en ${LS.piezas} piezas` : ''}; holgura ${Math.min(lw, ls).toFixed(2)} mm (se pide ${c}${mg})` })
  }
  // a presión: remate, gemas, ornamentos, incrustaciones
  const host: Record<string, Fn3> = { remate: fP, gema: fG, menuki: fM, incrustacion: fH }
  let pr = Infinity
  const press = b.parts.filter((p) => ['remate', 'gema', 'menuki', 'incrustacion'].includes(p.group))
  for (const p of press) pr = Math.min(pr, minField(p.raw ?? p.mesh, () => true, host[p.group]))
  if (press.length) { clear('piezas a presión ↔ su alojamiento', pr, K.cP); checks.push({ name: 'Las piezas de color entran a presión', ok: pr >= K.cP - tol - 0.02, detail: `${press.filter((p) => p.print).reduce((s, p) => s + (p.print?.count ?? 0), 0)} piezas (remate${press.some((p) => p.group === 'gema') ? ', gemas' : ''}${press.some((p) => p.group === 'menuki') ? ', ornamentos' : ''}${press.some((p) => p.group === 'incrustacion') ? ', incrustaciones' : ''}); holgura ${pr.toFixed(2)} mm (se pide ${K.cP}${mg})` }) }
  // colas de milano de la hoja
  let dv = Infinity, nj = 0
  for (const s of ['A', 'B'] as const) {
    const bb = s === 'A' ? D.TR.bA : D.TR.bB
    for (let k = 0; k < bb.length - 2; k++) {
      const j = bb[k + 1], pa = b.parts.find((p) => p.key === `hoja-${s}${k + 1}`), pb = b.parts.find((p) => p.key === `hoja-${s}${k + 2}`)
      if (!pa?.raw || !pb?.field) continue
      nj++
      dv = Math.min(dv, minField(pa.raw, (x, _y, z) => x > j + 0.3 && x < j + D.TR.Dd + 0.3 && Math.abs(z) > 0.05 && Math.abs(z) < D.GH.T - 0.05, pb.field))
    }
  }
  if (nj) { clear('cola de milano ↔ mortaja', dv, c); checks.push({ name: 'Las colas de milano entran en sus mortajas', ok: dv >= c - tol, detail: `holgura ${dv.toFixed(2)} mm (se pide ${c}${mg}); ${D.TR.bA.length - 1} tramos por lámina, uniones desfasadas` }) }

  // ---- paredes finas y voladizos
  const paredes: Verification['paredes'] = [], ign = ignorarPared(D), samp = opts.quality === 'exportar' ? 900 : 320
  for (const p of printed) {
    if (!p.raw || !p.field || !['hoja', 'guarda', 'mango', 'pomo'].includes(p.group)) continue
    const r = paredMinima(p.raw, p.field, { muestras: samp, limite: PARED_MIN, ignorar: ign[p.group as 'hoja' | 'guarda' | 'mango' | 'pomo'] })
    paredes.push({ key: p.key, minMm: r2(r.minMm) })
  }
  const pmin = paredes.reduce((m, p) => Math.min(m, p.minMm), Infinity), pworst = paredes.find((p) => p.minMm === pmin)
  checks.push({ name: `Ninguna pared de menos de ${PARED_MIN} mm`, ok: pmin >= PARED_MIN - tol, detail: `pared más fina ${pmin.toFixed(2)} mm (${pworst?.key ?? '—'}); por rayos entre caras opuestas, sin filos, puntas ni bordes` })
  const voladizos = printed.map((p) => ({ key: p.key, mm2: Math.round(voladizo(p.mesh, p.rot, p.field)) }))
  const vmax = voladizos.reduce((m, v) => (v.mm2 > m.mm2 ? v : m), { key: '—', mm2: 0 })
  checks.push({ name: 'Se imprime sin soportes', ok: vmax.mm2 <= VOLADIZO_MAX, detail: `en su posición de impresión, la mayor superficie colgando a más de 45° es de ${vmax.mm2} mm² (${vmax.key}); se aceptan hasta ${VOLADIZO_MAX} mm² de puentes chicos` })
  const tipT = 2 * D.GH.Hs(D.L - 3, D.GH.P[1])
  checks.push({ name: 'Filo y punta romos (pieza de exhibición)', ok: tipT >= 1.0, detail: `filo de 1 mm de espesor; la punta, ${tipT.toFixed(1)} mm a 3 mm del extremo` })

  // ---- balance: desde la cara de adelante de la guarda; la mano, 45 mm dentro del mango
  const dens = DENS[opts.material], S = cero()
  for (const p of b.parts) if (p.raw || p.print) { const k = (dens / 1000) * (FILL[p.group] ?? 1) * (p.group === 'separador' ? p.print?.count ?? 1 : 1); if (p.fam && FILL[p.group] !== undefined) sumaMalla(S, momentosMalla(p.mesh), k) }
  sumaHerrajes(S, D.varillaX, D.GP.xTuerca, GH.rods)
  const sin = S.mx / S.m
  if (LS && LS.n > 0) sumaBarra(S, LS.n * STD.lastre.arandela.g, LS.xa, LS.xa + LS.n * STD.lastre.arandela.e)
  const xb = S.mx / S.m, din = dinamica(S, STD.xG - 45, 0, D.L)
  const nota = xb < 40 ? 'cargada hacia la mano: rápida de mover, la punta se siente liviana' : xb < 140 ? 'en el rango de una espada bien balanceada' : 'cargada hacia la punta: golpea con peso, se siente lenta'
  const balance: Balance = { masaG: Math.round(S.m), puntoMm: Math.round(xb), nota, dinamica: din, lastre: LS, sinLastreMm: Math.round(sin) }
  const conL = LS && LS.n > 0 ? ` Sin lastre quedaría a ${Math.round(sin)} mm; con ${LS.n} arandelas en la cámara del mango (${LS.gramos} g) baja a ${Math.round(xb)} mm.` : LS && sin > LASTRE.umbral ? ' La cámara del mango no alcanza a traerlo más atrás.' : ''
  checks.push({ name: 'Balance', ok: true, detail: `${balance.masaG} g (estimado); el punto de balance queda a ${balance.puntoMm} mm de la guarda: ${nota}.${conL}` })
  return { checks, ok: checks.every((x) => x.ok), resolutionMm: K.h, definitive: opts.quality === 'exportar', parts: partsOut, clearances, paredes, voladizos, balance }
}

// ---------------------------------------------------------------------------------
// Parámetros de fabricación (JSON)

export const ACABADOS = {
  acero: { nombre: 'acero', hoja: '#b9c0ca', guarda: '#3d424b', mango: '#16181c', pomo: '#8d939c' },
  negro: { nombre: 'negro', hoja: '#3b4049', guarda: '#1c1e23', mango: '#0d0e10', pomo: '#2a2d33' },
  oro: { nombre: 'oro', hoja: '#c4c9d1', guarda: '#b58a35', mango: '#1a1410', pomo: '#b58a35' },
  hueso: { nombre: 'hueso', hoja: '#d9d4c7', guarda: '#6e6558', mango: '#2b241c', pomo: '#e6dfcf' },
} as const
export const ACENTOS = {
  violeta: { nombre: 'violeta', color: '#b46bff' }, rojo: { nombre: 'rojo', color: '#ff3b4a' }, cian: { nombre: 'cian', color: '#3fe0ff' }, oro: { nombre: 'oro', color: '#e8b64c' }, verde: { nombre: 'verde', color: '#5cf2a0' },
} as const

export function paramsJson(b: Built, v: Verification | null) {
  const { D, opts } = b, printed = b.parts.filter((p) => p.print)
  const GH = D.GH, LS = D.lastre
  const pins = (D.GB ? 2 : 0) + 2 + (D.GP.pinPts.length ? 2 : 0)
  const carbono = GH.rods.map((q) => `Ø${2 * q.r} × ${Math.round(Math.hypot(q.B[0] - q.A[0], q.B[1] - q.A[1]))} mm`)
  return {
    proyecto: `NeoProxy · Arsenal · Armería — espada ${D.codigo}`,
    estandar: STD.codigo,
    generador: { url: `https://neoproxy.art/arsenal/armeria#${D.codigo}`, version: '2.0', huella: huella({ ...opts, cal: opts.cal ?? null }), fecha: new Date().toISOString().slice(0, 10) },
    aviso: 'Pieza de exhibición: filo y punta romos. No es un arma.',
    origenDeLosDatos: ORIGEN,
    piezasElegidas: {
      hoja: { codigo: `H${pad2(D.hd.id)}`, nombre: D.hd.nombre, lema: D.hd.lema },
      guarda: { codigo: `G${pad2(D.gd.id)}`, nombre: D.gd.nombre, lema: D.gd.lema },
      mango: { codigo: `M${pad2(D.md.id)}`, nombre: D.md.nombre, lema: D.md.lema },
      pomo: { codigo: `P${pad2(D.pd.id)}`, nombre: D.pd.nombre, lema: D.pd.lema },
      remate: { codigo: `R${pad2(D.rd.id)}`, nombre: D.rd.nombre, lema: D.rd.lema },
    },
    medidas: { largoTotalMm: D.total, hojaMm: D.L, mangoMm: D.md.Lg, espesorHojaMm: 2 * GH.T, resolucionMm: D.K.h },
    estandarDeAcople: {
      ricassoMm: [2 * STD.R0.hy, 2 * STD.R0.hz, STD.R0.x1], espigaMm: [2 * STD.T0.hy, 2 * STD.T0.hz, -STD.T0.x0], bujeGuardaMm: -STD.xG,
      collarC1Mm: [2 * STD.C1.a, 2 * STD.C1.b], collarC2Mm: [2 * STD.C2.a, 2 * STD.C2.b], llaveMm: [2 * STD.K.hy, 2 * STD.K.hz, STD.K.d], varilla: 'M5', remateMm: 2 * STD.remate.r,
      envolventeRemateMm: { radio: REMATE_ENV.r, aire: REMATE_ENV.aire }, camaraLastreMm: { diametro: 2 * STD.lastre.r, hastaX: STD.lastre.x1 },
    },
    lastre: LS ? { arandelas: LS.n, gramos: LS.gramos, separadorMm: Math.round(LS.sepMm * 10) / 10, separadorPiezas: LS.piezas, capacidad: LS.cap, balanceSinLastreMm: LS.puntoSin, balanceConLastreMm: LS.puntoCon, regla: `si el balance pasa de ${LASTRE.umbral} mm se agregan arandelas hasta ${LASTRE.objetivo} mm` } : null,
    varillasDeCarbono: GH.rods.map((q) => ({ diametroMm: 2 * q.r, desde: q.A.map(Math.round), hasta: q.B.map(Math.round) })),
    holguras: { deslizaMm: D.K.c, presionMm: D.K.cP, pasoMm: D.K.cF, fuente: D.K.hol.fuente, donde: { desliza: 'espiga, llave, colas de milano, varilla de carbono', presion: 'remate, gemas, ornamentos, incrustaciones', paso: 'varilla M5, pasadores' } },
    laminas: { tramosPorLamina: D.TR.bA.length - 1, uniones: { A: D.TR.bA.slice(1, -1).map(Math.round), B: D.TR.bB.slice(1, -1).map(Math.round) } },
    piezas: printed.map((p) => ({ archivo: p.print?.file, copias: p.print?.count, nombre: p.name, familia: p.fam, nota: p.note })),
    herrajes: [
      `varilla roscada M5 × ${Math.round(D.varillaX[1] - D.varillaX[0])} mm (de la tuerca de la espiga a la del pomo)`,
      '2 tuercas M5 (una cautiva en la espiga, otra en el pomo) y 1 arandela M5',
      `${GH.rods.length > 1 ? `${GH.rods.length} varillas de carbono` : 'varilla de carbono'}: ${carbono.join(' + ')} (dentro de la hoja)`,
      ...(LS && LS.n > 0 ? [`${LS.n} arandelas M5 DIN 125 (Ø10 × 1 mm, ${LS.gramos} g en total) para el lastre`] : []),
      `${pins} trozos de filamento de 1,75 mm × 7,5 mm (pasadores de las mitades)`,
      'pegamento (cianoacrilato o epoxi) para las mitades de la hoja, el mango y el pomo',
    ],
    armado: [
      'Hoja: pegar cada tramo A con su B (las uniones quedan desfasadas), con la varilla de carbono en su canal y la tuerca M5 en su alojamiento de la espiga.',
      'Piezas de color: incrustaciones, gemas y ornamentos entran a presión (una gota de pegamento si quedan flojas).',
      'Enroscar la varilla M5 en la tuerca de la espiga.',
      'Guarda: calzarla por la espiga hasta que el ricasso apoye en su cara (las de barra se pegan antes con sus dos pasadores).',
      'Mango: pegar las mitades con sus pasadores y calzarlo sobre la espiga hasta la guarda.',
      ...(LS && LS.n > 0 ? [`Lastre: por la cara de atrás del mango, meter primero el separador (${LS.piezas > 1 ? `las ${LS.piezas} piezas` : 'empuja hasta el fondo'}) y después las ${LS.n} arandelas; quedan al fondo, contra la llave del pomo.`] : []),
      'Pomo: pegar las mitades, calzar la llave en el mango, poner la arandela y la tuerca desde atrás y ajustar con una llave de tubo de 8 mm.',
      'Remate: a presión en el agujero del pomo. Para cambiar una pieza: sacar el remate, aflojar la tuerca y desarmar.',
    ],
    laminador: { capaMm: 0.2, boquillaMm: 0.4, supuesto: 'las masas suponen estas fracciones sólidas', fraccionSolida: FILL, receta: '3 perímetros y giroide del 20 % (hoja: 4 perímetros); piezas de color macizas; sin soportes' },
    filamento: v ? filamento(printed.map((p) => ({ group: p.group, print: p.print, volumeCm3: v.parts.find((q) => q.key === p.key)?.volumeCm3 ?? 0 })), DENS[opts.material], FILL as Record<string, number>) : null,
    balance: v?.balance ?? null,
    verificacion: v ? { ok: v.ok, resolucionMm: v.resolutionMm, comprobaciones: v.checks, holguras: v.clearances, paredes: v.paredes, voladizos: v.voladizos, piezas: v.parts } : null,
  }
}

export type { GeomHoja, Tramos, GeomBarra, GeomPlato, GeomMango, GeomPomo, Ctx }
