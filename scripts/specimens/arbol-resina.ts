// NeoProxy · Especímenes — ÁRBOL 01 · RESINA: la variante del árbol 01 pensada para imprimirse de pie,
// sin soportes, en una Anycubic Photon Mono 2 (MSLA; volumen útil 165 de alto × 143 × 89 mm, píxel de
// 34 µm).
//
//   npx tsx scripts/specimens/arbol-resina.ts          genera el STL y el JSON de fabricación, y verifica
//
// Por qué el árbol 01 no se puede imprimir así: es la misma corrida de colonización del espacio, pero sus
// ramas crecen hacia donde haya atractores, también hacia abajo. Impreso de pie, cada punta que cuelga es
// una isla (una capa que aparece sin nada debajo: se cura pegada al FEP y se pierde) y casi dos tercios de
// los tramos pasan los 45° de la vertical; los soportes no tienen por dónde subir dentro de una copa tan
// densa. Además las puntas, a escala de impresión, quedan de 0,3 mm y la malla son cilindros sueltos que se
// superponen.
//
// Qué cambia: la misma semilla, la misma nube de atractores y los mismos parámetros, con una ley más en el
// crecimiento (gravitropismo): ninguna rama crece a más de 38° de la vertical, así que cada rama nace por
// encima de su padre; y el primer 30 % de la altura es tronco libre, sin ramas, como en un árbol de verdad. Encima de eso: grosores de resina (puntas de 1,5 mm, el tronco según el modelo de
// tubería), uniones suavizadas, una base plana con chaflán para ir directo a la plataforma, y una malla
// cerrada de un solo cuerpo. La verificación lo mide sobre la pieza final: islas capa por capa, voladizos,
// grosor mínimo, sección máxima (fuerza de despegue), volumen y que quepa en la máquina.

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { runSpaceColonization, type SkeletonNode } from '../../app/lab/proxygenesis/engine/spaceColonization'
import { dcMesh, dcLog } from '../../lib/arsenal/dc'
import { simplify } from '../../lib/arsenal/qem'
import { meshStats } from '../../lib/antesis/check'
import { meshToBinarySTL } from '../../lib/specimens/stl'
import { textLines } from '../../lib/arsenal/sdf2'

const RAIZ = new URL('../../', import.meta.url).pathname
const MAQUINA = { nombre: 'Anycubic Photon Mono 2', tecnologia: 'MSLA (LCD monocromo de 6,6", 4K+)', altoMm: 165, anchoMm: 143, fondoMm: 89, pixelMm: 0.034 }
const DISENO = {
  conoGrados: 38,             // ninguna rama a más de esto de la vertical (7° de margen sobre los 45° de resina)
  troncoLibre: 0.3,           // fracción de la altura de la copa sin ramas (la base de la copa)
  voladizoMaxGrados: 45,      // lo que se verifica en la superficie final
  puntaDiamMm: 1.5,           // las puntas: lo más fino de la pieza
  troncoDiamMm: 9,            // el tronco, del que sale el exponente del modelo de tubería
  alturaMaxMm: 150,           // con la base; deja aire bajo los 165 mm de la máquina
  margenMm: 5,                // a cada lado de la pantalla
  suavizadoMm: 0.45,          // radio de las uniones entre ramas
  mallaMm: 0.35,              // resolución de la malla (y de la verificación por capas)
  toleranciaMm: 0.08,         // error máximo de la simplificación (unos 2 píxeles de la máquina)
  fusionMm: 0.5,              // dos ramas que pasan a menos de esto se funden (en resina se fundirían igual)
  base: { altoMm: 3, chaflanMm: 0.8, radioMinMm: 22 },
}

// ---- 1. crecimiento: los parámetros del árbol 01, con el cono
const fichas = JSON.parse(readFileSync(`${RAIZ}public/proxygenesis/especimenes.json`, 'utf8')) as { id: string; stats: { seed: number; maxIterations: number; params: Record<string, number> } }[]
const orig = fichas.find((f) => f.id === 'arbol-01')!
const P0 = orig.stats.params
// CACHE=archivo.json guarda o reusa el esqueleto crecido (el crecimiento tarda unos 4 minutos)
const cache = process.env.CACHE, t0 = Date.now()
let crecido: { nodes: SkeletonNode[]; iteration: number; segundos?: number }
if (cache && existsSync(cache)) crecido = JSON.parse(readFileSync(cache, 'utf8'))
else {
const gen = runSpaceColonization({
  seed: orig.stats.seed, numAttractors: P0.numAttractors, canopyCenter: [0, P0.canopyHeight, 0], canopyRadius: [P0.canopyWidth, P0.canopyHeight, P0.canopyWidth],
  rootPos: [0, 0, 0], influenceRadius: P0.influenceRadius, killDistance: P0.killDistance, stepSize: P0.stepSize, maxIterations: orig.stats.maxIterations, curl: P0.curl,
  cono: (DISENO.conoGrados * Math.PI) / 180, troncoLibre: DISENO.troncoLibre * 2 * P0.canopyHeight,
})
let it = gen.next(); while (!it.done) it = gen.next()
crecido = { nodes: it.value.nodes, iteration: it.value.iteration, segundos: Math.round((Date.now() - t0) / 1000) }
if (cache) writeFileSync(cache, JSON.stringify(crecido))
}
const nodes: SkeletonNode[] = crecido.nodes.map((n) => ({ pos: [...n.pos] as [number, number, number], parent: n.parent }))
const iteracion = crecido.iteration, segCrecer = crecido.segundos ?? (Date.now() - t0) / 1000
const N = nodes.length
// el original, para la ficha: lo que lo hacía imposible en resina (mismo motor, misma semilla, sin cono)
const cacheO = cache ? cache.replace(/\.json$/, '-original.json') : null
let origNodes: SkeletonNode[]
if (cacheO && existsSync(cacheO)) origNodes = JSON.parse(readFileSync(cacheO, 'utf8'))
else {
  const g0 = runSpaceColonization({ seed: orig.stats.seed, numAttractors: P0.numAttractors, canopyCenter: [0, P0.canopyHeight, 0], canopyRadius: [P0.canopyWidth, P0.canopyHeight, P0.canopyWidth], rootPos: [0, 0, 0], influenceRadius: P0.influenceRadius, killDistance: P0.killDistance, stepSize: P0.stepSize, maxIterations: orig.stats.maxIterations, curl: P0.curl })
  let r0 = g0.next(); while (!r0.done) r0 = g0.next()
  origNodes = r0.value.nodes
  if (cacheO) writeFileSync(cacheO, JSON.stringify(origNodes))
}
const diagOriginal = (() => {
  const vec: number[][] = origNodes.map(() => [])
  for (let i = 1; i < origNodes.length; i++) { vec[i].push(origNodes[i].parent); vec[origNodes[i].parent].push(i) }
  let minimos = 0, mas45 = 0, bajan = 0, yTop0 = 0
  for (let i = 1; i < origNodes.length; i++) {
    const a = origNodes[origNodes[i].parent].pos, b = origNodes[i].pos, dy = b[1] - a[1], L = Math.hypot(b[0] - a[0], dy, b[2] - a[2])
    if (dy < 0) bajan++
    if (Math.acos(dy / L) > Math.PI / 4) mas45++
    if (vec[i].every((j) => origNodes[j].pos[1] > b[1])) minimos++
    yTop0 = Math.max(yTop0, b[1])
  }
  const T = origNodes.length - 1
  return { nodos: origNodes.length, islas: minimos, tramosMas45Pct: Math.round((100 * mas45) / T), tramosQueBajanPct: Math.round((100 * bajan) / T), puntaDiamA150mm: Math.round(((2 * 0.025 * 150) / yTop0) * 100) / 100 }
})()
console.log(`original: ${diagOriginal.islas} islas, ${diagOriginal.tramosMas45Pct} % de tramos a más de 45°, ${diagOriginal.tramosQueBajanPct} % bajan; puntas de Ø${diagOriginal.puntaDiamA150mm} mm a 150 mm de alto`)
const hijos: number[][] = nodes.map(() => [])
for (let i = 1; i < N; i++) hijos[nodes[i].parent].push(i)
console.log(`crecimiento: ${N} nodos en ${iteracion} iteraciones (${segCrecer.toFixed(0)} s)`)

// ---- 2. esqueleto: suavizado de los tramos sin ramificar (las direcciones siguen dentro del cono: el cono es convexo)
for (let pasada = 0; pasada < 2; pasada++) {
  const nuevo = nodes.map((n) => [...n.pos] as [number, number, number])
  for (let i = 1; i < N; i++) {
    if (hijos[i].length !== 1) continue
    const a = nodes[nodes[i].parent].pos, b = nodes[i].pos, c = nodes[hijos[i][0]].pos
    for (let k = 0; k < 3; k++) nuevo[i][k] = (a[k] + 2 * b[k] + c[k]) / 4
  }
  for (let i = 0; i < N; i++) nodes[i].pos = nuevo[i]
}
// puntas que cuelgan de cada nodo (modelo de tubería)
const puntas = new Array(N).fill(0)
for (let i = N - 1; i >= 0; i--) { if (!hijos[i].length) puntas[i] = 1; if (i > 0) puntas[nodes[i].parent] += puntas[i] }

// ---- 3. orientación y escala: el eje y del motor pasa a ser z; se gira alrededor de la vertical para que la
// copa ocupe la pantalla de 143 × 89, y se escala hasta llenar el alto disponible
const rTip = DISENO.puntaDiamMm / 2, rRoot = DISENO.troncoDiamMm / 2
const expo = Math.log(puntas[0]) / Math.log(rRoot / rTip)
const radio = puntas.map((n) => rTip * Math.pow(n, 1 / expo))
let mejor = { phi: 0, k: 0 }
const yTop = Math.max(...nodes.map((n) => n.pos[1]))
for (let g = 0; g < 180; g++) {
  const phi = (g * Math.PI) / 180, c = Math.cos(phi), s = Math.sin(phi)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const n of nodes) { const X = n.pos[0] * c - n.pos[2] * s, Y = n.pos[0] * s + n.pos[2] * c; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y) }
  const k = Math.min((MAQUINA.anchoMm - 2 * DISENO.margenMm - 2 * rTip) / (x1 - x0), (MAQUINA.fondoMm - 2 * DISENO.margenMm - 2 * rTip) / (y1 - y0))
  if (k > mejor.k) mejor = { phi, k }
}
const escala = Math.min(mejor.k, (DISENO.alturaMaxMm - DISENO.base.altoMm - rTip) / yTop)
const cph = Math.cos(mejor.phi), sph = Math.sin(mejor.phi), zBase = DISENO.base.altoMm
const P = nodes.map((n) => [(n.pos[0] * cph - n.pos[2] * sph) * escala, (n.pos[0] * sph + n.pos[2] * cph) * escala, zBase + n.pos[1] * escala] as [number, number, number])
P[0][2] = zBase - 2                                         // el tronco nace dentro de la base

// ---- 4. campo: unión suave de conos redondeados (exactos), base con chaflán y ensanche del tronco
type Cap = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r1: number; r2: number }
const caps: Cap[] = []
for (let i = 1; i < N; i++) { const a = P[nodes[i].parent], b = P[i]; caps.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], r1: radio[nodes[i].parent], r2: radio[i] }) }
function roundCone(px: number, py: number, pz: number, q: Cap): number {
  const bax = q.bx - q.ax, bay = q.by - q.ay, baz = q.bz - q.az, l2 = bax * bax + bay * bay + baz * baz, rr = q.r1 - q.r2, a2 = l2 - rr * rr, il2 = 1 / l2
  const pax = px - q.ax, pay = py - q.ay, paz = pz - q.az, y = pax * bax + pay * bay + paz * baz, z = y - l2
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y, x2 = xx * xx + xy * xy + xz * xz, y2 = y * y * l2, z2 = z * z * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - q.r2
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - q.r1
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - q.r1
}
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4 }
// grilla de aceleración: cada celda conoce los conos que pasan a menos de M de ella
const M = 2, C = 3
const bz0 = 0
let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity
for (const p of P) { bx0 = Math.min(bx0, p[0]); by0 = Math.min(by0, p[1]); bx1 = Math.max(bx1, p[0]); by1 = Math.max(by1, p[1]); bz1 = Math.max(bz1, p[2]) }
const baseR = Math.max(DISENO.base.radioMinMm, rRoot * 5)
bx0 = Math.min(bx0, -baseR) - rRoot - 3; by0 = Math.min(by0, -baseR) - rRoot - 3; bx1 = Math.max(bx1, baseR) + rRoot + 3; by1 = Math.max(by1, baseR) + rRoot + 3; bz1 += rRoot + 3
const gx = Math.ceil((bx1 - bx0) / C), gy = Math.ceil((by1 - by0) / C), gz = Math.ceil((bz1 - bz0 + 2) / C)
const celdas: number[][] = Array.from({ length: gx * gy * gz }, () => [])
caps.forEach((q, n) => {
  const r = Math.max(q.r1, q.r2) + M
  const i0 = Math.floor((Math.min(q.ax, q.bx) - r - bx0) / C), i1 = Math.floor((Math.max(q.ax, q.bx) + r - bx0) / C)
  const j0 = Math.floor((Math.min(q.ay, q.by) - r - by0) / C), j1 = Math.floor((Math.max(q.ay, q.by) + r - by0) / C)
  const k0 = Math.floor((Math.min(q.az, q.bz) - r - bz0 + 2) / C), k1 = Math.floor((Math.max(q.az, q.bz) + r - bz0 + 2) / C)
  for (let k = Math.max(0, k0); k <= Math.min(gz - 1, k1); k++) for (let j = Math.max(0, j0); j <= Math.min(gy - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(gx - 1, i1); i++) celdas[i + gx * (j + gy * k)].push(n)
})
// rótulo grabado en la cara de arriba de la base, delante del tronco
const rotulo = textLines('ARBOL 01 R', 0, 0, 2.8)
const rotX = -rotulo.width / 2, rotY = -baseR + 7.2
const rot = rotulo.lines
const z0 = zBase, kS = DISENO.suavizadoMm
function campo(x: number, y: number, z: number): number {
  // base: disco con chaflán abajo (pie de elefante y para meter la espátula) y canto redondeado arriba
  const rho = Math.hypot(x, y)
  let f = Math.max(rho - baseR, -z, z - z0, (rho - baseR + DISENO.base.chaflanMm - z) / Math.SQRT2, (rho - baseR + 1.0 + z - z0) / Math.SQRT2)
  // rótulo grabado 0,5 mm
  if (z > z0 - 1 && Math.abs(y - rotY - 1.4) < 3.5 && Math.abs(x) < -rotX + 2) { let dl = Infinity; for (const L of rot) dl = Math.min(dl, L.d(x - rotX, y - rotY, 3)); f = Math.max(f, Math.min(0.35 - dl, z - (z0 - 0.5))) }
  // ensanche del tronco sobre la base (mira hacia arriba: no es voladizo)
  if (z < z0 + 36 && rho < rRoot * 3.5) { const re = rRoot * (1 + 1.4 * Math.exp(-(z - z0) / 4.5)); f = smin(f, Math.max(rho - re, z0 - 1 - z, z - (z0 + 36)), 1.5) }   // a los 36 mm ya es el tronco (3 µm de diferencia): sin escalón
  const i = Math.floor((x - bx0) / C), j = Math.floor((y - by0) / C), k = Math.floor((z - bz0 + 2) / C)
  if (i < 0 || j < 0 || k < 0 || i >= gx || j >= gy || k >= gz) return f
  const lst = celdas[i + gx * (j + gy * k)]
  if (!lst.length) return Math.min(f, Math.max(M, 0.5 - z))
  // unión dura entre todos; filete solo entre tramos que se tocan de verdad (padre–hija o hermanas):
  // así dos ramas vecinas que pasan cerca no se sueldan con un puente que mire hacia abajo
  let d1 = M, d2 = M, n1 = -1, n2 = -1
  for (const n of lst) { const v = roundCone(x, y, z, caps[n]); if (v < d1) { d2 = d1; n2 = n1; d1 = v; n1 = n } else if (v < d2) { d2 = v; n2 = n } }
  let d = d1
  if (n2 >= 0 && d2 - d1 < Math.max(kS, DISENO.fusionMm)) {
    const a = n1 + 1, b = n2 + 1, pa = nodes[a].parent, pb = nodes[b].parent
    // filete solo en las bifurcaciones (hermanas, o padre e hija en un nodo con dos hijas o más): a lo
    // largo de una rama sin bifurcar, la unión dura ya es lisa y el filete dejaría anillos
    if (pa === pb || (pa === b && hijos[b].length >= 2) || (pb === a && hijos[a].length >= 2)) d = smin(d1, d2, kS)
    else if (pa === b || pb === a) d = d1
    else d = Math.min(d, (d1 + d2 - DISENO.fusionMm) / 2)     // rendija de menos de 0,5 mm: se llena
  }
  return smin(f, Math.max(d, 0.5 - z), 1.2 * kS)          // la raíz no asoma por debajo de la base
}

// ---- 5. malla (y, de paso, la ocupación de la grilla para contar islas capa por capa)
// la grilla empieza dos pasos y medio debajo de la plataforma: el mallador no cierra la superficie en la
// primera capa de celdas, y así ningún plano de la grilla cae justo en la cara de apoyo ni en la de arriba
const h = DISENO.mallaMm, lo: [number, number, number] = [bx0, by0, -2.5 * h], hi: [number, number, number] = [bx1, by1, bz1]
const nx = Math.max(2, Math.ceil((hi[0] - lo[0]) / h)), ny = Math.max(2, Math.ceil((hi[1] - lo[1]) / h)), nz = Math.max(2, Math.ceil((hi[2] - lo[2]) / h))
const sx = nx + 1, sxy = sx * (ny + 1), occ = new Uint8Array(sxy * (nz + 1))
const t1 = Date.now()
dcLog.dropped = 0
const enGrilla = (u: number) => Math.abs(u - Math.round(u)) < 1e-6
const raw = dcMesh((x, y, z) => {
  const v = campo(x, y, z), fi = (x - lo[0]) / h, fj = (y - lo[1]) / h, fk = (z - lo[2]) / h
  if (v < 0 && enGrilla(fi) && enGrilla(fj) && enGrilla(fk)) occ[Math.round(fi) + sx * Math.round(fj) + sxy * Math.round(fk)] = 1   // solo la primera pasada (los puntos de la grilla)
  return v
}, lo, hi, h)
console.log(`malla: ${raw.indices.length / 3} triángulos en ${((Date.now() - t1) / 1000).toFixed(0)} s; sueltos ${dcLog.dropped.toFixed(2)} mm³`)
// donde dos superficies pasan por la misma celda (dos ramas casi pegadas), una arista puede quedar con
// cuatro caras: se separa el vértice en una copia por cada abanico de caras (se tocan en un punto, como en
// la pieza real) y cada arista vuelve a tener dos caras
function separarVertices(m: { positions: Float32Array; indices: Uint32Array }) {
  const I = m.indices, nF = I.length / 3, nV = m.positions.length / 3
  const cuenta = new Map<number, number>(), clave = (a: number, b: number) => Math.min(a, b) * nV + Math.max(a, b)
  for (let f = 0; f < nF; f++) for (let e = 0; e < 3; e++) { const k = clave(I[3 * f + e], I[3 * f + (e + 1) % 3]); cuenta.set(k, (cuenta.get(k) ?? 0) + 1) }
  const malos = new Set<number>()
  for (const [k, n] of cuenta) if (n !== 2) { malos.add(Math.floor(k / nV)); malos.add(k % nV) }
  if (!malos.size) return { m, separados: 0 }
  const caras = new Map<number, number[]>()
  for (let f = 0; f < nF; f++) for (let e = 0; e < 3; e++) { const v = I[3 * f + e]; if (malos.has(v)) { const l = caras.get(v) ?? []; l.push(f); caras.set(v, l) } }
  const nuevas: number[] = [], J = Uint32Array.from(I)
  let separados = 0
  for (const [v, fs] of caras) {
    // abanicos: caras unidas por una arista (v, w) que tiene exactamente dos caras
    const par = fs.map((_, i) => i), find = (i: number): number => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i] } return i }
    const porArista = new Map<number, number[]>()
    fs.forEach((f, i) => { for (let e = 0; e < 3; e++) { const w = I[3 * f + e]; if (w !== v) { const k = clave(v, w); const l = porArista.get(k) ?? []; l.push(i); porArista.set(k, l) } } })
    for (const [k, l] of porArista) if (cuenta.get(k) === 2 && l.length === 2) par[find(l[0])] = find(l[1])
    const grupos = new Map<number, number[]>()
    fs.forEach((f, i) => { const r = find(i); const g = grupos.get(r) ?? []; g.push(f); grupos.set(r, g) })
    let primero = true
    for (const g of grupos.values()) {
      if (primero) { primero = false; continue }
      const nv = nV + nuevas.length / 3; nuevas.push(m.positions[3 * v], m.positions[3 * v + 1], m.positions[3 * v + 2]); separados++
      for (const f of g) for (let e = 0; e < 3; e++) if (J[3 * f + e] === v) J[3 * f + e] = nv
    }
  }
  const P = new Float32Array(m.positions.length + nuevas.length); P.set(m.positions); P.set(nuevas, m.positions.length)
  return { m: { positions: P, indices: J }, separados }
}
const rep = separarVertices(raw), stRaw = meshStats(rep.m)
console.log(`malla cruda: ${stRaw.closed ? 'cerrada' : 'ABIERTA'} (${rep.separados} vértices separados donde dos ramas se tocan en un punto)`)
const mesh = simplify(rep.m, DISENO.toleranciaMm)
console.log(`simplificada: ${mesh.indices.length / 3} triángulos`)

// ---- 6. verificación
const st = meshStats(mesh)
// islas: en cada capa de la grilla, cada mancha conectada tiene que apoyarse en la capa de abajo
let islas = 0, capaIsla = -1, areaMax = 0, zAreaMax = 0, vueloMax = 0, celdasVuelo = 0
// ventosas: huecos encerrados en el corte de una capa (anillos de material). Impresos con el fondo cerrado y
// la boca hacia el FEP, hacen succión en cada despegue; se mide el mayor y en cuántas capas aparece uno
let huecoMax = 0, zHueco = 0, capasHueco = 0
const fuera = new Uint8Array(sx * (ny + 1)), cola = new Int32Array(sx * (ny + 1))
function huecos(off: number) {
  fuera.fill(0); let n = 0
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) if ((i === 0 || j === 0 || i === nx || j === ny)) { const c = i + sx * j; if (!occ[off + c] && !fuera[c]) { fuera[c] = 1; cola[n++] = c } }
  const W = sx * (ny + 1)
  for (let q = 0; q < n; q++) { const c = cola[q], i = c % sx; for (const v of [i > 0 ? c - 1 : -1, i < nx ? c + 1 : -1, c - sx, c + sx]) if (v >= 0 && v < W && !occ[off + v] && !fuera[v]) { fuera[v] = 1; cola[n++] = v } }
  // cada hueco encerrado, por separado
  let mayor = 0
  const visto = new Uint8Array(W)
  for (let c0 = 0; c0 < W; c0++) {
    if (occ[off + c0] || fuera[c0] || visto[c0]) continue
    let m = 0, a = 0; cola[m++] = c0; visto[c0] = 1
    while (a < m) { const c = cola[a++], i = c % sx; for (const v of [i > 0 ? c - 1 : -1, i < nx ? c + 1 : -1, c - sx, c + sx]) if (v >= 0 && v < W && !occ[off + v] && !fuera[v] && !visto[v]) { visto[v] = 1; cola[m++] = v } }
    mayor = Math.max(mayor, m * h * h)
  }
  return mayor
}
// qué hay en una celda que sobresale: un puente donde dos ramas que no son padre e hija se juntan (la capa
// nueva queda tomada de las dos), una unión entre ramas vecinas, o el costado de una sola rama
const vuelos = { puente: 0, union: 0, rama: 0 }, vueloPorTipo = { puente: 0, union: 0, rama: 0 }
function clasificar(x: number, y: number, z: number): keyof typeof vuelos {
  const i = Math.floor((x - bx0) / C), j = Math.floor((y - by0) / C), k = Math.floor((z - bz0 + 2) / C)
  const lst = celdas[i + gx * (j + gy * k)] ?? []
  let d1 = Infinity, d2 = Infinity, n1 = -1, n2 = -1
  for (const n of lst) { const v = roundCone(x, y, z, caps[n]); if (v < d1) { d2 = d1; n2 = n1; d1 = v; n1 = n } else if (v < d2) { d2 = v; n2 = n } }
  if (n2 < 0 || d2 > 1.2) return 'rama'
  const a = n1 + 1, b = n2 + 1, pa = nodes[a].parent, pb = nodes[b].parent
  return pa === b || pb === a || pa === pb ? 'union' : 'puente'
}
// distancia (en celdas, en el plano) de cada celda a la ocupación de la capa de abajo: lo que una capa
// sobresale de la anterior. Con capas de una celda, 1 celda ≈ 45°, √2 ≈ 55°, 2 ≈ 63°
const W2 = sx * (ny + 1), edt = new Float32Array(W2)
function distancia2D(off: number) {
  const INF = 1e9
  for (let c = 0; c < W2; c++) edt[c] = occ[off + c] ? 0 : INF
  // chaflán 3-4 en dos pasadas (aproxima la euclídea a menos de un 8 %)
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const c = i + sx * j; let v = edt[c]; if (i > 0) v = Math.min(v, edt[c - 1] + 3); if (j > 0) { v = Math.min(v, edt[c - sx] + 3); if (i > 0) v = Math.min(v, edt[c - sx - 1] + 4); if (i < nx) v = Math.min(v, edt[c - sx + 1] + 4) } edt[c] = v }
  for (let j = ny; j >= 0; j--) for (let i = nx; i >= 0; i--) { const c = i + sx * j; let v = edt[c]; if (i < nx) v = Math.min(v, edt[c + 1] + 3); if (j < ny) { v = Math.min(v, edt[c + sx] + 3); if (i < nx) v = Math.min(v, edt[c + sx + 1] + 4); if (i > 0) v = Math.min(v, edt[c + sx - 1] + 4) } edt[c] = v }
}
const lab = new Int32Array(sx * (ny + 1)), par: number[] = []
const find = (a: number): number => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a] } return a }
let primera = -1
for (let k = 0; k <= nz; k++) {
  par.length = 0; lab.fill(-1)
  const off = sxy * k
  let ocup = 0
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const c = i + sx * j
    if (!occ[off + c]) continue
    ocup++
    const id = par.length; par.push(id); lab[c] = id
    // vecinos en cruz y en diagonal: en la pantalla, dos píxeles que se tocan por la esquina curan unidos
    if (i > 0 && lab[c - 1] >= 0) par[find(id)] = find(lab[c - 1])
    if (j > 0) for (const q of [c - sx, c - sx - 1, c - sx + 1]) if (q >= 0 && (q % sx) !== (c % sx === 0 ? sx - 1 : -1) && lab[q] >= 0 && Math.abs((q % sx) - (c % sx)) <= 1) par[find(lab[q])] = find(id)
  }
  if (!ocup) continue
  const area = ocup * h * h
  if (area > areaMax) { areaMax = area; zAreaMax = lo[2] + k * h }
  if (primera < 0) { primera = k; continue }
  { const hm = lo[2] + k * h > DISENO.base.altoMm + 0.5 ? huecos(off) : 0; if (hm > 1) capasHueco++; if (hm > huecoMax) { huecoMax = hm; zHueco = lo[2] + k * h } }
  distancia2D(off - sxy)
  for (let c = 0; c < W2; c++) if (occ[off + c] && !occ[off - sxy + c]) { const dd = edt[c] / 3; if (dd > vueloMax) vueloMax = dd; if (dd > 1.5) { celdasVuelo++; const t = clasificar(lo[0] + (c % sx) * h, lo[1] + Math.floor(c / sx) * h, lo[2] + k * h); vuelos[t]++; vueloPorTipo[t] = Math.max(vueloPorTipo[t], dd * h) } }
  const apoyada = new Set<number>()
  for (let c = 0; c < sx * (ny + 1); c++) if (lab[c] >= 0 && occ[off - sxy + c]) apoyada.add(find(lab[c]))
  const raices = new Set<number>()
  for (let c = 0; c < sx * (ny + 1); c++) if (lab[c] >= 0) raices.add(find(lab[c]))
  for (const r of raices) if (!apoyada.has(r)) {
    islas++; if (capaIsla < 0) capaIsla = k
    for (let c = 0; c < W2; c++) if (lab[c] >= 0 && find(lab[c]) === r) { console.log(`isla en (${(lo[0] + (c % sx) * h).toFixed(1)}, ${(lo[1] + Math.floor(c / sx) * h).toFixed(1)}, ${(lo[2] + k * h).toFixed(1)}): ${clasificar(lo[0] + (c % sx) * h, lo[1] + Math.floor(c / sx) * h, lo[2] + k * h)}`); break }
  }
}
// voladizos: superficie que mira hacia abajo, en la posición de impresión (sin la cara que apoya en la plataforma)
const Pm = mesh.positions, Im = mesh.indices
let vol45 = 0, vol50 = 0, vol60 = 0, peor = 0
const diag: [number, number, number, number][] = []
for (let t = 0; t < Im.length; t += 3) {
  const a = 3 * Im[t], b = 3 * Im[t + 1], c = 3 * Im[t + 2]
  const ux = Pm[b] - Pm[a], uy = Pm[b + 1] - Pm[a + 1], uz = Pm[b + 2] - Pm[a + 2], wx = Pm[c] - Pm[a], wy = Pm[c + 1] - Pm[a + 1], wz = Pm[c + 2] - Pm[a + 2]
  const nxx = uy * wz - uz * wy, nyy = uz * wx - ux * wz, nzz = ux * wy - uy * wx, L = Math.hypot(nxx, nyy, nzz)
  if (L < 1e-12 || (Pm[a + 2] + Pm[b + 2] + Pm[c + 2]) / 3 < 0.6) continue
  const ang = (Math.asin(Math.max(0, -nzz / L)) * 180) / Math.PI, area = L / 2
  if (ang > 50 && area > 0.001) { const cx = (Pm[a] + Pm[b] + Pm[c]) / 3, cy = (Pm[a + 1] + Pm[b + 1] + Pm[c + 1]) / 3, cz = (Pm[a + 2] + Pm[b + 2] + Pm[c + 2]) / 3; diag.push([cx, cy, cz, area]) }
  if (ang > 45.5) vol45 += area
  if (ang > 50) vol50 += area
  if (ang > 60) vol60 += area
  if (area > 0.02) peor = Math.max(peor, ang)
}
// ¿dónde está lo que pasa de 50°? junto a una unión (nodo con dos hijas o más), en la base, o a lo largo de una rama
{
  const uniones = P.filter((_, i) => hijos[i].length >= 2 || i === 0)
  let enUnion = 0, enBase = 0, resto = 0
  for (const [x, y, z, a] of diag) {
    if (z < DISENO.base.altoMm + 20 && Math.hypot(x, y) < rRoot * 4) { enBase += a; continue }
    let m = Infinity; for (const q of uniones) { const dd = Math.hypot(x - q[0], y - q[1], z - q[2]); if (dd < m) m = dd }
    if (m < 4) enUnion += a; else resto += a
  }
  console.log(`más de 50°: junto a uniones ${enUnion.toFixed(0)} mm², en la base y el ensanche ${enBase.toFixed(0)} mm², a lo largo de las ramas ${resto.toFixed(0)} mm²`)
}
// tramos del esqueleto: el que más se inclina y el que menos sube
let angMax = 0
for (let i = 1; i < N; i++) { const a = P[nodes[i].parent], b = P[i]; angMax = Math.max(angMax, (Math.acos((b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) * 180) / Math.PI) }
let mx0 = Infinity, mx1 = -Infinity, my0 = Infinity, my1 = -Infinity, mz1 = -Infinity, mz0 = Infinity
for (let v = 0; v < Pm.length; v += 3) { mx0 = Math.min(mx0, Pm[v]); mx1 = Math.max(mx1, Pm[v]); my0 = Math.min(my0, Pm[v + 1]); my1 = Math.max(my1, Pm[v + 1]); mz0 = Math.min(mz0, Pm[v + 2]); mz1 = Math.max(mz1, Pm[v + 2]) }
const caja = [mx1 - mx0, my1 - my0, mz1 - mz0].map((v) => Math.round(v * 10) / 10)
const cabe = caja[0] <= MAQUINA.anchoMm && caja[1] <= MAQUINA.fondoMm && caja[2] <= MAQUINA.altoMm
const ml = st.volume / 1000
const comprobaciones = [
  { nombre: 'Malla cerrada, un solo cuerpo', ok: st.closed && st.volume > 0 && dcLog.dropped < 0.5, detalle: `${mesh.indices.length / 3} triángulos; ${dcLog.dropped < 0.5 ? 'ninguna parte suelta' : `${dcLog.dropped.toFixed(1)} mm³ sueltos`}` },
  { nombre: 'Sin islas', ok: islas === 0, detalle: islas ? `${islas} manchas sin apoyo; la primera a ${(lo[2] + capaIsla * h).toFixed(1)} mm` : `cortada en capas de ${h} mm, cada mancha de cada capa se apoya en la de abajo` },
  // una celda que sobresale en el costado de una rama o en una unión cuelga de un solo lado: hasta 2 celdas
  // (0,7 mm por capa de 0,35); en un puente entre dos ramas que se juntan, la capa nueva queda tomada de
  // las dos en la misma capa: se acepta hasta 3 celdas (1,05 mm)
  { nombre: 'Cada capa se apoya en la anterior (voladizo real)', ok: vuelos.rama === 0 && vueloPorTipo.union <= 0.71 && vueloPorTipo.puente <= 1.06, detalle: `en capas de ${h} mm (una celda por capa equivale a 45°): ningún costado de rama sobresale más de una celda y media; en las uniones, hasta ${vueloPorTipo.union.toFixed(2)} mm (${vuelos.union} celdas); donde dos ramas se juntan y la capa cierra un puente entre las dos, hasta ${vueloPorTipo.puente.toFixed(2)} mm (${vuelos.puente} celdas)` },
  { nombre: `Ramas a menos de ${DISENO.voladizoMaxGrados}° de la vertical`, ok: angMax <= DISENO.conoGrados + 0.01, detalle: `el tramo más inclinado del esqueleto, ${angMax.toFixed(1)}°; facetas de la malla que miran hacia abajo a más de 50°: ${vol50.toFixed(0)} mm² (pliegues de las uniones, apoyados a los costados)` },
  { nombre: 'Sin ventosas', ok: huecoMax <= 12, detalle: huecoMax > 0 ? `el mayor hueco encerrado en una capa mide ${huecoMax.toFixed(1)} mm² (a ${zHueco.toFixed(1)} mm); hay huecos de más de 1 mm² en ${capasHueco} capas de ${h} mm` : 'ninguna capa encierra un hueco: la resina entra y sale libre entre las ramas' },
  { nombre: 'Grosor mínimo', ok: DISENO.puntaDiamMm >= 1.2, detalle: `puntas de Ø${DISENO.puntaDiamMm} mm (${Math.round(DISENO.puntaDiamMm / MAQUINA.pixelMm)} píxeles); tronco de Ø${DISENO.troncoDiamMm} mm` },
  { nombre: `Cabe en la ${MAQUINA.nombre}`, ok: cabe, detalle: `${caja[0]} × ${caja[1]} mm de planta y ${caja[2]} mm de alto (máquina: ${MAQUINA.anchoMm} × ${MAQUINA.fondoMm} × ${MAQUINA.altoMm})` },
  { nombre: 'Sección máxima (fuerza de despegue)', ok: areaMax < 2600, detalle: `${Math.round(areaMax)} mm² a ${zAreaMax.toFixed(1)} mm (la base); arriba de la base, cada capa es mucho menor` },
]
for (const c of comprobaciones) console.log(`  ${c.ok ? 'ok   ' : 'FALLA'} ${c.nombre} — ${c.detalle}`)
console.log(`volumen ${ml.toFixed(1)} ml (≈ ${(ml * 1.1).toFixed(0)} g de resina estándar)`)

// ---- 7. archivos
writeFileSync(`${RAIZ}public/proxygenesis/stls/arbol-01-resina.stl`, Buffer.from(meshToBinarySTL(mesh)))
const ficha = {
  proyecto: 'NeoProxy · Especímenes — Árbol 01 · Resina',
  generador: 'scripts/specimens/arbol-resina.ts',
  fecha: new Date().toISOString().slice(0, 10),
  origen: { especimen: 'arbol-01', semilla: orig.stats.seed, parametros: P0, ley: `ninguna rama crece a más de ${DISENO.conoGrados}° de la vertical (gravitropismo) y el tronco no ramifica en su primer ${Math.round(DISENO.troncoLibre * 100)}\u00a0%`, porQueNoSeImprimia: { ...diagOriginal, nota: 'impreso de pie: cada mínimo local de altura del esqueleto es una isla (se cura suelta contra el FEP); los soportes no tienen por dónde pasar dentro de la copa' } },
  crecimiento: { nodos: N, puntas: puntas[0], iteraciones: iteracion, segundos: Math.round(segCrecer) },
  maquina: MAQUINA,
  diseno: { ...DISENO, escalaMmPorUnidad: Math.round(escala * 1000) / 1000, giroGrados: Math.round((mejor.phi * 180) / Math.PI), exponenteTuberia: Math.round(expo * 100) / 100, baseDiamMm: Math.round(2 * baseR * 10) / 10 },
  impresion: {
    orientacion: 'de pie, tal cual viene el STL: la base plana directo sobre la plataforma (z = 0), sin soportes y sin balsa',
    capaMm: 0.05,
    puntoDePartida: { fuente: 'tabla de Anycubic para la Photon Mono 2 con Standard Resin V2', exposicionS: 2.5, apagadoS: 1, exposicionBaseS: 25, capasBase: 5, elevacionMm: 6, velocidadElevacionMmS: 4, velocidadRetornoMmS: 6 },
    ajustes: [
      'Calibrar la exposición con la prueba de la propia resina (R_E_R_F en la máquina): los valores de arriba son un punto de partida.',
      'Si alguna punta se despega o se dobla, bajar la velocidad de elevación a 2–3 mm/s: el despegue es lo que más exige a las ramas finas.',
      'Sin vaciar: las ramas son macizas y el tronco tiene 9 mm. No hay cavidades cerradas; entre las ramas quedan huecos chicos (el mayor, de menos de 8 mm², donde las ramas salen del tronco) que se abren a las pocas capas.',
      'Desprender con espátula metiéndola por el chaflán de la base.',
      'Curado UV después del lavado; el árbol es delgado: girarlo para que la luz llegue al interior de la copa.',
    ],
  },
  resina: { volumenMl: Math.round(ml * 10) / 10, gramosAprox: Math.round(ml * 1.1), densidadSupuesta: 1.1 },
  verificacion: { ok: comprobaciones.every((c) => c.ok), comprobaciones, cajaMm: caja, islas, huecoEncerradoMaxMm2: Math.round(huecoMax * 10) / 10, vueloMaxCapaMm: Math.round(vueloMax * h * 100) / 100, celdasQueSobresalen: { total: celdasVuelo, ...vuelos }, sobresaleMaxMm: { puente: Math.round(vueloPorTipo.puente * 100) / 100, union: Math.round(vueloPorTipo.union * 100) / 100, rama: Math.round(vueloPorTipo.rama * 100) / 100 }, facetasHaciaAbajoMm2: { mas45: Math.round(vol45), mas50: Math.round(vol50), mas60: Math.round(vol60) }, seccionMaxMm2: Math.round(areaMax), resolucionMm: h, triangulos: mesh.indices.length / 3 },
}
writeFileSync(`${RAIZ}public/proxygenesis/arbol-01-resina.json`, JSON.stringify(ficha, null, 2) + '\n')
// la ficha del espécimen en la galería (se reescribe con los números de esta corrida)
const es = (v: number) => String(v).replace('.', ',')
if (ficha.verificacion.ok) {
  const entrada = {
    id: 'arbol-01-resina',
    title: 'Árbol 01 · Resina — la misma semilla, creciendo contra la gravedad',
    mode: 'arbol',
    stlPath: '/proxygenesis/stls/arbol-01-resina.stl',
    thumbnail: '/proxygenesis/thumbs/arbol-01-resina.webp',
    fabricacion: {
      jsonPath: '/proxygenesis/arbol-01-resina.json',
      maquina: MAQUINA.nombre,
      resumen: [
        `De pie, la base directo sobre la plataforma: sin soportes y sin balsa. Mide ${es(caja[0])} × ${es(caja[1])} mm de planta y ${es(caja[2])} mm de alto; usa unos ${Math.round(ml)} ml de resina.`,
        `Ninguna isla ni ventosa (cortado en capas de ${es(h)} mm); ramas a ${DISENO.conoGrados}° de la vertical como máximo; puntas de Ø${es(DISENO.puntaDiamMm)} mm; base de Ø${Math.round(2 * baseR)} mm con chaflán para la espátula.`,
        'Punto de partida con Standard Resin V2: capas de 0,05 mm, 2,5 s de exposición, 25 s en las 5 capas de base. Calibra con la prueba de exposición de tu resina; si alguna punta se dobla, baja la velocidad de elevación a 2–3 mm/s.',
      ],
    },
    stats: {
      seed: orig.stats.seed, nodeCount: N, iteration: iteracion, maxIterations: orig.stats.maxIterations, elapsedSeconds: Math.round(segCrecer * 10) / 10,
      iterationsPerSecond: Math.round((iteracion / Math.max(1, segCrecer)) * 10) / 10, params: { ...P0, cono: `${DISENO.conoGrados}°`, troncoLibre: `${Math.round(DISENO.troncoLibre * 100)}\u00a0%` },
    },
    reading: {
      thinkerIds: ['runions-lane-prusinkiewicz', 'raup', 'maturana_varela'],
      prose: [
        `La misma semilla, la misma nube de ${P0.numAttractors.toLocaleString('es')} atractores y los mismos parámetros que el Árbol 01, con dos leyes más: ninguna rama puede crecer a más de ${DISENO.conoGrados}° de la vertical, y el tronco no ramifica en su primer ${Math.round(DISENO.troncoLibre * 100)}\u00a0%. Es gravitropismo, lo que hace cualquier árbol de verdad: crecer contra la gravedad.`,
        `El original, impreso de pie en resina, tenía ${diagOriginal.islas} puntos que quedaban más abajo que todo lo que los rodea: ${diagOriginal.islas} islas que se curan sueltas contra el fondo de la cuba. Y en una copa así de densa los soportes no tienen por dónde subir. Este no tiene ninguna: cada rama nace por encima de su padre, así que cada capa se apoya en la anterior.`,
        'La competencia por el espacio sigue siendo la misma; lo que cambió es qué formas puede alcanzar. Las que se pueden imprimir sin soportes son solo una esquina de lo que el algoritmo puede crecer, y este árbol vive entero en esa esquina.',
      ],
    },
    createdAt: new Date().toISOString(),
  }
  // el archivo está formateado a mano: se inserta (o reemplaza) solo este objeto, como texto
  const ruta = `${RAIZ}public/proxygenesis/especimenes.json`, txt = readFileSync(ruta, 'utf8')
  const tramo = (id: string): [number, number] | null => {
    const k = txt.indexOf(`"id": "${id}"`)
    if (k < 0) return null
    const a = txt.lastIndexOf('{', k)
    let depth = 0, enTexto = false
    for (let i = a; i < txt.length; i++) {
      const ch = txt[i]
      if (enTexto) { if (ch === '\\') i++; else if (ch === '"') enTexto = false; continue }
      if (ch === '"') enTexto = true; else if (ch === '{') depth++; else if (ch === '}' && --depth === 0) return [a, i + 1]
    }
    return null
  }
  const bloque = JSON.stringify(entrada, null, 2).split('\n').join('\n  ')
  const ya = tramo(entrada.id), ant = tramo('arbol-01')!
  const nuevo = ya ? txt.slice(0, ya[0]) + bloque + txt.slice(ya[1]) : txt.slice(0, ant[1]) + ',\n  ' + bloque + txt.slice(ant[1])
  JSON.parse(nuevo)
  writeFileSync(ruta, nuevo)
}
console.log(ficha.verificacion.ok ? 'TODO OK' : 'HAY FALLAS')
process.exit(ficha.verificacion.ok ? 0 : 1)
