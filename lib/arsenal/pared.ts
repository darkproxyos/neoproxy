// ARSENAL — paredes finas. Una pared de menos de dos perímetros (≈ 0,9 mm con boquilla de 0,4) sale
// débil, porosa o no sale. Las comprobaciones de encaje miden entre piezas; esta mide dentro de cada una:
// desde vértices de la malla se tira un rayo hacia adentro (contra el gradiente del campo) y se avanza
// con el propio campo, que es una cota de la distancia, hasta salir del otro lado. Lo recorrido es el
// espesor local. Solo se mide donde la superficie es plana alrededor del punto (en aristas y esquinas
// la normal es ambigua y el rayo mediría cualquier cosa), y solo cuenta si el rayo sale por una cara opuesta a la de
// entrada. Los filos y las puntas son finos a propósito: cada pieza puede excluir esas zonas.

import type { Fn3 } from './dc'
import type { Mesh } from './mesh'

// caras de una pared: dentro de 45° de ser paralelas (cos 45° ≈ 0,7)
const OPUESTAS = 0.7

export type Pared = { minMm: number; at: [number, number, number] | null; muestras: number; finas: number }

function grad(f: Fn3, x: number, y: number, z: number, e: number): [number, number, number] | null {
  const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), gl = Math.hypot(gx, gy, gz)
  return gl > 1e-9 ? [gx / gl, gy / gl, gz / gl] : null
}

export function paredMinima(raw: Mesh, f: Fn3, opt: { muestras?: number; limite?: number; tMax?: number; ignorar?: (x: number, y: number, z: number) => boolean } = {}): Pared {
  const P = raw.positions, nv = P.length / 3
  const want = opt.muestras ?? 900, lim = opt.limite ?? 0.9, tMax = opt.tMax ?? 4, e = 0.04
  const stride = Math.max(1, Math.floor(nv / want))
  let min = Infinity, at: [number, number, number] | null = null, n = 0, fin = 0
  for (let i = 0; i < nv; i += stride) {
    let x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]
    if (opt.ignorar && opt.ignorar(x, y, z)) continue
    // el vértice, llevado a la superficie (en un canto, el mallado lo deja a una fracción de la grilla)
    let g = grad(f, x, y, z, e)
    if (!g) continue
    for (let k = 0; k < 2; k++) { const v = f(x, y, z); x -= v * g[0]; y -= v * g[1]; z -= v * g[2]; g = grad(f, x, y, z, e); if (!g) break }
    if (!g) continue
    const [gx, gy, gz] = g
    // solo donde la superficie es plana alrededor: en aristas y esquinas «espesor» no tiene sentido
    const ax = Math.abs(gx) < 0.9 ? [1, 0, 0] : [0, 1, 0]
    let t1 = [gy * ax[2] - gz * ax[1], gz * ax[0] - gx * ax[2], gx * ax[1] - gy * ax[0]]
    const tl = Math.hypot(t1[0], t1[1], t1[2]); t1 = t1.map((v) => v / tl)
    const t2 = [gy * t1[2] - gz * t1[1], gz * t1[0] - gx * t1[2], gx * t1[1] - gy * t1[0]]
    let plano = true
    for (const [u, w] of [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) {
      const q = grad(f, x + u * t1[0] + w * t2[0], y + u * t1[1] + w * t2[1], z + u * t1[2] + w * t2[2], e)
      if (!q || q[0] * gx + q[1] * gy + q[2] * gz < 0.96) { plano = false; break }
    }
    if (!plano) continue
    // adentro, contra la normal. El vértice puede estar apenas afuera (en un canto vivo el mallado lo deja
    // a una fracción de la grilla): primero se entra al sólido, después se mide hasta salir del otro lado.
    let t = 0.02, tin = -1
    for (; t < 0.6; t += 0.02) if (f(x - gx * t, y - gy * t, z - gz * t) < 0) { tin = t; break }
    if (tin < 0) continue
    let out = false
    for (let it = 0; it < 80 && t < tMax; it++) {
      const v = f(x - gx * t, y - gy * t, z - gz * t)
      if (v >= 0) { out = true; break }
      t += Math.max(0.04, -v * 0.9)
    }
    n++
    if (!out) continue
    // una pared tiene dos caras casi paralelas: la de salida mira al revés que la de entrada. Si no (el rayo
    // cruzó la esquina donde un bisel se junta con una cara), lo medido es el ángulo de una arista, no una pared
    const q = grad(f, x - gx * t, y - gy * t, z - gz * t, e)
    if (!q || q[0] * gx + q[1] * gy + q[2] * gz > -OPUESTAS) continue
    const w = t - tin + 0.02
    if (w < min) { min = w; at = [x, y, z] }
    if (w < lim) fin++
  }
  return { minMm: n ? min : Infinity, at, muestras: n, finas: fin }
}
