// ARSENAL — probeta de calibración de holguras. Una placa de 4 mm (la cara de abajo sobre la cama,
// igual que las láminas) con tres filas de cinco columnas, de la más apretada a la más floja:
//   D  mortajas de cola de milano (la misma de BRASA) para una llave nominal: holgura deslizante
//   P  asientos de Ø16 mm de 1,8 mm de hondo para un disco nominal: holgura de presión
//   F  canaletas en la cara de abajo para una varilla de 4 mm (como los canales de las láminas): paso
// Cada pieza se malla por separado: el mallado se queda con una sola parte conexa por malla.

import { dcMesh, type Fn3 } from './dc'
import { simplify } from './qem'
import { Poly, Line, textLines, type Pt } from './sdf2'
import { PRUEBA } from './holguras'
import type { Mesh } from './mesh'

export const PROBETA = {
  T: 4, W: 125, H: 52,                       // placa
  cols: [20, 43, 66, 89, 112],               // x de cada columna
  dd: { neck: 6, head: 10, depth: 8.6 },     // cola de milano de BRASA
  rP: 8, depthP: 1.8, discT: 2.4,            // presión
  rod: 2, yF0: 36,                           // paso: varilla de 4 mm, canaletas desde y = 36 hasta el borde
  yDots: 12.5, yP: 24,
}
const P = PROBETA
const tail = (xc: number, grow: number) => new Poly([
  [xc - P.dd.neck / 2 - grow, -3], [xc - P.dd.neck / 2 - grow, 0], [xc - P.dd.head / 2 - grow, P.dd.depth + grow],
  [xc + P.dd.head / 2 + grow, P.dd.depth + grow], [xc + P.dd.neck / 2 + grow, 0], [xc + P.dd.neck / 2 + grow, -3],
])

export function placaField(): Fn3 {
  const morts = P.cols.map((x, i) => tail(x, PRUEBA.desliza[i]))
  const marks: Line[] = []
  P.cols.forEach((x, i) => { for (let k = 0; k <= i; k++) { const dx = x + (k - i / 2) * 2.4; marks.push(new Line([[dx, P.yDots], [dx + 0.01, P.yDots]])) } })
  for (const [s, y] of [['D', 2], ['P', P.yP - 2.5], ['F', P.yF0 + 5]] as [string, number][]) marks.push(...textLines(s, 3, y, 5).lines)
  return (x, y, z) => {
    let f = Math.max(-x, x - P.W, -y, y - P.H, -z, z - P.T, (Math.max(-x, x - P.W, -y, y - P.H) + z - P.T + 0.6) / Math.SQRT2)
    for (const m of morts) f = Math.max(f, -m.d(x, y, 4))                                                // mortajas pasantes
    P.cols.forEach((cx, i) => {
      const r = Math.hypot(x - cx, y - P.yP)
      f = Math.max(f, Math.min(P.rP + PRUEBA.presion[i] - r, z - (P.T - P.depthP)))                       // asientos
      if (y > P.yF0) f = Math.max(f, P.rod + PRUEBA.paso[i] - Math.hypot(x - cx, z))                       // canaletas (cara de abajo)
    })
    let g = 1e9; for (const l of marks) g = Math.min(g, l.d(x, y, 3))
    return Math.max(f, Math.min(0.45 - g, z - (P.T - 0.6)))                                                // marcas grabadas
  }
}
// llave: barra de 34 × 14 con la cola de milano nominal en una punta
export function llaveField(): Fn3 {
  const key = tail(0, 0), bar = new Poly([[-7, -34], [7, -34], [7, 0.5], [-7, 0.5]] as Pt[])
  return (x, y, z) => Math.max(Math.min(key.d(x, y, 4), bar.d(x, y, 4)), -z, z - P.T)
}
export function discoField(): Fn3 {
  return (x, y, z) => { const r = Math.hypot(x, y); return Math.max(r - P.rP, -z, z - P.discT, (r - P.rP - z + 0.4) / Math.SQRT2) }
}

export type ProbetaPart = { key: string; file: string; mesh: Mesh; note: string }
export function probetaParts(h = 0.32): ProbetaPart[] {
  const pad = 3 * h, tol = 0.02
  const one = (f: Fn3, lo: [number, number, number], hi: [number, number, number]) => simplify(dcMesh(f, lo, hi, h), tol)
  return [
    { key: 'placa', file: 'probeta-placa.stl', note: 'plana, con la cara de las canaletas sobre la cama (como las láminas); las letras y los puntos quedan arriba', mesh: one(placaField(), [-pad, -pad, -2.5 * h], [P.W + pad, P.H + pad, P.T + pad]) },
    { key: 'llave', file: 'probeta-llave.stl', note: 'plana sobre la cama', mesh: one(llaveField(), [-8 - pad, -35 - pad, -2.5 * h], [8 + pad, P.dd.depth + pad, P.T + pad]) },
    { key: 'disco', file: 'probeta-disco.stl', note: 'plano, con el chaflán abajo', mesh: one(discoField(), [-P.rP - pad, -P.rP - pad, -2.5 * h], [P.rP + pad, P.rP + pad, P.discT + pad]) },
  ]
}
