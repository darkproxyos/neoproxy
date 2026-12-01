// ARSENAL · ARMERÍA — estándar de acople NPX-A1. Toda pieza de la armería cumple estas medidas;
// por eso cualquier hoja entra en cualquier guarda, cualquier mango toma cualquier pomo, y las
// 30 × 30 × 30 × 30 combinaciones se arman con las mismas cuatro uniones:
//
//   hoja ──(ricasso sobre la cara de la guarda, espiga a través)──▶ guarda
//   guarda ──(cara de atrás sobre el collar C1 del mango, la espiga sigue)──▶ mango
//   mango ──(collar C2, llave rectangular)──▶ pomo
//   y una varilla roscada M5 que va de una tuerca cautiva en la espiga hasta una tuerca en el pomo
//   (se ajusta desde el remate y lo aprieta todo).
//
// Eje x a lo largo de la espada; x = 0 es la cara de adelante de la guarda. La hoja crece hacia +x.
// Cada pieza se recorta con las funciones de abajo, así que cumple el estándar por construcción; la
// verificación lo comprueba igual, con calibres (las piezas virtuales del estándar).

import type { Fn3 } from '../dc'
import { rrect, ellipse, hex, SQ2 } from './forma'
import { holgurasDe, type Holguras, type Material } from '../holguras'

export const STD = {
  codigo: 'NPX-A1',
  R0: { hy: 20, hz: 6.5, r: 3, x1: 14 },          // ricasso (habaki) de toda hoja: x ∈ [0, 14]
  T0: { hy: 10, hz: 5.5, r: 2, x0: -80 },         // espiga: x ∈ [−80, 0]
  xG: -20,                                         // la guarda ocupa x ∈ [−20, 0] en el eje
  C1: { a: 17, b: 13 },                            // collar de adelante del mango (elipse, y × z)
  C2: { a: 15.5, b: 12.5 },                        // collar de atrás del mango = cara del pomo
  K: { hy: 7, hz: 4.5, r: 1.6, d: 6 },             // llave del pomo (macho en el pomo, hembra en el mango)
  M5: { r: 2.5, af: 8, t: 4 },                     // varilla roscada M5 y su tuerca (8 entre caras, 4 de alto)
  nutT: [-76, -72] as [number, number],            // tuerca cautiva en la espiga
  carbono: { r: 2, x0: -60 },                      // varilla de carbono de 4 mm dentro de la hoja
  remate: { r: 6.5, cs: 2.5, plug: 5 },            // remate del pomo: tapón Ø13 en un avellanado de 45°
  // envolventes: lo que cada pieza no puede invadir, para que ninguna combinación choque
  hojaPasillo: { y: 45, x1: 60 },                  // la hoja, hasta x = 60, dentro de |y| ≤ 45
  guardaAdelante: 47,                              // la guarda, delante de x = 0, solo en |y| ≥ 47
  guardaAtras: { y: 24, xMin: -55 },               // detrás de x = −20, solo en |y| ≥ 24 y hasta x = −55
  mangoEnv: { y: 22, z: 17 },                      // el mango, dentro de |y| ≤ 22 y |z| ≤ 17
  pomoAdelante: { y: 24, x: 30 },                  // el pomo puede adelantarse (cuernos) solo en |y| ≥ 24 y hasta 30 mm
  largoMango: [100, 270] as [number, number],
  // cámara de lastre de todo mango: de la hembra de la llave hasta 3 mm antes de la espiga, Ø10,6 con techo
  // a 45° en cada mitad. Lleva arandelas M5 DIN 125 (Ø10 × 1 mm, 0,443 g) y un separador impreso
  lastre: { r: 5.3, x1: -84.5, arandela: { r: 5, e: 1, g: 0.443 }, separador: { r: 4.9, ri: 2.85 } },
} as const

export type Ctx = {
  c: number; cP: number; cF: number          // holguras: desliza, presión, paso
  h: number; exp: boolean                    // resolución de malla; exportación
  hol: Holguras & { fuente: 'calibrada' | 'por defecto' }
}
export function ctxDe(material: Material, cal: Holguras | null | undefined, exp: boolean): Ctx {
  const hol = holgurasDe(material, cal)
  return { c: hol.desliza, cP: hol.presion, cF: hol.paso, h: exp ? 0.32 : 0.6, exp, hol }
}

// ---- calibres: las piezas virtuales del estándar (sólidos, negativos adentro)
export const espiga = (x: number, y: number, z: number) => Math.max(rrect(y, z, STD.T0.hy, STD.T0.hz, STD.T0.r), x, STD.T0.x0 - x)
export const ricasso = (x: number, y: number, z: number) => Math.max(rrect(y, z, STD.R0.hy, STD.R0.hz, STD.R0.r), -x, x - STD.R0.x1)
export const llave = (xE: number) => (x: number, y: number, z: number) => Math.max(rrect(y, z, STD.K.hy, STD.K.hz, STD.K.r), xE - x, x - (xE + STD.K.d - 0.4))
export const varillaM5 = (x0: number, x1: number) => (x: number, y: number, z: number) => Math.max(Math.hypot(y, z) - STD.M5.r, x0 - x, x - x1)

// ---- recortes que cada familia aplica a su campo

// hoja: ricasso + espiga (con la tuerca cautiva, el paso de la varilla M5 y el inicio del canal de carbono)
export function raizHoja(K: Ctx): Fn3 {
  const { R0, T0, nutT, M5 } = STD
  return (x, y, z) => {
    if (x > R0.x1 + 1) return 1e9
    const rr = rrect(y, z, R0.hy, R0.hz, R0.r)
    let hab = Math.max(rr, -x, x - R0.x1, (rr + x - R0.x1 + 1.2) / SQ2)                 // ricasso con chaflán hacia la hoja
    hab = Math.max(hab, Math.min(0.5 - Math.abs(x - 6.5), rr + 0.5))                    // anillo grabado del ricasso
    const rt = rrect(y, z, T0.hy, T0.hz, T0.r)
    const tang = Math.max(rt, x - 0.5, T0.x0 - x, (rt + T0.x0 + 1.5 - x) / SQ2)          // espiga con la punta biselada
    let f = Math.min(hab, tang)
    f = Math.max(f, -Math.max(hex(y, z, M5.af / 2 + K.c), nutT[0] - K.c - x, x - (nutT[1] + K.c)))           // tuerca cautiva (caras planas paralelas al corte)
    f = Math.max(f, -Math.max(Math.hypot(y, z) - (M5.r + K.cF), T0.x0 - 1 - x, x - (nutT[1] + 3)))   // paso de la varilla M5
    return f
  }
}

// guarda: ranura de la espiga, y nada en el pasillo de la hoja ni donde va el mango
export function recorteGuarda(K: Ctx, f: number, x: number, y: number): number {
  const { xG, guardaAdelante, guardaAtras } = STD
  return Math.max(f, Math.min(x, guardaAdelante - Math.abs(y)), Math.min(xG - x, guardaAtras.y - Math.abs(y)), guardaAtras.xMin - x)
}
export function ranuraEspiga(K: Ctx, f: number, y: number, z: number): number {
  return Math.max(f, -rrect(y, z, STD.T0.hy + K.c, STD.T0.hz + K.c, STD.T0.r + K.c))
}

// mango: caras planas en x = −20 y en xE, espiga, varilla, llave, cámara de lastre; nada fuera de su envolvente
export function recorteMango(K: Ctx, xE: number, f: number, x: number, y: number, z: number): number {
  const { T0, K: KK, M5, xG, mangoEnv } = STD
  f = Math.max(f, x - xG, xE - x, Math.abs(y) - mangoEnv.y, Math.abs(z) - mangoEnv.z)
  f = Math.max(f, -Math.max(rrect(y, z, T0.hy + K.c, T0.hz + K.c, T0.r + K.c), T0.x0 - 1.5 - x))       // alojamiento de la espiga
  f = Math.max(f, -(Math.hypot(y, z) - (M5.r + K.cF)))                                                 // varilla M5
  f = Math.max(f, -Math.max(rrect(y, z, KK.hy + K.c, KK.hz + K.c, KK.r + K.c), x - (xE + KK.d)))       // hembra de la llave
  const ay = Math.abs(y), L = STD.lastre
  f = Math.max(f, -Math.max(ay - L.r, (ay + Math.abs(z)) / SQ2 - L.r, xE - 1 - x, x - L.x1))           // cámara de lastre
  return f
}

// pomo: cara plana en xE con la llave macho, varilla hasta el asiento de la tuerca, avellanado del remate
export function recortePomo(K: Ctx, xE: number, xTuerca: number, xRemate: number, f: number, x: number, y: number, z: number): number {
  const { K: KK, M5, remate, pomoAdelante } = STD
  // el pomo vive detrás de xE; solo sus cuernos pueden adelantarse, por fuera del mango y no más de 30 mm
  f = Math.max(f, Math.min(x - xE, pomoAdelante.y - Math.abs(y)), x - (xE + pomoAdelante.x))
  const key = Math.max(rrect(y, z, KK.hy, KK.hz, KK.r), xE - 1 - x, x - (xE + KK.d - 0.4), (rrect(y, z, KK.hy, KK.hz, KK.r) + x - (xE + KK.d - 0.4) + 0.6) / SQ2)
  f = Math.min(f, key)
  const r = Math.hypot(y, z)
  f = Math.max(f, -(r - (M5.r + K.cF)))                                                               // varilla
  f = Math.max(f, -Math.max(r - remate.r, x - xTuerca, xRemate - 1 - x))                               // caja de la tuerca y del tapón
  f = Math.max(f, -Math.max(r - remate.r - remate.cs + (x - xRemate), xRemate - 1 - x, x - (xRemate + remate.cs + 1)))   // avellanado de 45°
  return f
}

// elipse de los collares (para el diseño y para las comprobaciones)
export const collar = (y: number, z: number, which: 'C1' | 'C2', grow = 0) => { const C = STD[which]; return ellipse(y, z, C.a + grow, C.b + grow) }
