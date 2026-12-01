// ARSENAL · ARMERÍA — balance sin mallar y lastre a medida.
//
// La tabla masas.json guarda, para cada pieza del catálogo, su volumen por la fracción sólida y sus dos
// primeros momentos en x (mallas a 0,6 mm; la genera scripts/arsenal/masas-armeria.ts y la comprueba la
// prueba del catálogo). Con eso, el balance de cualquiera de los 30 millones de combinaciones sale al
// instante: lo usa la app para mostrarlo antes de mallar, para el «al azar equilibrado» y para decidir
// cuántas arandelas de lastre lleva el mango. La verificación lo vuelve a medir sobre las mallas.

import MASAS from './masas.json'
import { STD } from './estandar'
import { sumaPunto, sumaBarra, type Momentos } from '../dinamica'

export type Mo = [number, number, number]                 // ∑v·f, ∑v·f·x, ∑v·f·x² (mm³, mm⁴, mm⁵)
export type TablaMasas = { v: number; h: Mo[]; hc: Mo[]; g: Mo[]; m: Mo[]; p: Mo[]; r: Mo[] }    // hc: varillas de carbono de cada hoja, en gramos
export const TABLA = MASAS as unknown as Partial<TablaMasas>

// a partir de 130 mm delante de la guarda se agrega lastre, hasta traer el balance a 115 mm
export const LASTRE = { umbral: 130, objetivo: 115 }
const A = STD.lastre.arandela, SP = STD.lastre.separador

// momento de una pieza de la tabla corrida dx en x, a densidad dens (g/cm³)
export function sumaTabla(S: Momentos, q: Mo | undefined, dens: number, dx = 0) {
  if (!q) return
  const k = dens / 1000, [v, x, x2] = q
  S.m += k * v; S.mx += k * (x + v * dx); S.mx2 += k * (x2 + 2 * x * dx + v * dx * dx)
}
// herrajes: varilla M5, sus dos tuercas y la arandela, y las varillas de carbono de la hoja
export function sumaHerrajes(S: Momentos, varillaX: [number, number], xTuerca: number, rods: { A: [number, number]; B: [number, number]; r: number }[]) {
  sumaBarra(S, 0.123 * (varillaX[1] - varillaX[0]), varillaX[0], varillaX[1])
  sumaPunto(S, 1.2, (STD.nutT[0] + STD.nutT[1]) / 2); sumaPunto(S, 1.8, xTuerca - 3)
  for (const R of rods) sumaBarra(S, (R.r === 2 ? 0.0201 : 0.0113) * Math.hypot(R.B[0] - R.A[0], R.B[1] - R.A[1]), R.A[0], R.B[0])
}

export type Lastre = { n: number; cap: number; xa: number; xb: number; sepMm: number; piezas: number; gramos: number; puntoSin: number; puntoCon: number }
// cámara del mango: de la punta de la llave del pomo hasta 3 mm antes de la espiga. Las arandelas van
// al fondo (contra la llave: lo más atrás posible) y el separador llena el resto
export const camaraLastre = (xE: number) => ({ xa: xE + STD.K.d - 0.4 + 0.2, xb: STD.lastre.x1 })
export const separadorG = (len: number, dens: number) => (dens / 1000) * Math.PI * (SP.r * SP.r - SP.ri * SP.ri) * len
export function resolverLastre(S: Momentos, xE: number, dens: number): Lastre {
  const { xa, xb } = camaraLastre(xE), libre = xb - xa, cap = Math.max(0, Math.floor(libre - 6))
  const punto = (n: number) => {
    if (n === 0) return S.mx / S.m
    const g = n * A.g, len = libre - n * A.e - 0.3, sg = separadorG(len, dens)
    return (S.mx + g * (xa + (n * A.e) / 2) + sg * (xa + n * A.e + len / 2)) / (S.m + g + sg)
  }
  const p0 = punto(0)
  let n = 0
  if (p0 > LASTRE.umbral) { n = 1; while (n < cap && punto(n) > LASTRE.objetivo) n++ }
  const sepMm = n ? libre - n * A.e - 0.3 : 0
  return { n, cap, xa, xb, sepMm, piezas: n ? Math.ceil(sepMm / 64) : 0, gramos: Math.round(n * A.g * 10) / 10, puntoSin: Math.round(p0), puntoCon: Math.round(punto(n)) }
}
