// ARSENAL — lo que se siente al mover la espada, además del balance:
//   momento de inercia alrededor de la mano: cuánto cuesta arrancar y frenar un giro
//   centro de percusión: el punto de la hoja que, al golpear, no le devuelve sacudida a la mano
// Cada pieza aporta su masa m, ∫x dm y ∫x² dm (a lo largo de la hoja). Las mallas se integran por
// tetraedros contra el origen; las varillas como barras uniformes; el resto, como masas puntuales.

import type { Mesh } from './mesh'

export type Momentos = { m: number; mx: number; mx2: number }
export const cero = (): Momentos => ({ m: 0, mx: 0, mx2: 0 })

// volumen, ∫x dV y ∫x² dV de una malla cerrada
export function momentosMalla(msh: Mesh): { v: number; x: number; x2: number } {
  const P = msh.positions, I = msh.indices
  let V = 0, X = 0, X2 = 0
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]
    const v = (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6
    const xa = P[a], xb = P[b], xc = P[c]
    V += v; X += (v * (xa + xb + xc)) / 4
    X2 += (v * (xa * xa + xb * xb + xc * xc + xa * xb + xa * xc + xb * xc)) / 10
  }
  return { v: V, x: X, x2: X2 }
}
// suma: una malla con densidad efectiva k (g/mm³), una masa puntual, una barra uniforme
export function sumaMalla(S: Momentos, mo: { v: number; x: number; x2: number }, k: number) { S.m += k * mo.v; S.mx += k * mo.x; S.mx2 += k * mo.x2 }
export function sumaPunto(S: Momentos, m: number, x: number) { S.m += m; S.mx += m * x; S.mx2 += m * x * x }
export function sumaBarra(S: Momentos, m: number, x0: number, x1: number) { S.m += m; S.mx += (m * (x0 + x1)) / 2; S.mx2 += (m * (x0 * x0 + x0 * x1 + x1 * x1)) / 3 }

export type Dinamica = { pivoteMm: number; inerciaKgCm2: number; percusionMm: number; percusionPct: number }
// pivote y guarda en x (mm); la hoja crece hacia +x hasta xPunta
export function dinamica(S: Momentos, xPivote: number, xGuarda: number, xPunta: number): Dinamica {
  const xcm = S.mx / S.m
  const I = S.mx2 - 2 * xPivote * S.mx + xPivote * xPivote * S.m          // g·mm² alrededor del pivote
  const xcp = xPivote + I / (S.m * (xcm - xPivote))
  return {
    pivoteMm: Math.round(xPivote - xGuarda), inerciaKgCm2: Math.round(I / 1e4) / 10,
    percusionMm: Math.round(xcp - xGuarda), percusionPct: Math.round((100 * (xcp - xGuarda)) / (xPunta - xGuarda)),
  }
}
