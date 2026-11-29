// ARSENAL · ARMERÍA — kit de formas. El lenguaje de superficie dura que comparten las 120 piezas:
// extrusiones con chaflán, líneas de panel en V, placas superpuestas, pernos, calados con borde
// biselado, acanaladuras redondas, pasadores de alineación y grabados. Todo son campos de distancia
// con signo (negativo adentro) que el mallado de cantos vivos (dual contouring) convierte en mallas.
//
// Las piezas que se imprimen en mitades se modelan como mitad z ≥ 0: la cara de corte (z = 0) va
// sobre la cama y la de arriba es un relieve, así que nada queda en voladizo.

import type { Fn3 } from '../dc'
import type { Pt } from '../sdf2'

export const SQ2 = Math.SQRT2
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const smooth = (u: number) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t) }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const frac = (v: number) => v - Math.floor(v)

// el mallado recorre la grilla con z adentro: lo que depende solo de (x, y) se calcula una vez por columna
export const memo = (prep: (x: number, y: number, t: Float64Array) => void, f: (t: Float64Array, x: number, y: number, z: number) => number, n = 48): Fn3 => {
  const t = new Float64Array(n)
  let lx = NaN, ly = NaN
  return (x, y, z) => { if (x !== lx || y !== ly) { lx = x; ly = y; prep(x, y, t) } return f(t, x, y, z) }
}
export const union = (...fs: Fn3[]): Fn3 => (x, y, z) => { let m = Infinity; for (const f of fs) { const v = f(x, y, z); if (v < m) m = v } return m }

// ---- 2D
export function rrect(x: number, y: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r
}
// elipse (aproximación de primer orden: exacta sobre el borde, buena cerca)
export function ellipse(x: number, y: number, a: number, b: number): number {
  const k0 = Math.hypot(x / a, y / b)
  if (k0 < 1e-9) return -Math.min(a, b)
  return (k0 * (k0 - 1)) / Math.hypot(x / (a * a), y / (b * b))
}
// hexágono con caras planas en y = ±r (entre caras: 2r)
export const hex = (x: number, y: number, r: number) => { const ax = Math.abs(x), ay = Math.abs(y); return Math.max(ax * 0.8660254 + ay * 0.5, ay) - r }
// polígono regular de n lados con apotema r
export function ngon2(x: number, y: number, r: number, n: number, rot = 0): number {
  const a = Math.atan2(y, x) - rot, s = (2 * Math.PI) / n, k = Math.round(a / s), b = k * s + rot
  return x * Math.cos(b) + y * Math.sin(b) - r
}

// ---- extrusiones (simétricas en z; se evalúan con az = |z|)
// chaflán de 45° de lado ch en el canto de arriba
export const slab = (d2: number, az: number, h: number, ch = 0) => ch > 0 ? Math.max(d2, az - h, (d2 + az - h + ch) / SQ2) : Math.max(d2, az - h)

// ---- operaciones sobre un relieve de altura H (la cara de arriba de una mitad)
// línea de panel en V de profundidad dep (dl: distancia a la línea)
export const vgroove = (f: number, dl: number, z: number, H: number, dep: number) => dl < dep * 1.2 ? Math.max(f, (z - H + dep - dl) / SQ2) : f
// ranura recta (grabado) de ancho w
export const engrave = (f: number, dl: number, z: number, H: number, w: number, dep: number) => dl < w ? Math.max(f, Math.min(w / 2 - dl, z - (H - dep))) : f
// calado pasante con borde biselado (dh: distancia con signo al contorno del agujero)
export const hole = (f: number, dh: number, z: number, H: number, ch: number) => dh < ch + 1 ? Math.max(f, -Math.min(dh, (dh + H - ch - z) / SQ2)) : f
// acanaladura de fondo redondo: ancho w, profundidad dep, bajo la cara H
export function fuller(f: number, dl: number, z: number, H: number, w: number, dep: number): number {
  if (dl > w) return f
  const R = (w * w / 4 + dep * dep) / (2 * dep), zc = H - dep + R
  return Math.max(f, R - Math.hypot(dl, z - zc))
}
// bolsillo de fondo plano (para una incrustación): contorno con signo dp, profundidad dep
export const pocket = (f: number, dp: number, z: number, H: number, dep: number) => dp < 1 ? Math.max(f, Math.min(-dp, z - (H - dep))) : f
// perno de cabeza hexagonal sobre la cara (r: media entre caras; alto sobre H)
export function bolt(f: number, x: number, y: number, z: number, cx: number, cy: number, r: number, H: number, alto: number, rot = 0.3): number {
  const dx = x - cx, dy = y - cy
  if (Math.abs(dx) > r * 1.3 + 1 || Math.abs(dy) > r * 1.3 + 1) return f
  const c = Math.cos(rot), s = Math.sin(rot), hx = hex(c * dx + s * dy, -s * dx + c * dy, r)
  const top = H + alto
  let b = Math.max(hx, z - top, H - 0.8 - z, (hx + z - top + 0.45) / SQ2)
  b = Math.max(b, Math.min(0.35 - Math.abs(c * dy - s * dx), z - (top - 0.35)) )   // ranura del perno
  return Math.min(f, b)
}
// pasadores de alineación (filamento de 1,75 mm): agujeros desde la cara de corte
export function pins(f: number, x: number, y: number, z: number, P: Pt[], r: number, dep = 4): number {
  if (z > dep + 1) return f
  for (const [px, py] of P) { const d = Math.hypot(x - px, y - py); if (d < r + 1) f = Math.max(f, Math.min(r - d, dep - z)) }
  return f
}

// ---- curvas
export function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, d = t ** 3
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]])
  }
  return out
}
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n: number): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt })
}
// Catmull-Rom por los puntos dados (n muestras por tramo)
export function spline(P: Pt[], n = 8): Pt[] {
  if (P.length < 3) return P
  const out: Pt[] = []
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)]
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(P[P.length - 1])
  return out
}
// trazo de ancho variable a lo largo de un camino: polígono cerrado (izquierda de ida, derecha de vuelta)
export function stroke(path: Pt[], w: (s: number) => number): Pt[] {
  const n = path.length, L: number[] = [0]
  for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
  const tot = L[n - 1] || 1, left: Pt[] = [], right: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)]
    let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl
    const hw = Math.max(0.05, w(L[i] / tot) / 2)
    left.push([path[i][0] - ty * hw, path[i][1] + tx * hw]); right.push([path[i][0] + ty * hw, path[i][1] - tx * hw])
  }
  return [...left, ...right.reverse()]
}
export const mirrorY = (P: Pt[]): Pt[] => P.map(([x, y]) => [x, -y] as Pt).reverse()
