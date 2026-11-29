// ARSENAL — holguras por función. Un encaje no pide lo mismo según lo que tiene que hacer:
//   desliza  piezas que entran a mano o se pegan en su lugar (colas de milano, núcleo, filo de luz, espiga, varillas)
//   presion  piezas que quedan firmes sin pegamento (el ojo de EIDOS, la tapa del cartucho)
//   paso     algo que atraviesa la pieza sin pegarse (tornillos, fibra óptica)
// Los valores por defecto son de una impresora FDM típica bien calibrada; la probeta de
// calibración (/arsenal/espadas/probeta) mide los de la impresora real y se guardan en el navegador.

export type Material = 'pla' | 'petgcf' | 'resina'
export type Holguras = { desliza: number; presion: number; paso: number }

export const HOLGURAS_BASE: Record<Material, Holguras> = {
  pla: { desliza: 0.2, presion: 0.1, paso: 0.3 },
  petgcf: { desliza: 0.3, presion: 0.15, paso: 0.4 },
  resina: { desliza: 0.12, presion: 0.05, paso: 0.2 },
}

// lo que prueba cada columna de la probeta (de la más apretada a la más floja)
export const PRUEBA: Record<keyof Holguras, number[]> = {
  desliza: [0.1, 0.15, 0.2, 0.25, 0.3],
  presion: [0, 0.05, 0.1, 0.15, 0.2],
  paso: [0.2, 0.25, 0.3, 0.35, 0.4],
}

const q = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 1000) / 1000 : null)
export function cleanCal(c: unknown): Holguras | null {
  if (!c || typeof c !== 'object') return null
  const o = c as Record<string, unknown>
  const d = q(o.desliza, 0.05, 0.6), p = q(o.presion, 0, 0.4), f = q(o.paso, 0.1, 0.8)
  return d === null || p === null || f === null ? null : { desliza: d, presion: p, paso: f }
}
export function holgurasDe(material: Material, cal: Holguras | null | undefined): Holguras & { fuente: 'calibrada' | 'por defecto' } {
  const c = cleanCal(cal)
  return c ? { ...c, fuente: 'calibrada' } : { ...HOLGURAS_BASE[material], fuente: 'por defecto' }
}

// calibraciones guardadas en el navegador, una por material
export const CAL_KEY = 'npx-holguras-v1'
export type Calibraciones = Partial<Record<Material, Holguras & { fecha: string }>>
export function leerCalibraciones(): Calibraciones {
  try {
    const raw = JSON.parse(localStorage.getItem(CAL_KEY) ?? '{}') as Record<string, unknown>, out: Calibraciones = {}
    for (const m of ['pla', 'petgcf', 'resina'] as Material[]) { const c = cleanCal(raw[m]); if (c) out[m] = { ...c, fecha: String((raw[m] as { fecha?: string }).fecha ?? '') } }
    return out
  } catch { return {} }
}
export function guardarCalibracion(m: Material, h: Holguras | null): Calibraciones {
  const all = leerCalibraciones()
  if (h) all[m] = { ...h, fecha: new Date().toISOString().slice(0, 10) }
  else delete all[m]
  try { localStorage.setItem(CAL_KEY, JSON.stringify(all)) } catch { /* sin almacenamiento: queda en la sesión */ }
  return all
}
