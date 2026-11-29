// ARSENAL · ARMERÍA — prueba de todo el catálogo (corre en Node, ~5 min).
//   npx tsx scripts/arsenal/check-armeria-catalogo.ts
//
// 1. Cada una de las 120 piezas por separado: malla cerrada, un solo cuerpo, conforme al estándar NPX-A1,
//    sin voladizos (se imprime sin soportes) y sin paredes finas.
// 2. Las 3600 parejas que se tocan en una espada (30 × 30 hoja–guarda, hoja–mango, guarda–mango y
//    mango–pomo), medidas sobre sus mallas. Como solo se tocan esas parejas, si las 3600 encajan, encajan
//    las 810 000 espadas posibles.
import { dcMesh, dcLog, type Fn3 } from '../../lib/arsenal/dc'
import { mirrorZ, minField, type Mesh } from '../../lib/arsenal/mesh'
import { meshStats } from '../../lib/antesis/check'
import { paredMinima } from '../../lib/arsenal/pared'
import { rrect, ellipse } from '../../lib/arsenal/armeria/forma'
import { STD, ctxDe, espiga } from '../../lib/arsenal/armeria/estandar'
import { HOJAS } from '../../lib/arsenal/armeria/catalogo-hojas'
import { GUARDAS } from '../../lib/arsenal/armeria/catalogo-guardas'
import { MANGOS } from '../../lib/arsenal/armeria/catalogo-mangos'
import { POMOS } from '../../lib/arsenal/armeria/catalogo-pomos'
import { geomHoja, campoHoja } from '../../lib/arsenal/armeria/hojas'
import { geomBarra, campoBarra, geomPlato, campoPlato } from '../../lib/arsenal/armeria/guardas'
import { geomMango, campoMango } from '../../lib/arsenal/armeria/mangos'
import { geomPomo, campoPomo, campoRemate, ALTO_REMATE } from '../../lib/arsenal/armeria/pomos'
import { voladizo, VOLADIZO_MAX, PARED_MIN, ROT_FRENTE } from '../../lib/arsenal/armeria/build'

const K = ctxDe('pla', null, false), h = K.h, c = K.c, tol = Math.round(0.18 * h * 100) / 100
const solo = process.argv.slice(2)
type P = { id: number; f: Fn3; A: Mesh; V: Mesh[]; nombre: string }
const fallas: string[] = []
const nota = (s: string) => { fallas.push(s); console.log('  FALLA ' + s) }
const both = (A: Mesh) => [A, mirrorZ(A)]
const abs = (f: Fn3): Fn3 => (x, y, z) => f(x, y, Math.abs(z))
const vmin = (ms: Mesh[], pick: (x: number, y: number, z: number) => boolean, fn: Fn3) => { let m = Infinity; for (const q of ms) m = Math.min(m, minField(q, pick, fn)); return m }
function calidad(tag: string, A: Mesh, f: Fn3, rot: number[][] | null, ignorar?: (x: number, y: number, z: number) => boolean) {
  const st = meshStats(A)
  if (!st.closed || st.volume <= 0) nota(`${tag}: malla abierta`)
  if (dcLog.dropped > 0.5) nota(`${tag}: ${dcLog.dropped.toFixed(1)} mm³ sueltos`)
  const v = voladizo(A, rot, f); if (v > VOLADIZO_MAX) nota(`${tag}: voladizo de ${v.toFixed(0)} mm²`)
  const w = paredMinima(A, f, { muestras: 500, limite: PARED_MIN, ignorar }); if (w.minMm < PARED_MIN - tol) nota(`${tag}: pared de ${w.minMm.toFixed(2)} mm en ${w.at?.map((q) => q.toFixed(1)).join(',')}`)
  return { v, w: w.minMm }
}
const t0 = Date.now()
const want = (fam: string) => !solo.length || solo.includes(fam)

// ---- hojas: la hoja entera (sin tramos) para la calidad; la zona de la guarda y el mango para las parejas
const H: P[] = []
for (const d of HOJAS) {
  const G = geomHoja(d), f = campoHoja(G, null, K, 'A', 0, false)
  dcLog.dropped = 0
  const A = dcMesh(f, [STD.T0.x0 - 2, G.yMin - 2, -2.5 * h], [G.L + 2, G.yMax + 2, G.alto + 1], h)
  if (want('hojas')) {
    const q = calidad(`H${d.id}`, A, f, null, (x, y, z) => x > 9 && (G.outline.d(x, y, 6) > -3.2 || x > G.L - 40 || (G.grooves ? G.grooves.d(x, y, 3) < 1.4 : false) || (G.fullers ? G.fullers.d(x, y, 6) < (d.acanaladura?.w ?? 0) / 2 + 1.2 : false)) || Math.abs(z) < 0.7)
    // conformidad: espiga, ricasso y pasillo
    const V = both(A)
    const out = Math.max(
      -vmin(V, (x) => x < -0.3, (_x, y, z) => -rrect(y, z, STD.T0.hy, STD.T0.hz, STD.T0.r)),
      -vmin(V, (x) => x >= -0.3 && x < STD.R0.x1 - 0.5, (_x, y, z) => -rrect(y, z, STD.R0.hy, STD.R0.hz, STD.R0.r)),
      -vmin(V, (x) => x > 0 && x < STD.hojaPasillo.x1, (_x, y) => STD.hojaPasillo.y - Math.abs(y)))
    if (out > tol) nota(`H${d.id}: se sale ${out.toFixed(2)} mm del estándar`)
    if (!G.rodOk) nota(`H${d.id}: sin lugar para la varilla de carbono`)
    console.log(`H${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(12)} voladizo ${q.v.toFixed(0)} mm² · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)} · carbono Ø${2 * G.rodR} hasta ${Math.round(G.rodB[0])}`)
  }
  // para las parejas, solo lo que está cerca de la guarda y del mango
  const Vi = both(A).map((m) => { const keep: number[] = []; for (let i = 0; i < m.positions.length; i += 3) if (m.positions[i] < 70) keep.push(m.positions[i], m.positions[i + 1], m.positions[i + 2]); return { positions: Float32Array.from(keep), indices: new Uint32Array(0) } })
  H.push({ id: d.id, f: abs(f), A, V: Vi, nombre: d.nombre })
}
console.log(`hojas listas en ${((Date.now() - t0) / 1000).toFixed(0)} s`)

// ---- guardas
const Gs: P[] = []
for (const d of GUARDAS) {
  dcLog.dropped = 0
  let f: Fn3, A: Mesh, V: Mesh[], rot: number[][] | null
  if (d.tipo === 'barra') { const G = geomBarra(d), fa = campoBarra(G, K), b = G.box; A = dcMesh(fa, [b.x0, b.y0, -2.5 * h], [b.x1, b.y1, b.zt], h); f = abs(fa); V = both(A); rot = null }
  else { const G = geomPlato(d), r = G.box.y; f = campoPlato(G, K); A = dcMesh(f, [STD.xG - 1.5, -r - 2, -r - 2], [1.5, r + 2, r + 2], h); V = [A]; rot = ROT_FRENTE }
  if (want('guardas')) {
    const q = calidad(`G${d.id}`, A, f, rot)
    const front = vmin(V, (x) => x > 0.3, (_x, y) => Math.abs(y) - STD.guardaAdelante)
    const back = vmin(V, (x) => x < STD.xG - 0.3, (_x, y) => Math.abs(y) - STD.guardaAtras.y)
    const reach = vmin(V, () => true, (x) => x - STD.guardaAtras.xMin)
    const slot = vmin(V, (x, y, z) => x > STD.xG - 0.5 && x < 0.5 && Math.abs(y) < STD.T0.hy + 3 && Math.abs(z) < STD.T0.hz + 3, espiga)
    let sf = 0, nf = 0, sb = 0, nb = 0
    for (let y = -STD.R0.hy; y <= STD.R0.hy; y += 1.5) for (let z = -STD.R0.hz; z <= STD.R0.hz; z += 1.2) { if (rrect(y, z, STD.T0.hy + c + 0.6, STD.T0.hz + c + 0.6, 2) < 0) continue; nf++; if (f(-0.4, y, z) < 0) sf++ }
    for (let y = -STD.C1.a; y <= STD.C1.a; y += 1.5) for (let z = -STD.C1.b; z <= STD.C1.b; z += 1.2) { if (ellipse(y, z, STD.C1.a, STD.C1.b) > -0.3 || rrect(y, z, STD.T0.hy + c + 0.6, STD.T0.hz + c + 0.6, 2) < 0) continue; nb++; if (f(STD.xG + 0.4, y, z) < 0) sb++ }
    if (front < -tol || back < -tol || reach < -tol) nota(`G${d.id}: invade el pasillo (${Math.min(front, back, reach).toFixed(2)} mm)`)
    if (slot < c - tol) nota(`G${d.id}: ranura de la espiga con ${slot.toFixed(2)} mm`)
    if (sf < nf || sb < nb) nota(`G${d.id}: asientos incompletos (${sf}/${nf}, ${sb}/${nb})`)
    console.log(`G${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(12)} voladizo ${q.v.toFixed(0)} mm² · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)}`)
  }
  Gs.push({ id: d.id, f, A, V, nombre: d.nombre })
}

// ---- mangos
const Ms: (P & { xE: number })[] = []
for (const d of MANGOS) {
  dcLog.dropped = 0
  const G = geomMango(d), fa = campoMango(G, K), A = dcMesh(fa, [G.xE - 1, -G.yMax - 1, -2.5 * h], [G.xF + 1, G.yMax + 1, G.zMax + 1], h), f = abs(fa), V = both(A)
  if (want('mangos')) {
    const q = calidad(`M${d.id}`, A, fa, null, (_x, _y, z) => Math.abs(z) < 0.5)
    const fr = vmin(V, (x) => x > STD.xG - 0.6, (_x, y, z) => -ellipse(y, z, STD.C1.a, STD.C1.b)), bk = vmin(V, (x) => x < G.xE + 0.6, (_x, y, z) => -ellipse(y, z, STD.C2.a, STD.C2.b))
    const env = vmin(V, () => true, (_x, y, z) => Math.min(STD.mangoEnv.y - Math.abs(y), STD.mangoEnv.z - Math.abs(z)))
    if (Math.min(fr, bk, env) < -tol) nota(`M${d.id}: se sale ${Math.min(fr, bk, env).toFixed(2)} mm del estándar`)
    console.log(`M${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(13)} voladizo ${q.v.toFixed(0)} mm² · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)}`)
  }
  Ms.push({ id: d.id, f, A, V, nombre: d.nombre, xE: G.xE })
}

// ---- pomos (con su remate), en una posición de referencia; para cada mango se trasladan
const X0 = -150
const Ps: (P & { d: typeof POMOS[number] })[] = []
for (const d of POMOS) {
  dcLog.dropped = 0
  const G = geomPomo(d, X0), fa = campoPomo(G, K), A = dcMesh(fa, [G.xRemate - 24, -48, -2.5 * h], [X0 + STD.pomoAdelante.x + 1, 48, 27], h), f = abs(fa), V = both(A)
  if (want('pomos')) {
    const q = calidad(`P${d.id}`, A, fa, null, (x, y, z) => Math.abs(z) < 0.5 || (G.plano ? G.plano.d(X0 - x, y, 4) > -2.6 : false))
    dcLog.dropped = 0
    const fr = campoRemate(d.remate, G.xRemate, K), R = dcMesh(fr, [G.xRemate - ALTO_REMATE[d.remate] - 1, -14, -14], [G.xRemate + STD.remate.cs + STD.remate.plug + 1, 14, 14], h * 0.6)
    const qr = calidad(`P${d.id}·remate`, R, fr, ROT_FRENTE)
    const pr = minField(R, () => true, f)
    if (pr < K.cP - tol - 0.02) nota(`P${d.id}: el remate no entra (${pr.toFixed(2)} mm)`)
    const fw = vmin(V, (x, y, z) => x > X0 + 0.3 && !(Math.abs(y) < STD.K.hy + 0.3 && Math.abs(z) < STD.K.hz + 0.3), (_x, y) => Math.abs(y) - STD.pomoAdelante.y)
    const face = vmin(V, (x, y, z) => x > X0 - 0.6 && x <= X0 + 0.3 && rrect(y, z, STD.K.hy + 0.5, STD.K.hz + 0.5, STD.K.r) > 0 && Math.abs(y) < STD.pomoAdelante.y - 1, (_x, y, z) => -ellipse(y, z, STD.C2.a, STD.C2.b))
    if (Math.min(fw, face) < -tol) nota(`P${d.id}: se sale ${Math.min(fw, face).toFixed(2)} mm del estándar`)
    console.log(`P${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(12)} voladizo ${q.v.toFixed(0)} mm² (remate ${qr.v.toFixed(0)}) · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)} · remate ${pr.toFixed(2)} mm`)
  }
  Ps.push({ id: d.id, f, A, V, nombre: d.nombre, d })
}
console.log(`piezas listas en ${((Date.now() - t0) / 1000).toFixed(0)} s`)

// ---- parejas
const tr = (ms: Mesh[], dx: number) => ms.map((m) => { const P2 = Float32Array.from(m.positions); for (let i = 0; i < P2.length; i += 3) P2[i] += dx; return { positions: P2, indices: m.indices } })
let n = 0
const peor = { hg: Infinity, hm: Infinity, gm: Infinity, mp: Infinity }
for (const b of H) for (const g of Gs) {
  n++
  const e = vmin(b.V, (x) => x > STD.xG + 0.3 && x < -0.3, g.f), s1 = vmin(b.V, (x) => x > 1.2, g.f), s2 = vmin(g.V, (x) => x > 0.3, b.f)
  peor.hg = Math.min(peor.hg, e)
  if (e < c - tol || Math.min(s1, s2) < 0.8) nota(`H${b.id}×G${g.id}: espiga ${e.toFixed(2)}, separación ${Math.min(s1, s2).toFixed(2)}`)
}
for (const b of H) for (const m of Ms) {
  n++
  const e = Math.min(vmin(b.V, (x) => x < STD.xG - 0.3, m.f), vmin(m.V, (x, y, z) => x > STD.T0.x0 - 2 && Math.abs(y) < STD.T0.hy + 3 && Math.abs(z) < STD.T0.hz + 3, b.f))
  peor.hm = Math.min(peor.hm, e)
  if (e < c - tol) nota(`H${b.id}×M${m.id}: espiga en el mango ${e.toFixed(2)}`)
}
for (const g of Gs) for (const m of Ms) {
  n++
  const s = Math.min(vmin(m.V, (x) => x < STD.xG - 1.2, g.f), vmin(g.V, (x) => x < STD.xG - 0.3, m.f))
  peor.gm = Math.min(peor.gm, s)
  if (s < 0.8) nota(`G${g.id}×M${m.id}: se tocan fuera del asiento (${s.toFixed(2)})`)
}
for (const m of Ms) for (const p of Ps) {
  n++
  const dx = m.xE - X0, V = tr(p.V, dx), fp: Fn3 = (x, y, z) => p.f(x - dx, y, z)
  const k = Math.min(vmin(V, (x) => x > m.xE + 0.3, m.f), vmin(m.V, (x, y, z) => x > m.xE + 0.3 && x < m.xE + STD.K.d + 1 && Math.abs(y) < STD.K.hy + 1 && Math.abs(z) < STD.K.hz + 1, fp))
  const s = vmin(V, (x) => x < m.xE - 1.2, m.f)
  peor.mp = Math.min(peor.mp, k)
  if (k < c - tol || s < 0.8) nota(`M${m.id}×P${p.id}: llave ${k.toFixed(2)}, separación ${s.toFixed(2)}`)
}
console.log(`\n${n} parejas en ${((Date.now() - t0) / 1000).toFixed(0)} s · holgura mínima: espiga–guarda ${peor.hg.toFixed(2)}, espiga–mango ${peor.hm.toFixed(2)}, guarda–mango ${peor.gm.toFixed(2)} (separación), llave–mango ${peor.mp.toFixed(2)} · se pide ${c} ± ${tol}`)
console.log(fallas.length ? `${fallas.length} FALLAS` : 'TODO ENCAJA: las 120 piezas cumplen el estándar y las 3600 parejas que se tocan encajan')
process.exit(fallas.length ? 1 : 0)
