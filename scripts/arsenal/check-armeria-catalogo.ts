// ARSENAL · ARMERÍA — prueba de todo el catálogo (corre en Node, ~10 min).
//   npx tsx scripts/arsenal/check-armeria-catalogo.ts              todo
//   npx tsx scripts/arsenal/check-armeria-catalogo.ts hojas        solo una familia (hojas|guardas|mangos|pomos|remates)
//   npx tsx scripts/arsenal/check-armeria-catalogo.ts masas        además reescribe lib/arsenal/armeria/masas.json
//   npx tsx scripts/arsenal/check-armeria-catalogo.ts desde=31     solo las piezas desde ese número (y sus parejas)
//
// 1. Cada pieza por separado: malla cerrada, un solo cuerpo, conforme al estándar NPX-A1, sin voladizos
//    (se imprime sin soportes) y sin paredes finas. Los mangos, además, con la cámara de lastre libre; los
//    pomos dejando libre la envolvente del remate, y los remates dentro de ella.
// 2. Las parejas que se tocan en una espada (hoja–guarda, hoja–mango, guarda–mango, mango–pomo y
//    pomo–remate), medidas sobre sus mallas. Como solo se tocan esas parejas, si todas encajan, encajan
//    todas las espadas posibles.
// 3. La tabla de masas (balance instantáneo de la app) contra las mallas: si una pieza cambió, avisa.
import { writeFileSync } from 'node:fs'
import { dcMesh, dcLog, type Fn3 } from '../../lib/arsenal/dc'
import { momentosMalla } from '../../lib/arsenal/dinamica'
import { mirrorZ, minField, type Mesh } from '../../lib/arsenal/mesh'
import { meshStats } from '../../lib/antesis/check'
import { paredMinima } from '../../lib/arsenal/pared'
import { rrect, ellipse } from '../../lib/arsenal/armeria/forma'
import { STD, ctxDe, espiga } from '../../lib/arsenal/armeria/estandar'
import { HOJAS } from '../../lib/arsenal/armeria/catalogo-hojas'
import { GUARDAS } from '../../lib/arsenal/armeria/catalogo-guardas'
import { MANGOS } from '../../lib/arsenal/armeria/catalogo-mangos'
import { POMOS } from '../../lib/arsenal/armeria/catalogo-pomos'
import { REMATES } from '../../lib/arsenal/armeria/catalogo-remates'
import { geomHoja, campoHoja } from '../../lib/arsenal/armeria/hojas'
import { geomBarra, campoBarra, geomPlato, campoPlato } from '../../lib/arsenal/armeria/guardas'
import { geomMango, campoMango } from '../../lib/arsenal/armeria/mangos'
import { geomPomo, campoPomo, campoRemate, envolventeRemate, ALTO_REMATE, REMATE_ENV } from '../../lib/arsenal/armeria/pomos'
import { voladizo, VOLADIZO_MAX, PARED_MIN, ROT_FRENTE, FILL } from '../../lib/arsenal/armeria/build'
import { TABLA, camaraLastre, type Mo, type TablaMasas } from '../../lib/arsenal/armeria/balance'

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
const fams = ['hojas', 'guardas', 'mangos', 'pomos', 'remates']
const desde = Number(solo.find((a) => a.startsWith('desde='))?.slice(6) ?? 0), sel = <T extends { id: number }>(xs: T[]) => xs.filter((d) => d.id >= desde)
const want = (fam: string) => !solo.some((a) => fams.includes(a)) || solo.includes(fam)
// momentos para la tabla de masas: mitad A (×2 si la pieza va en dos mitades), por la fracción sólida
const masas: TablaMasas = { v: 2, h: [], hc: [], g: [], m: [], p: [], r: [] }
const mom = (A: Mesh, fill: number, k: number, dx = 0): Mo => { const q = momentosMalla(A), v = q.v * fill * k, x = q.x * fill * k, x2 = q.x2 * fill * k; return [v, x - v * dx, x2 - 2 * x * dx + v * dx * dx] }

// ---- hojas: la hoja entera (sin tramos) para la calidad; la zona de la guarda y el mango para las parejas
const H: P[] = []
for (const d of sel(HOJAS)) {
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
    console.log(`H${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(12)} voladizo ${q.v.toFixed(0)} mm² · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)} · carbono ${G.rods.map((r) => `Ø${2 * r.r}`).join('+')} hasta el ${Math.round((100 * G.rodFin) / d.L)} %`)
  }
  // para las parejas, solo lo que está cerca de la guarda y del mango
  const Vi = both(A).map((m) => { const keep: number[] = []; for (let i = 0; i < m.positions.length; i += 3) if (m.positions[i] < 70) keep.push(m.positions[i], m.positions[i + 1], m.positions[i + 2]); return { positions: Float32Array.from(keep), indices: new Uint32Array(0) } })
  masas.h.push(mom(A, FILL.hoja!, 2))
  { let m = 0, mx = 0, mx2 = 0; for (const r of G.rods) { const g = (r.r === 2 ? 0.0201 : 0.0113) * Math.hypot(r.B[0] - r.A[0], r.B[1] - r.A[1]), a = r.A[0], b = r.B[0]; m += g; mx += (g * (a + b)) / 2; mx2 += (g * (a * a + a * b + b * b)) / 3 } masas.hc.push([m, mx, mx2]) }
  H.push({ id: d.id, f: abs(f), A, V: Vi, nombre: d.nombre })
}
console.log(`hojas listas en ${((Date.now() - t0) / 1000).toFixed(0)} s`)

// ---- guardas
const Gs: P[] = []
for (const d of sel(GUARDAS)) {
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
  masas.g.push(mom(A, FILL.guarda!, d.tipo === 'barra' ? 2 : 1))
  Gs.push({ id: d.id, f, A, V, nombre: d.nombre })
}

// ---- mangos
const Ms: (P & { xE: number })[] = []
for (const d of sel(MANGOS)) {
  dcLog.dropped = 0
  const G = geomMango(d), fa = campoMango(G, K), A = dcMesh(fa, [G.xE - 1, -G.yMax - 1, -2.5 * h], [G.xF + 1, G.yMax + 1, G.zMax + 1], h), f = abs(fa), V = both(A)
  if (want('mangos')) {
    const q = calidad(`M${d.id}`, A, fa, null, (_x, _y, z) => Math.abs(z) < 0.5)
    const fr = vmin(V, (x) => x > STD.xG - 0.6, (_x, y, z) => -ellipse(y, z, STD.C1.a, STD.C1.b)), bk = vmin(V, (x) => x < G.xE + 0.6, (_x, y, z) => -ellipse(y, z, STD.C2.a, STD.C2.b))
    const env = vmin(V, () => true, (_x, y, z) => Math.min(STD.mangoEnv.y - Math.abs(y), STD.mangoEnv.z - Math.abs(z)))
    if (Math.min(fr, bk, env) < -tol) nota(`M${d.id}: se sale ${Math.min(fr, bk, env).toFixed(2)} mm del estándar`)
    // cámara de lastre: un cilindro de arandelas (Ø10) de punta a punta
    const { xa, xb } = camaraLastre(G.xE), A5 = STD.lastre.arandela.r
    let cam = Infinity
    for (let x = xa + 0.3; x <= xb - 0.3; x += 1) for (let a = 0; a < 12; a++) cam = Math.min(cam, fa(x, A5 * Math.cos((a * Math.PI) / 6), Math.abs(A5 * Math.sin((a * Math.PI) / 6))))
    if (cam < c - tol) nota(`M${d.id}: la cámara de lastre no deja pasar las arandelas (${cam.toFixed(2)} mm)`)
    console.log(`M${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(13)} voladizo ${q.v.toFixed(0)} mm² · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)} · cámara ${Math.round(xb - xa)} mm`)
  }
  masas.m.push(mom(A, FILL.mango!, 2))
  Ms.push({ id: d.id, f, A, V, nombre: d.nombre, xE: G.xE })
}

// ---- pomos (con su remate), en una posición de referencia; para cada mango se trasladan
const X0 = -150
const Ps: (P & { d: typeof POMOS[number]; xRemate: number })[] = []
for (const d of sel(POMOS)) {
  dcLog.dropped = 0
  const G = geomPomo(d, X0), fa = campoPomo(G, K), A = dcMesh(fa, [G.xRemate - 24, -48, -2.5 * h], [X0 + STD.pomoAdelante.x + 1, 48, 27], h), f = abs(fa), V = both(A)
  if (want('pomos')) {
    const q = calidad(`P${d.id}`, A, fa, null, (x, y, z) => Math.abs(z) < 0.5 || (G.plano ? G.plano.d(X0 - x, y, 4) > -2.6 : false))
    const env = envolventeRemate(G.xRemate), aire = vmin(V, (x) => x < G.xRemate - 0.3, env)
    if (aire < REMATE_ENV.aire - tol) nota(`P${d.id}: invade la envolvente del remate (${aire.toFixed(2)} mm de aire)`)
    const fw = vmin(V, (x, y, z) => x > X0 + 0.3 && !(Math.abs(y) < STD.K.hy + 0.3 && Math.abs(z) < STD.K.hz + 0.3), (_x, y) => Math.abs(y) - STD.pomoAdelante.y)
    const face = vmin(V, (x, y, z) => x > X0 - 0.6 && x <= X0 + 0.3 && rrect(y, z, STD.K.hy + 0.5, STD.K.hz + 0.5, STD.K.r) > 0 && Math.abs(y) < STD.pomoAdelante.y - 1, (_x, y, z) => -ellipse(y, z, STD.C2.a, STD.C2.b))
    if (Math.min(fw, face) < -tol) nota(`P${d.id}: se sale ${Math.min(fw, face).toFixed(2)} mm del estándar`)
    console.log(`P${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(12)} voladizo ${q.v.toFixed(0)} mm² · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)} · aire del remate ${aire > 50 ? 'todo' : aire.toFixed(2)}`)
  }
  masas.p.push(mom(A, FILL.pomo!, 2, X0))
  Ps.push({ id: d.id, f, A, V, nombre: d.nombre, d, xRemate: G.xRemate })
}

// ---- remates, con la cola del pomo en x = 0; para cada pomo se trasladan
const Rs: { id: number; R: Mesh; nombre: string }[] = []
for (const d of sel(REMATES)) {
  dcLog.dropped = 0
  const fr = campoRemate(d.tipo, 0, K), R = dcMesh(fr, [-ALTO_REMATE[d.tipo] - 1, -14, -14], [STD.remate.cs + STD.remate.plug + 1, 14, 14], h * 0.6)
  if (want('remates')) {
    const q = calidad(`R${d.id}`, R, fr, ROT_FRENTE)
    const env = envolventeRemate(0), fuera = -minField(R, (x) => x < -0.3, (x, y, z) => -env(x, y, z))
    if (fuera > tol) nota(`R${d.id}: se sale ${fuera.toFixed(2)} mm de la envolvente`)
    console.log(`R${String(d.id).padStart(2, '0')} ${d.nombre.padEnd(12)} voladizo ${q.v.toFixed(0)} mm² · pared ${q.w === Infinity ? '>4' : q.w.toFixed(2)} · alto ${ALTO_REMATE[d.tipo]} mm`)
  }
  masas.r.push(mom(R, FILL.remate!, 1))
  Rs.push({ id: d.id, R, nombre: d.nombre })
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
let peorR = Infinity
for (const p of Ps) for (const r of Rs) {
  n++
  const R = tr([r.R], p.xRemate)[0], pr = minField(R, () => true, p.f)
  peorR = Math.min(peorR, pr)
  if (pr < K.cP - tol - 0.02) nota(`P${p.id}×R${r.id}: el remate no entra (${pr.toFixed(2)} mm)`)
}
console.log(`\n${n} parejas en ${((Date.now() - t0) / 1000).toFixed(0)} s · holgura mínima: espiga–guarda ${peor.hg.toFixed(2)}, espiga–mango ${peor.hm.toFixed(2)}, guarda–mango ${peor.gm.toFixed(2)} (separación), llave–mango ${peor.mp.toFixed(2)}, remate–pomo ${peorR.toFixed(2)} · se pide ${c} ± ${tol} (remate ${K.cP})`)

// ---- tabla de masas
const r4 = (q: Mo) => q.map((v) => Number(v.toPrecision(6))) as Mo
const tabla: TablaMasas = { v: 2, h: masas.h.map(r4), hc: masas.hc.map(r4), g: masas.g.map(r4), m: masas.m.map(r4), p: masas.p.map(r4), r: masas.r.map(r4) }
if (desde) console.log('(tabla de masas sin comprobar: catálogo parcial)')
else if (solo.includes('masas')) { writeFileSync(new URL('../../lib/arsenal/armeria/masas.json', import.meta.url), JSON.stringify(tabla)); console.log('masas.json reescrita') }
else {
  let peorM = 0, cual = ''
  for (const k of ['h', 'g', 'm', 'p', 'r'] as const) tabla[k].forEach((q, i) => { const t = TABLA[k]?.[i]; const e = t ? Math.abs(t[0] - q[0]) / q[0] : 1; if (e > peorM) { peorM = e; cual = `${k.toUpperCase()}${i + 1}` } })
  if (peorM > 0.015) nota(`la tabla de masas está vieja (${cual} difiere ${(100 * peorM).toFixed(1)} %): correr con «masas»`)
  else console.log(`tabla de masas al día (diferencia máxima ${(100 * peorM).toFixed(2)} %)`)
}
const np = H.length + Gs.length + Ms.length + Ps.length + Rs.length
console.log(fallas.length ? `${fallas.length} FALLAS` : `TODO ENCAJA: las ${np} piezas cumplen el estándar y las ${n} parejas que se tocan encajan`)
process.exit(fallas.length ? 1 : 0)
